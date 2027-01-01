import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.env.OUT;
fs.mkdirSync(out, { recursive: true });
const log = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
const popups = async () => {
  for (const name of [/Oyuna Geç|Kaldığım Yerden/, /ÖDÜLÜ AL/i, /Devam Et/i]) {
    const b = page.getByRole('button', { name });
    if (await b.count()) { await b.first().click({ force: true, timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1500); }
  }
};
const shot = async (name, wait = 3000) => {
  await page.waitForTimeout(wait);
  await popups();
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80, timeout: 90000 }).catch((e) => log.push(name + ': ' + e.message));
};
const ev = (fn, arg) => page.evaluate(fn, arg);
try {
  await page.goto('http://localhost:3000', { timeout: 60000 });
  await page.waitForFunction(() => window.__engine, null, { timeout: 120000 });
  await ev(() => window.__splash(false));
  await page.waitForTimeout(5000);
  await popups();
  for (const s of ['garage', 'modify', 'clothing', 'wardrobe', 'menu']) { await ev((s) => window.__screen(s), s); await shot(`00-${s}`, 5000); }
  await ev(() => window.__screen('playing'));
  await page.waitForTimeout(6000);
  await popups();
  await ev(() => {
    const e = window.__engine;
    e.teleportToHouse({ x: 0, z: 30, rotY: 0 });
    const orig = e.renderFrame.bind(e);
    e.renderFrame = () => {
      if (window.__angle !== undefined) {
        const p = e.playerState, a = p.rotY + window.__angle, d = window.__dist || 3;
        e.camera.position.set(p.x + Math.sin(a) * d, p.y + 1.4, p.z + Math.cos(a) * d);
        e.camera.lookAt(p.x, p.y + 0.9, p.z);
      }
      orig();
    };
  });
  const view = async (name, angle, wait = 3000) => { await ev((a) => (window.__angle = a), angle); await shot(name, wait); };
  await view('1-motor-yan', Math.PI / 2, 6000);
  await view('2-motor-on', 0.6);
  await view('3-motor-arka', Math.PI + 0.5);
  await ev(() => window.__engine.dismountBike());
  await view('4-yaya-on', 0, 5000);
  await view('5-yaya-yan', Math.PI / 2);
  await view('6-yaya-arka', Math.PI);
  await ev(() => { window.__angle = undefined; });
  await shot('7-normal', 3000);
  log.push('draw ' + (await ev(() => { const r = window.__engine.renderer.info.render; return r.calls + ' tri ' + r.triangles; })));
  log.push('breakdown ' + (await ev(() => {
    const e = window.__engine, m = {};
    for (const child of e.scene.children) {
      let n = 0;
      child.traverseVisible((o) => { if (o.isMesh || o.isSprite || o.isPoints || o.isLine) n++; });
      const k = (child.name || child.type) + '#' + child.children.length;
      m[k] = (m[k] || 0) + n;
    }
    return JSON.stringify(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 15));
  })));
} catch (e) { log.push('fatal: ' + e.message); }
fs.writeFileSync(`${out}/log.txt`, log.join('\n'));
await browser.close();
