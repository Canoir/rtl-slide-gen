export const FORMATS = Object.freeze({
  'instagram-carousel': Object.freeze({
    width: 1080,
    height: 1350,
    outputMode: 'png-series',
    maxSlides: 10,
  }),
  'linkedin-pdf': Object.freeze({
    width: 1080,
    height: 1350,
    outputMode: 'pdf',
    maxSlides: 15,
  }),
  'x-card': Object.freeze({
    width: 1200,
    height: 675,
    outputMode: 'png-single',
    maxSlides: 1,
  }),
  'x-card-square': Object.freeze({
    width: 1080,
    height: 1080,
    outputMode: 'png-single',
    maxSlides: 1,
  }),
});

export const THEMES = Object.freeze(['paper', 'ink']);
export const SLIDE_TYPES = Object.freeze(['cover', 'point', 'steps', 'code', 'compare', 'gallery', 'outro']);
export const ALLOWED_IMAGE_EXTENSIONS = Object.freeze(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
const RTL_LANGS = new Set(['fa', 'ar', 'he', 'ur']);

export class DeckValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DeckValidationError';
  }
}

function assertNonEmptyString(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DeckValidationError(`Field "${fieldName}" must be a non-empty string.`);
  }
  return value.trim();
}

function optionalString(value, fieldName) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new DeckValidationError(`Field "${fieldName}" must be a string if provided.`);
  }
  return value.trim();
}

function validateSlide(slide, index) {
  const prefix = `slides[${index}]`;
  if (!slide || typeof slide !== 'object' || Array.isArray(slide)) {
    throw new DeckValidationError(`${prefix} must be an object.`);
  }

  const type = slide.type;
  if (!SLIDE_TYPES.includes(type)) {
    throw new DeckValidationError(
      `${prefix}.type must be one of: ${SLIDE_TYPES.join(', ')} (got ${JSON.stringify(type)}).`
    );
  }

  const title = assertNonEmptyString(slide.title, `${prefix}.title`);
  const base = {
    type,
    title,
    label: optionalString(slide.label, `${prefix}.label`),
  };

  if (type === 'cover') {
    return {
      ...base,
      kicker: optionalString(slide.kicker, `${prefix}.kicker`),
      subtitle: optionalString(slide.subtitle, `${prefix}.subtitle`),
      footerHint: optionalString(slide.footerHint, `${prefix}.footerHint`),
    };
  }

  if (type === 'point') {
    const body = assertNonEmptyString(slide.body, `${prefix}.body`);
    let bullets = [];
    if (slide.bullets !== undefined) {
      if (!Array.isArray(slide.bullets)) {
        throw new DeckValidationError(`${prefix}.bullets must be an array of strings.`);
      }
      bullets = slide.bullets.map((b, i) => assertNonEmptyString(b, `${prefix}.bullets[${i}]`));
    }
    return {
      ...base,
      body,
      bullets,
      note: optionalString(slide.note, `${prefix}.note`),
    };
  }

  if (type === 'steps') {
    if (!Array.isArray(slide.items) || slide.items.length === 0) {
      throw new DeckValidationError(`${prefix}.items must be a non-empty array.`);
    }
    const items = slide.items.map((item, i) => {
      if (!item || typeof item !== 'object') {
        throw new DeckValidationError(`${prefix}.items[${i}] must be an object.`);
      }
      return {
        title: assertNonEmptyString(item.title, `${prefix}.items[${i}].title`),
        detail: optionalString(item.detail, `${prefix}.items[${i}].detail`),
      };
    });
    return { ...base, items };
  }

  if (type === 'code') {
    const code = assertNonEmptyString(slide.code, `${prefix}.code`);
    return {
      ...base,
      caption: optionalString(slide.caption, `${prefix}.caption`),
      language: optionalString(slide.language, `${prefix}.language`) || 'text',
      code,
    };
  }

  if (type === 'compare') {
    const validateSide = (side, sideName) => {
      if (!side || typeof side !== 'object') {
        throw new DeckValidationError(`${prefix}.${sideName} must be an object.`);
      }
      const heading = assertNonEmptyString(side.heading, `${prefix}.${sideName}.heading`);
      if (!Array.isArray(side.points) || side.points.length === 0) {
        throw new DeckValidationError(`${prefix}.${sideName}.points must be a non-empty array.`);
      }
      const points = side.points.map((p, i) =>
        assertNonEmptyString(p, `${prefix}.${sideName}.points[${i}]`)
      );
      return { heading, points };
    };
    return {
      ...base,
      left: validateSide(slide.left, 'left'),
      right: validateSide(slide.right, 'right'),
    };
  }

  if (type === 'gallery') {
    if (!Array.isArray(slide.images) || slide.images.length === 0 || slide.images.length > 2) {
      throw new DeckValidationError(`${prefix}.images must be an array of 1 or 2 image objects.`);
    }
    const images = slide.images.map((item, i) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new DeckValidationError(`${prefix}.images[${i}] must be an object.`);
      }
      const src = assertNonEmptyString(item.src, `${prefix}.images[${i}].src`);
      const isWindowsDrivePath = /^[a-z]:(?:\\|\/(?!\/))/i.test(src);
      if ((!isWindowsDrivePath && /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) || /[?#]/.test(src)) {
        throw new DeckValidationError(
          `${prefix}.images[${i}].src must be a local file path (remote, protocol-relative, data, and query/hash URLs are not allowed).`
        );
      }
      const baseName = src.split(/[\\/]/).pop() || '';
      const dotIdx = baseName.lastIndexOf('.');
      const ext = dotIdx > 0 ? baseName.slice(dotIdx).toLowerCase() : '';
      if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
        throw new DeckValidationError(
          `${prefix}.images[${i}].src must end with one of: ${ALLOWED_IMAGE_EXTENSIONS.join(', ')}.`
        );
      }
      const caption = optionalString(item.caption, `${prefix}.images[${i}].caption`);
      const alt = optionalString(item.alt, `${prefix}.images[${i}].alt`) || caption || title;
      return { src, caption, alt };
    });
    return {
      ...base,
      caption: optionalString(slide.caption, `${prefix}.caption`),
      images,
    };
  }

  return {
    ...base,
    body: optionalString(slide.body, `${prefix}.body`),
    cta: optionalString(slide.cta, `${prefix}.cta`),
  };
}

