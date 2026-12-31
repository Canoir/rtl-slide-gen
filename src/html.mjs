import fs from 'node:fs';
import path from 'node:path';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

const IMAGE_MIME_BY_EXT = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
});

export function loadImageDataUri(src, baseDir = process.cwd()) {
  const resolved = path.isAbsolute(src) ? src : path.resolve(baseDir, src);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`Image file not found: ${resolved}`);
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = IMAGE_MIME_BY_EXT[ext];
  if (!mime) {
    throw new Error(`Unsupported image extension "${ext}" for ${resolved}`);
  }
  const data = fs.readFileSync(resolved).toString('base64');
  return `data:${mime};base64,${data}`;
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatNumber(num, lang, padTwo = false) {
  const raw = padTwo ? String(num).padStart(2, '0') : String(num);
  if (lang.startsWith('fa')) {
    return raw.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
  }
  return raw;
}

/**
 * Load optional local `.woff2` fonts from a directory as inline `@font-face` rules
 * so rendering stays 100% offline and deterministic.
 */
export function loadLocalFontFacesCss(fontsDir) {
  if (!fontsDir || !fs.existsSync(fontsDir)) return '';
  const files = fs.readdirSync(fontsDir).filter((f) => f.toLowerCase().endsWith('.woff2'));
  const rules = [];
  for (const file of files) {
    const lower = file.toLowerCase();
    let family = null;
    if (lower.includes('vazirmatn')) family = 'Vazirmatn';
    else if (lower.includes('jetbrains')) family = 'JetBrains Mono';
    else if (lower.includes('ibmplex')) family = 'IBM Plex Sans';
    else if (lower.includes('inter')) family = 'Inter';
    else if (lower.includes('notokufi')) family = 'Noto Kufi Arabic';
    else if (lower.includes('notosansarabic')) family = 'Noto Sans Arabic';
    if (!family) continue;

    const weight =
      lower.includes('bold') || lower.includes('700')
        ? 700
        : lower.includes('medium') || lower.includes('500')
          ? 500
          : 400;
    const data = fs.readFileSync(path.join(fontsDir, file)).toString('base64');
    rules.push(`@font-face {
  font-family: '${family}';
  font-style: normal;
  font-weight: ${weight};
  font-display: block;
  src: url('data:font/woff2;base64,${data}') format('woff2');
}`);
  }
  return rules.join('\n');
}

