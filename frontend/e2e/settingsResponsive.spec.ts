import { test, expect, type Page, type Locator } from '@playwright/test';
import type { MappingMasterV2 } from '../src/api/types';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { resolve } from 'node:path';
import { DESKTOP, MOBILE } from './support/viewports';

const MASTERS = [
  {
    id: 1, group_id: null, base_key: 'positive_prompt',
    name: 'とても長い表示名のマッピングマスタ（ポジティブプロンプト入力用ノード）',
    param_name: 'text', input_type: 'textarea',
    expected_class_types: ['CLIPTextEncode', 'CLIPTextEncodeSDXL', 'ShowText'],
    base_title_patterns: ['positive'], sort_order: 1, variants: [],
  },
  {
    id: 2, group_id: null, base_key: 'seed', name: 'Seed', param_name: 'seed', input_type: 'int',
    expected_class_types: ['KSampler'], base_title_patterns: null, sort_order: 2,
    variants: [
      { id: 21, master_id: 2, stage_id: 1, stage_key: 'main', stage_name: 'Main',
        stage_suffix: '', custom_role_override: null, computed_role: 'seed', extra_title_patterns: null, is_enabled: true },
      { id: 22, master_id: 2, stage_id: 2, stage_key: 'upscaler', stage_name: 'Upscaler',
        stage_suffix: '_upscale', custom_role_override: null, computed_role: 'seed_upscale', extra_title_patterns: null, is_enabled: true },
    ],
  },
  {
    id: 3, group_id: null, base_key: 'steps', name: 'Steps', param_name: 'steps', input_type: 'int',
    expected_class_types: ['KSampler'], base_title_patterns: null, sort_order: 3, variants: [],
  },
] satisfies MappingMasterV2[];
const MASTER_CARD = '.settings-mobile-card:has(.settings-mobile-card__target-node)';
const VRAM = { vram_min_free_gb: 4, vram_guard_enabled: true, vram_free_gb: 8, vram_total_gb: 12 };
const SETTINGS_STAMP = '2026-01-01T00:00:00Z';
const SETTINGS_PARAMS = { temperature: 0.2, top_p: 1, max_tokens: 1000, presence_penalty: 0, frequency_penalty: 0 };
const SETTINGS_PARAM_KEYS = ['llm_params_audit', 'llm_params_scene_generate', 'llm_params_translation', 'llm_params_speech_draft'];
const SETTINGS_PROMPT_KEYS = ['audit_interference', 'audit_interference_anima', 'audit_vocabulary', 'audit_physical', 'scene_generate', 'scene_generate_anima', 'translation_ja_to_en', 'translation_en_to_ja', 'speech_draft_vlm_prompt', 'speech_draft_llm_prompt', 'speech_rewrite_system_prompt'];
const SETTINGS_KEYS: Record<string, string> = {
  bubble_detection_params: JSON.stringify({ min_area: 1000, min_brightness: 150 }),
  translation_provider: 'fugumt', translation_debounce: '500', translation_api_key: '', translation_api_url: '',
  translation_model: 'test-model', speech_draft_vlm_model: 'test-model', speech_draft_llm_model: 'test-model',
};
const SETTINGS_TONE = { id: 17, name: '丁寧', prompt: '丁寧に話す', description: '説明', sort_order: 2, created_at: SETTINGS_STAMP };
const SETTINGS_WORKFLOW = { id: 1, name: 'wf-e2e', created_at: SETTINGS_STAMP,
  json_body: { nodes: { '1': { class_type: 'KSampler', inputs: { seed: 1 } } } }, mappings: [],
  target_base_model_id: null, default_applied_assets: null };
let managerProcess: ChildProcessWithoutNullStreams | undefined;
let managerUrl = '';
let managerControlUrl = '';

async function stopManagerSandbox(): Promise<void> {
  const proc = managerProcess;
  const controlUrl = managerControlUrl;
  managerProcess = undefined;
  managerUrl = '';
  managerControlUrl = '';
  if (!proc || proc.exitCode !== null) return;
  try {
    if (controlUrl) {
      await fetch(`${controlUrl}/control/shutdown`, { method: 'POST', body: '{}' });
    }
  } catch {
    proc.kill();
  }
  await Promise.race([
    new Promise<void>((resolveExit) => {
      if (proc.exitCode !== null) resolveExit();
      else proc.once('exit', () => resolveExit());
    }),
    new Promise<void>((resolveTimeout) => setTimeout(() => {
      if (proc.exitCode === null) proc.kill();
      resolveTimeout();
    }, 3000)),
  ]);
}