/**
 * Validate and normalize a slide deck configuration object.
 * Infers text direction (`rtl` vs `ltr`) from `lang` when `dir` is omitted or `"auto"`.
 */
export function validateDeck(rawDeck) {
  if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
    throw new DeckValidationError('Deck JSON root must be an object.');
  }

  const formatSpec = FORMATS[rawDeck.format];
  if (!formatSpec) {
    throw new DeckValidationError(
      `Unsupported format "${rawDeck.format}". Supported formats: ${Object.keys(FORMATS).join(', ')}.`
    );
  }

  if (!THEMES.includes(rawDeck.theme)) {
    throw new DeckValidationError(
      `Unsupported theme "${rawDeck.theme}". Supported themes: ${THEMES.join(', ')}.`
    );
  }

  const lang = assertNonEmptyString(rawDeck.lang, 'lang').toLowerCase();
  const baseLang = lang.split('-')[0];

  let dir = rawDeck.dir;
  if (dir === undefined || dir === 'auto') {
    dir = RTL_LANGS.has(baseLang) ? 'rtl' : 'ltr';
  } else if (dir !== 'rtl' && dir !== 'ltr') {
    throw new DeckValidationError('Field "dir" must be "rtl", "ltr", or "auto".');
  }

  if (!Array.isArray(rawDeck.slides) || rawDeck.slides.length === 0) {
    throw new DeckValidationError('Field "slides" must be a non-empty array.');
  }

  if (rawDeck.slides.length > formatSpec.maxSlides) {
    throw new DeckValidationError(
      `Format "${rawDeck.format}" supports at most ${formatSpec.maxSlides} slide(s), got ${rawDeck.slides.length}.`
    );
  }

  const slides = rawDeck.slides.map((slide, i) => validateSlide(slide, i));

  return {
    format: rawDeck.format,
    theme: rawDeck.theme,
    lang,
    dir,
    author: optionalString(rawDeck.author, 'author'),
    handle: optionalString(rawDeck.handle, 'handle'),
    width: formatSpec.width,
    height: formatSpec.height,
    outputMode: formatSpec.outputMode,
    slides,
  };
}
