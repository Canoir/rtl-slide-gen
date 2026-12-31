import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateDeck } from '../src/schema.mjs';
import {
  escapeHtml,
  stripLeadingStepPrefix,
  loadImageDataUri,
  renderSlideHtml,
  renderDeckPrintHtml,
} from '../src/html.mjs';

test('escapeHtml neutralizes tags, ampersands, and quotes', () => {
  assert.equal(
    escapeHtml('<script>alert("a&b")</script> & \'test\''),
    '&lt;script&gt;alert(&quot;a&amp;b&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
  );
});

test('renders Persian RTL slide with escaped LTR code block and bidi isolation', () => {
  const deck = validateDeck({
    format: 'instagram-carousel',
    theme: 'paper',
    lang: 'fa',
    author: 'Example',
    handle: '@example',
    slides: [
      {
        type: 'code',
        label: 'کد واقعی',
        title: 'تست تگ <div> داخل فارسی با npm test',
        caption: 'ترکیب متن فارسی با دستور git status && npm test',
        language: 'html',
        code: '<script>const ok = a && b;</script>',
      },
    ],
  });

  const html = renderSlideHtml(deck, 0);
  assert.match(html, /<html lang="fa" dir="rtl">/);
  assert.match(html, /unicode-bidi:\s*plaintext/);
  assert.match(html, /<pre class="code-block" dir="ltr">/);
  assert.ok(html.includes('&lt;script&gt;const ok = a &amp;&amp; b;&lt;/script&gt;'));
  assert.ok(!html.includes('<script>const ok'));
});

test('handles long Persian copy and unbroken URLs safely', () => {
  const longText = 'این یه متن خیلی طولانیه برای تست رپ شدن در عرض اسلاید '.repeat(12);
  const longUrl = 'https://example.com/' + 'very-long-segment-'.repeat(8);
  const deck = validateDeck({
    format: 'instagram-carousel',
    theme: 'ink',
    lang: 'fa',
    slides: [
      {
        type: 'point',
        title: 'تست سرریز متن',
        body: `${longText} ${longUrl}`,
      },
    ],
  });

  const html = renderSlideHtml(deck, 0);
  assert.match(html, /overflow-wrap:\s*anywhere/);
  assert.match(html, /overflow:\s*hidden/);
  assert.ok(html.includes(longUrl));
  assert.ok(!html.includes('<footer class="slide-footer">'));
});

test('renders offline-safe HTML with zero external assets and proper PDF @page', () => {
  const deck = validateDeck({
    format: 'linkedin-pdf',
    theme: 'ink',
    lang: 'en',
    slides: [
      { type: 'cover', title: 'Systems Beat Prompts' },
      { type: 'outro', title: 'End', body: 'Summary line.' },
    ],
  });

  const singleHtml = renderSlideHtml(deck, 0);
  const printHtml = renderDeckPrintHtml(deck);

  assert.doesNotMatch(singleHtml, /https?:\/\/fonts\.googleapis\.com/i);
  assert.doesNotMatch(printHtml, /https?:\/\/cdn\./i);
  assert.match(printHtml, /@page\s*\{\s*size:\s*1080px\s+1350px;\s*margin:\s*0;\s*\}/);
  assert.equal((printHtml.match(/class="slide-canvas/g) || []).length, 2);
});

test('stripLeadingStepPrefix removes duplicate Latin and Persian ordinal prefixes safely', () => {
  assert.equal(stripLeadingStepPrefix('1. Run red test'), 'Run red test');
  assert.equal(stripLeadingStepPrefix('02) Inspect diff'), 'Inspect diff');
  assert.equal(stripLeadingStepPrefix('3: Verify state'), 'Verify state');
  assert.equal(stripLeadingStepPrefix('4- Ship'), 'Ship');
  assert.equal(stripLeadingStepPrefix('۱. تست شکست بخوره'), 'تست شکست بخوره');
  assert.equal(stripLeadingStepPrefix('۰۲) بررسی خروجی'), 'بررسی خروجی');

  assert.equal(stripLeadingStepPrefix('2026 roadmap'), '2026 roadmap');
  assert.equal(stripLeadingStepPrefix('3.14 benchmark'), '3.14 benchmark');
  assert.equal(stripLeadingStepPrefix('24/7 checks'), '24/7 checks');
  assert.equal(stripLeadingStepPrefix('100% local'), '100% local');
  assert.equal(stripLeadingStepPrefix('1.'), '1.');

  const deck = validateDeck({
    format: 'instagram-carousel',
    theme: 'paper',
    lang: 'fa',
    slides: [
      {
        type: 'steps',
        title: 'مراحل بررسی',
        items: [{ title: '۱. تست شکست بخوره', detail: 'قبل از تغییر کد' }],
      },
    ],
  });

  const html = renderSlideHtml(deck, 0);
  assert.ok(html.includes('<span class="step-num">۰۱</span>'));
  assert.ok(html.includes('<div class="step-title mixed-text">تست شکست بخوره</div>'));
  assert.ok(!html.includes('۱. تست شکست بخوره'));
});

test('renders gallery slide with inlined offline data URI and rejects missing files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-gallery-html-'));
  try {
    const pixelPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0sQAAAAASUVORK5CYII=',
      'base64'
    );
    fs.writeFileSync(path.join(tmpDir, 'sample.png'), pixelPng);

    const dataUri = loadImageDataUri('./sample.png', tmpDir);
    assert.match(dataUri, /^data:image\/png;base64,/);

    const deck = validateDeck({
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [
        {
          type: 'gallery',
          label: 'Preview',
          title: 'Synthetic Capture',
          caption: 'Offline inline image test',
          images: [{ src: './sample.png', caption: 'Caption <escaped>', alt: 'Alt "safe"' }],
        },
      ],
    });

    const html = renderSlideHtml(deck, 0, { baseDir: tmpDir });
    assert.ok(html.includes('class="gallery-grid count-1"'));
    assert.ok(html.includes('src="data:image/png;base64,'));
    assert.ok(html.includes('Caption &lt;escaped&gt;'));
    assert.ok(html.includes('alt="Alt &quot;safe&quot;"'));
    assert.doesNotMatch(html, /https?:\/\//i);

    assert.throws(() => loadImageDataUri('./does-not-exist.png', tmpDir), /Image file not found/i);
    fs.writeFileSync(path.join(tmpDir, 'notes.txt'), 'not an image');
    assert.throws(() => loadImageDataUri('./notes.txt', tmpDir), /Unsupported image extension/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
