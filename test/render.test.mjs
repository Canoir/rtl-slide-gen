import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { validateDeck } from '../src/schema.mjs';
import { renderDeckToFiles } from '../src/chrome.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CLI_PATH = path.join(ROOT, 'bin/rtl-slide-gen.mjs');

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8);
  assert.deepEqual(
    sig,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    `${filePath} must be a valid PNG`
  );
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('CLI prints version and validates with --dry-run without spawning Chrome', () => {
  const versionOut = execFileSync(process.execPath, [CLI_PATH, '--version'], { encoding: 'utf8' });
  assert.match(versionOut.trim(), /^\d+\.\d+\.\d+$/);

  const dryOut = execFileSync(
    process.execPath,
    [CLI_PATH, '--input', path.join(ROOT, 'examples/persian-carousel.json'), '--dry-run', '--chrome', '/nonexistent/chrome'],
    { encoding: 'utf8' }
  );
  const parsed = JSON.parse(dryOut);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.dir, 'rtl');
  assert.equal(parsed.dimensions, '1080x1350');
});

test('renders Persian RTL carousel to exact 1080x1350 PNG series', async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-ig-'));
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'examples/persian-carousel.json'), 'utf8')
    );
    const deck = validateDeck(raw);
    const result = await renderDeckToFiles({ deck, outputDir: outDir, baseName: 'persian-carousel' });

    assert.equal(result.format, 'instagram-carousel');
    assert.equal(result.slideCount, deck.slides.length);
    assert.equal(result.files.length, deck.slides.length);

    for (const file of result.files) {
      assert.equal(fs.existsSync(file), true, `missing rendered PNG ${file}`);
      assert.deepEqual(readPngDimensions(file), { width: 1080, height: 1350 });
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('renders LinkedIn PDF carousel to valid multi-page PDF', async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-li-'));
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/linkedin-pdf.json'), 'utf8'));
    const deck = validateDeck(raw);
    const result = await renderDeckToFiles({ deck, outputDir: outDir, baseName: 'linkedin-pdf' });

    assert.equal(result.files.length, 1);
    const pdfPath = result.files[0];
    assert.ok(pdfPath.endsWith('.pdf'));
    const buf = fs.readFileSync(pdfPath);
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(buf.length > 5000, 'PDF should contain rendered slide content');
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('renders gallery slide with relative local images via CLI to valid PDF', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-gallery-cli-'));
  try {
    const pixelPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0sQAAAAASUVORK5CYII=',
      'base64'
    );
    fs.writeFileSync(path.join(tmpDir, 'shot-a.png'), pixelPng);
    fs.writeFileSync(path.join(tmpDir, 'shot-b.png'), pixelPng);

    const deckPath = path.join(tmpDir, 'gallery-deck.json');
    fs.writeFileSync(
      deckPath,
      JSON.stringify({
        format: 'linkedin-pdf',
        theme: 'ink',
        lang: 'en',
        slides: [
          {
            type: 'gallery',
            label: 'Captures',
            title: 'Two Local Captures',
            images: [
              { src: './shot-a.png', caption: 'Shot A' },
              { src: './shot-b.png', caption: 'Shot B' },
            ],
          },
        ],
      })
    );

    const outDir = path.join(tmpDir, 'out');
    const stdout = execFileSync(
      process.execPath,
      [CLI_PATH, '--input', deckPath, '--out', outDir],
      { encoding: 'utf8' }
    );
    const pdfPath = path.join(outDir, 'gallery-deck.pdf');
    assert.match(stdout, /gallery-deck\.pdf/);
    assert.equal(fs.existsSync(pdfPath), true);
    const buf = fs.readFileSync(pdfPath);
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(buf.length > 5000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('renders X visual card via CLI to exact 1200x675 PNG', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-x-'));
  try {
    const stdout = execFileSync(
      process.execPath,
      [CLI_PATH, '--input', path.join(ROOT, 'examples/x-card.json'), '--out', outDir],
      { encoding: 'utf8' }
    );
    assert.match(stdout, /x-card\.png/);
    assert.deepEqual(readPngDimensions(path.join(outDir, 'x-card.png')), { width: 1200, height: 675 });
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('CLI fails fast on malformed deck JSON without spawning Chrome', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-bad-'));
  try {
    const badPath = path.join(tmpDir, 'bad.json');
    fs.writeFileSync(
      badPath,
      JSON.stringify({ format: 'instagram-carousel', theme: 'paper', lang: 'fa', slides: [] })
    );
    const res = spawnSync(
      process.execPath,
      [CLI_PATH, '--input', badPath, '--out', tmpDir, '--chrome', '/nonexistent/chrome'],
      { encoding: 'utf8' }
    );
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /DeckValidationError|slides/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('cleans up Chrome child process and temp profile dir on timeout', async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-timeout-'));
  const observed = { childPid: null, userDataDir: null };
  try {
    const deck = validateDeck({
      format: 'x-card',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'point', title: 'Timeout Check', body: 'Force tight timeout.' }],
    });

    await assert.rejects(
      () =>
        renderDeckToFiles({
          deck,
          outputDir: outDir,
          baseName: 'timeout-check',
          timeoutMs: 10,
          onSpawn: ({ pid, userDataDir }) => {
            observed.childPid = pid;
            observed.userDataDir = userDataDir;
          },
        }),
      /timed out|timeout|exited/i
    );

    assert.ok(observed.userDataDir, 'expected temp userDataDir to be created');
    assert.equal(fs.existsSync(observed.userDataDir), false, 'temp userDataDir must be cleaned up');
    if (observed.childPid) {
      let alive = true;
      try {
        process.kill(observed.childPid, 0);
      } catch {
        alive = false;
      }
      assert.equal(alive, false, `Chrome PID ${observed.childPid} should not survive after failure`);
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});
