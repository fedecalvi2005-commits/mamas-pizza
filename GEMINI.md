# Mama's Pizza Project Rules

## Critical Source vs. Bundle Warning (`js/sito.js`)
- `index.html` loads ONLY the compiled classic IIFE bundle `js/sito.js` (which includes Three.js).
- **`js/sito.js` is NEWER ("revisione 2") than the unbundled source files (`js/film.js`, `js/app.js`, `js/data.js`).**
  - `sito.js` runs per-step forward/reverse clips (`media/steps/s1..s8.mp4` + `s1r..s8r.mp4`) and stills (`media/stations/*.jpg`) inside `.film-stage`, plus the Photo/3D `.view-toggle`, WebP menu/format/kebab photos (`media/menu/`), `#split-btn` 3D split clips (`media/menu/3d/`), updated `teglia` copy, and `"Dove trovarci"` page metadata.
  - `js/film.js` (older `margherita-720.mp4` scroll scrubber) and `js/app.js` lack those Revision 2 features.
- **Before ANY JavaScript edit:**
  1. Back up `D:\progetti\mamas-pizza-sito` first (it has no `.git` folder and is not yet pushed to GitHub).
  2. Reconstruct/port the Revision 2 changes from `js/sito.js` back into `js/film.js`, `js/app.js`, and `js/data.js` in a separate test copy, set up a reproducible single-IIFE build (e.g., esbuild + Three.js 0.170), verify exact parity with the current `js/sito.js`, and document the build command in `README.md`. Never compile the older `js/*.js` directly over `js/sito.js`.

## Local Preview & Publishing
- Local server: `python -m http.server 5180 --bind 127.0.0.1 --directory D:\progetti\mamas-pizza-sito`
- GitHub repo: `https://github.com/fedecalvi2005-commits/mamas-pizza` (requires `gh` account `fedecalvi2005-commits`).
- Because this folder has no `.git` history and is ~246 MB, publish (only with user OK) by cloning the repo into a separate folder, comparing files/sizes against GitHub limits, keeping `.git`, `.gitignore`, and `.nojekyll`, using the GitHub `noreply` identity, and showing the diff before pushing.

## Pre-Launch Hold
- Keep `<meta name="robots" content="noindex, nofollow">` and `DELIVERY.confirmed = false` until the pizzeria owner confirms delivery zones/fees, street addresses (Iseo, Provaglio, Cazzago), opening hours, allergens, `*` frozen-product notice, VAT number, oven temp/time, and current menu prices.
