/**
 * レーンB: 実バックエンドへの `/api/*`・`/api/ws` 接続を意図する。
 * REQ-396 の共通 WS 遮断の対象外（明示的な例外）。
 * `run_e2e_system.py` 専用で、既定の Gate 3 では収集しない。
 */
import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { DESKTOP } from '../support/viewports';

test.use({ viewport: DESKTOP });

interface TrackedWs {
  urls: string[];
  frames: string[];
}

async function stubManager(page: Page): Promise<void> {
  await page.route(
    (url) => url.port === '8899',
    async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === '/api/status') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            fe: { running: true, status: 'running' },
            be: { running: true, status: 'running' },
            comfy: {
              running: false,
              status: 'stopped',
              execution_state: 'idle',
              queue_running: 0,
              queue_pending: 0,
            },
            action_in_progress: null,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({}),
      });
    },
  );
}

function trackApiWebSocket(page: Page): TrackedWs {
  const tracked: TrackedWs = { urls: [], frames: [] };
  page.on('websocket', (ws) => {
    if (!ws.url().includes('/api/ws')) return;
    tracked.urls.push(ws.url());
    ws.on('framereceived', (event) => {
      if (typeof event.payload === 'string') {
        tracked.frames.push(event.payload);
      }
    });
  });
  return tracked;
}

function hasGenerationJobStatus(
  frames: string[],
  jobId: string,
  statuses?: ReadonlyArray<string>,
): boolean {
  return frames.some((raw) => {
    try {
      const msg = JSON.parse(raw) as {
        type?: string;
        data?: { jobs?: Array<{ job_id?: string; status?: string }> };
      };
      if (msg.type !== 'GENERATION_SNAPSHOT') return false;
      const job = msg.data?.jobs?.find((item) => item.job_id === jobId);
      if (!job) return false;
      return statuses ? statuses.includes(job.status ?? '') : true;
    } catch {
      return false;
    }
  });
}

function hasInitialGenerationSnapshot(frames: string[]): boolean {
  return frames.some((raw) => {
    try {
      const msg = JSON.parse(raw) as { type?: string };
      return msg.type === 'GENERATION_SNAPSHOT';
    } catch {
      return false;
    }
  });
}

async function countUnconfirmedJobs(page: Page): Promise<number> {
  const res = await page.request.get('/api/generation/state');
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { jobs?: Array<{ status?: string }> };
  return (body.jobs ?? []).filter((job) => job.status === 'unconfirmed').length;
}

async function disableVramGuard(page: Page): Promise<void> {
  const res = await page.request.put('/api/settings/vram', {
    data: { vram_min_free_gb: 0, vram_guard_enabled: false },
  });
  expect(res.status()).toBe(200);
}

test('[REQ-436/AC-7] Lane B: 起動から初期ロードまで、一時DBのシードデータが実バックエンド経由で表示される', async ({ page }) => {
  await stubManager(page);

  const healthRes = await page.request.get('/health');
  expect(healthRes.status()).toBe(200);
  await expect(healthRes.json()).resolves.toMatchObject({ status: 'ok' });

  const workflowsResPromise = page.waitForResponse(
    (res) => res.url().includes('/api/workflows') && res.request().method() === 'GET',
  );
  const mastersResPromise = page.waitForResponse(
    (res) => res.url().includes('/api/mapping-masters') && res.request().method() === 'GET',
  );
  const baseModelsResPromise = page.waitForResponse(
    (res) => res.url().includes('/api/base-models') && res.request().method() === 'GET',
  );
  const stateResPromise = page.waitForResponse(
    (res) => res.url().includes('/api/generation/state') && res.request().method() === 'GET',
  );

  await page.goto('/');

  const [workflowsRes, mastersRes, baseModelsRes, stateRes] = await Promise.all([
    workflowsResPromise,
    mastersResPromise,
    baseModelsResPromise,
    stateResPromise,
  ]);
  expect(workflowsRes.status()).toBe(200);
  expect(mastersRes.status()).toBe(200);
  expect(baseModelsRes.status()).toBe(200);
  expect(stateRes.status()).toBe(200);

  const masters = (await mastersRes.json()) as Array<{ display_name?: string; role?: string }>;
  const baseModels = (await baseModelsRes.json()) as Array<{ name: string }>;
  expect(masters.length).toBeGreaterThan(0);
  expect(baseModels.map((m) => m.name)).toEqual(expect.arrayContaining(['Illus', 'Noob', 'Anima']));

  await expect(page.getByRole('heading', { name: 'Generate' })).toBeVisible();
  await expect(page.locator('#workflow-select')).toBeVisible();
  await expect(page.locator('#generate-btn')).toBeVisible();
  await expect(page.locator('#queue-open-btn')).toBeVisible();

  await page.getByTestId('header-kebab-menu-button').click();
  await page.getByTestId('header-settings-link').click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const masterList = page.getByTestId('mapping-master-list-scroll');
  await expect(masterList).toBeVisible();
  const firstSeedLabel = masters[0].display_name || masters[0].role || '';
  expect(firstSeedLabel.length).toBeGreaterThan(0);
  await expect(masterList).toContainText(firstSeedLabel);
});

