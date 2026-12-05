# Marathon Market Display

## Run it
1. Install Node 18+.
2. Put your two images in `assets/`: `santa.png` (Santa with your face) and `qr.png` (your QR code).
3. Open `config.json` and paste your NYRR fundraising page URL into `nyrrUrl`.
4. In this folder: `node server.js`, then open http://localhost:3000 and press F11 for fullscreen.

## Config
- `goal`: event goal (500).
- `startingTotal`: what your page showed before the market started. The bar shows (current total - startingTotal), so it tracks only market donations. Leave 0 to track your whole page.
- `manualRaised`: set a number (e.g. 120) to override the fetch and type totals yourself. Set back to `null` for auto.
- `customRegex`: if auto-detection can't find your total, view the page source, find the number, and give a regex with the amount in the first capture group, e.g. `"raised":\\s*([\\d.]+)`.

Tip: add `?demo=250` to the URL to preview the bar at $250 without touching anything.
