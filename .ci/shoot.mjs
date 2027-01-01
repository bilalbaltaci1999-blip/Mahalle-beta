import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.env.OUT;
fs.mkdirSync(out, { recursive: true });
const log = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && log.push('console: ' + m.text()));
const popups = async () => {
  for (const name of [/Oyuna Geç|Kaldığım Yerden/, /ÖDÜLÜ AL/i, /Devam Et/i]) {
    const b = page.getByRole('button', { name });
    if (await b.count()) { await b.first().click({ force: true, timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1500); }
  }
};
const shot = async (name, wait = 3000) => {
  await page.waitForTimeout(wait);
  await popups();
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 70, timeout: 90000 }).catch((e) => log.push(name + ': ' + e.message));
};
const ev = (fn, arg) => page.evaluate(fn, arg);
const tp = (x, z, rotY = Math.PI) => ev(([x, z, rotY]) => { const e = window.__engine; e.teleportToHouse({ x, z, rotY }); if (e.playerState.onBike) e.dismountBike(); Object.assign(e.playerState, { x, z, rotY, speed: 0 }); e.timeOfDay = 23.5 / 24; }, [x, z, rotY]).then(() => page.waitForTimeout(1500));
const state = async (label) => log.push(label + ' ' + (await ev(() => {
  const e = window.__engine, h = e.heistScene, p = e.playerState, hud = h.getHud();
  const pr = h.findPrompt(p.x, p.z, false, e.timeOfDay, 0, 0);
  return JSON.stringify({ pos: [+p.x.toFixed(1), +p.z.toFixed(1)], prompt: pr && pr.id, stage: hud?.stage, loaded: hud?.loaded, value: hud?.lootValue, carry: hud?.carrying, susp: hud?.suspicion, money: e.saveData.money });
})));
const act = async (label) => {
  await state(label);
  await ev(() => { const e = window.__engine, h = e.heistScene, p = e.playerState; const pr = h.findPrompt(p.x, p.z, false, e.timeOfDay, 0, 0); if (pr) e.handleInteraction(pr); });
  await page.waitForTimeout(700);
};
const talk = async () => { for (let i = 0; i < 4; i++) { await ev(() => window.__engine.advanceHeistDialog(true)); await page.waitForTimeout(200); } };
try {
  await page.goto('http://localhost:3000', { timeout: 60000 });
  await page.waitForFunction(() => window.__engine, null, { timeout: 120000 });
  await ev(() => window.__splash(false));
  await page.waitForTimeout(5000);
  await popups();
  await ev(() => window.__screen('playing'));
  await page.waitForTimeout(6000);
  await popups();
  const info = await ev(() => { const h = window.__engine.heistScene; return { garage: h.garage, yasar: h.yasar, villa: h.villa && { x: h.villa.x, z: h.villa.z }, van: h.van && { x: h.van.position.x, z: h.van.position.z, r: h.van.rotation.y } }; });
  log.push(JSON.stringify(info));
  const { yasar, villa, van } = info;
  const rear = { x: van.x - Math.sin(van.r) * 2.9, z: van.z - Math.cos(van.r) * 2.9 };

  await tp(yasar.x, yasar.z + 2);
  await shot('01-garaj', 6000);
  await act('yasar');
  await shot('02-diyalog', 1500);
  await talk();
  await tp(rear.x, rear.z - 0.8, 0);
  for (let i = 0; i < 4; i++) await act('prep' + i);
  await talk();
  await shot('03-hazirlik', 4000);

  await tp(villa.x, villa.z + 13);
  await shot('04-villa-dis', 7000);
  await tp(villa.x, villa.z + 6.2);
  await act('kapi');
  await shot('05-maymuncuk', 1500);
  await ev(() => { for (let i = 0; i < 4; i++) window.__engine.resolveHeistPick(true); });
  await state('acildi');
  await shot('06-kapi-acik', 5000);

  // üstten görünüm
  await ev(() => {
    const e = window.__engine, v = e.heistScene.villa, orig = e.renderFrame.bind(e);
    e.renderFrame = () => {
      if (window.__top) { e.camera.position.set(v.x, 30, v.z + 13); e.camera.lookAt(v.x, 0, v.z - 2); }
      orig();
    };
    window.__top = true;
  });
  await shot('07-ustten', 4000);
  await ev(() => (window.__top = false));

  await tp(villa.x - 1.4, villa.z + 3.8);
  await act('alarm');
  await tp(villa.x, villa.z + 1.8);
  await shot('08-iceride', 5000);

  // her eşyayı gerçek etkileşimle al ve bagaja yükle
  const items = await ev(() => window.__engine.heistScene.loot.map((l) => ({ id: l.id, x: l.mesh.position.x, z: l.mesh.position.z })));
  log.push('items ' + JSON.stringify(items));
  for (let i = 0; i < 2; i++) {
    const it = items[i];
    await tp(it.x, it.z + 1.0);
    await act('al-' + it.id);
    if (i === 0) await shot('09-tasima', 4000);
    await tp(rear.x, rear.z - 0.8, 0);
    await act('yukle-' + it.id);
  }
  await shot('10-bagaj', 2000);
  await tp(yasar.x, yasar.z + 1.6);
  await act('teslim');
  await page.waitForTimeout(1000);
  await state('sonra');
  await shot('11-teslim', 1500);
} catch (e) { log.push('fatal: ' + e.message); }
fs.writeFileSync(`${out}/log.txt`, log.join('\n'));
await browser.close();