test('[REQ-436/AC-7] Lane B: 設定の作成を保存し page.reload() 後も一時DBから復元される', async ({ page }) => {
  await stubManager(page);
  const presetName = `LaneB口調-${Date.now()}`;

  const listPromise = page.waitForResponse(
    (res) => res.url().includes('/api/speech-tone-presets') && res.request().method() === 'GET',
  );
  await page.goto('/settings');
  expect((await listPromise).status()).toBe(200);

  await page.getByRole('tab', { name: 'セリフ支援' }).click();
  const addButton = page.getByRole('button', { name: 'プリセット追加' });
  await expect(addButton).toBeVisible();
  await addButton.click();

  const modal = page.getByRole('dialog', { name: '新規口調プリセット作成' });
  await expect(modal).toBeVisible();
  await modal.getByPlaceholder('例: ツンデレ風, お嬢様風').fill(presetName);
  await modal.getByPlaceholder(/ツンデレな口調で/).fill('語尾に「テスト」を付けて変換してください。');

  const createPromise = page.waitForResponse(
    (res) => res.url().includes('/api/speech-tone-presets') && res.request().method() === 'POST',
  );
  const postCreateRefreshPromise = page.waitForResponse(
    (res) => res.url().includes('/api/speech-tone-presets') && res.request().method() === 'GET',
  );
  await modal.getByRole('button', { name: '保存' }).click();
  const createRes = await createPromise;
  expect([200, 201]).toContain(createRes.status());
  expect((await postCreateRefreshPromise).status()).toBe(200);

  await expect(modal).toBeHidden();
  await expect(page.getByRole('article', { name: presetName })).toBeVisible();

  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase('prompt-surgeon-api-cache-v1');
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      }),
  );

  const reloadListPromise = page.waitForResponse(
    (res) => res.url().includes('/api/speech-tone-presets') && res.request().method() === 'GET',
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect((await reloadListPromise).status()).toBe(200);

  const dialogueTab = page.getByRole('tab', { name: 'セリフ支援' });
  await expect(dialogueTab).toBeVisible();
  if ((await dialogueTab.getAttribute('aria-selected')) !== 'true') {
    await dialogueTab.click();
  }
  await expect(page.getByRole('article', { name: presetName })).toBeVisible();
});

