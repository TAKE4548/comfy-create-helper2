import { test, expect, type Page, type Locator } from '@playwright/test';
import { DESKTOP, MOBILE } from './support/viewports';

type Vp = { readonly width: number; readonly height: number };

const makeSvgDataUri = (label: string, fill: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360" viewBox="0 0 240 360"><rect width="240" height="360" fill="${fill}"/><text x="120" y="180" fill="#ffffff" font-size="24" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`,
  )}`;

const IMG_1 = makeSvgDataUri('IMG-1', '#2563eb');
const IMG_2 = makeSvgDataUri('IMG-2', '#16a34a');
const IMG_3 = makeSvgDataUri('IMG-3', '#d97706');

interface StubLora {
  id: number;
  model_name: string;
  description: string | null;
  recommended_strength_min: number | null;
  recommended_strength_max: number | null;
  category_id: number | null;
  thumbnail_path: string | null;
  file_path: string | null;
  trigger_word_sets: Array<{ id: number; name: string; words: string[] }>;
  snapshot_paths: string[];
  example_paths: string[];
  target_base_model_ids: number[];
  sort_order: number;
  created_at: string;
}

interface StubTagSet {
  id: number;
  name: string;
  description: string | null;
  category_id: number | null;
  tags: string[];
  thumbnail_path: string | null;
  snapshot_paths: string[];
  target_base_model_ids: number[];
  sort_order: number;
  created_at: string;
  subsets: unknown[];
}

interface StubState {
  loras: StubLora[];
  tagSets: StubTagSet[];
  loraReorders: Array<{ ordered_ids: number[]; category_id?: number | null }>;
  tagSetReorders: Array<{ ordered_ids: number[]; category_id?: number | null }>;
}

function createStubState(): StubState {
  return {
    loras: [
      {
        id: 1,
        model_name: 'lora_alpha.safetensors',
        description: 'Alpha Multi',
        recommended_strength_min: 0.7,
        recommended_strength_max: 0.9,
        category_id: 1,
        thumbnail_path: IMG_1,
        file_path: '/models/lora_alpha.safetensors',
        trigger_word_sets: [],
        snapshot_paths: [IMG_1, IMG_2, IMG_3],
        example_paths: [],
        target_base_model_ids: [],
        sort_order: 0,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 2,
        model_name: 'lora_beta.safetensors',
        description: 'Beta Single',
        recommended_strength_min: 0.8,
        recommended_strength_max: 0.8,
        category_id: 1,
        thumbnail_path: IMG_2,
        file_path: '/models/lora_beta.safetensors',
        trigger_word_sets: [],
        snapshot_paths: [],
        example_paths: [],
        target_base_model_ids: [],
        sort_order: 1,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 3,
        model_name: 'lora_nopreview.safetensors',
        description: 'Gamma Empty',
        recommended_strength_min: null,
        recommended_strength_max: null,
        category_id: 1,
        thumbnail_path: null,
        file_path: '/models/lora_nopreview.safetensors',
        trigger_word_sets: [],
        snapshot_paths: [],
        example_paths: [],
        target_base_model_ids: [],
        sort_order: 2,
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
    tagSets: [
      {
        id: 1,
        name: 'TagSet Alpha',
        description: 'Multi images',
        category_id: 1,
        tags: ['1girl', 'solo'],
        thumbnail_path: IMG_1,
        snapshot_paths: [IMG_1, IMG_2, IMG_3],
        target_base_model_ids: [],
        sort_order: 0,
        created_at: '2026-01-01T00:00:00Z',
        subsets: [],
      },
      {
        id: 2,
        name: 'TagSet Beta',
        description: 'Single image',
        category_id: 1,
        tags: ['landscape'],
        thumbnail_path: IMG_2,
        snapshot_paths: [],
        target_base_model_ids: [],
        sort_order: 1,
        created_at: '2026-01-01T00:00:00Z',
        subsets: [],
      },
      {
        id: 3,
        name: 'TagSet Empty',
        description: 'No preview',
        category_id: 1,
        tags: ['portrait'],
        thumbnail_path: null,
        snapshot_paths: [],
        target_base_model_ids: [],
        sort_order: 2,
        created_at: '2026-01-01T00:00:00Z',
        subsets: [],
      },
    ],
    loraReorders: [],
    tagSetReorders: [],
  };
}

function applyReorder<T extends { id: number; sort_order: number }>(
  items: T[],
  orderedIds: number[],
): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const reordered: T[] = [];
  for (const id of orderedIds) {
    const found = byId.get(id);
    if (found) reordered.push({ ...found, sort_order: reordered.length });
  }
  for (const item of items) {
    if (!orderedIds.includes(item.id)) {
      reordered.push({ ...item, sort_order: reordered.length });
    }
  }
  return reordered;
}

// Stub only backend API calls (pathname starts with /api/); Vite module requests are never stubbed.
async function preparePage(page: Page, state: StubState): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('prompt-surgeon-workflow-id', '1');
    localStorage.setItem('prompt-surgeon-thumbnail-aspect-ratio', '2:3');
  });

  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

    if (req.method() === 'PUT' && path === '/loras/reorder') {
      const payload = JSON.parse(req.postData() || '{}') as { ordered_ids: number[]; category_id?: number | null };
      state.loraReorders.push(payload);
      state.loras = applyReorder(state.loras, payload.ordered_ids);
      return json({});
    }
    if (req.method() === 'PUT' && path === '/tag-sets/reorder') {
      const payload = JSON.parse(req.postData() || '{}') as { ordered_ids: number[]; category_id?: number | null };
      state.tagSetReorders.push(payload);
      state.tagSets = applyReorder(state.tagSets, payload.ordered_ids);
      return json({});
    }
    if (req.method() !== 'GET') return json({});

    if (path === '/loras') return json(state.loras);
    if (path === '/lora-categories') return json([{ id: 1, name: 'Character', sort_order: 0 }]);
    if (path === '/tag-sets') return json(state.tagSets);
    if (path === '/tagset-categories' || path === '/tag-categories') {
      return json([{ id: 1, name: 'Style', sort_order: 0 }]);
    }
    if (path === '/settings/asset-thumbnail-ratio') return json({ ratio: '2:3' });
    if (path === '/settings/vram') {
      return json({ vram_min_free_gb: 4, vram_guard_enabled: true, vram_free_gb: 8, vram_total_gb: 12 });
    }
    if (path === '/translate/dictionary') return json({ rules: [] });
    if (path === '/workflows' || path === '/base-models') return json([]);
    if (/\/(usages|status)$/.test(path) || /\/[0-9]+$/.test(path) || /settings|config|health/.test(path)) {
      return json({});
    }
    return json([]);
  });
}

async function gotoRoute(page: Page, urlPath: string, vp: Vp, readySelector: string): Promise<void> {
  await page.setViewportSize(vp);
  await page.goto(urlPath);
  await expect(page.locator(readySelector)).toBeVisible();
}

async function rect(loc: Locator) {
  await expect(loc).toBeVisible();
  const box = await loc.boundingBox();
  if (!box) throw new Error('missing boundingBox');
  return box;
}

async function assertHandleHitAtCenter(handle: Locator): Promise<void> {
  await handle.scrollIntoViewIfNeeded();
  const box = await rect(handle);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const result = await handle.evaluate((el, [px, py]) => {
    const hit = document.elementFromPoint(px, py);
    return {
      ok: !!hit && (hit === el || el.contains(hit)),
      hitDesc: hit
        ? `${hit.tagName} aria="${hit.getAttribute('aria-label') ?? ''}" testid="${hit.getAttribute('data-testid') ?? ''}" class="${hit.getAttribute('class') ?? ''}"`
        : 'null',
    };
  }, [cx, cy] as const);
  expect(result.ok, `Expected drag handle at (${cx}, ${cy}), got ${result.hitDesc}`).toBe(true);
}

async function dragHandleToCard(
  page: Page,
  sourceCard: Locator,
  targetCard: Locator,
  reorderPath: string,
): Promise<void> {
  const handle = sourceCard.locator('button[aria-label="並び替えハンドル"]');
  const start = await rect(handle);
  const sourceBox = await rect(sourceCard);
  const targetBox = await rect(targetCard);
  const sx = start.x + start.width / 2;
  const sy = start.y + start.height / 2;
  const tx = sx + (targetBox.x - sourceBox.x);
  const ty = sy + (targetBox.y - sourceBox.y);

  const responsePromise = page.waitForResponse(
    (res) => new URL(res.url()).pathname === reorderPath && res.request().method() === 'PUT',
  );
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 10 });
  await page.mouse.up();
  const res = await responsePromise;
  expect(res.status()).toBe(200);
}

async function measureCenteredFrame(card: Locator) {
  let cardBox!: { x: number; y: number; width: number; height: number };
  let frameBox!: { x: number; y: number; width: number; height: number };
  await expect(async () => {
    cardBox = await rect(card);
    frameBox = await rect(card.getByTestId('image-carousel-frame'));
    expect(frameBox.width).toBeLessThan(cardBox.width);
    const leftGap = frameBox.x - cardBox.x;
    const rightGap = (cardBox.x + cardBox.width) - (frameBox.x + frameBox.width);
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);
  }).toPass({ timeout: 5000 });
  return { cardBox, frameBox };
}

test(
  '[REQ-439/AC-1] Desktop 1280x800: LoRAs/Tags カードのドラッグハンドル到達性・操作非競合・水平中央配置',
  { tag: '@critical' },
  async ({ page }) => {
    const state = createStubState();
    await preparePage(page, state);

    await test.step('[REQ-439/AC-1] LoRAs サムネ付きカードのドラッグハンドル到達性とD&D並び替え', async () => {
      await gotoRoute(page, '/loras', DESKTOP, '#lora-card-1');
      const card1 = page.locator('#lora-card-1');
      await card1.getByTestId('image-carousel').hover();
      await expect(card1.getByTestId('image-carousel-scrub-0')).toBeVisible();

      const handle = card1.locator('button[aria-label="並び替えハンドル"]');
      await assertHandleHitAtCenter(handle);

      await dragHandleToCard(page, card1, page.locator('#lora-card-2'), '/api/loras/reorder');
      expect(state.loraReorders.length).toBeGreaterThanOrEqual(1);
      expect(state.loraReorders[state.loraReorders.length - 1]?.ordered_ids).toEqual([2, 1, 3]);
    });

    await test.step('[REQ-439/AC-1] Tags サムネ付きカードのドラッグハンドル到達性とD&D並び替え', async () => {
      await gotoRoute(page, '/tags', DESKTOP, '#tagset-card-1');
      const card1 = page.locator('#tagset-card-1');
      await card1.getByTestId('image-carousel').hover();
      await expect(card1.getByTestId('image-carousel-scrub-0')).toBeVisible();

      const handle = card1.locator('button[aria-label="並び替えハンドル"]');
      await assertHandleHitAtCenter(handle);

      await dragHandleToCard(page, card1, page.locator('#tagset-card-2'), '/api/tag-sets/reorder');
      expect(state.tagSetReorders.length).toBeGreaterThanOrEqual(1);
      expect(state.tagSetReorders[state.tagSetReorders.length - 1]?.ordered_ids).toEqual([2, 1, 3]);
    });

    await test.step('[REQ-439/AC-2] 編集・削除確認ダイアログ・複数作例ホバースクラブが非競合で動作する', async () => {
      await gotoRoute(page, '/loras', DESKTOP, '#lora-card-1');
      const card1 = page.locator('#lora-card-1');
      const img = card1.locator('[data-testid="image-carousel-frame"] img');
      await expect(img).toHaveAttribute('src', IMG_1);

      await card1.getByTestId('image-carousel').hover();
      const scrub2 = card1.getByTestId('image-carousel-scrub-2');
      await expect(scrub2).toBeVisible();
      const sb = await rect(scrub2);
      await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
      await expect(img).toHaveAttribute('src', IMG_3);

      await card1.locator('button[aria-label="並び替えハンドル"]').click();
      await expect(page.getByTestId('lora-detail-sheet')).toHaveCount(0);

      await card1.hover();
      await page.locator('#lora-edit-1').click();
      const detailSheet = page.getByTestId('lora-detail-sheet');
      await expect(detailSheet).toBeVisible();
      await detailSheet.locator('button[aria-label="Close LoRA details"]').click();
      await expect(detailSheet).toHaveCount(0);

      await gotoRoute(page, '/tags', DESKTOP, '#tagset-card-1');
      const tsCard1 = page.locator('#tagset-card-1');
      await tsCard1.hover();
      await page.locator('#tagset-delete-1').click();
      const alertDialog = tsCard1.locator('[role="alertdialog"]');
      await expect(alertDialog).toBeVisible();
      await alertDialog.getByRole('button', { name: 'キャンセル' }).click();
      await expect(alertDialog).toHaveCount(0);
      await expect(page.getByTestId('tagset-detail-sheet')).toHaveCount(0);
    });

    await test.step('[REQ-439/AC-3] Desktop 1280x800 で画像あり・画像なしフレームが水平中央配置される', async () => {
      await measureCenteredFrame(page.locator('#tagset-card-1'));
      await measureCenteredFrame(page.locator('#tagset-card-3'));

      await gotoRoute(page, '/loras', DESKTOP, '#lora-card-1');
      await measureCenteredFrame(page.locator('#lora-card-1'));
      await measureCenteredFrame(page.locator('#lora-card-3'));
    });

    await test.step('[REQ-439/AC-4] REQ-334 の画像面積契約（約58%・設定アスペクト比）が維持される', async () => {
      const assertContract = async (card: Locator) => {
        const { cardBox, frameBox } = await measureCenteredFrame(card);
        const ratio = frameBox.width / frameBox.height;
        const areaRatio = (frameBox.width * frameBox.height) / (cardBox.width * cardBox.height);
        expect(Math.abs(ratio - 2 / 3), `aspect ratio=${ratio}`).toBeLessThanOrEqual(0.03);
        expect(areaRatio, `areaRatio=${areaRatio}`).toBeGreaterThanOrEqual(0.55);
        expect(areaRatio, `areaRatio=${areaRatio}`).toBeLessThanOrEqual(0.60);
      };

      await assertContract(page.locator('#lora-card-1'));
      await assertContract(page.locator('#lora-card-3'));

      await gotoRoute(page, '/tags', DESKTOP, '#tagset-card-1');
      await assertContract(page.locator('#tagset-card-1'));
      await assertContract(page.locator('#tagset-card-3'));
    });
  },
);

test(
  '[REQ-439/AC-3] Mobile 375x667: LoRAs/Tags カードの水平中央配置とドラッグハンドル到達性',
  { tag: '@critical' },
  async ({ page }) => {
    const state = createStubState();
    await preparePage(page, state);

    await test.step('[REQ-439/AC-3] Mobile 375x667 で画像あり・画像なしフレームが水平中央配置される', async () => {
      await gotoRoute(page, '/loras', MOBILE, '#lora-card-1');
      await measureCenteredFrame(page.locator('#lora-card-1'));
      await measureCenteredFrame(page.locator('#lora-card-3'));

      await gotoRoute(page, '/tags', MOBILE, '#tagset-card-1');
      await measureCenteredFrame(page.locator('#tagset-card-1'));
      await measureCenteredFrame(page.locator('#tagset-card-3'));
    });

    await test.step('[REQ-439/AC-1] Mobile 幅でサムネ付きカードのドラッグハンドルにイベントが到達する', async () => {
      await gotoRoute(page, '/loras', MOBILE, '#lora-card-1');
      await assertHandleHitAtCenter(page.locator('#lora-card-1 button[aria-label="並び替えハンドル"]'));

      await gotoRoute(page, '/tags', MOBILE, '#tagset-card-1');
      await assertHandleHitAtCenter(page.locator('#tagset-card-1 button[aria-label="並び替えハンドル"]'));
    });
  },
);
