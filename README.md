# Aula Digitale – versione gratuita per Netlify

Stessa web app creata con Emergent (stesse pagine, layout, colori, testi e funzioni), ma senza
dipendere dai server di Emergent. Gira interamente su **Netlify, piano gratuito**; il codice può
stare su **GitHub** (gratis) e Netlify lo pubblica automaticamente a ogni modifica.

## Cosa cambia “sotto il cofano”

| Prima (Emergent) | Ora (Netlify, gratis) |
|---|---|
| FastAPI + MongoDB | Netlify Function `netlify/functions/api.mjs` |
| Emergent Object Storage | Netlify Blobs (archivio incluso nel sito) |
| AI con chiave Emergent (Claude) | Gemini (piano gratuito Google) **oppure** Claude con la tua chiave Anthropic |
| Utente docente nel database | Email e password nelle impostazioni di Netlify |

Le pagine, i componenti e le dashboard HTML sono gli stessi. Le uniche aggiunte sono:
- `/docente/importa`: pagina per copiare tutto dal vecchio sito Emergent (vedi sotto);
- i file grandi (PDF fino a 20 MB) vengono caricati a pezzi, perché le funzioni Netlify accettano
  al massimo 6 MB per richiesta. Per chi usa il sito non cambia nulla.

> **Perché non solo GitHub Pages?** GitHub Pages pubblica solo pagine statiche: non può salvare
> materie, dashboard caricate, materiali o fare il login del docente. Per questo il codice sta su
> GitHub ma il sito gira su Netlify, che offre gratis anche la parte “server”.

## Pubblicare il sito (circa 15 minuti, una volta sola)

1. **GitHub** – crea un account su github.com, poi un nuovo repository (anche privato) e carica
   tutti i file di questa cartella (pulsante *Add file → Upload files*, trascinando il contenuto
   della cartella).
2. **Netlify** – crea un account gratuito su netlify.com (puoi entrare con GitHub), poi
   *Add new site → Import an existing project → GitHub* e scegli il repository.
   Le impostazioni di build vengono lette da `netlify.toml`: non toccare nulla e premi *Deploy*.
3. **Variabili d'ambiente** – in Netlify: *Site configuration → Environment variables → Add a variable*:

   | Nome | Valore | Obbligatoria |
   |---|---|---|
   | `ADMIN_EMAIL` | l'email per entrare come docente (es. `docente@scuola.ch`) | sì |
   | `ADMIN_PASSWORD` | una password lunga a tua scelta | sì |
   | `GEMINI_API_KEY` | chiave gratuita da https://aistudio.google.com/apikey | per l'AI |
   | `ANTHROPIC_API_KEY` | chiave Claude (a pagamento) da console.anthropic.com | alternativa a Gemini |
   | `JWT_SECRET` | una frase casuale lunga | facoltativa |

   Dopo aver aggiunto le variabili: *Deploys → Trigger deploy → Deploy site*.
4. Apri l'indirizzo del sito (es. `https://aula-digitale.netlify.app`). Al primo accesso vengono
   create le classi 1ª–4ª media, gli Strumenti, le 5 materie e le dashboard iniziali, come
   nell'originale. Per il docente: *Area docente* con l'email e la password scelte al punto 3.

Puoi cambiare il nome del sito in *Site configuration → Change site name*.

## Portare i contenuti dal vecchio sito Emergent

Se sul sito Emergent hai già aggiunto materie, dashboard o materiali, finché quel sito è ancora
online puoi copiarli:

1. entra come docente nel nuovo sito;
2. vai a `https://IL-TUO-SITO.netlify.app/docente/importa`;
3. inserisci l'indirizzo del vecchio sito e le credenziali docente del vecchio sito, *Controlla*,
   poi *Importa tutto*.

Vengono copiati classi, materie, dashboard (con gli stessi indirizzi interni), i dati salvati
dalle dashboard (libreria del Laboratorio, immagini, étapes) e i materiali PDF/immagini.
Il contenuto del nuovo sito viene sostituito.

## L'intelligenza artificiale

- **Gemini (consigliato, gratis)**: basta `GEMINI_API_KEY`. Modello predefinito
  `gemini-flash-latest`; puoi cambiarlo con la variabile `GEMINI_MODEL`. Il piano gratuito ha un
  numero limitato di richieste al minuto/giorno; se lo superi, il sito mostra un messaggio e basta
  riprovare più tardi. Attenzione: nel piano gratuito Google può usare i contenuti inviati per
  migliorare i propri modelli, quindi non caricare dati personali degli allievi.
- **Claude (a pagamento)**: `ANTHROPIC_API_KEY`, modello predefinito `claude-sonnet-4-6`
  (lo stesso usato su Emergent), modificabile con `ANTHROPIC_MODEL`.
- Se ci sono entrambe le chiavi si usa Gemini; per forzare Claude aggiungi `AI_PROVIDER=anthropic`.

Gli studenti non possono usare l'AI (come prima): la generazione è riservata al docente.

## Limiti del piano gratuito Netlify

Il piano gratuito ha un tetto mensile di “crediti” (traffico, esecuzioni delle funzioni). Per una
classe o una sede scolastica è ampiamente sufficiente. Se mai venisse superato, Netlify sospende
il sito fino al mese successivo, senza addebiti.

## Struttura dei file

```
frontend/                      app React (identica all'originale, salvo lib/api.js e la pagina Importa)
frontend/public/edudash-shim.js   collega le dashboard HTML ai dati del sito (window.claude)
netlify/functions/api.mjs      tutte le API /api/*
netlify/edge-functions/ai-stream.js   inoltro sicuro delle richieste AI
netlify/lib/                   codice comune, archivio, dashboard iniziali
seed_html/                     le dashboard iniziali in HTML
netlify.toml                   configurazione di Netlify
```

Per cambiare le dashboard iniziali: modifica i file in `seed_html/` ed esegui
`node scripts/build-seed.mjs` (valgono solo per un sito nuovo, non ancora inizializzato).

## Provare sul proprio computer (facoltativo)

Serve Node.js 22. Poi:

```bash
npm install
npm install -g netlify-cli
cd frontend && yarn install && cd ..
ADMIN_EMAIL=docente@scuola.ch ADMIN_PASSWORD=prova netlify dev
```