async function startManagerSandbox(): Promise<void> {
  await stopManagerSandbox();
  const proc = spawn(resolve(process.cwd(), '../backend/.venv/Scripts/python.exe'),
    [resolve(process.cwd(), '../tests/support/server_manager_sandbox.py')],
    { cwd: resolve(process.cwd(), '..'), stdio: 'pipe' });
  managerProcess = proc;
  let output = '';
  await new Promise<void>((resolveReady, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill();
      reject(new Error(`Manager sandbox startup timed out: ${output}`));
    }, 10000);
    const onStderr = (chunk: Buffer) => { output += chunk.toString('utf8'); };
    const onExit = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Manager sandbox exited before startup (${code}): ${output}`));
    };
    const onData = (chunk: Buffer) => {
      output += chunk.toString('utf8');
      const nl = output.indexOf('\n');
      if (nl === -1) return;
      const line = output.slice(0, nl).trim();
      if (line.startsWith('{') && !settled) {
        settled = true;
        clearTimeout(timer);
        proc.stdout.off('data', onData);
        proc.stderr.off('data', onStderr);
        proc.off('exit', onExit);
        try {
          const value = JSON.parse(line) as { manager_url: string; control_url: string };
          managerUrl = value.manager_url;
          managerControlUrl = value.control_url;
          resolveReady();
        } catch (error) {
          reject(error);
        }
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onStderr);
    proc.once('exit', onExit);
  });
}

async function setManagerState(value: object): Promise<void> {
  const response = await fetch(`${managerControlUrl}/control/state`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
  if (!response.ok) throw new Error(`Manager sandbox state returned ${response.status}`);
}

interface StubApiState {
  workflows: unknown[] | null;
  mappingMasters: MappingMasterV2[] | null;
}

// Stub only backend API calls (pathname starts with /api/); never Vite module requests like /src/api/*.
async function stubApi(page: Page): Promise<StubApiState> {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const state: StubApiState = { workflows: null, mappingMasters: null };
  const keys = { ...SETTINGS_KEYS };
  const prompts = new Map<string, string>([
    ...SETTINGS_PARAM_KEYS.map((key) => [key, JSON.stringify(SETTINGS_PARAMS)] as [string, string]),
    ...SETTINGS_PROMPT_KEYS.map((key) => [key, '基準プロンプト'] as [string, string]),
    ...Object.entries(keys),
    ['current-model', 'test-model'],
  ]);
  const llmPrompt = (key: string, content: string) => ({ id: SETTINGS_PROMPT_KEYS.indexOf(key) + 1, key, content, description: null, updated_at: SETTINGS_STAMP });
  const llmRecords = () => [...prompts.entries()].map(([key, content]) => llmPrompt(key, content));
  let workflow = SETTINGS_WORKFLOW;
  const tone = { ...SETTINGS_TONE };
  const putRequests: Array<{ path: string; body: unknown }> = [];
  (page as Page & { __settingsPutRequests?: typeof putRequests }).__settingsPutRequests = putRequests;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const method = req.method();
    const payload = method === 'GET' ? undefined : req.postDataJSON();
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (method === 'PUT' || method === 'POST') putRequests.push({ path, body: payload });
    if (path === '/llm-prompts' && method === 'GET') return json(llmRecords());
    if (path === '/llm-prompts/models' && method === 'GET') return json(['test-model']);
    if (path === '/llm-prompts/current-model' && method === 'GET') return json(llmPrompt('current-model', prompts.get('current-model')!));
    if (path === '/llm-prompts/current-model' && method === 'PUT') {
      const model = (payload as { model: string }).model;
      prompts.set('current-model', model);
      return json(llmPrompt('current-model', model));
    }
    const promptMatch = path.match(/^\/llm-prompts\/([^/]+)$/);
    if (promptMatch && method === 'PUT') {
      const key = decodeURIComponent(promptMatch[1]);
      const content = (payload as { content: string }).content;
      prompts.set(key, content);
      return json(llmPrompt(key, content));
    }
    if (path === '/settings/vram' && method === 'PUT') return json({ ...VRAM, ...(payload as object) });
    if (path === '/settings/vram' && method === 'GET') return json(VRAM);
    if (path === '/speech-tone-presets' && method === 'GET') return json([tone]);
    if (path === '/speech-tone-presets' && method === 'POST') return json({ ...tone, ...(payload as object), id: 18 });
    if (path === '/speech-tone-presets/17' && method === 'PUT') return json({ ...tone, ...(payload as object) });
    if (path === '/workflows' && method === 'GET') return json(state.workflows ?? [{ id: 1, name: 'wf-e2e', created_at: SETTINGS_STAMP }]);
    if (path === '/workflows/1' && method === 'GET') return json(workflow);
    if (path === '/workflows/1' && method === 'PUT') { workflow = { ...workflow, ...(payload as object) }; return json(workflow); }
    if (method !== 'GET') return json({});
    if (path === '/mapping-masters') return json(state.mappingMasters ?? MASTERS);
    if (path === '/translate/dictionary') return json({ rules: [] });
    if (path === '/snapshots') return json([]);
    if (path === '/translate/stats') return json({ cached_entries_count: 0 });
    if (/\/speech-tone-presets$/.test(path)) return json([tone]);
    if (/\/stage-masters$|\/base-models$/.test(path)) return json([]);
    if (/\/(usages|status)$/.test(path) || /\/[0-9]+$/.test(path) || /settings|config|health/.test(path)) return json({});
    return json([]);
  });
  return state;
}

async function stubManagerProxy(
  page: Page,
  options?: { shouldAbort?: () => boolean; trackMeta?: string[] },
): Promise<void> {
  await page.route((url) => url.port === '8899' && url.pathname.startsWith('/api/'), async (route) => {
    if (options?.shouldAbort?.()) return route.abort();
    const original = new URL(route.request().url());
    options?.trackMeta?.push(`${route.request().method()} ${original.pathname}${original.search}`);
    const destination = new URL(original.pathname + original.search, managerUrl);
    const response = await route.fetch({ url: destination.href });
    await route.fulfill({ response });
  });
}

async function openSettings(
  page: Page,
  viewport: { width: number; height: number } = DESKTOP,
  hash = 'workflows',
): Promise<StubApiState> {
  const state = await stubApi(page);
  await page.setViewportSize(viewport);
  await page.goto(`/settings#${hash}`);
  await expect(page.locator(`#settings-panel-${hash}`)).toBeVisible();
  return state;
}

test.beforeAll(async () => { await startManagerSandbox(); });
test.afterAll(async () => { await stopManagerSandbox(); });

async function box(loc: Locator) {
  await expect(loc).toBeVisible();
  const b = await loc.boundingBox();
  if (!b) throw new Error('no boundingBox');
  return b;
}

const SETTINGS_TABS = [
  ['workflows', 'ワークフロー・モデル'], ['prompt', 'プロンプト支援'], ['dialogue', 'セリフ支援'],
  ['translation', '翻訳'], ['system', 'システム・一般'],
] as const;

async function openMappingManagementItem(page: Page, item: 'ステージ管理' | 'カスタム型マスタ'): Promise<void> {
  if ((page.viewportSize()?.width ?? DESKTOP.width) < 768) {
    const mapping = page.getByTestId('settings-card-mapping');
    await mapping.getByRole('button', { name: '管理 ⋯', exact: true }).click();
    await page.getByRole('menu', { name: 'Mapping master管理' }).getByRole('menuitem', { name: item, exact: true }).click();
    return;
  }
  await page.getByRole('button', { name: item, exact: true }).click();
}

async function selectSettingsTab(page: Page, hash: typeof SETTINGS_TABS[number][0]) {
  const tab = page.getByRole('tablist', { name: '設定カテゴリー' }).getByRole('tab', { name: SETTINGS_TABS.find(([key]) => key === hash)![1] });
  await tab.click();
  await expect(page.locator(`#settings-panel-${hash}`)).toBeVisible();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  for (const [otherHash] of SETTINGS_TABS) {
    const otherPanel = page.locator(`#settings-panel-${otherHash}`);
    if (otherHash === hash) await expect(otherPanel).toBeVisible();
    else await expect(otherPanel).toBeHidden();
  }
  return tab;
}

async function expectSelectedTabWithinViewport(page: Page, hash: typeof SETTINGS_TABS[number][0]) {
  const tabs = page.getByRole('tablist', { name: '設定カテゴリー' });
  const tab = tabs.getByRole('tab', { name: SETTINGS_TABS.find(([key]) => key === hash)![1] });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(new RegExp(`#${hash}$`));
  const geometry = await tab.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: rect.width, viewportWidth: document.documentElement.clientWidth };
  });
  console.log(`[REQ-381/T1] selected ${hash} tab geometry`, JSON.stringify(geometry));
  expect(geometry.left, `${hash} selected tab left edge`).toBeGreaterThanOrEqual(0);
  expect(geometry.right, `${hash} selected tab right edge`).toBeLessThanOrEqual(geometry.viewportWidth);
  return geometry;
}

