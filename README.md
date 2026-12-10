# Organizer MO

Organizer personale per sei ambiti: Famiglia, Scuola, Nazionale U16, Scout ASF, CAS Formatore digitale, DFA.
Un solo file HTML + `app.js`, niente librerie. Funziona anche senza rete (PWA).

## Dove stanno i dati

Il codice in questo repository **non contiene nessun dato**. Tutto (allievi, voti, note…) sta nel
Firebase Realtime Database, sotto `u/<uid>/…`, e le regole permettono di leggerlo e scriverlo solo
all'utente che ha fatto il login. Sul dispositivo resta una copia per l'uso offline: «Esci» la cancella.

## Configurazione (una volta sola)

1. **Firebase** → <https://console.firebase.google.com> → *Aggiungi progetto* (es. `organizer-mo`, Analytics non serve).
2. **Authentication** → *Inizia* → *Email/password* → attiva.
   - Scheda *Users* → *Aggiungi utente*: la tua email e una password forte.
   - Scheda *Settings* → *User actions* → togli la spunta a **Enable create (sign-up)**, così nessun altro può creare un account.
3. **Realtime Database** → *Crea database* → posizione **europe-west1 (Belgio)** → *Avvia in modalità bloccata*.
   - Scheda *Regole*: incolla il contenuto di `database.rules.json` e *Pubblica*.
4. **Impostazioni progetto** (ingranaggio) → *Le tue app* → icona web `</>` → registra l'app (senza Hosting) → copia il blocco `firebaseConfig`.
5. La configurazione del progetto `organizer-mo` è già dentro `app.js`: apri l'app ed entra con email e password.
   Al primo login l'app crea da sola classi, verifiche, attività ricorrenti e scadenze già note.

## Pubblicazione

GitHub Pages: *Settings → Pages → Deploy from a branch → main / (root)*.
Dopo un aggiornamento di `app.js` o `index.html`, cambia il numero in `sw.js` (`organizer-mo-v1` → `v2`).
