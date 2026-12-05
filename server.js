// Tiny local server: serves the page and fetches your NYRR page (browsers can't do that directly due to CORS).
// Run:  node server.js   (Node 18+)   then open http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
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
    return res.end(JSON.stringify({ ...(await getProgress()), refreshSeconds: cfg.refreshSeconds }));
  }
  const file = path.join(__dirname, url === '/' ? 'index.html' : decodeURIComponent(url));
  if (!file.startsWith(__dirname)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(cfg.port, () => console.log(`Display running at http://localhost:${cfg.port}`));
