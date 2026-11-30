# Aula Digitale – PRD

## Original problem statement
Pagina web per dashboard scolastiche suddivise per materie (italiano, francese, tedesco, storia, inglese…), con possibilità di aggiungere materie. In ogni materia ci sono dashboard: alcune già pronte (verbi/vocaboli tedesco, verbi francese – HTML allegati), altre basate su un prototipo che permette di caricare materiale e generare con l'AI la dashboard interattiva (Laboratorio Schede, Français Étapes).

## User choices
- Il docente modifica (login), gli studenti guardano (sola lettura, senza login)
- Nuove dashboard pronte: caricando il file HTML
- Generatore: con l'intelligenza artificiale (Claude Sonnet 4.6 via Emergent LLM key)

## Architecture
- FastAPI + MongoDB; HTML stored in Emergent Object Storage, served at /api/dashboards/{id}/html with an injected `window.claude` shim (/api/shim.js) that replaces the Claude-artifact APIs (db, sample, user, downloads) used by the prototypes
- Shim db → /api/kv/{dash_id} (data separated per dashboard); sample.json → /api/ai/jobs (background job + polling)
- JWT cookie auth, single seeded admin (docente@scuola.ch)
- React (Shadcn) frontend: Home (materie), Materia (dashboard cards), Viewer (iframe), /docente login

## Implemented (2026-06)
- Classes 1ª–4ª media (seeded); each subject belongs to a class; class tabs on home (?classe=)
- Quick search across all dashboards (title, description, subject, class)
- Replace HTML of a dashboard (new version) keeping its id and saved data
- "Strumenti" section (class with is_tools) for all-year tools; Conjugueur + Verbi Tedeschi moved there
- Rigenera Dashboard: lab-exported dashboards (lab_editable) get "Modifica nel Laboratorio" → /docente/laboratorio?modifica=id; shim loads it into lab library and opens it; export dialog offers "Aggiorna questa dashboard" (in place) or "Salva come nuova"
- Materiali per materia: PDF/PNG/JPG/WEBP (max 20MB) with tags Riassunto/Mappa/Esercizi/Altro, optional link to a dashboard ("N allegati" on card), viewer with Stampa/Scarica, included in home search (?materiale=id deep link)

## Open findings (iteration 7)
- Upload reads whole file in memory before 20MB check
- Mobile: PDF embed shows fallback; could open in new tab directly
- Moving a dashboard to another subject doesn't clear material links
- Laboratorio docente (/docente/laboratorio, admin-only): user's prototype; upload Word/PDF/text/photos → AI dashboard → "Salva in una materia" (shim posts export to parent → dialog class+subject → saved as new 'pronta' dashboard); lab data hidden from students
- Subjects CRUD (name, description, color), 5 seeded subjects
- 5 seeded dashboards from user HTML files
- Upload HTML, duplicate a dashboard as a template (empty data), edit/move/delete (soft)
- AI generation inside Laboratorio Schede / Français Étapes for teacher; students read-only
- Tested: backend 100%, frontend 100%

## Backlog
- P1: reorder subjects/dashboards by drag & drop
- P1: replace HTML of an existing dashboard (new version)
- P2: class/student progress tracking, search across dashboards
