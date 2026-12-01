// The recorder behind the archive's shots (src/assets/shots): a close-up of one detail, frame by frame.
// Time is ours: Playwright's clock drives timers and requestAnimationFrame, CSS animations and
// transitions are stepped through the Web Animations API (an animation CSS holds paused stays put),
// and every frame is one screenshot of the clip box, so a slow machine still gives a smooth clip.
// Pages are served from disk under a made-up origin (`root`), so nothing needs a web server.
// Needs playwright (any recent version) and an ffmpeg with libx264 on the PATH.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const STEP = (dt) => {
  const w = window;
  w.__seen = w.__seen || new WeakSet();
  for (const a of document.getAnimations()) {
    let run = true;
    const t = a.effect && a.effect.target;
    if (typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation && t) {
      const cs = getComputedStyle(t, a.effect.pseudoElement || null);
      const names = cs.animationName.split(',').map((s) => s.trim());
      const states = cs.animationPlayState.split(',').map((s) => s.trim());
      const i = Math.max(0, names.indexOf(a.animationName));
      run = states[i % states.length] !== 'paused';
    }
    if (!w.__seen.has(a)) {
      w.__seen.add(a);
      try {
        a.pause();
      } catch (e) {}
    }
    if (run && dt > 0) {
      const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
      const next = (Number(a.currentTime) || 0) + dt;
      try {
        if (isFinite(end) && next >= end) a.finish();
        else a.currentTime = next;
      } catch (e) {}
    }
  }
  for (const v of document.querySelectorAll('video[data-step]')) {
    v.pause();
    v.currentTime = (v.currentTime + dt / 1000) % (v.duration || 1e9);
  }
};

const CURSOR = `
  const c = document.createElement('div');
  c.id = '__cursor';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 2.5v17.2l4.6-4.3 2.9 6.6 2.7-1.2-2.9-6.5h6.3z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  c.style.cssText = 'position:fixed;left:-100px;top:-100px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35));transform:translate(-5px,-2px) scale(var(--cs,1));transform-origin:5px 2px';
  document.documentElement.appendChild(c);
  window.__moveCursor = (x, y) => { c.style.left = x + 'px'; c.style.top = y + 'px'; };
`;

const MIME = {
  html: 'text/html',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  wasm: 'application/wasm',
  txt: 'text/plain',
  xml: 'application/xml',
  heic: 'image/heic',
};
// Serve a folder from disk under a made-up origin, so no local web server is needed.
async function serveDir(ctx, origin, dir) {
  await ctx.route(origin + '/**', async (route) => {
    let p = decodeURIComponent(new URL(route.request().url()).pathname);
    let f = path.join(dir, p);
    if (!f.startsWith(dir)) return route.fulfill({ status: 403, body: '' });
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'not found' });
    const ext = path.extname(f).slice(1).toLowerCase();
    await route.fulfill({
      status: 200,
      contentType: MIME[ext] || 'application/octet-stream',
      body: fs.readFileSync(f),
    });
  });
}

