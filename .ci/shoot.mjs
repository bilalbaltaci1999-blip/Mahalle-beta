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
    const gift = page.getByRole('button', { name: /ÖDÜLÜ AL/i });
    if (await gift.count()) { await gift.first().click({ force: true }); await page.waitForTimeout(1500); const go = page.getByRole("button", { name: "Devam Et" }); if (await go.count()) await go.first().click({ force: true }); await page.waitForTimeout(800); await page.evaluate(() => window.__screen('playing')); await page.waitForTimeout(1500); }
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 70, timeout: 90000 });
  } catch (e) { log.push(name + ': ' + e.message); }
};
try {
  await page.goto('http://localhost:3000', { timeout: 60000 });
  await page.waitForFunction(() => window.__engine, null, { timeout: 120000 });
  await page.evaluate(() => window.__splash(false));
  await shot('00-popup', 5000);
  await shot('01-menu', 3000);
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
  // Karakter yakın çekimleri: kamerayı oyuncunun çevresine sabitle
  await page.evaluate(() => {
    const e = window.__engine;
    e.teleportToHouse({ x: 0, z: 30, rotY: 0 });
    const orig = e.renderFrame.bind(e);
    e.renderFrame = () => {
      if (window.__angle !== undefined) {
        const p = e.playerState, a = p.rotY + window.__angle;
        e.camera.position.set(p.x + Math.sin(a) * 3, p.y + 1.45, p.z + Math.cos(a) * 3);
        e.camera.lookAt(p.x, p.y + 0.95, p.z);
      }
      orig();
    };
  });
  const view = async (name, angle, wait = 3000) => {
    await page.evaluate((a) => (window.__angle = a), angle);
    await shot(name, wait);
  };
  await view('05-on', 0);
  await view('05-yan', Math.PI / 2);
  await view('05-arka', Math.PI);
  await page.keyboard.down('KeyW');
  await view('06-yurume', Math.PI / 2, 1500);
  await view('06-yurume-on', 0.3, 700);
  await page.keyboard.down('ShiftLeft');
  await view('06-kosma', Math.PI / 2, 1200);
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Space');
  await view('06-ziplama', 0.5, 250);
  await page.evaluate(() => (window.__engine.heistScene.mask.visible = true));
  await view('07-maske', 0.3);
  await page.evaluate(() => {
    const e = window.__engine;
    e.heistScene.mask.visible = false;
    e.bikeState.x = e.playerState.x + 1; e.bikeState.z = e.playerState.z;
  });
  await page.keyboard.press('KeyF');
  await view('08-motor-yan', Math.PI / 2, 5000);
  await view('08-motor-on', 0.5);
  log.push('glb: ' + (await page.evaluate(() => !!window.__engine.scene.getObjectByName('player_model'))));
  await page.evaluate(() => (window.__angle = undefined));
} catch (e) { log.push('fatal: ' + e.message); }
fs.writeFileSync(`${out}/log.txt`, log.join('\n'));
await browser.close();
