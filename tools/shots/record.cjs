// Records the archive's shots into src/assets/shots/<id>.mp4 and <id>.jpg.
// Usage: npm run build && node tools/shots/record.cjs [id ...]
//   This site's shots come from dist/. Shots of the other sites need a checkout of their repo:
//   WTHEIC_SITE=/path/to/wtheic/website SUNLIGHT_SITE=/path/to/sunbeam/site; without them they are skipped.
//   The Next.js apps need a checkout that has been built (`pnpm install --ignore-scripts && npx next build`,
//   no environment needed): INSPECTOR_APP=/path/to/ploy-inspector CHOPCHOP_APP=/path/to/chop-chop.
// A new shot is an entry here plus one in src/content/shots.yml.
const path = require('path');
const { record, boxAround, ease, lerp, timeline, chromium } = require('./cap.cjs');
const out = path.join(__dirname, '..', '..', 'src', 'assets', 'shots');
const only = process.argv.slice(2);
const site = { url: 'http://site.test/', root: path.join(__dirname, '..', '..', 'dist') };
const wtheic = { url: 'http://wtheic.test/', root: process.env.WTHEIC_SITE };
const sunlight = { url: 'http://sunlight.test/', root: process.env.SUNLIGHT_SITE };
const inspector = { url: 'http://inspector.test/', root: process.env.INSPECTOR_APP, next: true };
const chopchop = { url: 'http://chopchop.test/', root: process.env.CHOPCHOP_APP, next: true };
const click = (mouse, at) => [
  [at, () => mouse.down(), true],
  [at + 0.1, () => mouse.up(), true],
];
// The box of the element whose whole text is `text`
const leaf = (page, text) =>
  page.evaluate((text) => {
    const b = [...document.querySelectorAll('*')]
      .find((e) => e.children.length === 0 && e.textContent.trim() === text)
      .getBoundingClientRect();
    return {
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
      cx: b.x + b.width / 2,
      cy: b.y + b.height / 2,
    };
  }, text);
