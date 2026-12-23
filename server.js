// Tiny local server: serves the page and fetches your NYRR page (browsers can't do that directly due to CORS).
// Run:  node server.js   (Node 18+)   then open http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path');
const readJson = f => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch (e) { return {}; } };
// config.local.json (not committed to git) overrides config.json: keep your adminPin there
const cfg = { host: '127.0.0.1', adminPin: '', ...readJson('config.json'), ...readJson('config.local.json') };
const MANUAL = path.join(__dirname, 'manual.json');   // donations you add by hand (cash, Venmo, etc.)
const loadManual = () => { try { const m = JSON.parse(fs.readFileSync(MANUAL, 'utf8')); return { extra: +m.extra || 0, history: Array.isArray(m.history) ? m.history : [] }; } catch (e) { return { extra: 0, history: [] }; } };
const saveManual = m => fs.writeFileSync(MANUAL, JSON.stringify(m));
const money = n => Math.round(n * 100) / 100;
const TYPES = { '.html':'text/html', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.webp':'image/webp', '.css':'text/css', '.js':'text/javascript' };
let cache = { at: 0, data: null };

function parseRaised(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, m => m) // keep scripts: totals are often in embedded JSON
                   .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const patterns = [];
  if (cfg.customRegex) patterns.push(new RegExp(cfg.customRegex, 'i'));
  patterns.push(
    /"(?:amountRaised|totalRaised|amount_raised|raised|donationTotal)"\s*:\s*"?\$?([\d,]+(?:\.\d+)?)/i,
    /\$\s?([\d,]+(?:\.\d{1,2})?)\s*(?:<[^>]*>\s*)*(?:raised|donated)/i,
    /(?:raised|donated)\s*(?:<[^>]*>\s*)*[:\-]?\s*\$\s?([\d,]+(?:\.\d{1,2})?)/i
  );
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return parseFloat(m[1].replace(/,/g, ''));
  }
  return null;
}

async function getProgress() {
  const ttl = (cfg.refreshSeconds || 60) * 1000 / 2;
  if (cache.data && Date.now() - cache.at < ttl) return cache.data;
  let raised = null, source = 'nyrr', error = null;
  if (typeof cfg.manualRaised === 'number') { raised = cfg.manualRaised; source = 'manual'; }
  else {
    try {
      const res = await fetch(cfg.nyrrUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (fundraiser-display)' } });
      raised = parseRaised(await res.text());
      if (raised === null) error = 'Could not find a total on the page. See README (customRegex or manualRaised).';
    } catch (e) { error = 'Fetch failed: ' + e.message; }
  }
  const data = { raised, startingTotal: cfg.startingTotal || 0, goal: cfg.goal, source, error, updated: new Date().toISOString() };
  if (raised !== null) cache = { at: Date.now(), data };
  return data;
}

http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/progress') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ ...(await getProgress()), ...loadManual(), needsPin: !!cfg.adminPin, refreshSeconds: cfg.refreshSeconds }));
  }
  if (url === '/api/manual' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 5000) req.destroy(); });
    req.on('end', () => {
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
    return;
  }
  const file = path.join(__dirname, url === '/' ? 'index.html' : decodeURIComponent(url));
  if (!file.startsWith(__dirname)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(cfg.port, cfg.host, () => console.log(`Display running at http://localhost:${cfg.port}`));
