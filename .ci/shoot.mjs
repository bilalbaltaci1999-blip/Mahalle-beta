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
  await ev(() => window.__screen('playing'));
  await page.waitForTimeout(6000);
  await popups();
  await ev(() => window.__engine.teleportToHouse({ x: 0, z: 30, rotY: Math.PI }));
  await shot('meydan', 8000);
  log.push(await ev(() => {
    const e = window.__engine, w = e.world.group, sig = (m) => [m.type, m.color?.getHex(), m.map?.uuid, m.emissive?.getHex(), m.roughness, m.metalness, m.transparent, m.opacity, m.side].join();
    const mats = new Set(), sigs = new Set(), t = {};
    let merged = 0, loose = 0;
    const inc = (k) => (t[k] = (t[k] || 0) + 1);
    w.traverseVisible((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      mats.add(m.uuid); sigs.add(sig(m));
      if (o.matrixAutoUpdate === false) { merged++; return; }
      loose++;
      let top = o; while (top.parent !== w) top = top.parent;
      inc((top === o ? 'direct' : 'under ' + (top.name || top.type) + ' n=' + top.children.length) + (m.transparent ? ' transp' : '') + (Array.isArray(o.material) ? ' multi' : '') + (o.isInstancedMesh ? ' inst' : '') + (o.isSkinnedMesh ? ' skin' : ''));
    });
    const r = e.renderer.info.render;
    return JSON.stringify({ calls: r.calls, tris: r.triangles, merged, loose, mats: mats.size, sigs: sigs.size, top: Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 30) });
  }));
} catch (e) { log.push('fatal: ' + e.message); }
fs.writeFileSync(`${out}/log.txt`, log.join('\n'));
await browser.close();