// Serve a built Next.js app (`next build`) straight from its checkout: its prerendered pages from
// .next/server/app, its scripts from .next/static, the rest from public. The image optimizer gets
// the original file. Pages that render on the server and API routes are not there.
async function serveNext(ctx, origin, dir) {
  const send = (route, f) =>
    route.fulfill({
      status: 200,
      contentType: MIME[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream',
      body: fs.readFileSync(f),
    });
  const file = (f) => fs.existsSync(f) && fs.statSync(f).isFile();
  await ctx.route(origin + '/**', async (route) => {
    const url = new URL(route.request().url());
    let p = decodeURIComponent(url.pathname);
    if (p === '/_next/image') p = url.searchParams.get('url') || p;
    if (p.includes('..')) return route.fulfill({ status: 403, body: '' });
    if (p.startsWith('/_next/static/')) {
      const f = path.join(dir, '.next', 'static', p.slice('/_next/static/'.length));
      return file(f) ? send(route, f) : route.fulfill({ status: 404, body: 'not found' });
    }
    const page = path.join(dir, '.next', 'server', 'app', p === '/' ? 'index' : p) + '.html';
    if (!path.extname(p) && file(page)) return send(route, page);
    const pub = path.join(dir, 'public', p);
    return file(pub) ? send(route, pub) : route.fulfill({ status: 404, body: 'not found' });
  });
}

async function record(browser, shot, outDir) {
  const fps = shot.fps || 30;
  const dsf = shot.dsf || 2;
  const ctx = await browser.newContext({
    viewport: shot.viewport || { width: 1280, height: 800 },
    deviceScaleFactor: dsf,
    colorScheme: shot.scheme || 'light',
    hasTouch: false,
  });
  if (shot.root) await (shot.next ? serveNext : serveDir)(ctx, new URL(shot.url).origin, shot.root);
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto(shot.url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content:
      'astro-dev-toolbar{display:none!important} html{scroll-behavior:auto!important}' +
      (shot.css || ''),
  });
  if (shot.cursor !== false)
    await page.evaluate(
      CURSOR +
        (shot.cursorScale
          ? `document.getElementById('__cursor').style.setProperty('--cs', ${shot.cursorScale});`
          : ''),
    );
  if (shot.setup) await shot.setup(page);
  await page.waitForTimeout(shot.settle || 1200); // real time: let shaders and images come up
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.evaluate(STEP, 0);
  const clip = await shot.clip(page);
  const mouse = {
    move: async (x, y) => {
      await page.mouse.move(x, y);
      await page.evaluate(([x, y]) => window.__moveCursor && window.__moveCursor(x, y), [x, y]);
    },
    down: () => page.mouse.down(),
    up: () => page.mouse.up(),
  };
  const dt = 1000 / fps;
  // warm-up frames (not saved), e.g. to bring a loop into phase
  for (let i = 0; i < (shot.warmup || 0); i++) {
    await page.clock.runFor(dt);
    await page.evaluate(STEP, dt);
  }
  const dir = fs.mkdtempSync(path.join(outDir, `.f-${shot.id}-`));
  for (let i = 0; i < shot.frames; i++) {
    if (shot.act) await shot.act({ page, mouse, i, t: i / fps, clip });
    await page.clock.runFor(dt);
    await page.evaluate(STEP, dt);
    await page.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.png'), clip });
  }
  await ctx.close();
  const W = shot.out || 800;
  const H = Math.round((W * clip.height) / clip.width / 2) * 2;
  const mp4 = path.join(outDir, shot.id + '.mp4');
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    path.join(dir, '%04d.png'),
    '-vf',
    `scale=${W}:${H}:flags=lanczos`,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    String(shot.crf || 20),
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    mp4,
  ]);
  const mid = String(shot.poster ?? Math.floor(shot.frames / 2)).padStart(4, '0');
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    path.join(dir, mid + '.png'),
    '-vf',
    `scale=${W}:${H}:flags=lanczos`,
    '-q:v',
    '3',
    path.join(outDir, shot.id + '.jpg'),
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(
    shot.id,
    (fs.statSync(mp4).size / 1024).toFixed(0) + ' KB',
    `${W}x${H}`,
    shot.frames + 'f',
  );
}

// A 4:3 box centred on an element, `width` CSS px wide, clamped to the viewport.
const boxAround =
  (sel, width, dx = 0, dy = 0, ratio = 4 / 3) =>
  async (page) => {
    const vp = page.viewportSize();
    const r = await page.evaluate((s) => {
      const e = document.querySelector(s);
      e.scrollIntoView({ block: 'center', inline: 'center' });
      const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    }, sel);
    const height = width / ratio;
    let x = r.x + r.w / 2 - width / 2 + dx,
      y = r.y + r.h / 2 - height / 2 + dy;
    x = Math.max(0, Math.min(vp.width - width, x));
    y = Math.max(0, Math.min(vp.height - height, y));
    return { x: Math.round(x), y: Math.round(y), width, height };
  };
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;
// A script for the pointer: steps of [until (s), fn(k)] play one after another, k easing 0 → 1
// over the step; a step marked `true` fires once when its time comes (a press, a release).
const timeline = (steps) => {
  const fired = new Set();
  return async (t) => {
    let from = 0;
    for (let i = 0; i < steps.length; i++) {
      const [until, fn, once] = steps[i];
      if (once) {
        if (!fired.has(i)) {
          fired.add(i);
          await fn(1);
        }
      } else if (t < until) {
        return fn(ease(Math.max(0, Math.min(1, (t - from) / (until - from)))));
      }
      if (t < until) return;
      from = until;
    }
  };
};

module.exports = { serveDir, serveNext, record, boxAround, ease, lerp, timeline, chromium };
