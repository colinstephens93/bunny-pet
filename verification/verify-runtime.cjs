const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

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
const BASE_INPUT = process.argv[2] || 'http://127.0.0.1:5199/';
const BASE = (() => {
  const url = new URL(BASE_INPUT);
  url.searchParams.set('verify', '1');
  return url.toString();
})();
const OUT = path.join(REPO, 'verification');
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

// The hero asset is pinned by content hash. a754a1d replaced the v1 model with
// the owner-approved v2 remodel (longer draped lop ears, rounded muzzle, new
// mouth; same bones and clip names, 1,884 triangles). That commit supersedes
// BUILD_SPEC §0's freeze for this asset only; the pin moves with it.
const PINNED_GLB_SHA256 = 'dfd2fb1c8f9af920ee929c76993604a34916903ac0d380091c417ae84f9e8ff4';

const checks = [];
const measurements = {};
function check(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : '  ' + JSON.stringify(detail)}`);
}

function git(args) {
  return execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim();
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function gpuOf(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('scene');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'no-webgl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
}

function ev(page, fn, arg) {
  return page.evaluate(fn, arg);
}

function strokePath(page, count = 600, kind = 'head') {
  return page.evaluate(
    ({ pointCount, pathKind }) => {
      const path = window.__melt.getPetPath(pathKind);
      const points = [];
      for (let i = 0; i < pointCount; i++) {
        const u = (i / (pointCount - 1)) * (path.length - 1);
        const i0 = Math.floor(u);
        const i1 = Math.min(path.length - 1, i0 + 1);
        const f = u - i0;
        points.push([
          path[i0][0] + (path[i1][0] - path[i0][0]) * f,
          path[i0][1] + (path[i1][1] - path[i0][1]) * f,
          path[i0][2] + (path[i1][2] - path[i0][2]) * f,
        ]);
      }
      return window.__melt.petStroke(points);
    },
    { pointCount: count, pathKind: kind },
  );
}

(async () => {
  const glbPath = path.join(REPO, 'public', 'bunny_lop.glb');
  const glb = {
    path: 'public/bunny_lop.glb',
    bytes: fs.statSync(glbPath).size,
    sha256: sha256(glbPath),
    workingGitBlob: git(['hash-object', glbPath]),
    headGitBlob: git(['rev-parse', 'HEAD:public/bunny_lop.glb']),
  };
  glb.unmodified = glb.workingGitBlob === glb.headGitBlob;
  measurements.glb = glb;
  check('GLB unmodified vs committed blob', glb.unmodified, {
    working: glb.workingGitBlob,
    head: glb.headGitBlob,
  });
  check('GLB SHA-256 matches the pinned v2 asset', glb.sha256 === PINNED_GLB_SHA256, {
    expected: PINNED_GLB_SHA256,
    actual: glb.sha256,
  });

  const browser = await chromium.launch({
    headless: false,
    args: [
      '--use-angle=d3d11',
      '--force_high_performance_gpu',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--enable-gpu-rasterization',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--window-size=1400,900',
    ],
  });

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
    timeout: 60000,
  });
  await page.waitForTimeout(1000);

  const gpu = await gpuOf(page);
  const initial = await ev(page, () => window.__melt.getState());
  const sceneStats = await ev(page, () => window.__melt.getSceneStats());
  const stats = await ev(page, () => window.__melt.getStats());
  const hooks = await ev(page, () => {
    const keys = [
      'getState',
      'setContentment',
      'playReaction',
      'feed',
      'petStroke',
      'setShot',
      'setCamera',
      'setUI',
      'setPaused',
      'step',
      'setAccessory',
      'getStats',
      'getSceneStats',
      'measureFrames',
      'getPetPath',
    ];
    return keys.filter((key) => typeof window.__melt[key] === 'function');
  });
  const overlayHidden = await ev(page, () => {
    const overlay = document.getElementById('overlay');
    return getComputedStyle(overlay).display === 'none' || getComputedStyle(overlay).visibility === 'hidden';
  });

  measurements.environment = {
    machine: os.hostname(),
    os: `${os.type()} ${os.release()}`,
    cpu: os.cpus()[0]?.model,
    cores: os.cpus().length,
    ramGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    chromium: browser.version(),
    gpu,
    viewport: '1280x800 DPR 1',
    browser: 'Playwright Chromium (headful)',
  };
  measurements.initial = {
    stats,
    sceneStats,
    camera: initial.camera,
    clips: initial.clips,
  };

  check('App ready in ?verify=1 mode', initial.ready === true);
  check('Verify mode disables the overlay', overlayHidden);
  check('Required verification hooks exist', hooks.length === 15, hooks);
  check('Idle is the active base clip', initial.clips.some((c) => c.name === 'Idle' && c.weight >= 0.99));
  check('DPR 1 at 1280x800', stats.dpr === 1, stats);
  check('Draw calls <= 24 at rest', sceneStats.drawCalls <= 24, sceneStats.drawCalls);
  check('Scene triangles <= 120,000', sceneStats.triangles <= 120000, Math.round(sceneStats.triangles));
  check('One shadow-casting directional light at 1024', sceneStats.lights.directional === 1 && sceneStats.shadowMapSize === 1024 && sceneStats.lights.point === 0 && sceneStats.lights.spot === 0, sceneStats.lights);
  check('Hemisphere/ambient fill present', sceneStats.lights.hemisphere >= 1, sceneStats.lights);

  // ---- content / squish numeric checks ----
  await ev(page, () => {
    window.__melt.setContentment(0);
    window.__melt.setShot('start');
    window.__melt.setUI(true);
    window.__melt.resetMoments();
  });
  await page.waitForTimeout(250);

  const midStroke = await strokePath(page, 300, 'head');
  measurements.squishMidStroke = midStroke.squishScaleY;
  check('Squish Y at mid-stroke <= 0.94', midStroke.squishScaleY <= 0.94, midStroke.squishScaleY);
  await page.screenshot({ path: path.join(SHOTS, 'runtime-squish.png') });

  const afterTen = await strokePath(page, 300, 'head');
  measurements.contentmentAfter10s = afterTen.contentment;
  check('Contentment after a scripted 10 s stroke >= 60', afterTen.contentment >= 60, afterTen.contentment);

  await ev(page, () => {
    window.__melt.setContentment(0);
    window.__melt.setPaused(false);
  });
  const eyes = await ev(page, () => {
    window.__melt.setContentment(80);
    window.__melt.step(0.9);
    return window.__melt.getState();
  });
  measurements.eyesClosedAt80 = eyes.eyesClosedWeight;
  check('Eyes-closed weight at contentment 80 >= 0.9', eyes.eyesClosedWeight >= 0.9, eyes.eyesClosedWeight);

  const melt = await ev(page, () => {
    window.__melt.setContentment(90);
    window.__melt.step(2.6);
    return window.__melt.getState();
  });
  measurements.melt = { active: melt.meltActive, clips: melt.clips };
  check('Melt active after sustained threshold', melt.meltActive === true && melt.clips.some((c) => c.name === 'Melt'), {
    active: melt.meltActive,
    clips: melt.clips,
  });
  const meltExit = await ev(page, () => {
    window.__melt.setContentment(20);
    window.__melt.step(2);
    return window.__melt.getState();
  });
  check('Melt eases out below 40', meltExit.meltActive === false && meltExit.clips.some((c) => c.name === 'Idle' && c.weight > 0.99), meltExit.clips);

  // ---- reactions + moments ----
  await ev(page, () => {
    window.__melt.resetMoments();
    window.__melt.setContentment(0);
    window.__melt.step(2);
  });
  const reactionNames = ['Sneeze', 'HeadTilt', 'Groom', 'Hop'];
  const reactionStates = [];
  for (const name of reactionNames) {
    const state = await ev(page, (n) => {
      window.__melt.playReaction(n);
      window.__melt.step(0.35);
      return window.__melt.getState();
    }, name);
    reactionStates.push({ name, clips: state.clips, moments: state.moments });
  }
  const momentsAfter = await ev(page, () => window.__melt.getState().moments);
  measurements.reactions = { reactionStates, moments: momentsAfter };
  check('All four reaction clips play', reactionStates.every((r) => r.clips.some((c) => c.name === r.name)), reactionStates.map((r) => ({ name: r.name, clips: r.clips })));
  check('Reactions are recorded in Moments', reactionNames.every((name) => (momentsAfter[name] ?? 0) >= 1), momentsAfter);
  const toastText = await ev(page, () => document.getElementById('toast').textContent);
  check('First sighting toasts "New moment: …"', /New moment:/.test(toastText || ''), toastText);

  // ---- feeding ----
  await ev(page, () => {
    window.__melt.setContentment(0);
    window.__melt.step(0.2);
  });
  const foodResults = [];
  for (const food of ['carrot', 'hay', 'strawberry']) {
    const state = await ev(page, (item) => {
      const ok = window.__melt.feed(item);
      window.__melt.step(0.1);
      return { ok, state: window.__melt.getState() };
    }, food);
    foodResults.push({ food, ok: state.ok, c: state.state.contentment, clips: state.state.clips });
  }
  const cooling = await ev(page, () =>
    [...document.querySelectorAll('.food-btn')].map((b) => ({
      food: b.dataset.food,
      cooling: b.classList.contains('cooling'),
      cd: b.querySelector('.food-cd')?.textContent,
    })),
  );
  measurements.feeding = { foodResults, cooling };
  check('All three foods feed', foodResults.every((f) => f.ok === true), foodResults);
  check('Feeding adds about +10 contentment each', foodResults.length === 3 && foodResults[2].c >= 28, foodResults.map((f) => f.c));
  check('6 s per-food cooldown is shown', cooling.every((c) => c.cooling === true && /s$/.test(c.cd || '')), cooling);
  await ev(page, () => window.__melt.step(6.2));
  const coolingAfter = await ev(page, () =>
    [...document.querySelectorAll('.food-btn')].map((b) => b.classList.contains('cooling')),
  );
  check('Cooldowns clear after 6 s', coolingAfter.every((c) => c === false), coolingAfter);

  // ---- dress-up ----
  const dress = await ev(page, () => {
    window.__melt.setAccessory('bow', true);
    window.__melt.setAccessory('hat', true);
    window.__melt.step(0.1);
    return window.__melt.getState();
  });
  measurements.dress = dress.accessories;
  check('Bow and hat can both be worn', dress.accessories.bow === true && dress.accessories.hat === true, dress.accessories);
  await page.screenshot({ path: path.join(SHOTS, 'runtime-dressed.png') });

  // ---- hearts ----
  const hearts = await ev(page, () => {
    window.__melt.setContentment(70);
    const path = window.__melt.getPetPath('head');
    const points = [];
    for (let i = 0; i < 150; i++) {
      const u = (i / 149) * (path.length - 1);
      const i0 = Math.floor(u);
      const i1 = Math.min(path.length - 1, i0 + 1);
      const f = u - i0;
      points.push([
        path[i0][0] + (path[i1][0] - path[i0][0]) * f,
        path[i0][1] + (path[i1][1] - path[i0][1]) * f,
        path[i0][2] + (path[i1][2] - path[i0][2]) * f,
      ]);
    }
    const state = window.__melt.petStroke(points);
    return { state, stats: window.__melt.getStats(), scene: window.__melt.getSceneStats() };
  });
  measurements.hearts = { alive: hearts.state.heartsAlive, calls: hearts.scene.drawCalls };
  check('Heart particles appear at high contentment', hearts.state.heartsAlive > 0, hearts.state.heartsAlive);
  check('Heart particles <= 12 alive', hearts.state.heartsAlive <= 12, hearts.state.heartsAlive);
  check('Draw calls <= 24 with accessories + hearts', hearts.scene.drawCalls <= 24, hearts.scene.drawCalls);
  await page.screenshot({ path: path.join(SHOTS, 'runtime-hearts.png') });

  // ---- camera controls ----
  await ev(page, () => {
    window.__melt.setContentment(0);
    window.__melt.setShot('start');
    window.__melt.setUI(false);
    window.__melt.step(1);
  });
  await page.waitForTimeout(350);
  const cam0 = (await ev(page, () => window.__melt.getState())).camera;
  await page.mouse.move(230, 160);
  await page.mouse.down();
  await page.mouse.move(350, 205, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const camOrbit = (await ev(page, () => window.__melt.getState())).camera;
  check('Drag on the empty room orbits', Math.abs(camOrbit.theta - cam0.theta) > 0.05, { before: cam0, after: camOrbit });

  await ev(page, () => window.__melt.setShot('start'));
  await page.waitForTimeout(350);
  const camPet0 = (await ev(page, () => window.__melt.getState())).camera;
  await page.mouse.move(620, 380);
  await page.mouse.down();
  for (let i = 0; i < 30; i++) {
    await page.mouse.move(620 + Math.sin(i * 0.5) * 60, 390 + Math.cos(i * 0.4) * 28);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(300);
  const petCam = (await ev(page, () => window.__melt.getState())).camera;
  const petC = (await ev(page, () => window.__melt.getState())).contentment;
  check('Drag on the bunny pets and does not orbit', Math.abs(petCam.theta - camPet0.theta) < 0.001 && petC > 0, {
    theta: [camPet0.theta, petCam.theta],
    contentment: petC,
  });

  const zoom0 = (await ev(page, () => window.__melt.getState())).camera.radius;
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, -260);
  await page.waitForTimeout(450);
  const zoom1 = (await ev(page, () => window.__melt.getState())).camera.radius;
  check('Wheel zooms within 0.7–1.8 m', zoom1 < zoom0 && zoom1 >= 0.7, { before: zoom0, after: zoom1 });

  // Double-tap the bunny -> Hop.
  await ev(page, () => window.__melt.setShot('start'));
  await page.waitForTimeout(300);
  const hopBefore = (await ev(page, () => window.__melt.getState())).moments.Hop || 0;
  await page.mouse.click(640, 420);
  await page.waitForTimeout(130);
  await page.mouse.click(640, 420);
  await page.waitForTimeout(500);
  const hopAfter = (await ev(page, () => window.__melt.getState())).moments.Hop || 0;
  check('Double-tap the bunny triggers a Hop moment', hopAfter > hopBefore, { before: hopBefore, after: hopAfter });

  // ---- persistence ----
  await ev(page, () => {
    window.__melt.setAccessory('bow', true);
    window.__melt.setAccessory('hat', true);
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
    timeout: 60000,
  });
  await page.waitForTimeout(600);
  const persisted = await ev(page, () => ({
    state: window.__melt.getState(),
    dress: localStorage.getItem('bunnyMelt.dress.v1'),
    moments: localStorage.getItem('bunnyMelt.moments.v1'),
  }));
  measurements.persistence = {
    dress: persisted.dress,
    moments: persisted.moments,
    accessories: persisted.state.accessories,
  };
  check(
    'Accessories and Moments persist in localStorage',
    persisted.state.accessories.bow === true &&
      persisted.state.accessories.hat === true &&
      (persisted.state.moments.Hop ?? 0) >= 1,
    { accessories: persisted.state.accessories, moments: persisted.state.moments },
  );

  // ---- FPS at 1280x800 DPR1 ----
  await ev(page, () => {
    window.__melt.setUI(true);
    window.__melt.setShot('start');
    window.__melt.setContentment(40);
  });
  const perfDesktop = await ev(page, () => window.__melt.measureFrames(6000));
  measurements.fps = { desktop: perfDesktop };
  check('Avg frame <= 16.7 ms at 1280x800 DPR1', perfDesktop.avg <= 16.7, perfDesktop);
  check('p99 frame <= 25 ms at 1280x800 DPR1', perfDesktop.p99 <= 25, perfDesktop.p99);

  // ---- mobile ----
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const p2 = await phone.newPage();
  p2.on('pageerror', (err) => errors.push(`phone pageerror: ${err.message}`));
  await p2.goto(BASE, { waitUntil: 'load' });
  await p2.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
    timeout: 60000,
  });
  await p2.waitForTimeout(900);
  const phoneState = await p2.evaluate(() => ({
    state: window.__melt.getState(),
    stats: window.__melt.getStats(),
    scene: window.__melt.getSceneStats(),
    menu: (() => {
      const r = document.getElementById('menu-toggle').getBoundingClientRect();
      return { w: r.width, h: r.height, x: r.x, y: r.y };
    })(),
    overlay: getComputedStyle(document.getElementById('overlay')).display,
  }));
  measurements.mobile = phoneState;
  check('Phone DPR is capped at 2', phoneState.stats.dpr === 2, phoneState.stats);
  check('Phone start framing pulls back (>=1.7 m)', phoneState.state.camera.radius >= 1.7, phoneState.state.camera);
  check('Phone menu target >= 44 px', phoneState.menu.w >= 44 && phoneState.menu.h >= 44, phoneState.menu);
  check('Phone draw calls <= 24', phoneState.scene.drawCalls <= 24, phoneState.scene.drawCalls);
  const perfPhone = await p2.evaluate(() => window.__melt.measureFrames(6000));
  measurements.fps.phone = perfPhone;
  check('Avg frame <= 16.7 ms at 390x844 DPR2', perfPhone.avg <= 16.7, perfPhone);
  check('p99 frame <= 25 ms at 390x844 DPR2', perfPhone.p99 <= 25, perfPhone.p99);
  await phone.close();

  check('No console or page errors', errors.length === 0, errors);

  const report = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    environment: measurements.environment,
    glb,
    checks,
    measurements,
    pass: checks.every((c) => c.ok),
  };
  fs.writeFileSync(path.join(OUT, 'runtime-report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed`);
  console.log(`written: verification/runtime-report.json`);
  await browser.close();
  process.exit(report.pass ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
