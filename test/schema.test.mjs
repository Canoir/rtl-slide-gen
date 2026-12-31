import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateDeck, DeckValidationError, FORMATS } from '../src/schema.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('validates instagram-carousel fa deck and infers rtl + 1080x1350 dimensions', () => {
  const deck = validateDeck({
    format: 'instagram-carousel',
    theme: 'paper',
    lang: 'fa',
    slides: [
      { type: 'cover', title: 'عنوان نمونه', subtitle: 'زیرعنوان' },
      { type: 'outro', title: 'پایان', body: 'متن پایانی' },
    ],
  });

  assert.equal(deck.dir, 'rtl');
  assert.equal(deck.width, 1080);
  assert.equal(deck.height, 1350);
  assert.equal(deck.outputMode, 'png-series');
  assert.equal(deck.author, '');
  assert.equal(FORMATS['instagram-carousel'].width, 1080);
});

test('validates linkedin-pdf en deck with ltr and pdf outputMode', () => {
  const deck = validateDeck({
    format: 'linkedin-pdf',
    theme: 'ink',
    lang: 'en',
    slides: [
      { type: 'cover', title: 'Headline' },
      { type: 'point', title: 'Point', body: 'Concrete details.' },
    ],
  });

  assert.equal(deck.dir, 'ltr');
  assert.equal(deck.width, 1080);
  assert.equal(deck.height, 1350);
  assert.equal(deck.outputMode, 'pdf');
});

test('validates all bundled example JSON files cleanly', () => {
  const examples = [
    'examples/persian-carousel.json',
    'examples/linkedin-pdf.json',
    'examples/x-card.json',
  ];
  for (const rel of examples) {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    const normalized = validateDeck(raw);
    assert.ok(normalized.slides.length >= 1, `${rel} should normalize slides`);
  }
});

test('rejects malformed decks with DeckValidationError', () => {
  const badCases = [
    null,
    {},
    { format: 'tiktok-reel', theme: 'paper', lang: 'fa', slides: [{ type: 'cover', title: 'x' }] },
    { format: 'instagram-carousel', theme: 'neon', lang: 'fa', slides: [{ type: 'cover', title: 'x' }] },
    { format: 'instagram-carousel', theme: 'paper', lang: 'fa', slides: [] },
    { format: 'instagram-carousel', theme: 'paper', lang: 'fa', slides: [{ type: 'unknown', title: 'x' }] },
    { format: 'instagram-carousel', theme: 'paper', lang: 'fa', slides: [{ type: 'cover' }] },
    { format: 'instagram-carousel', theme: 'paper', lang: 'fa', slides: [{ type: 'code', title: 'Code' }] },
    {
      format: 'instagram-carousel',
      theme: 'paper',
      lang: 'fa',
      slides: [{ type: 'compare', title: 'Cmp', left: { heading: 'A', points: [] } }],
    },
    { format: 'instagram-carousel', theme: 'paper', lang: 'fa', slides: [{ type: 'steps', title: 'Steps', items: [] }] },
    {
      format: 'x-card',
      theme: 'ink',
      lang: 'en',
      slides: [
        { type: 'point', title: 'One', body: 'A' },
        { type: 'point', title: 'Two', body: 'B' },
      ],
    },
    { format: 'linkedin-pdf', theme: 'ink', lang: 'en', slides: [{ type: 'gallery', title: 'Empty', images: [] }] },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [
        {
          type: 'gallery',
          title: 'Too many',
          images: [{ src: 'a.png' }, { src: 'b.png' }, { src: 'c.png' }],
        },
      ],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Remote URL', images: [{ src: 'https://example.com/a.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Protocol-relative URL', images: [{ src: '//example.com/a.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'FTP URL', images: [{ src: 'ftp://example.com/a.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Blob URL', images: [{ src: 'blob:https://example.com/a.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'File URL', images: [{ src: 'file:///tmp/a.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Short scheme URL', images: [{ src: 'a://host/a.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Query suffix', images: [{ src: './a.png?v=1' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Hash suffix', images: [{ src: './a.png#frag' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Data URI', images: [{ src: 'data:image/png;base64,AA==' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Bad ext', images: [{ src: 'notes.txt' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Bare dotfile', images: [{ src: '.png' }] }],
    },
    {
      format: 'linkedin-pdf',
      theme: 'ink',
      lang: 'en',
      slides: [{ type: 'gallery', title: 'Nested dotfile', images: [{ src: 'dir/.png' }] }],
    },
  ];

  for (const bad of badCases) {
    assert.throws(
      () => validateDeck(bad),
      (err) => err instanceof DeckValidationError && err.message.length > 5,
      `expected DeckValidationError for ${JSON.stringify(bad)}`
    );
  }
});

test('validates gallery slide with 1 or 2 local images', () => {
  const deck = validateDeck({
    format: 'linkedin-pdf',
    theme: 'ink',
    lang: 'en',
    slides: [
      {
        type: 'gallery',
        label: 'Screenshots',
        title: 'Dark and Light',
        caption: 'Captured from synthetic preview.',
        images: [
          { src: './shot-dark.png', caption: 'Dark theme' },
          { src: './shot-light.webp', caption: 'Light theme', alt: 'Light UI' },
        ],
      },
    ],
  });

  assert.equal(deck.slides[0].type, 'gallery');
  assert.equal(deck.slides[0].images.length, 2);
  assert.equal(deck.slides[0].images[0].alt, 'Dark theme');
  assert.equal(deck.slides[0].images[1].alt, 'Light UI');

  const winDeck = validateDeck({
    format: 'linkedin-pdf',
    theme: 'ink',
    lang: 'en',
    slides: [
      {
        type: 'gallery',
        title: 'Windows local paths',
        images: [
          { src: 'C:\\slides\\shot-dark.png' },
          { src: 'D:/slides/shot-light.png' },
        ],
      },
    ],
  });
  assert.equal(winDeck.slides[0].images.length, 2);
});
