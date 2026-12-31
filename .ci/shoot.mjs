import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.env.OUT;
fs.mkdirSync(out, { recursive: true });
const log = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && log.push('console: ' + m.text()));
const shot = async (name, wait = 2500) => {
  try {
    await page.waitForTimeout(wait);
    const btn = page.getByRole('button', { name: /Oyuna Geç|Kaldığım Yerden/ });
    if (await btn.count()) { await btn.first().click({ force: true }); await page.waitForTimeout(3000); }
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 70, timeout: 90000 });
  } catch (e) { log.push(name + ': ' + e.message); }
};
try {
  await page.goto('http://localhost:3000', { timeout: 60000 });
  await page.waitForFunction(() => window.__engine, null, { timeout: 120000 });
  await page.evaluate(() => window.__splash(false));
  await shot('01-menu', 5000);
  for (const s of ['garage', 'modify', 'settings']) {
    await page.evaluate((s) => window.__screen(s), s);
    await shot(`02-${s}`, 5000);
  }
  await page.evaluate(() => window.__screen('playing'));
  await shot('03-start', 8000);
  const places = await page.evaluate(() => {
    const h = window.__engine.heistScene;
    const list = [['garaj', h.garage?.x, h.garage ? h.garage.z + 13 : 0, Math.PI]];
    for (const [id, v] of h.houses) list.push([id, v.x, v.z + 12, Math.PI]);
    list.push(['meydan', 0, 30, Math.PI], ['sanayi', -112, 30, Math.PI], ['koy', 318, -20, Math.PI], ['villalar', 270, -312, Math.PI / 2]);
    return list;
  });
  log.push('places: ' + JSON.stringify(places));
  for (const [name, x, z, rotY] of places) {
    if (x === undefined) continue;
    await page.evaluate(([x, z, rotY]) => window.__engine.teleportToHouse({ x, z, rotY }), [x, z, rotY]);
    await shot(`04-${name}`, 6000);
    log.push(name + ' draw calls: ' + (await page.evaluate(() => window.__engine.renderer.info.render.calls)));
  }
} catch (e) { log.push('fatal: ' + e.message); }
fs.writeFileSync(`${out}/log.txt`, log.join('\n'));
await browser.close();
