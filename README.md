# rtl-slide-gen

Zero-dependency Node.js CLI that turns plain JSON decks into crisp Persian/Arabic/Hebrew **RTL** and English **LTR** social carousels (PNG series), LinkedIn PDF documents, and X visual cards using your local Chrome/Chromium over CDP.

No Playwright, no Puppeteer, no Canvas binaries, no external font CDNs.

## The Problem

1. General design tools break Persian/Arabic shaping, punctuation order, and mixed LTR code snippets inside RTL paragraphs.
2. Pulling headless browser frameworks adds hundreds of megabytes just to screenshot a few local HTML slides.

`rtl-slide-gen` validates a small JSON deck, renders offline HTML with strict bidi isolation (`unicode-bidi: plaintext` + `dir="ltr"` code frames), drives your installed Chrome/Chromium over WebSocket CDP (`node` built-in `WebSocket`), and cleans up every temp profile and child process afterward.

## 60-Second Quickstart

Requires **Node.js 22+** and local **Google Chrome / Chromium**.

```bash
# Validate a deck without spawning Chrome
npx rtl-slide-gen --input examples/persian-carousel.json --dry-run

# Render PNG slides
npx rtl-slide-gen --input examples/persian-carousel.json --out ./out/ig

# Render a multi-page LinkedIn PDF
npx rtl-slide-gen --input examples/linkedin-pdf.json --out ./out/li

# Render a 1200x675 X card
npx rtl-slide-gen --input examples/x-card.json --out ./out/x
```

From a local clone:

```bash
git clone https://github.com/Canoir/rtl-slide-gen.git
cd rtl-slide-gen
node bin/rtl-slide-gen.mjs --input examples/persian-carousel.json --out ./out/ig
```

## Supported Formats

| Format | Dimensions | Output | Max Slides |
| --- | --- | --- | --- |
| `instagram-carousel` | `1080x1350` | `slide-01.png` ... | 10 |
| `linkedin-pdf` | `1080x1350` | `<name>.pdf` | 15 |
| `x-card` | `1200x675` | `<name>.png` | 1 |
| `x-card-square` | `1080x1080` | `<name>.png` | 1 |

## Slide Types & Themes

- **Themes:** `paper` (warm light) and `ink` (dark editorial). Tokens are documented in [DESIGN.md](DESIGN.md).
- **Slide types:** `cover`, `point`, `steps`, `code`, `compare`, `gallery`, `outro`. The `gallery` type embeds 1 to 2 local image files (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`) inline as offline data URIs, resolved relative to the deck JSON directory.
- **Automatic RTL detection:** `lang` values `fa`, `ar`, `he`, `ur` default `dir` to `rtl` (override explicitly with `"dir": "ltr"` or `"rtl"`). Persian decks format slide counters and step numbers with Persian digits (`۰۱ از ۰۶`).

## Custom Local Fonts (Offline)

Pass `--fonts-dir /path/to/woff2` containing local `.woff2` files (`Vazirmatn`, `IBM Plex Sans`, `JetBrains Mono`, `Inter`, `Noto Kufi Arabic`, or `Noto Sans Arabic`). Files are embedded inline as base64 `@font-face` rules so renders stay deterministic offline.

## CLI Options

```text
-i, --input <path>   Path to slide deck JSON file (required)
-o, --out <dir>      Output directory (default: ./rendered/<deck-name>/)
--chrome <path>      Override Chrome/Chromium executable path (or set CHROME_PATH)
--fonts-dir <dir>    Optional directory of local .woff2 fonts to embed offline
--dry-run            Validate deck JSON and print plan without spawning Chrome
-v, --version        Print version
-h, --help           Show help message
```

## Programmatic API

```js
import { validateDeck, renderDeckToFiles } from 'rtl-slide-gen';

const deck = validateDeck({
  format: 'x-card',
  theme: 'ink',
  lang: 'en',
  author: 'Your Name',
  handle: '@handle',
  slides: [
    {
      type: 'point',
      label: 'Engineering Note',
      title: 'Keep code blocks strictly LTR',
      body: 'Isolate prose bidi direction so inline commands never scramble punctuation.',
    },
  ],
});

const { files } = await renderDeckToFiles({ deck, outputDir: './out', baseName: 'card' });
console.log(files);
```

## Trade-offs and Limits

- Requires a local Chrome or Chromium binary (Linux, macOS, and Windows default paths are checked; pass `--chrome` or `CHROME_PATH` for custom installs).
- Uses system Arabic/Latin/monospace fallbacks when `--fonts-dir` is omitted, so exact glyph metrics vary slightly across machines unless you pin local `.woff2` files.
- Intentionally covers static PNG carousels, PDF decks, and social cards (no video/Reel encoding).

## Tests

```bash
npm test
```

## License

MIT
