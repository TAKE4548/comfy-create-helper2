import { expect, test, type Locator, type Page } from '@playwright/test';
import { DESKTOP, MOBILE } from './support/viewports';

const VRAM = { vram_min_free_gb: 4, vram_guard_enabled: true, vram_free_gb: 8, vram_total_gb: 12 };
const HEADER = '[data-page-header-root]';
const MONITOR = '[data-testid="resource-hover-monitor"]';
const CARD = '[data-testid="resource-hover-card"]';
const BRIDGE = '[data-testid="resource-hover-card-bridge"]';
const PANEL = '[data-header-menu-panel]';
const FREE_BTN = '[data-testid="resource-free-memory-button"]';

const MANAGER_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
}
const MANAGER_IDLE = {
  fe: { running: true, status: 'running' },
  be: { running: true, status: 'running' },
  comfy: { running: true, status: 'LISTEN', execution_state: 'idle', queue_running: 0, queue_pending: 0 },
  action_in_progress: null,
}
const FREE_ACCEPTED = { status: 'ok', action: 'free-memory', outcome: 'accepted' }
interface ManagerStub {
  posts: number
  release: () => void
}
interface ManagerOptions {
  status?: unknown
  post?: 'ok' | '504' | 'abort' | 'hold'
  postDelayMs?: number
}

/** Registered after stubApi so it wins for the Manager origin (port 8899). Counts free-memory POSTs. status 'abort' drops the connection. */
async function stubManager(page: Page, o: ManagerOptions = {}): Promise<ManagerStub> {
  let open!: () => void
  const gate = new Promise<void>((resolve) => { open = resolve })
  const state: ManagerStub = { posts: 0, release: () => open() }
  await page.route((url) => url.port === '8899', async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: MANAGER_CORS })
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, headers: MANAGER_CORS, contentType: 'application/json', body: JSON.stringify(body) })
    if (req.method() === 'POST') {
      state.posts += 1
      const mode = o.post ?? 'ok'
      if (mode === 'abort') return route.abort('failed')
      if (mode === 'hold') await gate
      if (o.postDelayMs) await new Promise((r) => setTimeout(r, o.postDelayMs))
      return mode === '504' ? json(504, {}) : json(200, FREE_ACCEPTED)
    }
    if (o.status === 'abort') return route.abort('failed')
    return json(200, o.status ?? MANAGER_IDLE)
  })
  return state
}

async function stubApi(page: Page): Promise<void> {
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() !== 'GET') return json({});
    if (path === '/settings/vram') return json(VRAM);
    if (path === '/translate/dictionary') return json({ rules: [] });
    if (/\/(usages|status)$/.test(path) || /\/[0-9]+$/.test(path) || /settings|config|health/.test(path)) return json({});
    return json([]);
  });
}

async function openSettings(page: Page, w: number, h: number, manager?: ManagerOptions, hash = 'workflows'): Promise<ManagerStub> {
  await stubApi(page);
  const stub = await stubManager(page, manager);
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`/settings#${hash}`);
  await expect(page.locator('h1').filter({ hasText: 'Settings' })).toBeVisible();
  return stub;
}

async function box(loc: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await loc.boundingBox();
  if (!b) throw new Error('element has no bounding box');
  return b;
}

async function headerBottom(page: Page): Promise<number> {
  const b = await box(page.locator(HEADER).first());
  return b.y + b.height;
}

async function leave(page: Page): Promise<void> {
  const vp = page.viewportSize();
  if (!vp) throw new Error('no viewport');
  await page.mouse.move(5, vp.height - 5);
}

async function hoverMonitor(page: Page): Promise<void> {
  await leave(page);
  await page.locator(MONITOR).hover();
}

async function layoutSnapshot(page: Page) {
  const header = (await box(page.locator(HEADER).first())).height;
  const dims = await page.evaluate(() => ({
    html: document.documentElement.scrollHeight,
    body: document.body.scrollHeight,
  }));
  return { header, ...dims };
}

async function cardMetrics(card: Locator) {
  return card.evaluate((n) => {
    const el = n as HTMLElement;
    return {
      maxH: parseFloat(el.style.maxHeight),
      scrollH: el.scrollHeight,
      clientH: el.clientHeight,
      scrollTop: el.scrollTop,
    };
  });
}

async function pointInside(loc: Locator, dx: number, dy: number): Promise<{ ok: boolean; hit: string }> {
  return loc.evaluate((node, d) => {
    const r = node.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + d.dx, r.top + d.dy);
    return {
      ok: !!el && (el === node || node.contains(el)),
      hit: el ? `${el.tagName} testid=${el.getAttribute('data-testid')} class=${el.getAttribute('class')}`.slice(0, 200) : 'null',
    };
  }, { dx, dy });
}

