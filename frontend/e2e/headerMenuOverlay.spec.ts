import { expect, test, type Locator, type Page } from '@playwright/test'
import { DESKTOP, MOBILE } from './support/viewports'

const HARNESS = '/e2e/fixtures/header-menu-harness.html'
const ACTIONS = [
  { id: 'workflow', trigger: '#workflow-actions-btn', panel: '[role="menu"]', last: '#workflow-actions-rescan', click: '#workflow-actions-rename', event: 'rename' as string | null },
  { id: 'kebab', trigger: '[data-testid="header-kebab-menu-button"]', panel: '[data-testid="header-kebab-dropdown"]', last: '[data-testid="header-settings-link"]', click: '[data-testid="resync-cache-button"]', event: 'cache-resync' as string | null },
  { id: 'pill', trigger: '[data-testid="mobile-vram-pill"]', panel: '[data-testid="mobile-resource-overlay"]', last: '[data-testid="mobile-resource-overlay"] > :last-child', click: '[data-testid="mobile-overlay-close"]', event: null as string | null },
  { id: 'future', trigger: '[data-testid="future-action-btn"]', panel: '[data-testid="future-action-panel"]', last: '[data-testid="future-item-39"]', click: '[data-testid="future-item-3"]', event: 'future-3' as string | null },
]
const ANCHOR_GAP = 6 // R1: panel top = page header bottom + 6px (±1px)
const FREE_BTN = '[data-testid="resource-free-memory-button"]'
type Vp = { readonly width: number; readonly height: number }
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
type Action = (typeof ACTIONS)[number]

async function stubApi(page: Page): Promise<void> {
  await page.route((url) => url.pathname.startsWith('/api/'), (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: route.request().method() === 'GET' ? '[]' : '{}' }))
}
async function box(loc: Locator) {
  const b = await loc.boundingBox()
  if (!b) throw new Error('element has no bounding box')
  return { ...b, bottom: b.y + b.height, right: b.x + b.width }
}
/** Bottom edge of the real page header (the contract marker `data-page-header-root`). */
const headerBottom = async (page: Page) => (await box(page.locator('[data-page-header-root]').first())).bottom
async function openHarness(page: Page, vp: Vp, manager?: ManagerOptions): Promise<ManagerStub> {
  await stubApi(page)
  const stub = await stubManager(page, manager)
  await freshHarness(page, vp)
  return stub
}
/** Reloads the harness at `vp` without re-registering the network stubs (used between steps of one parent test). */
async function freshHarness(page: Page, vp: Vp): Promise<void> {
  await page.setViewportSize(vp)
  await page.goto(HARNESS)
  await expect(page.getByTestId('harness-header')).toBeVisible()
}
async function openAction(page: Page, a: Action): Promise<void> {
  await page.locator(a.trigger).first().click()
  await expect(page.locator(a.panel).first()).toBeVisible()
}
/** True when the element at (x,y) is inside any element matching `sel`. */
function inside(page: Page, sel: string, x: number, y: number): Promise<boolean> {
  return page.evaluate(({ s, px, py }) => {
    const el = document.elementFromPoint(px, py)
    return !!el && Array.from(document.querySelectorAll(s)).some((p) => p.contains(el))
  }, { s: sel, px: x, py: y })
}
async function scrollToLast(page: Page, a: Action) {
  await page.locator(a.panel).first().evaluate((el) => { el.scrollTop = el.scrollHeight })
  return box(page.locator(a.last).first())
}
/** Non-throwing reachability probe used for polling after resize. */
async function geomReachable(page: Page, a: Action): Promise<boolean> {
  const vp = page.viewportSize()!
  const lb = await scrollToLast(page, a)
  if (lb.y < 0 || lb.bottom > vp.height) return false
  return inside(page, a.last, lb.x + lb.width / 2, lb.y + lb.height / 2)
}
/** Non-throwing R1 probe: panel top sits ANCHOR_GAP below the header bottom (±1px). */
async function anchoredBelowHeader(page: Page, a: Action): Promise<boolean> {
  const hb = await headerBottom(page)
  const p = await box(page.locator(a.panel).first())
  return Math.abs(p.y - (hb + ANCHOR_GAP)) <= 1
}
/** Strict reachability: geometry, receivability (trial click) and hit-test on the last item. */
async function reachLast(page: Page, a: Action): Promise<void> {
  const vp = page.viewportSize()!
  const lb = await scrollToLast(page, a)
  expect(lb.y).toBeGreaterThanOrEqual(0)
  expect(lb.bottom).toBeLessThanOrEqual(vp.height)
  await page.locator(a.last).first().click({ trial: true })
  expect(await inside(page, a.last, lb.x + lb.width / 2, lb.y + lb.height / 2)).toBe(true)
}
/** After a resize while open: reachable and anchored under the header (both polled). */
async function settleAfterResize(page: Page, a: Action): Promise<void> {
  await expect.poll(() => geomReachable(page, a)).toBe(true)
  await expect.poll(() => anchoredBelowHeader(page, a)).toBe(true)
}
async function layoutSnapshot(page: Page) {
  const header = (await box(page.getByTestId('harness-header'))).height
  const sh = await page.evaluate(() => ({
    main: (document.querySelector('[data-testid="harness-main"]') as HTMLElement).scrollHeight,
    root: (document.querySelector('[data-testid="harness-root"]') as HTMLElement).scrollHeight,
    doc: document.documentElement.scrollHeight,
  }))
  return { header, ...sh }
}

