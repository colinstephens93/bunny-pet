// Quick look-book: three framings, desktop + phone, for build-time iteration.
// Usage: node tools/shot.cjs [baseUrl] [tag]
const path = require('path');
const fs = require('fs');

function loadChromium() {
  try {
    return require('playwright').chromium;
  } catch {
    return require('C:/Users/colin/Documents/DeepSeek/duramaxsimulatorblender/sandboxforgamedev/node_modules/playwright').chromium;
  }
}

const REPO = path.resolve(__dirname, '..');
const BASE = process.argv[2] || 'http://127.0.0.1:5199/';
const TAG = process.argv[3] || 'now';
const OUT = path.join(REPO, 'tools', 'blender', 'work', 'shots');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const chromium = loadChromium();
  const browser = await chromium.launch();
  const url = new URL(BASE);
  url.searchParams.set('verify', '1');
  const errors = [];

  const take = async (name, viewport, shot, extra) => {
    const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url.toString(), { waitUntil: 'load' });
    await page.waitForFunction(() => window.__melt && window.__melt.ready === true, null, { timeout: 30000 });
    await page.evaluate((cfg) => {
      window.__melt.setPaused(true);
      window.__melt.setUI(false);
      if (cfg.room === false) window.__melt.setRoomVisible(false);
      if (cfg.background) window.__melt.setBackground(cfg.background);
      window.__melt.setShot(cfg.shot);
      window.__melt.step(0.2);
    }, { shot, ...extra });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT, `${TAG}-${name}.png`) });
    const stats = await page.evaluate(() => ({ ...window.__melt.getStats(), rig: window.__melt.getRig(), bunny: window.__melt.getBunnyStats() }));
    await page.close();
    return stats;
  };

  const desktop = await take('desktop-start', { width: 1280, height: 800 }, 'start', {});
  await take('desktop-face', { width: 1280, height: 800 }, 'face', {});
  await take('desktop-facetight', { width: 1280, height: 800 }, 'faceTight', {});
  await take('desktop-fringe', { width: 1280, height: 800 }, 'faceTight', { room: false, background: '#FF00FF' });
  await take('phone-start', { width: 390, height: 844 }, 'start', {});
  await take('phone-facetight', { width: 390, height: 844 }, 'faceTight', {});

  console.log(JSON.stringify({ desktop, errors }, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
