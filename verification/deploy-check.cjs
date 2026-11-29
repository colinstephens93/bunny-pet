const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function loadChromium() {
  try {
    return require('playwright').chromium;
  } catch {
    const fallback =
      process.env.PLAYWRIGHT_PATH ||
      'C:\\Users\\colin\\Documents\\DeepSeek\\duramaxsimulatorblender\\sandboxforgamedev\\node_modules\\playwright';
    return require(fallback).chromium;
  }
}
const chromium = loadChromium();

const REPO = path.resolve(__dirname, '..');
const LIVE = process.argv[2] || 'https://colinstephens93.github.io/bunny-pet/';
const OUT = path.join(REPO, 'verification');
// Final visual pass (2026-11-29): upright Holland Lop posture, 3D LIC fur, glossy eyes, 4-toed paws.
const PINNED_GLB_SHA256 = '3c1e6be0b1bc2bf58e03ec2be81dcf759838746c0d83d62061e5b4cabb3921c3';
const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : '  ' + JSON.stringify(detail)}`);
}

(async () => {
  const localGlb = path.join(REPO, 'public', 'bunny_lop.glb');
  const localSha = crypto.createHash('sha256').update(fs.readFileSync(localGlb)).digest('hex');

  const browser = await chromium.launch({
    headless: false,
    args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1500,950'],
  });
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  const response = await page.goto(LIVE, { waitUntil: 'load', timeout: 90000 });
  check('Live URL responds 200', response !== null && response.status() === 200, response ? response.status() : null);
  await page.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
    timeout: 90000,
  });
  await page.waitForTimeout(900);
  const title = await page.title();
  const overlay = await page.evaluate(() => ({
    state: document.getElementById('overlay').dataset.state,
    title: document.querySelector('.overlay-title')?.textContent,
    button: document.getElementById('say-hello')?.textContent,
  }));
  check('Live title is Bunny Melt', title === 'Bunny Melt', title);
  check('Live start overlay is present', overlay.state === 'start' && overlay.title === 'Bunny Melt', overlay);
  await page.screenshot({ path: path.join(OUT, 'deploy-start.png') });

  await page.click('#say-hello');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'deploy-game.png') });
  const state = await page.evaluate(() => window.__melt.getState());
  const scene = await page.evaluate(() => window.__melt.getSceneStats());
  check('Live game reaches a rendered ready state', state.ready === true && state.started === true);
  check('Live draw calls <= 24', scene.drawCalls <= 24, scene.drawCalls);
  check('Live unique scene triangles <= 120,000', scene.triangles <= 120000, Math.round(scene.triangles));

  const glbResponse = await page.request.get(`${LIVE}bunny_lop.glb`);
  const glbBytes = await glbResponse.body();
  const liveSha = crypto.createHash('sha256').update(glbBytes).digest('hex');
  check('Live GLB is served', glbResponse.status() === 200, glbResponse.status());
  check('Local GLB matches the pinned v2 asset', localSha === PINNED_GLB_SHA256, {
    expected: PINNED_GLB_SHA256,
    actual: localSha,
  });
  check('Live GLB hash matches the committed asset', liveSha === localSha, { local: localSha, live: liveSha });

  const iconResponse = await page.request.get(`${LIVE}bun.svg`);
  check('Live Bun SVG favicon is served', iconResponse.status() === 200, iconResponse.status());

  await context.close();

  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const p2 = await phone.newPage();
  await p2.goto(`${LIVE}?verify=1`, { waitUntil: 'load', timeout: 90000 });
  await p2.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
    timeout: 90000,
  });
  await p2.waitForTimeout(900);
  const phoneState = await p2.evaluate(() => ({ state: window.__melt.getState(), stats: window.__melt.getStats() }));
  check('Live phone DPR 2 and ready', phoneState.stats.dpr === 2 && phoneState.state.ready === true, phoneState.stats);
  await p2.screenshot({ path: path.join(OUT, 'deploy-mobile.png') });
  await phone.close();

  check('No console or page errors on the live site', errors.length === 0, errors);

  const report = {
    url: LIVE,
    checkedAt: new Date().toISOString(),
    checks,
    pass: checks.every((c) => c.ok),
    state: { contentment: state.contentment, render: state.render },
    scene,
    glb: { pinnedSha: PINNED_GLB_SHA256, localSha, liveSha },
    errors,
  };
  fs.writeFileSync(path.join(OUT, 'deploy-report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} deploy checks passed`);
  await browser.close();
  process.exit(report.pass ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
