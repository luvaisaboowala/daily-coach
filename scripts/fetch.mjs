// Fetches free news feeds, market prices and Wikipedia's daily features,
// and writes them to data/today.json. Runs on a schedule via GitHub Actions.
// No API keys, no paid services, no dependencies (Node 20+).
import fs from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const cfg = JSON.parse(await fs.readFile(new URL('config.json', root), 'utf8'));
const outFile = new URL('data/today.json', root);
const UA = 'Mozilla/5.0 (compatible; DailyCoach/1.0; personal news reader)';

const gn = (path) =>
  `https://news.google.com/rss${path}${path.includes('?') ? '&' : '?'}hl=en-IN&gl=IN&ceid=IN:en`;

const SECTIONS = [
  { id: 'top', title: 'Top stories', url: gn('') },
  { id: 'india', title: 'India', url: gn('/headlines/section/topic/NATION') },
  { id: 'world', title: 'World', url: gn('/headlines/section/topic/WORLD') },
  { id: 'business', title: 'Business', url: gn('/headlines/section/topic/BUSINESS') },
  { id: 'tech', title: 'Technology', url: gn('/headlines/section/topic/TECHNOLOGY') },
  { id: 'science', title: 'Science', url: gn('/headlines/section/topic/SCIENCE') },
  ...(cfg.focusTopics || []).map((t, i) => ({
    id: `focus${i}`, title: t.title, focus: true,
    url: gn(`/search?q=${encodeURIComponent(t.query + ' when:3d')}`),
  })),
];

async function get(url, type = 'text') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return type === 'json' ? await r.json() : await r.text();
  } finally { clearTimeout(timer); }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
    return ENT[e.toLowerCase()] ?? m;
  });
}
function clean(s = '') {
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = decode(s).replace(/<[^>]+>/g, ' ');
  return decode(s).replace(/\s+/g, ' ').trim();
}

function parseRss(xml, fallbackSource) {
  const items = [];
  for (const block of xml.match(/<item\b[\s\S]*?<\/item>/g) || []) {
    const tag = (t) => { const m = block.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`)); return m ? m[1] : ''; };
    let title = clean(tag('title'));
    const source = clean(tag('source')) || fallbackSource || '';
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const link = clean(tag('link')) || clean(tag('guid'));
    const date = clean(tag('pubDate'));
    const isGoogle = /news\.google\.com/.test(link);
    let summary = isGoogle ? '' : clean(tag('description'));
    if (summary.length > 220) summary = summary.slice(0, 217).replace(/\s+\S*$/, '') + '…';
    if (title && link) items.push({ title, link, source, date: date ? new Date(date).toISOString() : null, summary });
  }
  return items;
}

const EXCLUDE = (cfg.excludeKeywords || []).map((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
const allowed = (it) => !EXCLUDE.some((re) => re.test(it.title));
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').slice(0, 8).join(' ');

async function quote({ symbol, label }) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`, 'json');
  const res = j.chart.result[0];
  const closes = (res.indicators.quote[0].close || []).filter((x) => x != null);
  const price = res.meta.regularMarketPrice ?? closes.at(-1);
  const prev = closes.length > 1 ? closes.at(-2) : res.meta.chartPreviousClose;
  return { symbol, label, price, change: price - prev, pct: ((price - prev) / prev) * 100 };
}

function istDate() {
  const d = new Date(Date.now() + 5.5 * 3600e3);
  return { y: d.getUTCFullYear(), m: String(d.getUTCMonth() + 1).padStart(2, '0'), d: String(d.getUTCDate()).padStart(2, '0') };
}

async function wiki() {
  const { y, m, d } = istDate();
  const urls = [
    `https://en.wikipedia.org/api/rest_v1/feed/featured/${y}/${m}/${d}`,
    `https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${y}/${m}/${d}`,
  ];
  let j;
  for (const u of urls) { try { j = await get(u, 'json'); break; } catch (e) { console.warn('wiki', u, e.message); } }
  if (!j) throw new Error('wikipedia unavailable');
  const page = (p) => p && ({ title: p.normalizedtitle || p.titles?.normalized || p.title, extract: p.extract, url: p.content_urls?.mobile?.page || p.content_urls?.desktop?.page, image: p.thumbnail?.source || null });
  return {
    date: `${y}-${m}-${d}`,
    featured: page(j.tfa),
    onThisDay: (j.onthisday || []).slice(0, 6).map((e) => ({ year: e.year, text: e.text, url: page(e.pages?.[0])?.url })),
    inTheNews: (j.news || []).slice(0, 5).map((n) => ({ text: clean(n.story), url: page(n.links?.[0])?.url })),
    mostRead: (j.mostread?.articles || []).slice(0, 5).map((a) => ({ title: page(a).title, extract: a.extract, url: page(a).url })),
  };
}

// ---- run ----
let previous = {};
try { previous = JSON.parse(await fs.readFile(outFile, 'utf8')); } catch {}

const seen = new Set();
const sections = [];
for (const s of SECTIONS) {
  try {
    const items = parseRss(await get(s.url), s.source)
      .filter(allowed).filter((it) => {
      const k = norm(it.title); if (seen.has(k)) return false; seen.add(k); return true;
    }).slice(0, 10);
    sections.push({ id: s.id, title: s.title, focus: !!s.focus, items });
    console.log(`✓ ${s.title}: ${items.length}`);
  } catch (e) {
    const old = previous.sections?.find((x) => x.id === s.id);
    sections.push(old || { id: s.id, title: s.title, focus: !!s.focus, items: [] });
    console.warn(`✗ ${s.title}: ${e.message} (kept previous)`);
  }
}

const markets = [];
for (const m of cfg.markets || []) {
  try { markets.push(await quote(m)); console.log(`✓ ${m.label}`); }
  catch (e) {
    const old = previous.markets?.find((x) => x.symbol === m.symbol);
    if (old) markets.push({ ...old, stale: true });
    console.warn(`✗ ${m.label}: ${e.message}`);
  }
}

let wikiData = previous.wiki || null;
try { wikiData = await wiki(); console.log('✓ Wikipedia'); } catch (e) { console.warn('✗ Wikipedia:', e.message); }

await fs.mkdir(new URL('data/', root), { recursive: true });
await fs.writeFile(outFile, JSON.stringify({ updated: new Date().toISOString(), markets, sections, wiki: wikiData }, null, 1));
console.log('Wrote data/today.json');