test('[REQ-436/AC-7] Lane B: WebSocket 通知が別のページの画面に反映される', async ({ browser }) => {
  const contextA = await browser.newContext({ viewport: DESKTOP });
  const contextB = await browser.newContext({ viewport: DESKTOP });
  try {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    await stubManager(pageA);
    await stubManager(pageB);

    const wsA = trackApiWebSocket(pageA);
    const wsB = trackApiWebSocket(pageB);
    await disableVramGuard(pageA);

    const stateAfterOpenA = pageA.waitForResponse(
      (res) => res.url().includes('/api/generation/state') && res.request().method() === 'GET',
    );
    const stateAfterOpenB = pageB.waitForResponse(
      (res) => res.url().includes('/api/generation/state') && res.request().method() === 'GET',
    );

    await Promise.all([pageA.goto('/'), pageB.goto('/')]);
    await expect(pageA.locator('#queue-open-btn')).toBeVisible();
    await expect(pageB.locator('#queue-open-btn')).toBeVisible();

    await expect.poll(() => wsA.urls.length, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(() => wsB.urls.length, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(() => hasInitialGenerationSnapshot(wsA.frames), { timeout: 15_000 }).toBe(true);
    await expect.poll(() => hasInitialGenerationSnapshot(wsB.frames), { timeout: 15_000 }).toBe(true);
    expect((await stateAfterOpenA).status()).toBe(200);
    expect((await stateAfterOpenB).status()).toBe(200);

    const beforeUnconfirmed = await countUnconfirmedJobs(pageB);

    const submitRes = await pageA.request.post('/api/generation/batches', {
      data: {
        request_id: randomUUID(),
        session_id: `lane-b-page-a-${Date.now()}`,
        scope: 'normal',
        items: [{ graph: { '1': { class_type: 'KSampler', inputs: {} } }, param_values: {} }],
      },
    });
    expect(submitRes.status()).toBe(202);
    const accepted = (await submitRes.json()) as { job_ids: string[] };
    expect(accepted.job_ids.length).toBe(1);
    const jobId = accepted.job_ids[0];

    await expect
      .poll(() => hasGenerationJobStatus(wsA.frames, jobId), {
        timeout: 15_000,
      })
      .toBe(true);
    await expect
      .poll(() => hasGenerationJobStatus(wsB.frames, jobId, ['unconfirmed']), {
        timeout: 35_000,
      })
      .toBe(true);

    await expect(pageB.getByTestId('unconfirmed-count-chip')).toContainText(
      `状態未確認 ${beforeUnconfirmed + 1}件`,
      { timeout: 15_000 },
    );
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test('[REQ-436/AC-7] Lane B: 外部サービス遮断時、生成要求が失敗として表示され一時DBの状態が壊れない', async ({ page }) => {
  await stubManager(page);
  await disableVramGuard(page);
  const ws = trackApiWebSocket(page);
  const workflowName = `LaneB-Blocked-Comfy-${Date.now()}`;

  const createWfRes = await page.request.post('/api/workflows', {
    data: {
      name: workflowName,
      json_body: { '1': { class_type: 'KSampler', inputs: {} } },
      mappings: [],
    },
  });
  expect(createWfRes.status()).toBe(201);
  const createdWf = (await createWfRes.json()) as { id: number; name: string };

  await page.goto('/');
  const workflowSelect = page.locator('#workflow-select');
  await expect(workflowSelect).toBeVisible();
  await workflowSelect.selectOption(String(createdWf.id));

  const generateBtn = page.locator('#generate-btn');
  await expect(generateBtn).toBeEnabled({ timeout: 15_000 });
  await expect.poll(() => hasInitialGenerationSnapshot(ws.frames), { timeout: 15_000 }).toBe(true);

  const beforeUnconfirmed = await countUnconfirmedJobs(page);

  const batchPromise = page.waitForResponse(
    (res) => res.url().includes('/api/generation/batches') && res.request().method() === 'POST',
  );
  await generateBtn.click();
  const batchRes = await batchPromise;
  expect(batchRes.status()).toBe(202);

  const expectedChipText = `状態未確認 ${beforeUnconfirmed + 1}件`;
  await expect(page.getByTestId('unconfirmed-count-chip')).toContainText(expectedChipText, {
    timeout: 30_000,
  });
  await expect(generateBtn).toBeEnabled({ timeout: 15_000 });

  await page.locator('#queue-open-btn').click();
  const unconfirmedRows = page.getByTestId('unconfirmed-job-row');
  await expect(unconfirmedRows).toHaveCount(beforeUnconfirmed + 1);
  await expect(unconfirmedRows.first()).toContainText('状態未確認');
  await expect(unconfirmedRows.first()).toContainText('upstream submission outcome is unknown');
  await page.locator('#close-job-management-modal-btn').click();

  const reloadWorkflowsPromise = page.waitForResponse(
    (res) => res.url().includes('/api/workflows') && res.request().method() === 'GET',
  );
  const reloadStatePromise = page.waitForResponse(
    (res) => res.url().includes('/api/generation/state') && res.request().method() === 'GET',
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect((await reloadWorkflowsPromise).status()).toBe(200);
  expect((await reloadStatePromise).status()).toBe(200);

  await expect(page.locator(`#workflow-select option[value="${createdWf.id}"]`)).toHaveText(workflowName);
  await expect(page.getByTestId('unconfirmed-count-chip')).toContainText(expectedChipText);

  await page.locator('#queue-open-btn').click();
  await expect(page.getByTestId('unconfirmed-job-row')).toHaveCount(beforeUnconfirmed + 1);
  await expect(page.getByTestId('unconfirmed-job-row').first()).toContainText('upstream submission outcome is unknown');
});
