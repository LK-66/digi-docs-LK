/* Sostituisce le API "window.claude" (db, sample, user, downloads) usate dai prototipi HTML,
   appoggiandosi al backend del sito. Uguale allo shim originale, tranne che la generazione AI
   passa in streaming da /api/ai/stream invece che da un job in background. */
(function () {
  var D = new URL(document.currentScript.src).searchParams.get('d');
  var API = '/api';
  function fail(status, msg) {
    var e = new Error(msg || ('HTTP ' + status));
    e.code = status === 401 ? 'not_granted' : status === 413 ? 'prompt_too_large' : 'error';
    return e;
  }
  async function j(url, opt) {
    opt = opt || {};
    var r = await fetch(API + url, Object.assign({ credentials: 'include', headers: opt.body ? { 'Content-Type': 'application/json' } : {} }, opt));
    if (!r.ok) {
      var d = null; try { d = (await r.json()).detail; } catch (_) {}
      throw fail(r.status, typeof d === 'string' ? d : null);
    }
    return r.json();
  }
  var meP = null;
  function me() { return meP || (meP = fetch(API + '/auth/me', { credentials: 'include' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })); }
  var rid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); };
  var listeners = {};
  function notify(c) { (listeners[c] || new Set()).forEach(function (f) { f(); }); }
  function snapDoc(id, data) { return { id: id, exists: data != null, data: function () { return data == null ? undefined : data; } }; }

  function query(col, order, dir, limit) {
    var q = {
      orderBy: function (f, d) { return query(col, f, d || 'asc', limit); },
      limit: function (n) { return query(col, order, dir, n); },
      get: async function () {
        var p = new URLSearchParams({ c: col });
        if (order) { p.set('order', order); p.set('dir', dir); }
        if (limit) p.set('limit', limit);
        var r = await j('/kv/' + D + '?' + p);
        return { docs: r.map(function (x) { return snapDoc(x.id, x.data); }), size: r.length, empty: !r.length,
          forEach: function (cb) { r.forEach(function (x) { cb(snapDoc(x.id, x.data)); }); } };
      },
      onSnapshot: function (cb, err) {
        var run = function () { q.get().then(cb, function (e) { if (err) err(e); }); };
        (listeners[col] = listeners[col] || new Set()).add(run);
        run();
        return function () { listeners[col].delete(run); };
      }
    };
    return q;
  }
  function docRef(col, id) {
    var u = function () { return '/kv/' + D + '/doc?' + new URLSearchParams({ c: col, id: id }); };
    var ref = {
      id: id,
      get: async function () { var r = await j(u()); return snapDoc(id, r.data); },
      set: async function (data, opts) {
        if (opts && opts.merge) { var cur = (await ref.get()).data() || {}; data = Object.assign(cur, data); }
        await j(u(), { method: 'PUT', body: JSON.stringify({ data: data }) }); notify(col);
      },
      update: function (data) { return ref.set(data, { merge: true }); },
      delete: async function () { await j(u(), { method: 'DELETE' }); notify(col); }
    };
    return ref;
  }
  function collection(col) {
    var q = query(col);
    q.doc = function (id) { return docRef(col, id || rid()); };
    q.add = async function (data) { var ref = docRef(col, rid()); await ref.set(data); return ref; };
    return q;
  }

  function toB64(b) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1]); };
      fr.onerror = rej; fr.readAsDataURL(b);
    });
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- AI ---------- */
  var SYSTEM = 'Sei un assistente didattico per docenti di scuola media. Segui esattamente le istruzioni ' +
    'e rispondi SOLO con un oggetto JSON valido, senza testo prima o dopo e senza blocchi di codice.';
  var cfgP = null;
  function aiCfg() {
    if (!cfgP) cfgP = j('/ai/config').catch(function (e) { cfgP = null; throw e; });
    return cfgP;
  }
  function parseJson(text) {
    var t = String(text).trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    try { return JSON.parse(t); } catch (e) {
      var s = t.indexOf('{'), en = t.lastIndexOf('}');
      if (s === -1 || en <= s) throw e;
      return JSON.parse(t.slice(s, en + 1));
    }
  }
  function buildBody(cfg, prompt, images) {
    if (cfg.provider === 'anthropic') {
      var content = images.map(function (im) { return { type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } }; });
      content.push({ type: 'text', text: prompt });
      return { model: cfg.model, max_tokens: cfg.max_tokens, stream: true, system: SYSTEM, messages: [{ role: 'user', content: content }] };
    }
    var parts = images.map(function (im) { return { inlineData: { mimeType: im.type, data: im.data } }; });
    parts.push({ text: prompt });
    return { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: parts }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: cfg.max_tokens } };
  }
  /* estrae il testo da un evento SSE del servizio */
  function deltaOf(cfg, ev) {
    if (cfg.provider === 'anthropic') {
      if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') return ev.delta.text;
      if (ev.type === 'error') throw Object.assign(new Error((ev.error && ev.error.message) || 'errore AI'), { code: 'error' });
      return '';
    }
    if (ev.error) throw Object.assign(new Error(ev.error.message || 'errore AI'), { code: 'error' });
    var c = ev.candidates && ev.candidates[0];
    if (!c || !c.content || !c.content.parts) return '';
    return c.content.parts.filter(function (p) { return p.text && !p.thought; }).map(function (p) { return p.text; }).join('');
  }
  var sample = {
    limits: async function () { return { maxPromptBytes: 300000, images: { maxCount: 5, maxInputBytes: 3500000 } }; },
    json: async function (prompt, opts) {
      opts = opts || {};
      var cfg = await aiCfg();
      var imgs = await Promise.all((opts.images || []).map(async function (b) {
        return { type: (b && b.type && /^image\//.test(b.type)) ? b.type : 'image/jpeg', data: await toB64(b) };
      }));
      var r;
      try {
        r = await fetch(API + '/ai/stream', { method: 'POST', credentials: 'include', signal: opts.signal,
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildBody(cfg, String(prompt), imgs)) });
      } catch (err) {
        if (opts.signal && opts.signal.aborted) { var c0 = new Error('cancelled'); c0.code = 'cancelled'; throw c0; }
        throw err;
      }
      if (!r.ok) {
        var msg = null;
        try { var b = await r.json(); msg = (b && (b.detail || (b.error && b.error.message) || (b[0] && b[0].error && b[0].error.message))) || null; } catch (_) {}
        if (r.status === 429) msg = 'Limite di richieste AI raggiunto (piano gratuito): riprova tra qualche minuto.' + (msg ? ' (' + msg + ')' : '');
        throw fail(r.status, typeof msg === 'string' ? msg : null);
      }
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = '', text = '', lastTick = 0;
      try {
        for (;;) {
          var chunk = await reader.read();
          if (chunk.done) break;
          buf += dec.decode(chunk.value, { stream: true });
          var lines = buf.split(/\r?\n/);
          buf = lines.pop();
          for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            if (line.indexOf('data:') !== 0) continue;
            var payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            var ev; try { ev = JSON.parse(payload); } catch (_) { continue; }
            text += deltaOf(cfg, ev);
          }
          if (opts.onText && text.length - lastTick > 200) {
            lastTick = text.length;
            try { opts.onText({ text: { length: text.length } }); } catch (_) {}
          }
        }
      } catch (err) {
        if (opts.signal && opts.signal.aborted) { var c = new Error('cancelled'); c.code = 'cancelled'; throw c; }
        throw err;
      }
      if (opts.onText) { try { opts.onText({ text: { length: text.length } }); } catch (_) {} }
      try { return parseJson(text); } catch (_) {
        var e = new Error('Risposta non valida'); e.code = 'bad_json'; throw e;
      }
    }
  };
  var user = {
    id: async function () { return 'classe'; },
    me: async function () { var m = await me(); return { name: m ? m.name : '' }; }
  };
  var inApp = window.parent !== window;
  var downloads = {
    save: async function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
      if (inApp && /html/.test(blob.type || '') ) {
        var html = await blob.text();
        window.parent.postMessage({ type: 'edudash-export', filename: o.filename || 'dashboard.html', html: html }, location.origin);
        var d = new Error('handled by app'); d.code = 'declined'; throw d;
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = o.filename || 'file';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
  };
  var tools = { sample: sample, db: { collection: collection }, user: user, downloads: downloads };
  window.claude = { use: async function (n) { return tools[n] || null; } };
  if (inApp) {
    window.addEventListener('message', async function (e) {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'edudash-open') return;
      var m = e.data, d = m.data || {}, docId = 'edit_' + m.id;
      try {
        /* store it in the Laboratorio's own library, then open it through the library's "Apri" button */
        var imgs = m.images || {};
        var prefix = 'edit_' + m.id;
        docId = prefix + '_' + Date.now().toString(36);
        var sel = 'button[data-open="' + docId + '"]';
        /* drop old library copies of this dashboard; a fresh id means a stale entry can never be opened */
        var old = await query('dashboards').get();
        for (var j2 = 0; j2 < old.docs.length; j2++) {
          if (old.docs[j2].id.indexOf(prefix) === 0) await docRef('dashboards', old.docs[j2].id).delete();
        }
        for (var k in imgs) await docRef('images', k).set({ dataUrl: imgs[k], createdAt: Date.now() });
        await docRef('dashboards', docId).set({ title: d.title || m.title || '', subject: d.subject || '', level: d.level || '',
          sourceName: '', data: d, updatedAt: Date.now() });
        var btn = null;
        for (var i = 0; i < 50 && !btn; i++) { btn = document.querySelector(sel); if (!btn) await sleep(200); }
        if (!btn) throw new Error('library not refreshed');
        btn.click();
        window.parent.postMessage({ type: 'edudash-opened' }, location.origin);
      } catch (err) {
        window.parent.postMessage({ type: 'edudash-open-failed', error: String(err) }, location.origin);
      }
    });
    window.addEventListener('load', function () {
      window.parent.postMessage({ type: 'edudash-ready', lab: !!document.getElementById('dashjs') }, location.origin);
    });
    document.addEventListener('DOMContentLoaded', function () {
      var b = document.getElementById('export');
      if (b && document.getElementById('dashjs')) b.textContent = 'Salva in una materia';
    });
  }
})();
