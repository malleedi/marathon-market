# Marathon Market Display

See it live (manual totals need the Node server): https://malleedi.github.io/marathon-market/

## Run it
1. Install Node 18+.
2. Put `assets/santa.png` and `assets/qr.png` in place.
3. Edit `config.json` (`goal`, optional `adminPin` in `config.local.json`).
4. `node server.js` → open http://localhost:3000 (F11 for fullscreen).

Donations are tracked in `manual.json` via the **+** button (or **D** for +$26). Restart the server after config changes.