test(
  '[REQ-346/AC-2] A4 hover continuity: moving the real pointer from the monitor through the gap into the card keeps it open @1280x800',
  { tag: '@critical' },
  async ({ page }) => {
    const manager = await test.step('[REQ-346/AC-1] A4 hover card opens below the header bottom without pushing the layout @1280x800', async () => {
      const stub = await openSettings(page, DESKTOP.width, DESKTOP.height);
      await leave(page);
      const before = await layoutSnapshot(page);
      await hoverMonitor(page);
      const card = page.locator(CARD);
      await expect(card).toBeVisible();
      const after = await layoutSnapshot(page);
      for (const k of ['header', 'html', 'body'] as const) {
        expect(Math.abs(after[k] - before[k]), `layout ${k} changed`).toBeLessThanOrEqual(1);
      }
      const c = await box(card);
      const m = await box(page.locator(MONITOR));
      const hb = await headerBottom(page);
      expect(c.y, 'card top must be below monitor bottom').toBeGreaterThanOrEqual(m.y + m.height);
      expect(Math.abs(c.y - (hb + 6)), `card y=${c.y} header bottom=${hb}`).toBeLessThanOrEqual(1);
      expect(c.y + c.height).toBeGreaterThan(hb);
      expect(await card.evaluate((n) => n.parentElement === document.body)).toBe(true);
      return stub;
    });

    await test.step('[REQ-346/AC-4] A4 closes when the pointer leaves, when pressing outside, and has no click toggle @1280x800', async () => {
      const card = page.locator(CARD);
      await leave(page);
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeVisible();
      await leave(page);
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeVisible();
      await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeVisible();
      await page.locator(MONITOR).click();
      await expect(card).toBeVisible();
    });

    await test.step('[REQ-346/AC-5] A4 hover card stays inside the viewport and is not covered @1280x800', async () => {
      const card = page.locator(CARD);
      await leave(page);
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeVisible();
      expect(await card.evaluate((n) => n.hasAttribute('role'))).toBe(false);
      await expect(card.locator(':scope > [role="group"][aria-label="リソース詳細"]')).toHaveCount(1);
      const c = await box(card);
      const vp = page.viewportSize();
      if (!vp) throw new Error('no viewport');
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(vp.width);
      expect(c.y + c.height).toBeLessThanOrEqual(vp.height);
      const corner = await pointInside(card, 10, 10);
      expect(corner.ok, `corner hit: ${corner.hit}`).toBe(true);
      const center = await pointInside(card, c.width / 2, c.height / 2);
      expect(center.ok, `center hit: ${center.hit}`).toBe(true);
    });

    await test.step('[REQ-412/AC-1] the real pointer moves from the monitor through the bridge to the free-memory button and it is pressable @1280x800', async () => {
      const card = page.locator(CARD);
      await leave(page);
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeVisible();
      const button = page.locator(FREE_BTN);
      await expect(button).toBeEnabled();
      const m = await box(page.locator(MONITOR));
      const b = await box(button);
      await page.mouse.move(m.x + m.width / 2, m.y + m.height - 2);
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 });
      await expect(card).toBeVisible();
      const hit = await pointInside(button, b.width / 2, b.height / 2);
      expect(hit.ok, `button hit: ${hit.hit}`).toBe(true);
      await page.mouse.down();
      await page.mouse.up();
      await expect.poll(() => manager.posts).toBe(1);
      await expect(card).toBeVisible();
    });

    await test.step('[REQ-346/AC-6] A4 recomputes after resize while hovered and is hidden below 640px @1280x800', async () => {
      const card = page.locator(CARD);
      await leave(page);
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeVisible();
      const c = await box(card);
      const maxH = (await cardMetrics(card)).maxH;
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(DESKTOP.width);
      expect(c.y + c.height).toBeLessThanOrEqual(DESKTOP.height);
      expect(Math.abs(maxH - (DESKTOP.height - c.y - 8)), `maxHeight=${maxH} at ${DESKTOP.width}x${DESKTOP.height}`).toBeLessThanOrEqual(1);
      await page.setViewportSize(MOBILE);
      await expect(card).toBeHidden();
      await hoverMonitor(page);
      await expect(card).toBeHidden();
      await expect(page.locator(`${PANEL}:visible`)).toHaveCount(0);
    });

    await openSettings(page, DESKTOP.width, DESKTOP.height);
    await hoverMonitor(page);
    const card = page.locator(CARD);
    await expect(card).toBeVisible();
    const c = await box(card);
    const m = await box(page.locator(MONITOR));
    const cx = c.x + c.width / 2;
    await page.mouse.move(Math.min(Math.max(cx, m.x + 1), m.x + m.width - 1), m.y + m.height - 2);
    await page.mouse.move(cx, c.y + 12, { steps: 15 });
    await expect(card).toBeVisible();
    await expect(card.getByText('GPU:').first()).toBeVisible();
    await page.mouse.wheel(0, 40);
    await expect(card).toBeVisible();
    const bridge = await box(page.locator(BRIDGE));
    expect(Math.abs(bridge.y - (m.y + m.height)), `bridge top=${bridge.y}`).toBeLessThanOrEqual(1);
    expect(bridge.y + bridge.height).toBeGreaterThanOrEqual(c.y);
    expect(Math.abs(bridge.x - m.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(bridge.x + bridge.width - (m.x + m.width))).toBeLessThanOrEqual(1);
    const mid = { x: m.x + m.width / 2, y: (m.y + m.height + c.y) / 2 };
    const hit = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return {
        isBridge: !!el && !!el.closest('[data-testid="resource-hover-card-bridge"]'),
        desc: el ? `${el.tagName} testid=${el.getAttribute('data-testid')} class=${el.getAttribute('class')}` : 'null',
      };
    }, mid);
    expect(hit.isBridge, `gap midpoint hit: ${hit.desc}`).toBe(true);
  }
);
