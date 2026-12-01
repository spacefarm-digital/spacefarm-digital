// Records the archive's shots into src/assets/shots/<id>.mp4 and <id>.jpg.
// Usage: npm run build && node tools/shots/record.cjs [id ...]
//   This site's shots come from dist/. Shots of the other sites need a checkout of their repo:
//   WTHEIC_SITE=/path/to/wtheic/website SUNLIGHT_SITE=/path/to/sunbeam/site; without them they are skipped.
// A new shot is an entry here plus one in src/content/shots.yml.
const path = require('path');
const { record, boxAround, ease, lerp, chromium } = require('./cap.cjs');
const out = path.join(__dirname, '..', '..', 'src', 'assets', 'shots');
const only = process.argv.slice(2);
const site = { url: 'http://site.test/', root: path.join(__dirname, '..', '..', 'dist') };
const wtheic = { url: 'http://wtheic.test/', root: process.env.WTHEIC_SITE };
const sunlight = { url: 'http://sunlight.test/', root: process.env.SUNLIGHT_SITE };
const center = (c) => ({ x: c.x + c.width / 2, y: c.y + c.height / 2 });
const rect = (page, sel) =>
  page.evaluate((s) => {
    const b = document.querySelector(s).getBoundingClientRect();
    return {
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
      cx: b.x + b.width / 2,
      cy: b.y + b.height / 2,
    };
  }, sel);

const shots = [
  {
    id: 'site-warp',
    ...site,
    dsf: 4,
    frames: 150,
    cursorScale: 0.8,
    clip: boxAround('a.btn.warp', 208),
    act: async ({ mouse, t, clip }) => {
      const c = center(clip);
      const from = { x: clip.x + clip.width - 24, y: clip.y + clip.height - 18 };
      const k =
        t < 0.3
          ? 0
          : t < 0.9
            ? ease((t - 0.3) / 0.6)
            : t < 3.6
              ? 1
              : t < 4.2
                ? 1 - ease((t - 3.6) / 0.6)
                : 0;
      await mouse.move(lerp(from.x, c.x + 22, k), lerp(from.y, c.y + 9, k));
    },
  },
  {
    id: 'site-moon',
    ...site,
    dsf: 4,
    viewport: { width: 1280, height: 900 },
    frames: 300,
    cursor: false,
    clip: boxAround('#labs-title .word', 240, 0, -6),
  },
  {
    id: 'site-farm',
    ...site,
    dsf: 4,
    frames: 300,
    cursor: false,
    clip: async (page) => {
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const r = await page.evaluate(() => {
        const vents = [...document.querySelectorAll('.illustration svg use.vent')]
          .map((v) => v.getBoundingClientRect())
          .filter((b) => b.width > 0 && b.x > 300 && b.x < 900);
        vents.sort((a, b) => b.width - a.width);
        const b = vents[0];
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width };
      });
      const w = Math.max(160, Math.round(r.w * 9)),
        h = (w * 3) / 4;
      const vp = page.viewportSize();
      return {
        x: Math.round(Math.max(0, Math.min(vp.width - w, r.x - w / 2 + r.w * 2))),
        y: Math.round(Math.max(0, Math.min(vp.height - h, r.y - h / 2))),
        width: w,
        height: h,
      };
    },
  },
  {
    id: 'site-zerog',
    ...site,
    dsf: 2,
    viewport: { width: 820, height: 760 },
    frames: 165,
    settle: 1500,
    clip: async (page) => {
      const r = await page.evaluate(() => {
        const e = document.querySelector('.apps');
        e.scrollIntoView({ block: 'center' });
        const b = e.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      });
      const width = 720,
        height = 540;
      return { x: Math.round(r.x + r.w / 2 - width / 2), y: Math.round(r.y - 150), width, height };
    },
    act: async ({ page, mouse, i, t }) => {
      if (i === 0) {
        const a = await rect(page, '.app[data-app="agents"] .icon');
        page.__a = a;
        await mouse.move(a.cx + 160, a.cy + 150);
      }
      const a = page.__a;
      if (t < 0.5) {
        const k = ease(t / 0.5);
        await mouse.move(lerp(a.cx + 160, a.cx, k), lerp(a.cy + 150, a.cy, k));
      } else if (i === 15) await mouse.down();
      else if (t < 0.85) {
        const k = (t - 0.5) / 0.35;
        await mouse.move(a.cx + 150 * k * k + 20 * k, a.cy - 60 * k);
      } else if (i === Math.round(0.85 * 30)) await mouse.up();
      else if (t < 1.6) {
        const k = ease((t - 0.85) / 0.75);
        await mouse.move(lerp(a.cx + 170, a.cx + 230, k), lerp(a.cy - 60, a.cy + 120, k));
      }
    },
  },
  {
    id: 'wtheic-demo',
    ...wtheic,
    dsf: 2,
    frames: 360,
    cursor: false,
    settle: 300,
    clip: async () => ({ x: 640, y: 320, width: 640, height: 480 }),
  },
  {
    id: 'sunlight-canvas',
    ...sunlight,
    dsf: 2,
    frames: 210,
    cursor: false,
    settle: 2500,
    clip: async () => ({ x: 160, y: 40, width: 960, height: 720 }),
    act: async ({ page, i }) => {
      if (i === 20) await page.keyboard.press('Escape');
      if (i === 120) await page.evaluate(() => document.getElementById('one').click());
    },
  },
  {
    id: 'wtheic-window',
    ...wtheic,
    dsf: 2,
    frames: 150,
    settle: 1500,
    cursorScale: 1.2,
    css: '.site,.tag{display:none!important}',
    clip: async () => ({ x: 160, y: 40, width: 960, height: 720 }),
    act: async ({ page, mouse, i, t }) => {
      if (i === 0) {
        page.__w = await rect(page, 'main.window .titlebar');
      }
      const w = page.__w;
      const sx = w.cx + 120,
        sy = w.cy;
      const path = (k) => ({
        x: sx + 170 * Math.sin(k * Math.PI * 2),
        y: sy + 90 * Math.sin(k * Math.PI * 4) * 0.6 - 40 * Math.sin(k * Math.PI),
      });
      if (t < 0.4) await mouse.move(sx, sy);
      else if (i === 12) await mouse.down();
      else if (t < 4.4) {
        const p = path(ease((t - 0.4) / 4.0));
        await mouse.move(p.x, p.y);
      } else if (i === Math.round(4.4 * 30)) await mouse.up();
    },
  },
  {
    id: 'site-halftone',
    ...site,
    dsf: 2,
    viewport: { width: 1000, height: 800 },
    frames: 150,
    settle: 2500,
    clip: boxAround('.team-photo', 600),
    act: async ({ mouse, t, clip }) => {
      const c = center(clip);
      const k =
        t < 0.4
          ? 0
          : t < 1.1
            ? ease((t - 0.4) / 0.7)
            : t < 3.4
              ? 1
              : t < 4.1
                ? 1 - ease((t - 3.4) / 0.7)
                : 0;
      await mouse.move(
        lerp(clip.x + clip.width - 30, c.x + 60, k),
        lerp(clip.y + clip.height + 60, c.y + 40, k),
      );
    },
  },
];

(async () => {
  const browser = await chromium.launch();
  for (const s of shots) {
    if (only.length && !only.includes(s.id)) continue;
    if (!s.root) {
      console.log(s.id, 'skipped: its site folder is not set');
      continue;
    }
    try {
      await record(browser, s, out);
    } catch (e) {
      console.log(s.id, 'FAILED', String(e).slice(0, 300));
    }
  }
  await browser.close();
})();
