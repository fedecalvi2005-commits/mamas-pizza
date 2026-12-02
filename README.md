# Mama's Pizza – sito web

Sito statico (HTML + CSS + JavaScript, nessuna compilazione). Pizze 3D generate in codice con Three.js 0.170 (da CDN).

## Avviarlo in locale
Il modo più semplice: doppio clic su **avvia-sito.bat** (apre http://localhost:5180 con i tipi di file giusti).
Il comando qui sotto funziona, ma su Windows può mandare i .js come testo e la pizza 3D vera non parte.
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

## Pizze e kebab "3D a strati" (dicembre 2026)
- Foto degli strati generate con Google Flow, scontornate in `media/strati/*.webp` (`tools/scontorna.py`, usa rembg).
- Modelli 3D con spessore costruiti in Blender 4.2 in `media/strati3d/*.glb` (`tools/modella-blender.py`: impasto e piatto al tornio, ingredienti in rilievo dalla foto). Rigenerarli: `python tools/modella-blender.py media/strati media/strati3d` con il modulo `bpy` di Blender 4.2.
- Vista nel sito: `js/strati-3d.js` + `css/strati-3d.css` (Three.js 0.170 locale in `js/vendor/three`, caricato con l'importmap in `index.html`). Non modifica `js/sito.js`: legge la pizza scelta dal DOM.
- Logo: `media/logo-mamas.png` (nav, schermata iniziale, apertura, footer). Per una versione più nitida sostituisci il file con uno più grande, stesso nome.
- Sugo a spirale: il pomodoro nella vista "3D a strati" e' una rete di filamenti lucidi a spirale con le gocce attorno (come il video di riferimento Gemini a 0:08). Costruito in Blender 5.3 con le metaball (`tools/sugo-spirale-blender.py`) ed esportato in `media/strati-js/pomodoro-spirale.js`; nel sito, a pizza composta il pomodoro resta il disco della foto di prima; con "Scomponi" il disco si ritira lungo la spirale (maschera `spiralMask`) mentre la spirale esce dal liquido, poi gira e stacca le gocce (`makeSpiral` in `js/strati-3d.js`). Con "Ricomponi" fa il percorso inverso. Rigenerare: `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P tools/sugo-spirale-blender.py -- D:/progetti/mamas-pizza-sito` (aggiungi `--preview <png>` per un render di controllo).
