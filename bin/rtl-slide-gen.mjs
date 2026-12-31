#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { validateDeck } from '../src/schema.mjs';
import { renderDeckToFiles } from '../src/chrome.mjs';

const PKG_VERSION = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, '../package.json'), 'utf8')
).version;

function parseArgs(argv) {
  const args = {
    input: null,
    out: null,
    chrome: null,
    fontsDir: null,
    dryRun: false,
    version: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--input' || token === '-i') {
      args.input = argv[++i];
    } else if (token === '--out' || token === '-o') {
      args.out = argv[++i];
    } else if (token === '--chrome') {
      args.chrome = argv[++i];
    } else if (token === '--fonts-dir') {
      args.fontsDir = argv[++i];
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--version' || token === '-v') {
      args.version = true;
    } else if (token === '--help' || token === '-h') {
      args.help = true;
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }
  return args;
}

function printHelp() {
  console.log(`Usage:
  rtl-slide-gen --input <deck.json> [--out <dir>] [--chrome <path>] [--fonts-dir <dir>] [--dry-run]

Options:
  -i, --input <path>   Path to slide deck JSON file (required)
  -o, --out <dir>      Output directory (default: sibling ./rendered/<deck-name>/)
  --chrome <path>      Override Chrome/Chromium executable path (or set CHROME_PATH)
  --fonts-dir <dir>    Optional directory of local .woff2 fonts to embed offline
  --dry-run            Validate deck JSON and print plan without spawning Chrome
  -v, --version        Print version
  -h, --help           Show this help message`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.version) {
    console.log(PKG_VERSION);
    return;
  }
  if (args.help) {
    printHelp();
    return;
  }
  if (!args.input) {
    throw new Error('Missing required --input <deck.json> argument. Use --help for usage.');
  }

  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const rawText = fs.readFileSync(inputPath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Invalid JSON in ${inputPath}: ${err.message}`);
  }

  const deck = validateDeck(parsed);
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outDir = args.out
    ? path.resolve(args.out)
    : path.resolve(path.dirname(inputPath), 'rendered', baseName);

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          valid: true,
          format: deck.format,
          theme: deck.theme,
          lang: deck.lang,
          dir: deck.dir,
          dimensions: `${deck.width}x${deck.height}`,
          slideCount: deck.slides.length,
          outputDir: outDir,
        },
        null,
        2
      )
    );
    return;
  }

  const result = await renderDeckToFiles({
    deck,
    outputDir: outDir,
    baseName,
    baseDir: path.dirname(inputPath),
    chromePath: args.chrome || undefined,
    fontsDir: args.fontsDir ? path.resolve(args.fontsDir) : undefined,
  });

  for (const file of result.files) {
    console.log(file);
  }
}

main().catch((err) => {
  console.error(`${err.name || 'Error'}: ${err.message}`);
  process.exit(1);
});