function buildStyles(deck, fontFacesCss, isPrintDoc) {
  const isRtl = deck.dir === 'rtl';
  const isLandscape = deck.width > deck.height;
  const isSquare = deck.width === deck.height;

  const displayFont = isRtl
    ? "'Vazirmatn', 'Noto Kufi Arabic', 'Noto Sans Arabic', sans-serif"
    : "'IBM Plex Sans', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";

  const bodyFont = isRtl
    ? "'Vazirmatn', 'Noto Sans Arabic', 'Noto Naskh Arabic', sans-serif"
    : "'IBM Plex Sans', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";

  const monoFont = "'JetBrains Mono', 'DejaVu Sans Mono', monospace";

  const padY = isLandscape ? 48 : isSquare ? 60 : 72;
  const padX = isLandscape ? 64 : 72;

  const pageCss = isPrintDoc
    ? `@page { size: ${deck.width}px ${deck.height}px; margin: 0; }
.slide-canvas { break-after: page; page-break-after: always; }
.slide-canvas:last-child { break-after: auto; page-break-after: auto; }`
    : '';

  return `
${fontFacesCss}

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

:root {
  --display-font: ${displayFont};
  --body-font: ${bodyFont};
  --mono-font: ${monoFont};
  --line-height-body: ${isRtl ? '1.78' : '1.52'};
  --line-height-title: ${isRtl ? '1.38' : '1.14'};
}

html, body {
  width: ${deck.width}px;
  margin: 0;
  padding: 0;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.theme-paper {
  --bg: #F6F3EC;
  --surface: #ECE6DA;
  --surface-strong: #E4DDD0;
  --code-bg: #191B20;
  --code-ink: #F1EFEA;
  --code-muted: #9FA6B2;
  --ink: #17181C;
  --muted: #4B4E57;
  --border: #D4CCBE;
  --accent: #B84A24;
}

.theme-ink {
  --bg: #121417;
  --surface: #1B1E24;
  --surface-strong: #232730;
  --code-bg: #0B0D10;
  --code-ink: #F1EFEA;
  --code-muted: #9FA6B2;
  --ink: #F3F1EA;
  --muted: #A8AEB8;
  --border: #2C313A;
  --accent: #E37B52;
}

${pageCss}

.slide-canvas {
  width: ${deck.width}px;
  height: ${deck.height}px;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--body-font);
  padding: ${padY}px ${padX}px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
  position: relative;
}

.slide-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-shrink: 0;
  min-height: 36px;
}

.top-label {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-size: ${isLandscape ? '18px' : '22px'};
  font-weight: 700;
  color: var(--accent);
  unicode-bidi: plaintext;
}

.top-rule {
  display: inline-block;
  width: 28px;
  height: 3px;
  background: var(--accent);
  flex-shrink: 0;
}

.slide-counter {
  font-size: ${isLandscape ? '18px' : '22px'};
  font-weight: 600;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.slide-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: ${isLandscape ? '22px' : '32px'};
  padding: ${isLandscape ? '18px 0' : '32px 0'};
}

.mixed-text {
  unicode-bidi: plaintext;
  overflow-wrap: anywhere;
  word-break: normal;
}

.layout-cover .cover-title {
  font-family: var(--display-font);
  font-size: ${isLandscape ? '54px' : isRtl ? '64px' : '72px'};
  font-weight: 700;
  line-height: var(--line-height-title);
  letter-spacing: ${isRtl ? '0' : '-0.025em'};
  color: var(--ink);
}

.layout-cover .cover-accent-bar {
  width: 96px;
  height: 6px;
  background: var(--accent);
}

.layout-cover .cover-subtitle {
  font-size: ${isLandscape ? '24px' : '31px'};
  line-height: var(--line-height-body);
  color: var(--muted);
  max-width: 92%;
}

.layout-cover .cover-hint {
  margin-top: 8px;
  font-size: 22px;
  font-weight: 700;
  color: var(--accent);
}

.section-title {
  font-family: var(--display-font);
  font-size: ${isLandscape ? '42px' : isRtl ? '50px' : '54px'};
  font-weight: 700;
  line-height: var(--line-height-title);
  letter-spacing: ${isRtl ? '0' : '-0.02em'};
  color: var(--ink);
}

.point-copy {
  font-size: ${isLandscape ? '25px' : '31px'};
  line-height: var(--line-height-body);
  color: var(--ink);
}

.point-bullets {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 4px;
}

.point-bullets li {
  display: flex;
  align-items: baseline;
  gap: 16px;
  font-size: ${isLandscape ? '22px' : '27px'};
  line-height: var(--line-height-body);
  color: var(--ink);
}

.bullet-mark {
  width: 10px;
  height: 10px;
  background: var(--accent);
  flex-shrink: 0;
  transform: translateY(-3px);
}

.point-note {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 20px 24px;
  font-size: ${isLandscape ? '20px' : '24px'};
  line-height: var(--line-height-body);
  color: var(--muted);
}

.steps-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0;
  border-top: 1px solid var(--border);
}

.step-row {
  display: flex;
  align-items: flex-start;
  gap: 24px;
  padding: ${isLandscape ? '16px 0' : '24px 0'};
  border-bottom: 1px solid var(--border);
}

.step-num {
  font-family: var(--display-font);
  font-size: ${isLandscape ? '26px' : '32px'};
  font-weight: 700;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
  min-width: 52px;
  flex-shrink: 0;
}

.step-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.step-title {
  font-family: var(--display-font);
  font-size: ${isLandscape ? '24px' : '29px'};
  font-weight: 700;
  color: var(--ink);
  line-height: 1.35;
}

.step-detail {
  font-size: ${isLandscape ? '20px' : '25px'};
  line-height: var(--line-height-body);
  color: var(--muted);
}

.code-caption {
  font-size: ${isLandscape ? '21px' : '26px'};
  line-height: var(--line-height-body);
  color: var(--muted);
}

.code-frame {
  background: var(--code-bg);
  color: var(--code-ink);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}

.code-meta {
  display: flex;
  justify-content: flex-end;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-family: var(--mono-font);
  font-size: 16px;
  color: var(--code-muted);
  direction: ltr;
}

.code-block {
  font-family: var(--mono-font);
  font-size: ${isLandscape ? '19px' : '22px'};
  line-height: 1.62;
  padding: 24px 26px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  text-align: left;
  direction: ltr;
  color: var(--code-ink);
}

.compare-grid {
  display: grid;
  grid-template-columns: ${isLandscape ? '1fr 1fr' : '1fr'};
  gap: 24px;
}

.compare-panel {
  border-radius: 12px;
  padding: 28px 30px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.compare-panel.is-left {
  background: var(--surface);
  border: 1px solid var(--border);
}

.compare-panel.is-right {
  background: var(--bg);
  border: 2px solid var(--accent);
}

.compare-heading {
  font-family: var(--display-font);
  font-size: ${isLandscape ? '23px' : '28px'};
  font-weight: 700;
  color: var(--ink);
}

.compare-panel.is-right .compare-heading {
  color: var(--accent);
}

.compare-points {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.compare-points li {
  font-size: ${isLandscape ? '20px' : '25px'};
  line-height: var(--line-height-body);
  color: var(--ink);
  display: flex;
  gap: 12px;
  align-items: baseline;
}

.compare-marker {
  font-family: var(--mono-font);
  font-weight: 700;
  color: var(--muted);
  flex-shrink: 0;
}

.compare-panel.is-right .compare-marker {
  color: var(--accent);
}

.layout-gallery {
  gap: ${isLandscape ? '14px' : '18px'};
  padding: ${isLandscape ? '12px 0' : '18px 0'};
}

.layout-gallery .section-title {
  font-size: ${isLandscape ? '34px' : isRtl ? '40px' : '42px'};
}

.gallery-intro {
  font-size: ${isLandscape ? '19px' : '23px'};
  line-height: var(--line-height-body);
  color: var(--muted);
}

.gallery-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: ${isLandscape ? '16px' : '18px'};
  width: 100%;
}

.gallery-grid.count-2 {
  grid-template-columns: ${isLandscape ? '1fr 1fr' : '1fr'};
}

.gallery-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.gallery-media {
  width: 100%;
  height: ${isLandscape ? '290px' : isSquare ? '540px' : '680px'};
  background: var(--code-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.gallery-grid.count-2 .gallery-media {
  height: ${isLandscape ? '290px' : isSquare ? '275px' : '388px'};
}

.gallery-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.gallery-caption {
  padding: ${isLandscape ? '10px 14px' : '12px 18px'};
  border-top: 1px solid var(--border);
  font-size: ${isLandscape ? '16px' : '19px'};
  font-weight: 600;
  line-height: 1.4;
  color: var(--ink);
}

.layout-outro .outro-title {
  font-family: var(--display-font);
  font-size: ${isLandscape ? '44px' : isRtl ? '54px' : '58px'};
  font-weight: 700;
  line-height: var(--line-height-title);
  color: var(--ink);
}

.layout-outro .outro-body {
  font-size: ${isLandscape ? '23px' : '29px'};
  line-height: var(--line-height-body);
  color: var(--muted);
}

.layout-outro .outro-cta {
  margin-top: 8px;
  background: var(--surface);
  border-top: 3px solid var(--accent);
  padding: 22px 26px;
  border-radius: 8px;
  font-size: ${isLandscape ? '21px' : '26px'};
  font-weight: 700;
  line-height: var(--line-height-body);
  color: var(--ink);
}

.slide-footer {
  flex-shrink: 0;
  border-top: 1px solid var(--border);
  padding-top: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 52px;
}

.footer-author {
  font-size: ${isLandscape ? '18px' : '21px'};
  font-weight: 700;
  color: var(--ink);
  unicode-bidi: plaintext;
}

.footer-handle {
  font-family: var(--mono-font);
  font-size: ${isLandscape ? '17px' : '20px'};
  color: var(--muted);
  direction: ltr;
  unicode-bidi: isolate;
}
`;
}

