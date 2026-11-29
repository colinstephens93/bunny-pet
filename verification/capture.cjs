const fs = require('fs');
const path = require('path');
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
const BASE_INPUT = process.argv[2] || 'http://localhost:5199/bunny-pet/';
const BASE = (() => {
  const url = new URL(BASE_INPUT);
  url.searchParams.set('verify', '1');
  return url.toString();
})();
const OUT = path.join(REPO, 'verification');
const SHOTS = path.join(OUT, 'shots');
const CLIPS = path.join(OUT, 'clips');
const VIDEO_DIR = path.join(OUT, '.video-tmp');
const FFMPEG =
  process.env.FFMPEG_PATH || 'C:\\Users\\colin\\AppData\\Local\\ms-playwright\\ffmpeg-1013\\ffmpeg-win64.exe';
const PYTHON =
  process.env.PYTHON_PATH ||
  'C:\\Users\\colin\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(CLIPS, { recursive: true });
fs.mkdirSync(VIDEO_DIR, { recursive: true });
for (const file of fs.readdirSync(SHOTS)) {
  if (file.endsWith('.png') && file.startsWith('capture-')) fs.unlinkSync(path.join(SHOTS, file));
}

const summary = { base: BASE, shots: [], clips: [], errors: [] };

const MONTAGE = path.join(VIDEO_DIR, 'montage.py');
fs.writeFileSync(
  MONTAGE,
  [
    'import sys, json, os',
    'from PIL import Image, ImageDraw',
    'out = sys.argv[1]',
    'cols = int(sys.argv[2])',
    'files = json.loads(sys.argv[3])',
    'labels = json.loads(sys.argv[4])',
    'w, h = 480, 300',
    'rows = (len(files) + cols - 1) // cols',
    'sheet = Image.new("RGB", (cols * w, rows * h), (24, 20, 18))',
    'draw = ImageDraw.Draw(sheet)',
    'for i, f in enumerate(files):',
    '    if not os.path.exists(f) or os.path.getsize(f) < 1000:',
    '        continue',
    '    try:',
    '        im = Image.open(f).convert("RGB").resize((w, h))',
    '    except Exception:',
    '        continue',
    '    x = (i % cols) * w',
    '    y = (i // cols) * h',
    '    sheet.paste(im, (x, y))',
    '    draw.rectangle([x, y, x + w - 1, y + 22], fill=(20, 25, 40))',
    '    draw.text((x + 8, y + 5), labels[i], fill=(250, 240, 225))',
    'sheet.save(out)',
  ].join('\n'),
  'utf8',
);

function extractFrames(webm, times, dir, vf = 'scale=480:-1') {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (let i = 0; i < times.length; i++) {
    const file = path.join(dir, `f-${String(i).padStart(2, '0')}.png`);
    try {
      execFileSync(
        FFMPEG,
        ['-y', '-ss', String(times[i]), '-i', webm, '-frames:v', '1', '-vf', vf, '-update', '1', file],
        { stdio: 'ignore' },
      );
      if (fs.existsSync(file) && fs.statSync(file).size > 1000) files.push(file);
    } catch {
      /* frame past the end or a bad seek */
    }
  }
  return files;
}

function makeSheet(files, times, out, cols) {
  if (!files.length) return false;
  const labels = times.slice(0, files.length).map((t) => `+${t.toFixed(1)}s`);
  execFileSync(PYTHON, [MONTAGE, out, String(cols), JSON.stringify(files), JSON.stringify(labels)], {
    stdio: 'ignore',
  });
  return fs.existsSync(out);
}

async function ready(page) {
  await page.waitForFunction(() => window.__melt && window.__melt.getState().ready === true, null, {
    timeout: 60000,
  });
  await page.waitForTimeout(900);
}

async function shot(page, name) {
  const file = path.join(SHOTS, `capture-${name}.png`);
  await page.screenshot({ path: file });
  summary.shots.push({ name, file: path.relative(REPO, file) });
  console.log('shot', name);
}

async function setView(page, shotName, ui) {
  await page.evaluate(
    ({ s, u }) => {
      window.__melt.setShot(s);
      window.__melt.setUI(u);
    },
    { s: shotName, u: ui },
  );
  await page.waitForTimeout(450);
}

