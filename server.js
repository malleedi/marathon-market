// Local server: serves the display and stores manual donation totals in manual.json.
// Run:  node server.js   (Node 18+)   then open http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path');
const readJson = f => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch (e) { return {}; } };
// config.local.json (not committed to git) overrides config.json: keep your adminPin there
const cfg = { host: '127.0.0.1', adminPin: '', goal: 500, refreshSeconds: 60, port: 3000, ...readJson('config.json'), ...readJson('config.local.json') };
const MANUAL = path.join(__dirname, 'manual.json');
const loadManual = () => { try { const m = JSON.parse(fs.readFileSync(MANUAL, 'utf8')); return { extra: +m.extra || 0, history: Array.isArray(m.history) ? m.history : [] }; } catch (e) { return { extra: 0, history: [] }; } };
const saveManual = m => fs.writeFileSync(MANUAL, JSON.stringify(m));
const money = n => Math.round(n * 100) / 100;
let manualLock = Promise.resolve();
const withManual = fn => { manualLock = manualLock.then(fn, fn); return manualLock; };
const TYPES = { '.html':'text/html', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.webp':'image/webp', '.css':'text/css', '.js':'text/javascript' };

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/progress') {
    const m = loadManual();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      goal: cfg.goal,
      extra: m.extra,
      history: m.history,
      needsPin: !!cfg.adminPin,
      refreshSeconds: cfg.refreshSeconds,
      updated: new Date().toISOString()
    }));
  }
  if (url === '/api/manual' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 5000) req.destroy(); });
    req.on('end', () => {
      withManual(() => {
        const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
        if (cfg.adminPin && req.headers['x-pin'] !== String(cfg.adminPin)) return send(403, { error: 'Wrong PIN' });
        let b; try { b = JSON.parse(body); } catch (e) { return send(400, { error: 'Bad request' }); }
        const m = loadManual(), n = parseFloat(b.amount);
        if (b.action === 'add' && isFinite(n) && n > 0) { m.extra = money(m.extra + n); m.history.push(n); m.history = m.history.slice(-50); }
        else if (b.action === 'undo' && m.history.length) { m.extra = Math.max(0, money(m.extra - m.history.pop())); }
        else if (b.action === 'set' && isFinite(n) && n >= 0) { m.extra = money(n); m.history = []; }
        else return send(400, { error: 'Nothing to do' });
        saveManual(m); send(200, m);
      });
    });
    return;
  }
  const file = path.join(__dirname, url === '/' ? 'index.html' : decodeURIComponent(url));
  if (!file.startsWith(__dirname)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(cfg.port, cfg.host, () => console.log(`Display running at http://${cfg.host === '0.0.0.0' ? 'localhost' : cfg.host}:${cfg.port}`));