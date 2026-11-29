// Phone-class frame check for the Stage 2 shell pass.
//
//   node verification/phone-check.cjs [baseUrl]
//
// No physical handset was attached to this workstation, so this is the
// hardware-class proxy the plan allows for: the real game, the real 390x844
// DPR2 viewport, plus (a) a 4x CPU throttle and (b) a 2.25x-pixel fill-rate
// stress profile. It is deliberately labelled a proxy in the report; a true
// handset run is still the only way to certify a mid-range phone.
//
// Output: verification/device-report.json

const fs = require('fs');
const path = require('path');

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
const BASE_INPUT = process.argv[2] || 'http://127.0.0.1:5199/';
const BASE = (() => {
  const url = new URL(BASE_INPUT);
  url.searchParams.set('verify', '1');
  return url.toString();
})();
const OUT = path.join(__dirname, 'device-report.json');

const PROFILES = [
  {
    name: 'phone-390x844-dpr2',
    width: 390,
    height: 844,
    dpr: 2,
    cpuThrottle: 1,
    note: 'the plan viewport, unthrottled (proxy)',
  },
  {
    name: 'phone-390x844-dpr2-cpu4x',
    width: 390,
    height: 844,
    dpr: 2,
    cpuThrottle: 4,
    note: 'the plan viewport with a 4x CPU throttle (proxy)',
  },
  {
    name: 'phone-stress-585x1266-dpr2-cpu4x',
    width: 585,
    height: 1266,
    dpr: 2,
    cpuThrottle: 4,
    note: '2.25x the plan pixels plus a 4x CPU throttle (proxy)',
  },
];

async function measure(page) {
  return page.evaluate(async () => {
    window.__melt.setShot('start');
    window.__melt.step(0.1);
    const start = await window.__melt.measureFrames(8000);
    const startState = window.__melt.getState();
    window.__melt.setShot('faceTight');
    window.__melt.step(0.1);
    const face = await window.__melt.measureFrames(8000);
    const faceState = window.__melt.getState();
    // Force the 12-layer close-up on the phone viewport: the LOD ladder would
    // otherwise pick 6 layers at the pulled-back phone framing, so this is the
    // actual worst-case fill test for the shell stack.
    window.__melt.setCamera({ target: [0, 0.5, 0.07], radius: 0.86, theta: 0.05, phi: 1.46 });
    window.__melt.step(0.1);
    const close12 = await window.__melt.measureFrames(6000);
    const close12State = window.__melt.getState();
    return {
      start,
      face,
      close12,
      startLod: startState.shellLod,
      faceLod: faceState.shellLod,
      close12Lod: close12State.shellLod,
      scene: window.__melt.getSceneStats(),
      stats: window.__melt.getStats(),
      bunny: window.__melt.getBunnyStats(),
    };
  });
}

(async () => {
  const browser = await chromium.launch({
    headless: false,
    args: [
      '--use-angle=d3d11',
      '--force_high_performance_gpu',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  });

  const results = [];
  for (const profile of PROFILES) {
    const context = await browser.newContext({
      viewport: { width: profile.width, height: profile.height },
      deviceScaleFactor: profile.dpr,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const cdp = await context.newCDPSession(page);
    if (profile.cpuThrottle > 1) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuThrottle });
    }
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
      timeout: 90000,
    });
    await page.waitForTimeout(1200);
    const measured = await measure(page);
    const row = {
      ...profile,
      devicePixels: [profile.width * profile.dpr, profile.height * profile.dpr],
      ...measured,
      errors,
      pass:
        measured.start.avg <= 16.7 &&
        measured.start.p99 <= 25 &&
        measured.face.avg <= 16.7 &&
        measured.face.p99 <= 25 &&
        measured.close12.avg <= 16.7 &&
        measured.close12.p99 <= 25,
    };
    results.push(row);
    console.log(
      `${row.name}: start avg ${row.start.avg} p99 ${row.start.p99} | ` +
        `close avg ${row.face.avg} p99 ${row.face.p99} | ` +
        `12-layer close avg ${row.close12.avg} p99 ${row.close12.p99} | ` +
        `draws ${row.scene.drawCalls} | lod ${row.startLod}/${row.faceLod}/${row.close12Lod} | ` +
        `${row.pass ? 'PASS' : 'FAIL'}`,
    );
    await context.close();
  }
  await browser.close();

  const report = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    physicalDevice: false,
    hardwareNote:
      'No physical handset was attached to this machine (no adb/USB device, no Android SDK). ' +
      'These are phone-class Chromium profiles: the plan viewport with a 4x CPU throttle and a ' +
      '2.25x-pixel fill-rate stress profile. A true mid-range Android run is still required before ' +
      'claiming a certified real-device result.',
    engine: 'Chromium (Playwright) with d3d11 ANGLE and the discrete GPU',
    profiles: results,
    pass: results.every((row) => row.pass),
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(`\nwritten: ${OUT}`);
  console.log(report.pass ? 'phone-class profile: PASS' : 'phone-class profile: FAIL');
  process.exit(report.pass ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
