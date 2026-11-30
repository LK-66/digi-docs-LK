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
  var sample = {
    limits: async function () { return { maxPromptBytes: 300000, images: { maxCount: 5, maxInputBytes: 3500000 } }; },
    json: async function (prompt, opts) {
      opts = opts || {};
      var images = await Promise.all((opts.images || []).map(toB64));
      var job = await j('/ai/jobs', { method: 'POST', body: JSON.stringify({ prompt: String(prompt), images: images }) });
      for (;;) {
        await sleep(2000);
        if (opts.signal && opts.signal.aborted) { var c = new Error('cancelled'); c.code = 'cancelled'; throw c; }
        var s = await j('/ai/jobs/' + job.id);
        if (opts.onText) { try { opts.onText({ text: { length: s.chars || 0 } }); } catch (_) {} }
        if (s.status === 'done') return s.result;
        if (s.status === 'error') { var e = new Error(s.error || 'errore'); e.code = s.code || 'error'; throw e; }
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
        for (var j = 0; j < old.docs.length; j++) {
          if (old.docs[j].id.indexOf(prefix) === 0) await docRef('dashboards', old.docs[j].id).delete();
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
