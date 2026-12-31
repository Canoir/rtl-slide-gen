import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { loadLocalFontFacesCss, renderSlideHtml, renderDeckPrintHtml } from './html.mjs';

const DEFAULT_CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  // Linux
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  // macOS
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  // Windows
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

export function resolveChromePath(overridePath) {
  if (overridePath) {
    if (!fs.existsSync(overridePath)) {
      throw new Error(`Chrome executable not found at "${overridePath}".`);
    }
    return overridePath;
  }
  for (const candidate of DEFAULT_CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    'No local Chrome/Chromium executable found. Pass --chrome <path> or set CHROME_PATH.'
  );
}

class CdpClient {
  constructor(ws, deadlineMs) {
    this.ws = ws;
    this.deadlineMs = deadlineMs;
    this.nextId = 1;
    this.pending = new Map();

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(`CDP error ${msg.error.code}: ${msg.error.message}`));
        } else {
          resolve(msg.result);
        }
      }
    });

    ws.addEventListener('close', () => {
      for (const { reject, timer } of this.pending.values()) {
        clearTimeout(timer);
        reject(new Error('CDP WebSocket closed unexpectedly.'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, sessionId = undefined) {
    const remaining = this.deadlineMs - Date.now();
    if (remaining <= 0) {
      return Promise.reject(new Error('Chrome render timed out.'));
    }

    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP call "${method}" timed out.`));
      }, remaining);

      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore close errors
    }
  }
}

function waitForDevToolsUrl(child, deadlineMs) {
  return new Promise((resolve, reject) => {
    let stderrBuf = '';
    const remaining = Math.max(1, deadlineMs - Date.now());
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Chrome startup timed out before DevTools endpoint was ready.'));
    }, remaining);

    const onData = (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        cleanup();
        resolve(match[1]);
      }
    };

    const onError = (err) => {
      cleanup();
      reject(err);
    };

    const onExit = (code, signal) => {
      cleanup();
      reject(
        new Error(
          `Chrome exited prematurely (code=${code}, signal=${signal}). stderr: ${stderrBuf.trim()}`
        )
      );
    };

    function cleanup() {
      clearTimeout(timer);
      child.stderr?.off('data', onData);
      child.off('error', onError);
      child.off('exit', onExit);
    }

    child.stderr?.on('data', onData);
    child.on('error', onError);
    child.on('exit', onExit);
  });
}

function openWebSocket(url, deadlineMs) {
  return new Promise((resolve, reject) => {
    const remaining = deadlineMs - Date.now();
    if (remaining <= 0) {
      reject(new Error('Chrome render timed out before WebSocket connect.'));
      return;
    }
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {
        // ignore
      }
      reject(new Error('CDP WebSocket open timed out.'));
    }, remaining);

    ws.addEventListener('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`CDP WebSocket error: ${err?.message || 'connection failed'}`));
    });
  });
}

async function terminateChrome(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const killTarget = (sig) => {
    try {
      process.kill(-child.pid, sig);
    } catch {
      try {
        child.kill(sig);
      } catch {
        // already dead
      }
    }
  };
  await new Promise((resolve) => {
    const done = () => {
      clearTimeout(killTimer);
      resolve();
    };
    child.once('exit', done);
    killTarget('SIGTERM');
    const killTimer = setTimeout(() => {
      killTarget('SIGKILL');
      setTimeout(done, 150);
    }, 800);
  });
}

export async function renderDeckToFiles({
  deck,
  outputDir,
  baseName = 'deck',
  baseDir,
  chromePath,
  fontsDir,
  timeoutMs = 30000,
  onSpawn,
}) {
  const executable = resolveChromePath(chromePath);
  const deadlineMs = Date.now() + timeoutMs;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtl-slide-gen-chrome-'));
  fs.mkdirSync(outputDir, { recursive: true });

  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-background-networking',
    '--disable-default-apps',
    '--disable-extensions',
    '--disable-sync',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--font-render-hinting=none',
    'about:blank',
  ];

  const child = spawn(executable, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: process.platform !== 'win32',
  });

  if (typeof onSpawn === 'function') {
    onSpawn({ pid: child.pid, userDataDir });
  }

  let client = null;
  try {
    const wsUrl = await waitForDevToolsUrl(child, deadlineMs);
    const ws = await openWebSocket(wsUrl, deadlineMs);
    client = new CdpClient(ws, deadlineMs);

    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await client.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });

    await client.send('Page.enable', {}, sessionId);
    await client.send('Runtime.enable', {}, sessionId);
    const { frameTree } = await client.send('Page.getFrameTree', {}, sessionId);
    const frameId = frameTree.frame.id;
    const fontFacesCss = loadLocalFontFacesCss(fontsDir);
    const files = [];

    const waitPaint = () =>
      client.send(
        'Runtime.evaluate',
        {
          expression:
            'Promise.all([document.fonts.ready, ...Array.from(document.images).map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = img.onerror = r; }))]).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))',
          awaitPromise: true,
        },
        sessionId
      );

    if (deck.outputMode === 'pdf') {
      const html = renderDeckPrintHtml(deck, { fontFacesCss, baseDir });
      await client.send('Page.setDocumentContent', { frameId, html }, sessionId);
      await waitPaint();
      const { data } = await client.send(
        'Page.printToPDF',
        {
          printBackground: true,
          preferCSSPageSize: true,
          marginTop: 0,
          marginBottom: 0,
          marginLeft: 0,
          marginRight: 0,
        },
        sessionId
      );
      const outPath = path.join(outputDir, `${baseName}.pdf`);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      files.push(outPath);
    } else {
      await client.send(
        'Emulation.setDeviceMetricsOverride',
        {
          width: deck.width,
          height: deck.height,
          deviceScaleFactor: 1,
          mobile: false,
        },
        sessionId
      );

      for (let i = 0; i < deck.slides.length; i++) {
        const html = renderSlideHtml(deck, i, { fontFacesCss, baseDir });
        await client.send('Page.setDocumentContent', { frameId, html }, sessionId);
        await waitPaint();
        const { data } = await client.send(
          'Page.captureScreenshot',
          {
            format: 'png',
            clip: { x: 0, y: 0, width: deck.width, height: deck.height, scale: 1 },
          },
          sessionId
        );
        const fileName =
          deck.outputMode === 'png-single'
            ? `${baseName}.png`
            : `slide-${String(i + 1).padStart(2, '0')}.png`;
        const outPath = path.join(outputDir, fileName);
        fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
        files.push(outPath);
      }
    }

    return {
      format: deck.format,
      slideCount: deck.slides.length,
      files,
    };
  } finally {
    if (client) client.close();
    await terminateChrome(child);
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
  }
}
