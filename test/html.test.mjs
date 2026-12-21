import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDeck } from '../src/schema.mjs';
import { escapeHtml, renderSlideHtml, renderDeckPrintHtml } from '../src/html.mjs';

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
