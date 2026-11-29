// Synthetic checks for the pure fringe maths (no browser required).
//
//   node verification/fringe-lib.test.cjs
//
// These prove the percentile / mask / row-scan contract and give a safe way to
// change the metric before spending a browser run on it.

const assert = require('assert');
const {
  VIEWPORTS,
  percentile,
  medianOf,
  sampleBackground,
  buildForegroundMask,
  scanRows,
  measurePixels,
  summarizeViewport,
} = require('./fringe-lib.cjs');

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.log(`FAIL  ${name}  ${error.message}`);
  }
}

function solidRect(width, height, rgb, background) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = background[0];
    rgba[i + 1] = background[1];
    rgba[i + 2] = background[2];
    rgba[i + 3] = 255;
  }
  return rgba;
}

function paint(rgba, width, x, y, rgb) {
  const i = (y * width + x) * 4;
  rgba[i] = rgb[0];
  rgba[i + 1] = rgb[1];
  rgba[i + 2] = rgb[2];
  rgba[i + 3] = 255;
}

test('percentile is nearest-rank (1..100 -> p95 95, p50 50)', () => {
  const values = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.strictEqual(percentile(values, 95), 95);
  assert.strictEqual(percentile(values, 50), 50);
  assert.strictEqual(medianOf(values), 50.5);
});

test('percentile of 1..20 is 19 at p95 (nearest-rank, not interpolation)', () => {
  const values = Array.from({ length: 20 }, (_, i) => i + 1);
  assert.strictEqual(percentile(values, 95), 19);
  assert.strictEqual(medianOf(values), 10.5);
});

test('empty sample set yields null p95/median', () => {
  assert.strictEqual(percentile([], 95), null);
  assert.strictEqual(medianOf([]), null);
});

test('foreground threshold is strictly greater than 12/255', () => {
  const rgba = new Uint8ClampedArray([12, 0, 0, 255, 13, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
  const mask = buildForegroundMask(rgba, 2, 1, [0, 0, 0]);
  assert.deepStrictEqual([...mask], [0, 1]);
});

test('corner background averages four 8x8 patches', () => {
  const width = 20;
  const height = 20;
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i = (y * width + x) * 4;
      rgba[i] = 0;
      rgba[i + 1] = 0;
      rgba[i + 2] = 0;
      rgba[i + 3] = 255;
    }
  }
  // Three white patches + one black patch, 64 px each.
  assert.deepStrictEqual(sampleBackground(rgba, width, height), [191.25, 191.25, 191.25]);
});

test('hand-built mask: per-row outer/solid scan and bbox', () => {
  const width = 100;
  const height = 3;
  const mask = new Uint8Array(width * height);
  const set = (x, y) => {
    mask[y * width + x] = 1;
  };
  for (const x of [5, 6, 95]) set(x, 0);
  for (let x = 10; x <= 90; x++) set(x, 0);
  for (const x of [0, 99]) set(x, 1);
  for (let x = 20; x <= 79; x++) set(x, 1);
  // Row 2 is entirely background and must contribute no samples.

  const raw = scanRows(mask, width, height);
  assert.deepStrictEqual(raw.leftRows, [
    [5, 10],
    [0, 20],
  ]);
  assert.deepStrictEqual(raw.rightRows, [
    [95, 90],
    [99, 79],
  ]);
  assert.deepStrictEqual(raw.bbox, { x: 0, y: 0, w: 100, h: 2 });
  assert.strictEqual(raw.foregroundPixels, 84 + 62);

  const report = summarizeViewport({
    name: 'synthetic',
    png: null,
    raw: {
      width,
      height,
      background: [250, 0, 250],
      foregroundPixels: raw.foregroundPixels,
      bbox: raw.bbox,
      leftRows: raw.leftRows,
      rightRows: raw.rightRows,
      source: 'synthetic-mask',
    },
    viewport: { width: 100, height: 3, dpr: 1, gate: true },
  });
  // Fringes are 5, 20, 5, 20 -> p95 (nearest rank) is 20, median 12.5.
  assert.strictEqual(report.p95, 20);
  assert.strictEqual(report.median, 12.5);
  assert.strictEqual(report.samples, 4);
  assert.strictEqual(report.leftSamples, 2);
  assert.strictEqual(report.rightSamples, 2);
  assert.strictEqual(report.meanCoverage, 0.486667);
  assert.deepStrictEqual(report.bbox, { x: 0, y: 0, w: 100, h: 2 });
  assert.strictEqual(report.pass, true);
});

