# Mama's Pizza – sito web

Sito statico (HTML + CSS + JavaScript, nessuna compilazione). Pizze 3D generate in codice con Three.js 0.170 (da CDN).

## Avviarlo in locale
```powershell
python -m http.server 5180 --directory D:\mamas-pizza
```
Poi apri http://localhost:5180 (serve un server: i moduli JS non funzionano aprendo il file con doppio clic).

## Dove si cambia cosa
| Cosa | File |
|---|---|
| Menù, prezzi, ingredienti, sedi, telefoni, orari, zone e tariffe di consegna | `js/data.js` |
| Aspetto 3D di ogni ingrediente | `js/pizza3d.js` (oggetto `ING`) |
| Testi della pagina | `index.html` |
| Colori e stile | `css/style.css` (variabili in `:root`) |
| Pagine e cambio pagina (sipario rosso) | sezioni con `data-page` in `index.html`, router in `js/app.js` (`PAGES`), stile `.curtain` in `css/style.css` |

## Da confermare con il titolare prima di pubblicare
- **Tariffe e zone di consegna**: sono di ESEMPIO (`DELIVERY` in `js/data.js`). Quando sono reali, metti `confirmed: true`.
- **Indirizzi**: Iseo "Via Roma 11" viene da una sola fonte web; Provaglio manca il civico; Cazzago manca del tutto.
- **Orari**: c'è solo Provaglio (da un sito terzo). Iseo e Cazzago mostrano "chiama per conferma".
- **Asterisco \***: sul menù originale segna alcuni prodotti (probabilmente surgelati): sostituisci la nota in fondo al menù con la dicitura esatta.
- **Allergeni**: obbligatori per legge, da aggiungere.
- **P. IVA** nel footer.
- **Logo**: il sito usa una scritta "MAMA'S pizza" in CSS; se vuoi la "mamma" pin-up del logo originale, mettila in `assets/` e sostituisci `.wordmark`.
- **Menù pranzo, frittura, bibite, senza glutine**: esistono (storie Instagram) ma i dettagli non sono pubblici.

## Note
- Prenotazioni: solo telefono (pulsanti `tel:` per ogni sede).
- "Il tuo conto" è una stima salvata nel browser del cliente: non invia ordini.
- Pagine: Home (`#top`), Menù (`#menu`, `#formati`, `#kebab`, `#pizza-<nome>`), Consegna (`#consegna`), Prenota & sedi (`#sedi`). Ogni cambio pagina passa dal sipario rosso, come su ibracieri.com; i link interni alla stessa pagina scorrono soltanto. Funzionano Indietro/Avanti del browser.