const byId = (id: string) => ACTIONS.find((x) => x.id === id)!
const eventsOf = (page: Page) => page.evaluate(() => (window as unknown as { __events: string[] }).__events)

/** One parent test() per action and representative viewport; each former case is a test.step (max 6). */
function placementParent(a: Action, vp: Vp): void {
  const label = `${vp.width}x${vp.height}`
  const tag = `${a.id} @${label}`
  test(`[REQ-346/AC-1] ${tag}: ヘッダーメニュー展開パネルの物理配置`, { tag: '@critical' }, async ({ page }) => {
    const manager = await openHarness(page, vp)
    await test.step(`[REQ-346/AC-1] ${tag}: 展開パネルはヘッダー下端+6pxに出て重ならない`, async () => {
      const hb = await headerBottom(page)
      const t = await box(page.locator(a.trigger).first())
      await openAction(page, a)
      const p = await box(page.locator(a.panel).first())
      expect(p.bottom).toBeGreaterThan(hb)
      expect(Math.abs(p.y - (hb + ANCHOR_GAP))).toBeLessThanOrEqual(1)
      expect(p.y).toBeGreaterThanOrEqual(t.bottom)
    })
    await test.step(`[REQ-346/AC-1] ${tag}: 開いてもヘッダー・スクロール領域が押し広げられない`, async () => {
      await freshHarness(page, vp)
      const before = await layoutSnapshot(page)
      await openAction(page, a)
      const after = await layoutSnapshot(page)
      for (const k of Object.keys(before) as (keyof typeof before)[]) expect(Math.abs(after[k] - before[k])).toBeLessThanOrEqual(1)
    })
    await test.step(`[REQ-346/AC-2] ${tag}: ヘッダー下の項目をクリックできる`, async () => {
      await freshHarness(page, vp)
      const hb = await headerBottom(page)
      await openAction(page, a)
      const item = page.locator(a.click).first()
      expect((await box(item)).y).toBeGreaterThan(hb)
      await item.click()
      if (a.event === null) await expect(page.locator(a.panel)).toHaveCount(0)
      else expect(await eventsOf(page)).toContain(a.event)
    })
    await test.step(`[REQ-346/AC-4] ${tag}: トリガー再押下・外側クリックで閉じる`, async () => {
      await freshHarness(page, vp)
      await openAction(page, a)
      await page.locator(a.trigger).first().click()
      await expect(page.locator(a.panel)).toHaveCount(0)
      await openAction(page, a)
      const mb = await box(page.getByTestId('harness-main'))
      await page.mouse.click(mb.x + 5, mb.bottom - 5)
      await expect(page.locator(a.panel)).toHaveCount(0)
    })
    await test.step(`[REQ-346/AC-5] ${tag}: 画面内に収まり、重なり順で隠れず、末尾に到達できる`, async () => {
      await freshHarness(page, vp)
      await openAction(page, a)
      const p = await box(page.locator(a.panel).first())
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.right).toBeLessThanOrEqual(vp.width)
      expect(await inside(page, a.panel, p.x + 10, p.y + 10)).toBe(true)
      await reachLast(page, a)
    })
    if (a.id === 'future') {
      await test.step(`[REQ-346/AC-8] ${tag}: 40項目の末尾まで到達し実クリックできる`, async () => {
        await freshHarness(page, vp)
        await openAction(page, a)
        await reachLast(page, a)
        await page.locator(a.last).click()
        expect(await eventsOf(page)).toContain('future-39')
      })
    }
    if (a.id === 'pill') {
      // REQ-412: ComfyUI free-memory action inside the mobile resource overlay (real header in the harness).
      await test.step(`[REQ-412/AC-2] tapping the VRAM pill shows the free-memory button and a tap sends one request @${label}`, async () => {
        await freshHarness(page, vp)
        await page.locator('[data-testid="mobile-vram-pill"]').click()
        const overlay = page.getByTestId('mobile-resource-overlay')
        await expect(overlay).toBeVisible()
        const button = overlay.locator(FREE_BTN)
        await expect(button).toBeEnabled()
        await button.click()
        await expect.poll(() => manager.posts).toBe(1)
        await expect(page.getByTestId('resource-free-memory-status')).toHaveText('解放要求を受け付けました。空き容量は監視値で確認してください')
        expect(manager.posts).toBe(1)
      })
    }
  })
}

for (const id of ['workflow', 'kebab', 'future']) placementParent(byId(id), DESKTOP)
for (const id of ['workflow', 'kebab', 'pill', 'future']) placementParent(byId(id), MOBILE)

test('[REQ-346/AC-6] 1280x800⇔375x667 リサイズ中のパネル追従と640px境界での閉鎖', { tag: '@critical' }, async ({ page }) => {
  await openHarness(page, DESKTOP)
  await test.step('[REQ-346/AC-6] workflow 1280x800→375x667 リサイズ中も開いたまま末尾到達・ヘッダー下+6px', async () => {
    const a = byId('workflow')
    await openAction(page, a)
    await page.setViewportSize(MOBILE)
    await settleAfterResize(page, a)
    await reachLast(page, a)
  })
  await test.step('[REQ-346/AC-6] pill 375x667→1280x800 開いたまま 640px境界を越えて閉じる', async () => {
    const a = byId('pill')
    await freshHarness(page, MOBILE)
    await openAction(page, a)
    await page.setViewportSize(DESKTOP)
    await expect(page.locator(a.panel)).toHaveCount(0)
  })
})