test('row-pattern percentile: fringes 1..20 give p95 19 and gate pass', () => {
  const leftRows = Array.from({ length: 20 }, (_, i) => [0, i + 1]);
  const raw = {
    width: 100,
    height: 20,
    background: [255, 0, 255],
    foregroundPixels: 100,
    bbox: { x: 0, y: 0, w: 30, h: 20 },
    leftRows,
    rightRows: [],
    source: 'synthetic-rows',
  };
  const report = summarizeViewport({
    name: 'synthetic',
    png: null,
    raw,
    viewport: { width: 100, height: 20, dpr: 1, gate: true },
  });
  assert.strictEqual(report.samples, 20);
  assert.strictEqual(report.p95, 19);
  assert.strictEqual(report.median, 10.5);
  assert.strictEqual(report.pass, true);
});

test('all-background image has no samples and fails the gate cleanly', () => {
  const width = 64;
  const height = 32;
  const rgba = solidRect(width, height, null, [250, 0, 250]);
  const raw = measurePixels({ rgba, width, height });
  assert.deepStrictEqual(raw.bbox, null);
  assert.strictEqual(raw.foregroundPixels, 0);
  const report = summarizeViewport({
    name: 'synthetic',
    png: null,
    raw,
    viewport: { width, height, dpr: 1, gate: true },
  });
  assert.strictEqual(report.p95, null);
  assert.strictEqual(report.samples, 0);
  assert.strictEqual(report.meanCoverage, 0);
  assert.strictEqual(report.pass, false);
});

test('measurePixels end-to-end: sampled background, fringe 5/6, bbox, coverage', () => {
  const width = 100;
  const height = 100;
  const rgba = solidRect(width, height, null, [250, 0, 250]);
  const cream = [240, 220, 200];
  for (let y = 20; y <= 79; y++) {
    for (const x of [5, 6, 95]) paint(rgba, width, x, y, cream);
    for (let x = 10; x <= 89; x++) paint(rgba, width, x, y, cream);
  }

  const raw = measurePixels({ rgba, width, height });
  assert.deepStrictEqual(raw.background, [250, 0, 250]);
  assert.deepStrictEqual(raw.leftRows, Array.from({ length: 60 }, () => [5, 10]));
  assert.deepStrictEqual(raw.rightRows, Array.from({ length: 60 }, () => [95, 89]));
  assert.deepStrictEqual(raw.bbox, { x: 5, y: 20, w: 91, h: 60 });
  assert.strictEqual(raw.foregroundPixels, 83 * 60);

  const report = summarizeViewport({
    name: 'synthetic',
    png: null,
    raw,
    viewport: { width: 100, height: 100, dpr: 1, gate: true },
  });
  assert.strictEqual(report.p95, 6);
  assert.strictEqual(report.median, 5.5);
  assert.strictEqual(report.samples, 120);
  assert.strictEqual(report.meanCoverage, 0.498);
  assert.deepStrictEqual(report.backgroundSampled, [250, 0, 250]);
});

test('desktop viewport is gated and phone is recorded only', () => {
  assert.strictEqual(VIEWPORTS.desktop.width, 1280);
  assert.strictEqual(VIEWPORTS.desktop.height, 800);
  assert.strictEqual(VIEWPORTS.desktop.dpr, 1);
  assert.strictEqual(VIEWPORTS.desktop.gate, true);
  assert.strictEqual(VIEWPORTS.phone.width, 390);
  assert.strictEqual(VIEWPORTS.phone.height, 844);
  assert.strictEqual(VIEWPORTS.phone.dpr, 2);
  assert.strictEqual(VIEWPORTS.phone.gate, false);
});

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} synthetic fringe checks passed`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