function putRequests(page: Page) {
  return (page as Page & { __settingsPutRequests?: Array<{ path: string; body: unknown }> }).__settingsPutRequests ?? [];
}

function resetPutRequests(page: Page): void {
  const list = (page as Page & { __settingsPutRequests?: Array<{ path: string; body: unknown }> }).__settingsPutRequests;
  if (list) list.length = 0;
}

async function closeDialog(dialog: Locator, buttonName: '閉じる' | 'キャンセル' = '閉じる'): Promise<void> {
  await dialog.getByRole('button', { name: buttonName, exact: true }).first().click();
  await expect(dialog).toHaveCount(0);
}

test.describe('Settings responsive E2E', () => {
  test('[REQ-365/AC-1] Settings Desktop 1280x800: レイアウトとダイアログの物理配置', { tag: '@critical' }, async ({ page }) => {
    test.setTimeout(60_000);
    await setManagerState({
      running: [], pending: [], free_delay: 0, free_status: 200,
      queue_mode: 'normal', comfy_stopped: false,
    });
    const apiState = await openSettings(page, DESKTOP, 'workflows');
    await stubManagerProxy(page);

    await test.step('[REQ-365/AC-1] 1280px: dual pane', async () => {
      // Wait for deterministic readiness (mapping master rows rendered) and for the layout to stop moving,
      // reading all three rects in one atomic evaluate so cards cannot be measured at different load phases.
      await expect(page.getByTestId('settings-card-mapping').getByText('Seed').first()).toBeVisible();
      const rects = () => page.evaluate(() => {
        const r = (id: string) => {
          const b = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
          return { x: b.x, y: b.y + window.scrollY, width: b.width, height: b.height };
        };
        return { wf: r('settings-card-workflow'), bm: r('settings-card-basemodel'), mp: r('settings-card-mapping') };
      });
      let prev = JSON.stringify(await rects());
      await expect.poll(async () => {
        const cur = JSON.stringify(await rects());
        const stable = cur === prev;
        prev = cur;
        return stable;
      }, { intervals: [100, 100, 200, 250], timeout: 10_000 }).toBe(true);
      const { wf, bm, mp } = await rects();
      expect(bm.x).toBeCloseTo(wf.x, 0);
      expect(mp.x).toBeGreaterThan(wf.x + 1);
      expect(bm.y).toBeGreaterThanOrEqual(wf.y + wf.height - 1);
      expect(bm.y - (wf.y + wf.height)).toBeLessThanOrEqual(24);
      expect(Math.abs(mp.y - wf.y)).toBeLessThanOrEqual(2);
    });

    await test.step('[REQ-365/AC-9] 1280px: stage manager is centered, not a sheet', async () => {
      const vw = DESKTOP.width;
      const vh = DESKTOP.height;
      await openMappingManagementItem(page, 'ステージ管理');
      const dialog = page.getByRole('dialog', { name: /ステージ管理/ });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      const b = await box(dialog);
      expect(b.y + b.height).toBeLessThan(vh - 1);
      expect(Math.abs(b.x + b.width / 2 - vw / 2)).toBeLessThanOrEqual(2);
      await expect(page.getByTestId('modal-sheet-handle')).toBeHidden();
      await closeDialog(dialog);
    });

    await test.step('[REQ-365/AC-9] 1280px: stage manager backdrop covers the full viewport and blocks the header', async () => {
      const vw = DESKTOP.width;
      const vh = DESKTOP.height;
      await openMappingManagementItem(page, 'ステージ管理');
      const dialog = page.getByRole('dialog', { name: /ステージ管理/ });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      const backdrop = page.locator('.modal-backdrop');
      await expect(backdrop).toHaveCount(1);
      const b = await box(backdrop);
      expect(Math.abs(b.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.width - vw)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.height - vh)).toBeLessThanOrEqual(1);
      // Top strip (header area) must be covered by the backdrop itself, not by page content.
      const hit = await backdrop.evaluate((el, point) => document.elementFromPoint(point.x, point.y) === el, { x: Math.floor(vw / 2), y: 6 });
      expect(hit).toBe(true);
      await closeDialog(dialog);
    });

    await test.step('[REQ-430/AC-2] 1280px: long workflow list scrolls internally to match shorter mapping pane', async () => {
      const manyWorkflows = Array.from({ length: 15 }, (_, index) => ({
        ...SETTINGS_WORKFLOW,
        id: index + 1,
        name: `wf-e2e-${index + 1}`,
      }));
      const eightMasters: MappingMasterV2[] = Array.from({ length: 8 }, (_, index) => ({
        ...MASTERS[1],
        id: index + 1,
        base_key: `master_${index + 1}`,
        name: `Mapping Master ${index + 1}`,
        sort_order: index + 1,
      }));

      apiState.workflows = manyWorkflows;
      apiState.mappingMasters = eightMasters;
      try {
        await page.reload();
        await expect(page.locator('#settings-panel-workflows')).toBeVisible();
        await expect(page.getByText('wf-e2e-15')).toBeVisible();
        await expect(page.getByText('Mapping Master 8')).toBeVisible();

        const wfScroll = page.getByTestId('workflow-list-scroll');
        await expect(wfScroll).toBeVisible();
        await expect.poll(async () => wfScroll.evaluate((el) => el.style.maxHeight), { timeout: 10_000 }).not.toBe('');

        const scrollMetrics = await wfScroll.evaluate((el) => ({
          overflowY: getComputedStyle(el).overflowY,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        }));
        expect(scrollMetrics.overflowY).toBe('auto');
        expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight);

        const bmBox = await box(page.getByTestId('settings-card-basemodel'));
        const mpBox = await box(page.getByTestId('settings-card-mapping'));
        expect(Math.abs(bmBox.y + bmBox.height - (mpBox.y + mpBox.height))).toBeLessThanOrEqual(48);

        await page.setViewportSize(MOBILE);
        await expect.poll(async () => wfScroll.evaluate((el) => el.style.maxHeight), { timeout: 10_000 }).toBe('');
      } finally {
        apiState.workflows = null;
        apiState.mappingMasters = null;
      }
    });

    await test.step('[REQ-380/AC-1] [REQ-381/AC-11] 1280px/375px: Manager action stays accessible and contained', async () => {
      await page.setViewportSize(DESKTOP);
      await selectSettingsTab(page, 'system');
      await expect(page.getByRole('button', { name: /Comfy LISTEN/ })).toBeVisible();
      for (const vp of [DESKTOP, MOBILE]) {
        await page.setViewportSize(vp);
        const memoryButton = page.getByRole('button', { name: /ComfyUIのメモリ解放/ });
        const row = page.getByRole('listitem', { name: 'ComfyUI' });
        await expect(row).toBeVisible();
        const lamp = row.getByRole('img', { name: /^死活: (稼働中|停止中|不明)$/ });
        await expect(lamp).toBeVisible();
        await expect(memoryButton).toBeVisible();
        const bounds = await memoryButton.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.width).toBeGreaterThanOrEqual(44);
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
        const logToggle = row.getByRole('button', { name: /^ログ [▼▲]$/ });
        const logBefore = await logToggle.evaluate((el) => ({ expanded: el.getAttribute('aria-expanded'), controls: el.getAttribute('aria-controls'), disabled: (el as HTMLButtonElement).disabled }));
        if (logBefore.expanded === 'true') {
          await logToggle.click();
          await expect(logToggle).toHaveAttribute('aria-expanded', 'false');
        }
        if (vp === MOBILE) await page.screenshot({ path: test.info().outputPath(`REQ-381-manager-${vp.width}.png`), fullPage: true, mask: [page.locator('#service-log-comfy')] });
        await logToggle.click();
        await expect.poll(async () => logToggle.getAttribute('aria-expanded'), { timeout: 3000 }).toBe('true');
        const logRegion = row.getByRole('region', { name: 'ComfyUI のログ', exact: true });
        await expect(logRegion).toBeVisible();
        await expect(page.locator('#service-log-comfy')).toBeVisible();
        await expect(logRegion.getByRole('button', { name: 'ComfyUI のログを再取得', exact: true })).toBeVisible();
        const logBounds = await box(logRegion);
        expect(logBounds.x).toBeGreaterThanOrEqual(0);
        expect(logBounds.x + logBounds.width).toBeLessThanOrEqual(vp.width);
        const memoryBoundsWithLog = await memoryButton.boundingBox();
        expect(memoryBoundsWithLog).not.toBeNull();
        expect(memoryBoundsWithLog!.x + memoryBoundsWithLog!.width <= logBounds.x || logBounds.x + logBounds.width <= memoryBoundsWithLog!.x || memoryBoundsWithLog!.y + memoryBoundsWithLog!.height <= logBounds.y || logBounds.y + logBounds.height <= memoryBoundsWithLog!.y).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        await page.screenshot({ path: test.info().outputPath(`REQ-380-${vp.width}.png`), mask: [page.locator('#service-log-comfy')] });
        if (vp === MOBILE) {
          await memoryButton.focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('[role="status"]').filter({ hasText: /受付|受け付け/ })).toBeVisible();
        }
      }
    });

    await test.step('[REQ-433/AC-4] desktop viewports preserve toggle switch and status lamp behavior and accessibility', async () => {
      await setManagerState({
        running: [],
        pending: [],
        free_delay: 0,
        free_status: 200,
        queue_mode: 'normal',
        comfy_stopped: true,
      });
      await page.setViewportSize(DESKTOP);
      await page.reload();
      await expect(page.locator('#settings-panel-system')).toBeVisible();

      const serviceSection = page.locator('section[aria-labelledby="service-connections-title"]');
      const lamps = serviceSection.locator('[role="img"][aria-label^="死活: "]');
      const lampCount = await lamps.count();
      expect(lampCount).toBe(4);
      for (let i = 0; i < lampCount; i++) {
        const m = await lamps.nth(i).evaluate((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return { width: r.width, height: r.height, radius: parseFloat(cs.borderTopLeftRadius) };
        });
        expect(Math.abs(m.width - m.height)).toBeLessThanOrEqual(0.5);
        expect(m.radius).toBeGreaterThanOrEqual(m.width / 2 - 0.5);
      }

      const desktopBadgeDot = page.locator('[data-testid="system-status-badge"]:visible').first().locator('span.rounded-full').first();
      await expect(desktopBadgeDot).toBeVisible();
      const dotMetrics = await desktopBadgeDot.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { width: r.width, height: r.height, radius: parseFloat(cs.borderTopLeftRadius) };
      });
      expect(Math.abs(dotMetrics.width - dotMetrics.height)).toBeLessThanOrEqual(0.5);
      expect(dotMetrics.radius).toBeGreaterThanOrEqual(dotMetrics.width / 2 - 0.5);

      const toggle = page.getByRole('switch', { name: 'VRAM安全ガードを有効化' });
      await expect(toggle).toHaveAttribute('aria-checked', 'true');
      const track = toggle.locator('xpath=..').locator('div[data-radius-exempt]');
      const trackMetrics = await track.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const after = getComputedStyle(el, '::after');
        return {
          trackW: r.width,
          trackH: r.height,
          trackRadius: parseFloat(cs.borderTopLeftRadius),
          knobW: parseFloat(after.width),
          knobH: parseFloat(after.height),
          knobRadius: parseFloat(after.borderTopLeftRadius),
        };
      });
      expect(trackMetrics.trackW).toBeGreaterThan(trackMetrics.trackH);
      expect(trackMetrics.trackRadius).toBeGreaterThanOrEqual(trackMetrics.trackH / 2 - 0.5);
      expect(Math.abs(trackMetrics.knobW - trackMetrics.knobH)).toBeLessThanOrEqual(0.5);
      expect(trackMetrics.knobRadius).toBeGreaterThanOrEqual(trackMetrics.knobW / 2 - 0.5);

      await toggle.focus();
      const waitVramPut = () => page.waitForResponse((res) => res.url().includes('/api/settings/vram') && res.request().method() === 'PUT');
      await Promise.all([waitVramPut(), page.keyboard.press('Space')]);
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      await Promise.all([waitVramPut(), page.keyboard.press('Space')]);
      await expect(toggle).toHaveAttribute('aria-checked', 'true');
    });

    await test.step('[REQ-381/AC-12] dirty native reload beforeunload Cancel keeps the latest draft', async () => {
      resetPutRequests(page);
      await page.setViewportSize(DESKTOP);
      await selectSettingsTab(page, 'prompt');
      const prompt = page.locator('#settings-panel-prompt');
      const details = prompt.getByRole('button', { name: 'プロンプト診断・生成の詳細設定', exact: true });
      if (await details.getAttribute('aria-expanded') === 'false') await details.click();
      const field = prompt.locator('#prompt-content-audit_interference');
      await field.click();
      await field.fill('');
      await field.pressSequentially('reload確認draft');
      await field.blur();
      await expect(field).toHaveValue('reload確認draft');
      const dirtyGesture = await page.evaluate(() => ({
        url: location.href,
        historyLength: history.length,
        hasBeenActive: navigator.userActivation.hasBeenActive,
      }));
      const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
      await nav.getByRole('link', { name: 'History', exact: true }).click();
      const guard = page.getByRole('dialog', { name: '未保存の設定', exact: true });
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: 'キャンセル', exact: true }).click();
      await expect(page).toHaveURL(/\/settings#prompt$/);
      await expect(field).toHaveValue('reload確認draft');
      const cdp = await page.context().newCDPSession(page);
      let beforeUnloadSeen = false;
      let dialogType: string | undefined;
      const dialogHandler = async (dialog: import('@playwright/test').Dialog) => {
        dialogType = dialog.type();
        if (dialog.type() === 'beforeunload') {
          beforeUnloadSeen = true;
          await dialog.dismiss();
        }
      };
      page.on('dialog', dialogHandler);
      try {
        const windowObject = await cdp.send('Runtime.evaluate', { expression: 'window' });
        const eventListeners = await cdp.send('DOMDebugger.getEventListeners', { objectId: windowObject.result.objectId });
        const beforeUnloadListenerCount = eventListeners.listeners.filter((listener: { type: string }) => listener.type === 'beforeunload').length;
        const reloadAttempt = page.reload({ timeout: 3000 }).catch(() => undefined);
        await Promise.race([reloadAttempt, new Promise((resolve) => setTimeout(resolve, 500))]);
        console.log('[REQ-381/AC-12] beforeunload diagnostic', JSON.stringify({
          dirtyGesture,
          beforeUnloadListenerCount,
          dialogType: dialogType ?? null,
          beforeUnloadSeen,
          urlAfterReloadAttempt: page.url(),
        }));
        expect(dirtyGesture.url).toMatch(/\/settings#prompt$/);
        expect(dirtyGesture.hasBeenActive).toBe(true);
        expect(beforeUnloadSeen).toBe(true);
        await expect(page).toHaveURL(/\/settings#prompt$/);
        await expect(field).toHaveValue('reload確認draft');
        expect(putRequests(page)).toHaveLength(0);
      } finally {
        page.off('dialog', dialogHandler);
        await cdp.detach();
      }
    });

    await test.step('[REQ-381/AC-12] dirty POP Cancel after real Settings history navigation preserves draft', async () => {
      resetPutRequests(page);
      await page.goto('about:blank');
      await page.setViewportSize(DESKTOP);
      await page.goto('/settings#prompt');
      await expect(page.locator('#settings-panel-prompt')).toBeVisible();
      const primaryNav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
      await primaryNav.getByRole('link', { name: 'History', exact: true }).click();
      await expect(page).toHaveURL(/\/history$/);
      await primaryNav.getByRole('link', { name: 'Settings', exact: true }).click();
      await expect(page).toHaveURL(/\/settings#workflows$/);
      await selectSettingsTab(page, 'prompt');
      const prompt = page.locator('#settings-panel-prompt');
      const details = prompt.getByRole('button', { name: 'プロンプト診断・生成の詳細設定', exact: true });
      if (await details.getAttribute('aria-expanded') === 'false') await details.click();
      const field = prompt.locator('#prompt-content-audit_interference');
      await field.fill('POP確認draft');
      await field.blur();
      await expect(field).toHaveValue('POP確認draft');
      const beforePop = await page.evaluate(() => ({ url: location.href, historyLength: history.length }));
      await page.goBack();
      const afterFirstPop = page.url();
      if (afterFirstPop.includes('#workflows')) await page.goBack();
      const guard = page.getByRole('dialog', { name: '未保存の設定', exact: true });
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: 'キャンセル', exact: true }).click();
      await expect(page).toHaveURL(/\/settings#workflows$/);
      await expect(field).toHaveValue('POP確認draft');
      expect(beforePop.url).toMatch(/\/settings#prompt$/);
      expect(putRequests(page)).toHaveLength(0);
    });
  });

  test('[REQ-365/AC-2] Settings Mobile 375x667: レイアウトと到達性', { tag: '@critical' }, async ({ page }) => {
    test.setTimeout(120_000);
    const apiState = await openSettings(page, MOBILE, 'workflows');
    let failManager = false;
    await stubManagerProxy(page, { shouldAbort: () => failManager });

    await test.step('[REQ-365/AC-2] 375px: interactive controls are >=44px', async () => {
      await expect(page.locator(MASTER_CARD).first()).toBeVisible();
      const violations = await page.evaluate(() => {
        const sel = 'button, select, input:not([type=checkbox]):not([type=radio]), [role=tab]';
        const out: string[] = [];
        document.querySelectorAll('.req314-settings').forEach((root) => {
          root.querySelectorAll<HTMLElement>(sel).forEach((el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (cs.visibility === 'hidden' || cs.display === 'none' || r.width === 0 || r.height === 0) return;
            if (el.closest('[hidden]')) return;
            const iconOnly = el.tagName === 'BUTTON' && !(el.textContent ?? '').trim();
            const bad = r.height < 44 - 0.5 || (iconOnly && r.width < 44 - 0.5);
            if (bad) {
              out.push(`${el.tagName.toLowerCase()}[${el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 20)}] ${Math.round(r.width)}x${Math.round(r.height)}`);
            }
          });
        });
        return out;
      });
      expect(violations, `under 44px:\n${violations.join('\n')}`).toEqual([]);
    });

    await test.step('[REQ-365/AC-3] 375px: mapping master cards', async () => {
      const card = page.locator(MASTER_CARD).first();
      await expect(card).toBeVisible();
      await expect(card).toHaveCSS('display', 'grid');
      await expect(card.locator('.settings-mobile-card__target-node')).toHaveCSS('display', 'none');
      const cb = await box(card);
      const ab = await box(card.locator('.settings-mobile-card__actions'));
      expect(cb.x + cb.width - (ab.x + ab.width)).toBeLessThanOrEqual(16);
      await expect(page.getByTestId('settings-card-mapping').locator('thead:visible')).toHaveCount(0);
    });

    await test.step('[REQ-365/AC-9] 375px: stage manager opens as bottom sheet (one handle, 16px top radius, <=85dvh, no legacy ::before)', async () => {
      const vh = MOBILE.height;
      await openMappingManagementItem(page, 'ステージ管理');
      const dialog = page.getByRole('dialog', { name: /ステージ管理/ });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      const b = await box(dialog);
      expect(Math.abs(b.y + b.height - vh)).toBeLessThanOrEqual(1);
      await expect(dialog).toHaveCSS('border-top-left-radius', '16px');
      await expect(dialog).toHaveCSS('border-top-right-radius', '16px');
      await expect(page.getByTestId('modal-sheet-handle')).toHaveCount(1);
      await expect(page.getByTestId('modal-sheet-handle')).toBeVisible();
      const beforeContent = await dialog.evaluate((el) => getComputedStyle(el, '::before').content);
      expect(['none', 'normal']).toContain(beforeContent);
      const maxH = await dialog.evaluate((el) => parseFloat(getComputedStyle(el).maxHeight));
      expect(maxH).toBeLessThanOrEqual(vh * 0.85 + 1);
      await closeDialog(dialog);
    });

    await test.step('[REQ-365/AC-9] 375px: stage manager backdrop covers the full viewport and blocks the header', async () => {
      const vw = MOBILE.width;
      const vh = MOBILE.height;
      await openMappingManagementItem(page, 'ステージ管理');
      const dialog = page.getByRole('dialog', { name: /ステージ管理/ });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
      const backdrop = page.locator('.modal-backdrop');
      await expect(backdrop).toHaveCount(1);
      const b = await box(backdrop);
      expect(Math.abs(b.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.width - vw)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.height - vh)).toBeLessThanOrEqual(1);
      // Top strip (header area) must be covered by the backdrop itself, not by page content.
      const hit = await backdrop.evaluate((el, point) => document.elementFromPoint(point.x, point.y) === el, { x: Math.floor(vw / 2), y: 6 });
      expect(hit).toBe(true);
      await closeDialog(dialog);
    });

    await test.step('[REQ-381/AC-2] 375px: every Settings panel stays within viewport and cards do not overlap', async () => {
      for (const [hash] of SETTINGS_TABS) {
        await selectSettingsTab(page, hash);
        const bounds = await page.evaluate(() => ({
          doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          panel: (() => { const e = document.querySelector('[id^="settings-panel-"]:not([hidden])') as HTMLElement; return !e || e.scrollWidth <= e.clientWidth; })(),
        }));
        expect(bounds.doc, `${MOBILE.width}px ${hash} document overflow`).toBe(true);
        expect(bounds.panel, `${MOBILE.width}px ${hash} panel overflow`).toBe(true);
      }
      await page.screenshot({ path: test.info().outputPath('REQ-381-375.png'), fullPage: true });
    });

    await test.step('[REQ-365/AC-2] 375px: content bottom padding clears the bottom nav', async () => {
      const panel = page.locator('#settings-panel-system');
      await expect(panel).toBeVisible();
      const scroller = page.getByTestId('settings-content-container').locator('..');
      await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      const gap = await panel.evaluate((el) => {
        const last = el.lastElementChild as HTMLElement;
        return window.innerHeight - last.getBoundingClientRect().bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(54);
    });

    await test.step('[REQ-433/AC-3] mobile toggle switches render as pill track with circular knob and 44x44 hit target', async () => {
      const toggle = page.getByRole('switch', { name: 'VRAM安全ガードを有効化' });
      await expect(toggle).toHaveAttribute('aria-checked', 'true');

      const label = toggle.locator('xpath=..');
      const track = label.locator('div[data-radius-exempt]');
      await expect(track).toBeVisible();

      const styles = await track.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const after = getComputedStyle(el, '::after');
        const labelRect = el.parentElement!.getBoundingClientRect();
        return {
          trackW: r.width,
          trackH: r.height,
          trackRadius: parseFloat(cs.borderTopLeftRadius),
          knobW: parseFloat(after.width),
          knobH: parseFloat(after.height),
          knobRadius: parseFloat(after.borderTopLeftRadius),
          labelW: labelRect.width,
          labelH: labelRect.height,
        };
      });

      expect(styles.trackW).toBeGreaterThan(styles.trackH);
      expect(styles.trackH).toBeLessThan(44);
      expect(styles.trackRadius).toBeGreaterThanOrEqual(styles.trackH / 2 - 0.5);
      expect(Math.abs(styles.knobW - styles.knobH)).toBeLessThanOrEqual(0.5);
      expect(styles.knobRadius).toBeGreaterThanOrEqual(styles.knobW / 2 - 0.5);
      expect(styles.labelW).toBeGreaterThanOrEqual(44);
      expect(styles.labelH).toBeGreaterThanOrEqual(44);

      await label.click();
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      await label.click();
      await expect(toggle).toHaveAttribute('aria-checked', 'true');
    });

    await test.step('[REQ-381/AC-6] 375px: info popup has opaque readable content and closes on Escape', async () => {
      await selectSettingsTab(page, 'dialogue');
      const info = page.getByRole('button', { name: '説明: 最小面積の説明' });
      await info.scrollIntoViewIfNeeded();
      await expect(info).toBeInViewport();
      const scroller = page.getByTestId('settings-content-container').locator('..');
      const scrollBefore = await scroller.evaluate((el) => el.scrollTop);
      await info.click();
      const tip = page.getByRole('dialog', { name: '最小面積の説明' });
      await expect(tip).toBeVisible();
      expect(await scroller.evaluate((el) => el.scrollTop), 'outer Settings scroll must remain stable during info open').toBe(scrollBefore);
      expect(await tip.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(24, 24, 27)');
      const bounds = await box(tip);
      expect(bounds.x).toBeGreaterThanOrEqual(8); expect(bounds.y).toBeGreaterThanOrEqual(8);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(MOBILE.width - 8); expect(bounds.y + bounds.height).toBeLessThanOrEqual(MOBILE.height - 8);
      const popupScroll = await tip.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
      if (popupScroll.scrollHeight > popupScroll.clientHeight) {
        await tip.hover();
        await page.mouse.wheel(0, 40);
        await expect(tip).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(tip).toHaveCount(0);
      await info.click();
      await expect(tip).toBeVisible();
      await page.mouse.wheel(0, 40);
      await expect(tip).toHaveCount(0);
      await info.scrollIntoViewIfNeeded();
      await info.click();
      await expect(tip).toBeVisible();
      await page.setViewportSize(DESKTOP);
      await expect(tip).toHaveCount(0);
      await page.setViewportSize(MOBILE);
      await info.scrollIntoViewIfNeeded();
      await info.click();
      await expect(tip).toBeVisible();
      await selectSettingsTab(page, 'translation');
      await expect(tip).toHaveCount(0);
    });

    await test.step('[REQ-365/AC-9] 375px: sheet backdrop is not shrunk (modal-backdrop covers the full viewport height)', async () => {
      const vh = MOBILE.height;
      await selectSettingsTab(page, 'dialogue');
      await page.getByRole('button', { name: /プリセット追加/ }).click();
      const dialog = page.getByRole('dialog', { name: /新規口調プリセット作成/ });
      await expect(dialog).toBeVisible();
      const bd = await box(page.locator('.modal-backdrop'));
      expect(Math.abs(bd.height - vh)).toBeLessThanOrEqual(1);
      await closeDialog(dialog, 'キャンセル');
    });

    await test.step('[REQ-381/AC-10] 375x667: tone create modal keeps Cancel and Save visible', async () => {
      resetPutRequests(page);
      await page.getByRole('button', { name: /プリセット追加/ }).click();
      const dialog = page.getByRole('dialog', { name: '新規口調プリセット作成', exact: true });
      await expect(dialog).toBeVisible();
      const diagnostic = await dialog.evaluate((el) => {
        const rect = (node: Element) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
        const styleData = (node: Element) => {
          const style = getComputedStyle(node);
          return { tag: node.tagName, className: (node as HTMLElement).className, rect: rect(node),
            flexWrap: style.flexWrap, flexDirection: style.flexDirection, minWidth: style.minWidth,
            width: style.width, maxWidth: style.maxWidth, overflowX: style.overflowX };
        };
        const form = el.querySelector('form'); const backdrop = document.querySelector('.modal-backdrop');
        return { viewport: { innerWidth: window.innerWidth, innerHeight: window.innerHeight,
          visualWidth: window.visualViewport?.width, visualHeight: window.visualViewport?.height },
          dialog: styleData(el), backdrop: backdrop ? styleData(backdrop) : null,
          form: form ? styleData(form) : null,
          formChildren: form ? Array.from(form.children).map(styleData) : Array.from(el.children).map(styleData) };
      });
      console.log('[REQ-381/AC-10] pre-fix 375x667 tone layout', JSON.stringify(diagnostic));
      await page.screenshot({ path: test.info().outputPath('REQ-381-tone-375x667.png'), fullPage: true,
        mask: [dialog.locator('input,textarea'), page.locator('#service-log-comfy')] });
      const cancel = dialog.getByRole('button', { name: 'キャンセル', exact: true });
      const save = dialog.getByRole('button', { name: '保存', exact: true });
      const cancelBox = await box(cancel); const saveBox = await box(save);
      const dialogBox = await box(dialog);
      console.log('[REQ-381/AC-10] 375x667 tone modal geometry', JSON.stringify({ viewport: MOBILE, dialog: dialogBox, cancel: cancelBox, save: saveBox }));
      expect(cancelBox.x).toBeGreaterThanOrEqual(0); expect(saveBox.x).toBeGreaterThanOrEqual(0);
      expect(cancelBox.x + cancelBox.width).toBeLessThanOrEqual(MOBILE.width); expect(saveBox.x + saveBox.width).toBeLessThanOrEqual(MOBILE.width);
      expect(cancelBox.x).toBeLessThan(saveBox.x);
      expect(cancelBox.height).toBeGreaterThanOrEqual(44); expect(saveBox.height).toBeGreaterThanOrEqual(44);
      expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(MOBILE.height); expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(MOBILE.height);
      await dialog.getByPlaceholder('例: ツンデレ風, お嬢様風', { exact: true }).fill('テスト口調');
      await dialog.locator('textarea[required]').fill('テスト用の指示');
      expect(putRequests(page)).toHaveLength(0);
      await save.click();
      await expect.poll(() => putRequests(page).filter((r) => r.path === '/speech-tone-presets').length).toBe(1);
    });

    await test.step('[REQ-381/AC-9] 375px: direct #system selection scrolls the selected tab fully into view', async () => {
      await setManagerState({
        running: [],
        pending: [],
        free_delay: 0,
        free_status: 200,
        queue_mode: 'normal',
        comfy_stopped: true,
      });
      failManager = false;
      await page.goto('about:blank');
      await page.goto('/settings#system');
      await expect(page.locator('#settings-panel-system')).toBeVisible();
      const geometry = await expectSelectedTabWithinViewport(page, 'system');
      await page.screenshot({ path: test.info().outputPath('REQ-381-T1-system-initial-375.png'), fullPage: true });
      expect(geometry.width).toBeGreaterThan(0);
    });

    await test.step('[REQ-433/AC-2] mobile status lamps render as true circles without square distortion', async () => {
      try {
        await expect(page.locator('#settings-panel-system')).toBeVisible();
        const assertTrueCircle = async (loc: Locator, maxPx = 16) => {
          const m = await loc.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
              width: r.width,
              height: r.height,
              radius: parseFloat(cs.borderTopLeftRadius),
              minW: cs.minWidth,
              tag: el.tagName,
              cls: el.className,
            };
          });
          expect(m.width, JSON.stringify(m)).toBeGreaterThan(0);
          expect(m.width, JSON.stringify(m)).toBeLessThanOrEqual(maxPx);
          expect(Math.abs(m.width - m.height), JSON.stringify(m)).toBeLessThanOrEqual(0.5);
          expect(m.radius, JSON.stringify(m)).toBeGreaterThanOrEqual(m.width / 2 - 0.5);
        };

        const serviceSection = page.locator('section[aria-labelledby="service-connections-title"]');
        await expect(serviceSection.getByRole('img', { name: '死活: 稼働中' }).first()).toBeVisible();
        await expect(serviceSection.getByRole('img', { name: '死活: 停止中' }).first()).toBeVisible();

        const lamps = serviceSection.locator('[role="img"][aria-label^="死活: "]');
        const lampCount = await lamps.count();
        expect(lampCount).toBe(4);
        for (let i = 0; i < lampCount; i++) {
          await assertTrueCircle(lamps.nth(i));
        }

        const headerBadge = page.locator('[data-testid="system-status-badge"]:visible').first();
        await expect(headerBadge).toBeVisible();
        const innerDot = headerBadge.locator('span.rounded-full').first();
        if ((await innerDot.count()) > 0) {
          await assertTrueCircle(innerDot, 12);
          const pillMetrics = await headerBadge.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return { height: r.height, radius: parseFloat(cs.borderTopLeftRadius) };
          });
          expect(pillMetrics.radius).toBeGreaterThanOrEqual(pillMetrics.height / 2 - 0.5);
        } else {
          await assertTrueCircle(headerBadge, 12);
        }
        const hitSlop = await headerBadge.evaluate((el) => {
          const before = getComputedStyle(el, '::before');
          return { width: parseFloat(before.width), height: parseFloat(before.height) };
        });
        expect(hitSlop.width).toBeGreaterThanOrEqual(44);
        expect(hitSlop.height).toBeGreaterThanOrEqual(44);

        failManager = true;
        await page.reload();
        await expect(page.locator('#settings-panel-system')).toBeVisible();
        await expect(serviceSection.getByRole('img', { name: '死活: 不明' }).first()).toBeVisible();
        const unknownLamps = serviceSection.locator('[role="img"][aria-label="死活: 不明"]');
        const unknownCount = await unknownLamps.count();
        expect(unknownCount).toBe(4);
        for (let i = 0; i < unknownCount; i++) {
          await assertTrueCircle(unknownLamps.nth(i));
        }
      } finally {
        failManager = false;
      }
    });

    await test.step('[REQ-430/AC-1] 1280px and 375px: mapping master title stays visible above stage badges', async () => {
      const multiStageMasters: MappingMasterV2[] = [
        {
          id: 101,
          group_id: null,
          base_key: 'multi_stage_prompt',
          name: 'とても長い名称のマッピングマスタ（複数ステージ構成時でもタイトルが埋没しない検証用）',
          param_name: 'text',
          input_type: 'textarea',
          expected_class_types: ['CLIPTextEncode'],
          base_title_patterns: ['positive'],
          sort_order: 1,
          variants: [
            { id: 1, master_id: 101, stage_id: 1, stage_key: 'base', stage_name: 'Base', stage_suffix: '', custom_role_override: null, computed_role: 'multi_stage_prompt', extra_title_patterns: null, is_enabled: true },
            { id: 2, master_id: 101, stage_id: 2, stage_key: 'refiner', stage_name: 'Refiner', stage_suffix: '_refiner', custom_role_override: null, computed_role: 'multi_stage_prompt_refiner', extra_title_patterns: null, is_enabled: true },
            { id: 3, master_id: 101, stage_id: 3, stage_key: 'upscale', stage_name: 'Upscale', stage_suffix: '_upscale', custom_role_override: null, computed_role: 'multi_stage_prompt_upscale', extra_title_patterns: null, is_enabled: true },
            { id: 4, master_id: 101, stage_id: 4, stage_key: 'detailer', stage_name: 'Detailer', stage_suffix: '_detailer', custom_role_override: null, computed_role: 'multi_stage_prompt_detailer', extra_title_patterns: null, is_enabled: true },
          ],
        },
      ];

      apiState.mappingMasters = multiStageMasters;
      try {
        await page.goto('about:blank');
        await page.setViewportSize(DESKTOP);
        await page.goto('/settings#workflows');
        await expect(page.locator('#settings-panel-workflows')).toBeVisible();

        for (const vp of [DESKTOP, MOBILE]) {
          await page.setViewportSize(vp);
          const card = page.locator(MASTER_CARD).first();
          await expect(card).toBeVisible();
          await expect(card).toHaveCSS('display', 'grid');

          const cb = await box(card);
          const tb = await box(card.locator('.settings-mobile-card__title'));
          const ab = await box(card.locator('.settings-mobile-card__actions'));
          const bb = await box(card.locator('.settings-mobile-card__badges'));

          expect(tb.y + tb.height).toBeLessThanOrEqual(bb.y + 1);
          expect(tb.width).toBeGreaterThanOrEqual(vp.width >= DESKTOP.width ? 150 : 120);
          expect(cb.x + cb.width - (ab.x + ab.width)).toBeLessThanOrEqual(16);
        }
      } finally {
        apiState.mappingMasters = null;
      }
    });

    await test.step('[REQ-381/AC-9] 375px: native Chromium touch swipe honors distance threshold and changes tabs', async () => {
      const browser = page.context().browser();
      expect(browser).not.toBeNull();
      const context = await browser!.newContext({ viewport: MOBILE, hasTouch: true });
      const touchPage = await context.newPage();
      try {
        await openSettings(touchPage, MOBILE, 'workflows');
        const contentScroller = touchPage.getByTestId('settings-content-container').locator('..');
        const initialWorkflow = await box(touchPage.getByTestId('settings-card-workflow'));
        const initialBasemodel = await box(touchPage.getByTestId('settings-card-basemodel'));
        const initialGapY = Math.floor((initialWorkflow.y + initialWorkflow.height + initialBasemodel.y) / 2);
        if (initialGapY > 520) {
          await contentScroller.evaluate((el, delta) => { el.scrollTop += delta; }, initialGapY - 500);
        }
        const workflow = await box(touchPage.getByTestId('settings-card-workflow'));
        const basemodel = await box(touchPage.getByTestId('settings-card-basemodel'));
        const x = Math.floor((workflow.x + workflow.width / 2));
        const y = Math.floor((workflow.y + workflow.height + basemodel.y) / 2);
        const neutral = await touchPage.evaluate(({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          return !!el && !el.closest('button,a,input,select,textarea,[role="button"],[role="tab"],[role="menu"],[role="dialog"]');
        }, { x, y });
        expect(neutral).toBe(true);
        const cdp = await context.newCDPSession(touchPage);
        const dispatch = async (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', touchPoints: Array<{ x: number; y: number; id: number }>) => {
          await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        };
        const swipe = async (dx: number, dy = 0) => {
          await dispatch('touchStart', [{ x, y, id: 1 }]);
          await dispatch('touchMove', [{ x: x + dx, y: y + dy, id: 1 }]);
          await dispatch('touchEnd', []);
        };
        await swipe(80);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        await swipe(-47);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        await swipe(-18, 12);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        await dispatch('touchStart', [{ x, y, id: 1 }]);
        await dispatch('touchMove', [{ x, y: y + 13, id: 1 }]);
        await dispatch('touchMove', [{ x: x - 80, y: y + 13, id: 1 }]);
        await dispatch('touchEnd', []);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        await dispatch('touchStart', [{ x, y, id: 1 }, { x: x + 12, y, id: 2 }]);
        await dispatch('touchMove', [{ x: x - 80, y, id: 1 }, { x: x - 68, y, id: 2 }]);
        await dispatch('touchEnd', []);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        await dispatch('touchStart', [{ x, y, id: 1 }]);
        await dispatch('touchMove', [{ x: x - 80, y, id: 1 }]);
        await dispatch('touchCancel', []);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        const scrollBefore = await contentScroller.evaluate((el) => el.scrollTop);
        await dispatch('touchStart', [{ x, y, id: 1 }]);
        await dispatch('touchMove', [{ x, y: y - 100, id: 1 }]);
        await dispatch('touchEnd', []);
        await expect.poll(() => contentScroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(scrollBefore);
        await swipe(-48);
        await expect(touchPage.locator('#settings-panel-prompt')).toBeVisible();
        await expectSelectedTabWithinViewport(touchPage, 'prompt');
        await touchPage.screenshot({ path: test.info().outputPath('REQ-381-T1-native-swipe-prompt-375.png'), fullPage: true });
        await swipe(48);
        await expect(touchPage.locator('#settings-panel-workflows')).toBeVisible();
        await selectSettingsTab(touchPage, 'dialogue');
        const input = await box(touchPage.getByRole('spinbutton', { name: '最小面積 (min_area: 画素数)' }));
        const ix = Math.floor(input.x + input.width / 2); const iy = Math.floor(input.y + input.height / 2);
        await dispatch('touchStart', [{ x: ix, y: iy, id: 1 }]);
        await dispatch('touchMove', [{ x: ix - 80, y: iy, id: 1 }]);
        await dispatch('touchEnd', []);
        await expect(touchPage.locator('#settings-panel-dialogue')).toBeVisible();
        await cdp.detach();
      } finally {
        await context.close();
      }
    });
  });
});