export function stripLeadingStepPrefix(title) {
  const text = String(title ?? '');
  const stripped = text.replace(/^\s*(?:[0-9]+|[۰-۹]+)[.):-]\s+/, '');
  return stripped.length > 0 ? stripped : text;
}

function renderSlideBody(slide, deck, options = {}) {
  if (slide.type === 'cover') {
    return `
      <div class="slide-body layout-cover">
        <div class="cover-accent-bar" aria-hidden="true"></div>
        <h1 class="cover-title mixed-text">${escapeHtml(slide.title)}</h1>
        ${slide.subtitle ? `<p class="cover-subtitle mixed-text">${escapeHtml(slide.subtitle)}</p>` : ''}
        ${slide.footerHint ? `<p class="cover-hint mixed-text">${escapeHtml(slide.footerHint)}</p>` : ''}
      </div>`;
  }

  if (slide.type === 'point') {
    const bulletsHtml =
      slide.bullets && slide.bullets.length > 0
        ? `<ul class="point-bullets">${slide.bullets
            .map(
              (b) =>
                `<li><span class="bullet-mark" aria-hidden="true"></span><span class="mixed-text">${escapeHtml(b)}</span></li>`
            )
            .join('')}</ul>`
        : '';

    return `
      <div class="slide-body layout-point">
        <h2 class="section-title mixed-text">${escapeHtml(slide.title)}</h2>
        <p class="point-copy mixed-text">${escapeHtml(slide.body)}</p>
        ${bulletsHtml}
        ${slide.note ? `<div class="point-note mixed-text">${escapeHtml(slide.note)}</div>` : ''}
      </div>`;
  }

  if (slide.type === 'steps') {
    const rows = slide.items
      .map(
        (item, idx) => `
        <li class="step-row">
          <span class="step-num">${escapeHtml(formatNumber(idx + 1, deck.lang, true))}</span>
          <div class="step-content">
            <div class="step-title mixed-text">${escapeHtml(stripLeadingStepPrefix(item.title))}</div>
            ${item.detail ? `<div class="step-detail mixed-text">${escapeHtml(item.detail)}</div>` : ''}
          </div>
        </li>`
      )
      .join('');

    return `
      <div class="slide-body layout-steps">
        <h2 class="section-title mixed-text">${escapeHtml(slide.title)}</h2>
        <ol class="steps-list">${rows}</ol>
      </div>`;
  }

  if (slide.type === 'code') {
    return `
      <div class="slide-body layout-code">
        <h2 class="section-title mixed-text">${escapeHtml(slide.title)}</h2>
        ${slide.caption ? `<p class="code-caption mixed-text">${escapeHtml(slide.caption)}</p>` : ''}
        <div class="code-frame">
          <div class="code-meta">${escapeHtml(slide.language)}</div>
          <pre class="code-block" dir="ltr"><code>${escapeHtml(slide.code)}</code></pre>
        </div>
      </div>`;
  }

  if (slide.type === 'compare') {
    const renderPoints = (points, marker) =>
      points
        .map(
          (p) =>
            `<li><span class="compare-marker" aria-hidden="true">${marker}</span><span class="mixed-text">${escapeHtml(p)}</span></li>`
        )
        .join('');

    return `
      <div class="slide-body layout-compare">
        <h2 class="section-title mixed-text">${escapeHtml(slide.title)}</h2>
        <div class="compare-grid">
          <div class="compare-panel is-left">
            <h3 class="compare-heading mixed-text">${escapeHtml(slide.left.heading)}</h3>
            <ul class="compare-points">${renderPoints(slide.left.points, '-')}</ul>
          </div>
          <div class="compare-panel is-right">
            <h3 class="compare-heading mixed-text">${escapeHtml(slide.right.heading)}</h3>
            <ul class="compare-points">${renderPoints(slide.right.points, '+')}</ul>
          </div>
        </div>
      </div>`;
  }

  if (slide.type === 'gallery') {
    const cards = slide.images
      .map((img) => {
        const dataUri = loadImageDataUri(img.src, options.baseDir);
        return `
        <figure class="gallery-card">
          <div class="gallery-media">
            <img class="gallery-img" src="${dataUri}" alt="${escapeHtml(img.alt)}" />
          </div>
          ${img.caption ? `<figcaption class="gallery-caption mixed-text">${escapeHtml(img.caption)}</figcaption>` : ''}
        </figure>`;
      })
      .join('');

    return `
      <div class="slide-body layout-gallery">
        <h2 class="section-title mixed-text">${escapeHtml(slide.title)}</h2>
        ${slide.caption ? `<p class="gallery-intro mixed-text">${escapeHtml(slide.caption)}</p>` : ''}
        <div class="gallery-grid count-${slide.images.length}">${cards}</div>
      </div>`;
  }

  return `
    <div class="slide-body layout-outro">
      <h2 class="outro-title mixed-text">${escapeHtml(slide.title)}</h2>
      ${slide.body ? `<p class="outro-body mixed-text">${escapeHtml(slide.body)}</p>` : ''}
      ${slide.cta ? `<div class="outro-cta mixed-text">${escapeHtml(slide.cta)}</div>` : ''}
    </div>`;
}

