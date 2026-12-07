// Real UI for the film: the Tiktik HTML report rendered from a real capture, and the public repo and codelab pages.
// Read-only. Edge headless through playwright-core, viewport 1600x1000 at DPR 2 so camera zooms stay sharp.
// Writes public/shots/<name>.png and src/data/shots.json (page size and element boxes in CSS px).
//   node tools/capture.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
// capture/film-sem-lock.html is a copy of the repo's video/runs/film-sem-lock.html (tiktik check output).
const SHOTS = [
  {
    name: 'report-sem-lock',
    url: pathToFileURL('capture/film-sem-lock.html').href,
    full: true,
    boxes: {
      sheet: '.sheet', finding: '.finding', title: '.f-title', explain: '.finding .explain', fix: '.finding .fix',
      chain: '.finding .chain', victim: '.chain .node.victim', holder: '.chain .node:nth-of-type(3)',
      interferer: '.chain .node:last-child', tl: '.finding .tl', contracts: 'section table',
    },
  },
  { name: 'github-repo', url: 'https://github.com/yuan05-afk/tiktik', full: false, boxes: { readme: 'article.markdown-body' } },
  {
    name: 'codelab',
    url: 'https://github.com/yuan05-afk/tiktik/blob/main/codelab/catch-priority-inversion-qnx8/catch-priority-inversion-qnx8.md',
    full: false,
    boxes: { body: 'article.markdown-body' },
  },
];

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'light' });
fs.mkdirSync('public/shots', { recursive: true });
const manifest = {};
for (const s of SHOTS) {
  const page = await ctx.newPage();
  await page.goto(s.url, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '*{caret-color:transparent!important} ::-webkit-scrollbar{display:none}' });
  await page.waitForTimeout(800);
  const boxes = {};
  for (const [k, sel] of Object.entries(s.boxes)) {
    const el = await page.$(sel);
    if (!el) { boxes[k] = null; continue; }
    const b = await el.boundingBox();
    const sy = await page.evaluate(() => window.scrollY);
    boxes[k] = b && { x: Math.round(b.x), y: Math.round(b.y + sy), w: Math.round(b.width), h: Math.round(b.height) };
  }
  const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
  await page.screenshot({ path: `public/shots/${s.name}.png`, fullPage: s.full });
  manifest[s.name] = { url: s.url.startsWith('http') ? s.url : 'video/runs/film-sem-lock.html', size: s.full ? size : { w: 1600, h: 1000 }, boxes };
  console.log(s.name, JSON.stringify(manifest[s.name].size), Object.entries(boxes).map(([k, v]) => `${k}:${v ? 'ok' : 'MISSING'}`).join(' '));
  await page.close();
}
fs.writeFileSync('src/data/shots.json', JSON.stringify(manifest, null, 1));
await browser.close();
