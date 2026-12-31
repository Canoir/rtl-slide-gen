# Editorial Visual System (`DESIGN.md`)

`rtl-slide-gen` ships two print-inspired, high-contrast themes tuned for technical builders publishing RTL (Persian, Arabic, Hebrew, Urdu) and LTR carousels, PDFs, and social cards.

## Core Design Choices

- **Two matte themes (`paper` and `ink`):** Warm paper (`#F6F3EC`) and deep charcoal (`#121417`) stay readable on mobile screens and avoid noisy neon gradients.
- **Single terracotta accent (`#B84A24` on `paper`, `#E37B52` on `ink`):** Passes WCAG AA contrast and highlights only slide rules, indices, and focal markers.
- **Strict bidi isolation:** Mixed RTL prose uses `unicode-bidi: plaintext`, while `<pre class="code-block" dir="ltr">` locks code snippets to left-to-right monospace without scrambling punctuation or operators.
- **Offline deterministic fonts:** Uses installed system Arabic/Latin/mono fallbacks by default, or embeds local `.woff2` files via `--fonts-dir` with zero external CDN requests.
- **Seven structured slide layouts:** `cover`, `point`, `steps`, `code`, `compare`, `gallery`, and `outro` keep multi-slide decks varied instead of repeating one centered box.

## Theme Tokens

### `paper` (Light)
- `--bg`: `#F6F3EC`
- `--surface`: `#ECE6DA`
- `--code-bg`: `#191B20`
- `--ink`: `#17181C`
- `--muted`: `#4B4E57`
- `--border`: `#D4CCBE`
- `--accent`: `#B84A24`

### `ink` (Dark)
- `--bg`: `#121417`
- `--surface`: `#1B1E24`
- `--code-bg`: `#0B0D10`
- `--ink`: `#F3F1EA`
- `--muted`: `#A8AEB8`
- `--border`: `#2C313A`
- `--accent`: `#E37B52`
