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
  ];

  for (const bad of badCases) {
    assert.throws(
      () => validateDeck(bad),
      (err) => err instanceof DeckValidationError && err.message.length > 5,
      `expected DeckValidationError for ${JSON.stringify(bad)}`
    );
  }
});