async function recordClip(browser, name, durationMs, body) {
  const dir = path.join(VIDEO_DIR, name);
  fs.mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    recordVideo: { dir, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => summary.errors.push(`${name} pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') summary.errors.push(`${name} console: ${msg.text()}`);
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await ready(page);
  const startedAt = Date.now();
  const state = await body(page);
  const elapsed = Date.now() - startedAt;
  await page.waitForTimeout(Math.max(0, durationMs - elapsed));
  const video = page.video();
  await page.close();
  const original = await video.path();
  const target = path.join(CLIPS, `${name}.webm`);
  fs.copyFileSync(original, target);
  await context.close();

  const sheet = path.join(CLIPS, `${name}-sheet.png`);
  const frameDir = path.join(VIDEO_DIR, `${name}-frames`);
  const times =
    name === 'petting-to-melt'
      ? [2.0, 2.6, 3.2, 3.8, 4.4, 5.0, 5.6, 6.4, 7.4, 8.4, 9.4, 10.4, 11.4, 12.4, 13.4, 15.4]
      : name === 'feeding-carrot'
        ? Array.from({ length: 12 }, (_, i) => 1.4 + i * 0.4)
        : Array.from({ length: 12 }, (_, i) => 1.4 + i * 0.3);
  const frames = extractFrames(target, times, frameDir);
  const sheetOk = makeSheet(frames, times, sheet, 4);
  if (!sheetOk) summary.errors.push(`${name}: could not build contact sheet`);

  summary.clips.push({
    name,
    webm: path.relative(REPO, target),
    sheet: path.relative(REPO, sheet),
    frames: frames.length,
    state,
    durationMs: elapsed,
  });
  console.log('clip', name, `frames=${frames.length}`, JSON.stringify(state));

  // The carrot is eaten in three discrete 0.35 s bites; a fine-grained close-up
  // of that second makes the bites readable instead of an apparent pop-out.
  if (name === 'feeding-carrot') {
    const biteTimes = Array.from({ length: 12 }, (_, i) => 3.55 + i * 0.12);
    const biteFrames = extractFrames(
      target,
      biteTimes,
      path.join(VIDEO_DIR, `${name}-bites`),
      'crop=520:400:380:190,scale=480:-1',
    );
    const biteSheet = path.join(CLIPS, `${name}-bites-sheet.png`);
    if (makeSheet(biteFrames, biteTimes, biteSheet, 4)) {
      summary.clips[summary.clips.length - 1].bitesSheet = path.relative(REPO, biteSheet);
      console.log('clip', name, `bite frames=${biteFrames.length}`);
    } else {
      summary.errors.push(`${name}: could not build bite close-up sheet`);
    }
  }
}

(async () => {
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
      '--disable-frame-rate-limit',
      '--window-size=1400,900',
    ],
  });

  // ---------- fixed shots, desktop ----------
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();
  page.on('pageerror', (err) => summary.errors.push(`desktop pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') summary.errors.push(`desktop console: ${msg.text()}`);
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await ready(page);
  await page.evaluate(() => {
    window.__melt.resetMoments();
    window.__melt.setContentment(0);
    window.__melt.setAccessory('bow', false);
    window.__melt.setAccessory('hat', false);
  });
  await setView(page, 'start', true);
  await shot(page, 'desktop-start');
  // Spec §8: the squish must be visible in a still frame at mid-stroke.
  await page.evaluate(() => {
    window.__melt.setShot('start');
    window.__melt.setUI(true);
    window.__melt.setContentment(0);
    const path = window.__melt.getPetPath('head');
    const points = [];
    for (let i = 0; i < 300; i++) {
      const u = (i / 299) * (path.length - 1);
      const i0 = Math.floor(u);
      const i1 = Math.min(path.length - 1, i0 + 1);
      const f = u - i0;
      points.push([
        path[i0][0] + (path[i1][0] - path[i0][0]) * f,
        path[i0][1] + (path[i1][1] - path[i0][1]) * f,
        path[i0][2] + (path[i1][2] - path[i0][2]) * f,
      ]);
    }
    window.__melt.petStroke(points);
    window.__melt.setPaused(true);
  });
  await page.waitForTimeout(120);
  await shot(page, 'desktop-squish');
  await page.evaluate(() => {
    window.__melt.setPaused(false);
    window.__melt.setContentment(0);
  });
  await page.waitForTimeout(450);
  await setView(page, 'face', true);
  await shot(page, 'desktop-face');
  await setView(page, 'room', true);
  await shot(page, 'desktop-room');
  // Face-tight fur close-up: room visible, UI hidden, bunny centred.
  await setView(page, 'faceTight', false);
  await shot(page, 'desktop-facetight');
  // The melt loaf is useful evidence for the critic as a still too.
  await page.evaluate(() => {
    window.__melt.setShot('start');
    window.__melt.setUI(true);
    window.__melt.setContentment(90);
    window.__melt.step(4);
  });
  await page.waitForTimeout(350);
  await shot(page, 'desktop-melt');
  await desktop.close();

  // ---------- fixed shots, phone ----------
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const p2 = await phone.newPage();
  p2.on('pageerror', (err) => summary.errors.push(`phone pageerror: ${err.message}`));
  await p2.goto(BASE, { waitUntil: 'load' });
  await ready(p2);
  await p2.evaluate(() => {
    window.__melt.setContentment(0);
    window.__melt.setAccessory('bow', false);
    window.__melt.setAccessory('hat', false);
  });
  await setView(p2, 'start', true);
  await shot(p2, 'phone-start');
  await setView(p2, 'face', true);
  await shot(p2, 'phone-face');
  await setView(p2, 'room', true);
  await shot(p2, 'phone-room');
  // Face-tight fur close-up: room visible, UI hidden, bunny centred.
  await setView(p2, 'faceTight', false);
  await shot(p2, 'phone-facetight');
  await phone.close();

  // Mandatory default phone gameplay framing (portrait mobile browser inner
  // viewport matching Screenshot A / Reference B, HUD on, no accessories).
  const phoneGameplay = await browser.newContext({
    viewport: { width: 393, height: 630 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const pGame = await phoneGameplay.newPage();
  pGame.on('pageerror', (err) => summary.errors.push(`phone-gameplay pageerror: ${err.message}`));
  await pGame.goto(BASE, { waitUntil: 'load' });
  await ready(pGame);
  await pGame.evaluate(() => {
    window.__melt.setContentment(0);
    window.__melt.setAccessory('bow', false);
    window.__melt.setAccessory('hat', false);
  });
  await setView(pGame, 'start', true);
  await shot(pGame, 'phone-gameplay');
  await phoneGameplay.close();

  // ---------- interaction clips ----------
  // Petting is scripted as two discrete stroke bursts (so the compress and the
  // spring-back both read), then continuous strokes through the melt. Fast,
  // low-turn sweeps are what raise the squish target; slow scribbles do not.
  await recordClip(browser, 'petting-to-melt', 17500, async (clipPage) => {
    await clipPage.evaluate(() => {
      window.__melt.setShot('start');
      window.__melt.setUI(true);
      window.__melt.setContentment(40);
    });
    await clipPage.waitForTimeout(600);
    const strokeBurst = async (ms) => {
      const t0 = Date.now();
      await clipPage.mouse.move(580, 392);
      await clipPage.mouse.down();
      while (Date.now() - t0 < ms) {
        const t = (Date.now() - t0) / 1000;
        await clipPage.mouse.move(640 + Math.sin(t * 11.5) * 95, 392 + Math.cos(t * 7.3) * 26);
        await clipPage.waitForTimeout(16);
      }
      await clipPage.mouse.up();
    };
    await strokeBurst(900);
    await clipPage.waitForTimeout(650);
    await strokeBurst(900);
    await clipPage.waitForTimeout(650);

    const start = Date.now();
    let i = 0;
    await clipPage.mouse.move(620, 392);
    await clipPage.mouse.down();
    while (Date.now() - start < 9500) {
      const t = (Date.now() - start) / 1000;
      await clipPage.mouse.move(640 + Math.sin(t * 11.5) * 95, 392 + Math.cos(t * 7.3) * 26);
      await clipPage.waitForTimeout(16);
      i++;
    }
    await clipPage.mouse.up();
    await clipPage.waitForTimeout(1800);
    const state = await clipPage.evaluate(() => window.__melt.getState());
    return {
      contentment: state.contentment,
      meltActive: state.meltActive,
      eyesClosedWeight: state.eyesClosedWeight,
      squishScaleY: state.squishScaleY,
      clips: state.clips,
      samples: i,
    };
  });

  await recordClip(browser, 'feeding-carrot', 6000, async (clipPage) => {
    await clipPage.evaluate(() => {
      window.__melt.setShot('start');
      window.__melt.setUI(true);
      window.__melt.setContentment(20);
    });
    await clipPage.waitForTimeout(400);
    await clipPage.click('#menu-toggle');
    await clipPage.waitForTimeout(250);
    await clipPage.click('#btn-food');
    await clipPage.waitForTimeout(350);
    const box = await clipPage.locator('.food-btn[data-food="carrot"]').boundingBox();
    if (!box) throw new Error('no carrot button');
    const sx = box.x + box.width / 2;
    const sy = box.y + box.height / 2;
    await clipPage.mouse.move(sx, sy);
    await clipPage.mouse.down();
    await clipPage.mouse.move(sx - 60, sy - 100, { steps: 6 });
    await clipPage.mouse.move(640, 420, { steps: 12 });
    await clipPage.waitForTimeout(250);
    await clipPage.mouse.up();
    await clipPage.waitForTimeout(1600);
    const state = await clipPage.evaluate(() => window.__melt.getState());
    return { contentment: state.contentment, clips: state.clips, reaction: state.reaction };
  });

  await recordClip(browser, 'sneeze', 4000, async (clipPage) => {
    await clipPage.evaluate(() => {
      window.__melt.setShot('start');
      window.__melt.setUI(true);
      window.__melt.setContentment(20);
    });
    await clipPage.waitForTimeout(500);
    await clipPage.evaluate(() => window.__melt.playReaction('Sneeze'));
    await clipPage.waitForTimeout(2400);
    const state = await clipPage.evaluate(() => window.__melt.getState());
    return { clips: state.clips, moments: state.moments };
  });

  fs.writeFileSync(path.join(OUT, 'capture-report.json'), JSON.stringify(summary, null, 2));
  console.log(`\nshots: ${summary.shots.length}, clips: ${summary.clips.length}, errors: ${summary.errors.length}`);
  console.log('written: verification/capture-report.json');
  await browser.close();
  process.exit(summary.errors.length === 0 ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