const S = {}; // what a shot's setup measured, for its act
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
  {
    // Ploy Inspector: dragging an edge of the padding box pads the selected button
    id: 'inspector-padding',
    ...inspector,
    viewport: { width: 960, height: 720 },
    dsf: 3,
    frames: 240,
    setup: async (page) => {
      await page.getByRole('button', { name: 'Get Started' }).click();
      await page.waitForTimeout(600);
      S.right = await rect(page, '[data-property="padding.right"]');
      S.top = await rect(page, '[data-property="padding.top"]');
    },
    clip: async () => ({ x: 484, y: 2, width: 472, height: 354 }),
    act: async ({ mouse, t }) => {
      // press beside the number, not on it: a press on the number edits it
      const R = { x: S.right.cx, y: S.right.y + S.right.h * 0.8 };
      const T = { x: S.top.x + S.top.w * 0.3, y: S.top.cy };
      S.padding ??= timeline([
        [0.6, (k) => mouse.move(lerp(760, R.x, k), lerp(300, R.y, k))],
        [0.7, () => mouse.down(), true],
        [2.0, (k) => mouse.move(R.x - 60 * k, R.y)],
        [2.5, () => {}],
        [3.3, (k) => mouse.move(R.x - 60 + 60 * k, R.y)],
        [3.4, () => mouse.up(), true],
        [4.0, (k) => mouse.move(lerp(R.x, T.x, k), lerp(R.y, T.y, k))],
        [4.1, () => mouse.down(), true],
        [5.3, (k) => mouse.move(T.x, T.y + 40 * k)],
        [5.8, () => {}],
        [6.6, (k) => mouse.move(T.x, T.y + 40 - 40 * k)],
        [6.7, () => mouse.up(), true],
        [7.6, (k) => mouse.move(lerp(T.x, 760, k), lerp(T.y, 300, k))],
      ]);
      await S.padding(t);
    },
  },
  {
    // Ploy Inspector: the size slider snaps to the type scale and stretches past its end
    id: 'inspector-slider',
    ...inspector,
    viewport: { width: 1440, height: 900 },
    dsf: 3,
    frames: 210,
    setup: async (page) => {
      await page.getByText('Insights that drive decisions').click();
      await page.waitForTimeout(600);
      S.size = await leaf(page, 'Size');
    },
    clip: async () => ({ x: 1132, y: Math.round(S.size.cy - 112), width: 300, height: 225 }),
    act: async ({ mouse, t }) => {
      const y = S.size.cy;
      const x0 = 1380; // where the fill ends at the heading's 36px
      S.slider ??= timeline([
        [0.5, (k) => mouse.move(lerp(1300, x0, k), lerp(y + 80, y, k))],
        [0.6, () => mouse.down(), true],
        [1.8, (k) => mouse.move(lerp(x0, 1215, k), y)],
        [2.1, () => {}],
        [3.6, (k) => mouse.move(lerp(1215, 1439, k), y)],
        [4.0, () => {}],
        [5.6, (k) => mouse.move(lerp(1439, x0, k), y)],
        [5.9, () => {}],
        [6.0, () => mouse.up(), true],
        [7, (k) => mouse.move(lerp(x0, 1300, k), lerp(y, y + 80, k))],
      ]);
      await S.slider(t);
    },
  },
  {
    // Ploy Inspector: X-ray pulls a component apart into its layers of markup
    id: 'inspector-xray',
    ...inspector,
    url: inspector.url + 'components',
    viewport: { width: 1440, height: 900 },
    dsf: 3,
    frames: 240,
    cursor: false,
    setup: async (page) => {
      await page.getByText('Card', { exact: true }).first().click();
      await page.waitForTimeout(400);
      await page.getByText('X-Ray').click();
      await page.waitForTimeout(600);
    },
    clip: async () => ({ x: 450, y: 312, width: 480, height: 360 }),
    act: async ({ page, t }) => {
      // the Flat ↔ Exploded slider sits outside the frame, so it is moved by value
      const k =
        t < 1
          ? 0
          : t < 3.5
            ? ease((t - 1) / 2.5)
            : t < 4.5
              ? 1
              : t < 7
                ? 1 - ease((t - 4.5) / 2.5)
                : 0;
      await page.evaluate((v) => {
        const range = document.querySelector('input[type=range]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(range, v);
        range.dispatchEvent(new Event('input', { bubbles: true }));
      }, k.toFixed(3));
    },
  },
  {
    // Ploy Inspector: the theatre, every component as a card on one table
    id: 'inspector-theatre',
    ...inspector,
    url: inspector.url + 'components',
    viewport: { width: 1440, height: 900 },
    frames: 180,
    setup: async (page) => {
      await page.getByText('Theatre').click();
      await page.waitForTimeout(800);
    },
    clip: async () => ({ x: 640, y: 150, width: 720, height: 540 }),
    act: async ({ mouse, t }) => {
      const card = { x: 1150, y: 345 };
      S.theatre ??= timeline([
        [0.6, (k) => mouse.move(lerp(1000, card.x, k), lerp(640, card.y, k))],
        [0.7, () => mouse.down(), true],
        [2.2, (k) => mouse.move(lerp(card.x, 930, k), lerp(card.y, 470, k))],
        [2.6, () => {}],
        [4.0, (k) => mouse.move(lerp(930, card.x, k), lerp(470, card.y, k))],
        [4.1, () => mouse.up(), true],
        [5, (k) => mouse.move(lerp(card.x, 1000, k), lerp(card.y, 640, k))],
      ]);
      await S.theatre(t);
    },
  },
  {
    // Chop-Chop: the plus button's cascading menu
    id: 'chopchop-menu',
    ...chopchop,
    viewport: { width: 1280, height: 800 },
    frames: 250,
    settle: 2500,
    clip: async () => ({ x: 240, y: 125, width: 800, height: 600 }),
    act: async ({ mouse, t }) => {
      S.menu ??= timeline([
        [0.5, () => mouse.move(640, 600)],
        [1.2, (k) => mouse.move(lerp(640, 472, k), lerp(600, 432, k))], // the plus
        ...click(mouse, 1.3),
        [2.3, () => {}],
        [3.0, (k) => mouse.move(lerp(472, 548, k), lerp(432, 245, k))], // Chicken
        ...click(mouse, 3.1),
        [3.8, (k) => mouse.move(lerp(548, 746, k), 245)], // Fish
        ...click(mouse, 3.9),
        [4.7, (k) => mouse.move(lerp(746, 660, k), lerp(245, 351, k))], // Cuisine
        [5.3, () => {}],
        [6.0, (k) => mouse.move(lerp(660, 885, k), lerp(351, 380, k))], // Italian
        ...click(mouse, 6.1),
        [7.2, () => {}],
        [7.9, (k) => mouse.move(lerp(885, 640, k), lerp(380, 710, k))],
      ]);
      await S.menu(t);
    },
  },
  {
    // Chop-Chop: the kitchen timer, one press on a dial
    id: 'chopchop-timer',
    ...chopchop,
    url: chopchop.url + 'tools/kitchen-timer',
    viewport: { width: 1280, height: 800 },
    frames: 240,
    settle: 2500,
    clip: async () => ({ x: 163, y: 196, width: 560, height: 420 }),
    act: async ({ mouse, t }) => {
      S.timer ??= timeline([
        [0.4, () => mouse.move(560, 590)],
        [1.1, (k) => mouse.move(lerp(560, 334, k), lerp(590, 580, k))], // the 3 minute dial
        ...click(mouse, 1.2),
        [2.2, (k) => mouse.move(lerp(334, 600, k), lerp(580, 500, k))],
      ]);
      await S.timer(t);
    },
  },
  {
    // Chop-Chop: the pizza dough calculator's hydration drop
    id: 'chopchop-dough',
    ...chopchop,
    url: chopchop.url + 'tools/pizza-dough',
    viewport: { width: 760, height: 1400 },
    frames: 240,
    settle: 2500,
    setup: async (page) => {
      S.dough = await page.evaluate(() => {
        const thumb = [...document.querySelectorAll('[role=slider]')].find(
          (e) => e.getAttribute('aria-valuenow') === '58',
        );
        thumb.scrollIntoView({ block: 'center' });
        let track = thumb;
        while (track.getBoundingClientRect().width < 200) track = track.parentElement;
        const b = thumb.getBoundingClientRect();
        const r = track.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, left: r.x, width: r.width };
      });
    },
    clip: async () => ({ x: 20, y: Math.round(S.dough.y - 60), width: 720, height: 540 }),
    act: async ({ mouse, t }) => {
      const { x, y, left, width } = S.dough;
      const at = (percent) => left + ((percent - 45) / 45) * width; // the slider runs 45 to 90
      S.drag ??= timeline([
        [0.6, (k) => mouse.move(lerp(x + 120, x, k), lerp(y + 90, y, k))],
        [0.7, () => mouse.down(), true],
        [2.6, (k) => mouse.move(lerp(x, at(86), k), y)],
        [3.2, () => {}],
        [4.6, (k) => mouse.move(lerp(at(86), at(50), k), y)],
        [5.0, () => {}],
        [5.8, (k) => mouse.move(lerp(at(50), x, k), y)],
        [5.9, () => mouse.up(), true],
        [6.8, (k) => mouse.move(lerp(x, x + 120, k), lerp(y, y + 90, k))],
      ]);
      await S.drag(t);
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