function renderSlideSection(deck, slideIndex, options = {}) {
  const slide = deck.slides[slideIndex];
  const total = deck.slides.length;
  const topLabel = slide.type === 'cover' ? slide.kicker || slide.label : slide.label;
  const showCounter = total > 1;
  const counterText = showCounter
    ? deck.lang.startsWith('fa')
      ? `${formatNumber(slideIndex + 1, deck.lang, true)} از ${formatNumber(total, deck.lang, true)}`
      : `${formatNumber(slideIndex + 1, deck.lang, true)} / ${formatNumber(total, deck.lang, true)}`
    : '';
  const hasFooter = Boolean(deck.author || deck.handle);

  return `
    <section class="slide-canvas theme-${escapeHtml(deck.theme)}" data-slide-index="${slideIndex}">
      <header class="slide-top">
        <div class="top-label">
          ${topLabel ? `<span class="top-rule" aria-hidden="true"></span><span>${escapeHtml(topLabel)}</span>` : ''}
        </div>
        ${showCounter ? `<div class="slide-counter">${escapeHtml(counterText)}</div>` : ''}
      </header>
      ${renderSlideBody(slide, deck, options)}
      ${
        hasFooter
          ? `<footer class="slide-footer">
        <span class="footer-author">${escapeHtml(deck.author)}</span>
        ${deck.handle ? `<span class="footer-handle">${escapeHtml(deck.handle)}</span>` : ''}
      </footer>`
          : ''
      }
    </section>`;
}

export function renderSlideHtml(deck, slideIndex, options = {}) {
  const fontFacesCss = options.fontFacesCss ?? loadLocalFontFacesCss(options.fontsDir);
  const css = buildStyles(deck, fontFacesCss, false);
  const title = deck.slides[slideIndex]?.title || 'Slide';
  return `<!doctype html>
<html lang="${escapeHtml(deck.lang)}" dir="${escapeHtml(deck.dir)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>${css}</style>
</head>
<body>
${renderSlideSection(deck, slideIndex, options)}
</body>
</html>`;
}

export function renderDeckPrintHtml(deck, options = {}) {
  const fontFacesCss = options.fontFacesCss ?? loadLocalFontFacesCss(options.fontsDir);
  const css = buildStyles(deck, fontFacesCss, true);
  const sections = deck.slides.map((_, idx) => renderSlideSection(deck, idx, options)).join('\n');
  const title = deck.slides[0]?.title || 'Deck';
  return `<!doctype html>
<html lang="${escapeHtml(deck.lang)}" dir="${escapeHtml(deck.dir)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>${css}</style>
</head>
<body>
${sections}
</body>
</html>`;
}
