// Screenshots of the main screens: node tools/shot.mjs <url> <out dir> [pdf ...]
import { chromium, webkit } from 'playwright'; import fs from 'node:fs';
const [, , url, out, engine = 'chromium', ...pdfs] = process.argv; fs.mkdirSync(out, { recursive: true });
const b = await { chromium, webkit }[engine].launch(); const log = [];
const open = async (w, h) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); p.on('console', m => m.type() === 'error' && log.push(m.text())); p.on('pageerror', e => log.push(String(e))); await p.goto(url); return p; };
await Promise.all([['wide', 1440, 900], ['phone', 390, 844]].map(async ([n, w, h]) => {
  const p = await open(w, h); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}-1-start.png` });
  await p.locator('#study').scrollIntoViewIfNeeded(); await p.locator('#study').screenshot({ path: `${out}/${n}-2-study.png` });
  await p.getByRole('button', { name: /Open an example/ }).click(); await p.getByRole('tab', { name: 'Failed tests' }).waitFor({ timeout: 30000 }); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${n}-3-example.png` });
  await p.locator('.group-words').nth(3).click(); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}-4-finding.png` });
  if (n === 'phone') await p.getByRole('button', { name: 'Close', exact: true }).click();
  await p.getByRole('tab', { name: /Headstart/ }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/${n}-5-headstart.png` });
  for (const f of pdfs) { await p.setInputFiles('input[type=file]', f); await p.waitForFunction(x => document.querySelector('.file h1')?.textContent === x, f.split('/').pop(), { timeout: 30000 }); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${n}-${f.split('/').pop().replace('.pdf', '')}.png` }); }
  console.log(n, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
}));
await b.close(); console.log('errors', log);
