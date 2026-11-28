---
id: REQ-439-test-plan
title: "検証計画: REQ-439 カード画面（LoRAs/Tags）ドラッグハンドル到達性回復・サムネイル中央配置統一"
pbi_id: REQ-439
status: ready
tags:
  - test-plan
  - bug
  - frontend
related_paths:
  - docs/backlog/pbi/active/REQ-439.md
  - docs/design/REQ-439.md
  - frontend/src/components/__tests__/ImageCarousel.test.tsx
  - frontend/src/pages/__tests__/LoRAsPage.test.tsx
  - frontend/src/pages/__tests__/TagsPage.test.tsx
  - frontend/e2e/assetCardDragAndLayout.spec.ts
---

# REQ-439 検証計画書（Test Plan）

## 1. テスト方針と実行階層（Execution Tier & Case Hierarchy）
本 PBI は `ImageCarousel.tsx`・`LoRAsPage.tsx`・`TagsPage.tsx` の CSS スタッキングコンテキスト／`pointer-events` 制御および Flex レイアウトの不具合修正である。jsdom では CSS ヒットテスト（`elementFromPoint`）と実ブラウザ上の座標配置が再現できないため、以下の 4 階層で責務を分離して検証する。

| Tier / Layer | 対象ファイル | 検証対象 |
| --- | --- | --- |
| `unit` | `frontend/src/components/__tests__/ImageCarousel.test.tsx` | `ImageCarousel` のオーバーレイ透過クラス（`pointer-events-none` / `[&>*]:pointer-events-auto`）、画像あり／なし双方の中央配置クラス（`justify-center`, `shrink-0`, 非 `left-0` / 非 `justify-start`）、ホバースクラブ・タッチスワイプ、REQ-334 58% 面積・比率・リサイズ境界値 |
| `integration` | `frontend/src/pages/__tests__/LoRAsPage.test.tsx`, `frontend/src/pages/__tests__/TagsPage.test.tsx` | 実 `ImageCarousel` を含むカード構造、ドラッグハンドルと編集／削除ボタン・Tags 確認ダイアログのイベント非競合、`max-md:` ハック撤去後の `[REQ-376/AC-7]` 維持 |
| `e2e` | `frontend/e2e/assetCardDragAndLayout.spec.ts` | 実 Chromium（`DESKTOP 1280x800` / `MOBILE 375x667`）での `document.elementFromPoint` 到達性、ポインタ D&D 並び替え（`PUT /api/loras/reorder`, `PUT /api/tag-sets/reorder`）、編集／削除／確認ダイアログ／ホバースクラブ／詳細モーダル非競合、画像あり・画像なしの水平中央配置実測、REQ-334 面積比率実測 |
| `scenario` | Gate 3 受け入れ確認（上記 E2E + Red Team 境界ケース） | 複数作例ホバー中のドラッグハンドル操作、Tags 削除確認ダイアログ展開時の重なり順、画像なしカードと画像ありカードの混在グリッド、画面幅切替（Desktop ⇔ Mobile）時の配置維持 |

---

## 2. AC トレーサビリティマトリクス（AC-1〜AC-5）

| AC | 検証階層 | 対象ファイル | Stable Runner ID / テスト名（メタデータタグ含む） | 判定基準 |
| --- | --- | --- | --- | --- |
| AC-1 | `unit` | `frontend/src/components/__tests__/ImageCarousel.test.tsx` | `[REQ-439/AC-1] renders overlay wrapper with pointer-events-none and interactive children passthrough` | オーバーレイラッパーが `pointer-events-none`・`[&>*]:pointer-events-auto`・`z-30` を持ち、`pointer-events-auto` をラッパー自体に持たないこと |
| AC-1 | `integration` | `frontend/src/pages/__tests__/LoRAsPage.test.tsx` | `[REQ-439/AC-1] keeps drag handle unobstructed by ImageCarousel overlay on thumbnail-equipped LoRA card` | サムネ設定済み LoRA カードでドラッグハンドル（`aria-label="並び替えハンドル"`）が存在し、`ImageCarousel` オーバーレイが `pointer-events-none` であること |
| AC-1 | `integration` | `frontend/src/pages/__tests__/TagsPage.test.tsx` | `[REQ-439/AC-1] keeps drag handle unobstructed by ImageCarousel overlay on thumbnail-equipped TagSet card` | サムネ設定済み TagSet カードでドラッグハンドル（`aria-label="並び替えハンドル"`）が存在し、`ImageCarousel` オーバーレイが `pointer-events-none` であること |
| AC-1 | `e2e` | `frontend/e2e/assetCardDragAndLayout.spec.ts` | 親: `[REQ-439/AC-1] Desktop 1280x800: LoRAs/Tags カードのドラッグハンドル到達性・操作非競合・水平中央配置` / Step: `[REQ-439/AC-1] LoRAs サムネ付きカードのドラッグハンドル到達性とD&D並び替え`, `[REQ-439/AC-1] Tags サムネ付きカードのドラッグハンドル到達性とD&D並び替え` | `document.elementFromPoint` がドラッグハンドル自身（または内部 SVG）を返し、実ポインタ D&D で並び替えが完了し `PUT /api/loras/reorder`・`PUT /api/tag-sets/reorder` が新順序で呼ばれること |
| AC-1 | `e2e` | `frontend/e2e/assetCardDragAndLayout.spec.ts` | 親: `[REQ-439/AC-3] Mobile 375x667: LoRAs/Tags カードの水平中央配置とドラッグハンドル到達性` / Step: `[REQ-439/AC-1] Mobile 幅でサムネ付きカードのドラッグハンドルにイベントが到達する` | Mobile `375x667` でも `document.elementFromPoint` がドラッグハンドルに到達すること |
| AC-2 | `integration` | `frontend/src/pages/__tests__/LoRAsPage.test.tsx` | `[REQ-439/AC-2] keeps edit, delete, hover scrubbing, and card click non-conflicting on thumbnail-equipped LoRA card` | 編集ボタンで編集モード詳細モーダルが開き、削除ボタンで confirm 経由削除が動き、ドラッグハンドルクリックで詳細モーダルが開かないこと |
| AC-2 | `integration` | `frontend/src/pages/__tests__/TagsPage.test.tsx` | `[REQ-439/AC-2] keeps edit, delete confirmation dialog, and card click non-conflicting on thumbnail-equipped TagSet card` | 編集ボタン・削除確認 `alertdialog`（キャンセル／削除）が `pointer-events-auto` で機能し、詳細モーダルやドラッグハンドルと競合しないこと |
| AC-2 | `e2e` | `frontend/e2e/assetCardDragAndLayout.spec.ts` | 親: `[REQ-439/AC-1] Desktop 1280x800: ...` / Step: `[REQ-439/AC-2] 編集・削除確認ダイアログ・複数作例ホバースクラブが非競合で動作する` | 実ブラウザで複数作例ホバースクラブが `img[src]` を切替え、編集ボタン・Tags 削除確認ダイアログ・カードクリック詳細モーダルが正常動作すること |
| AC-3 | `unit` | `frontend/src/components/__tests__/ImageCarousel.test.tsx` | `[REQ-439/AC-3] centers image-carousel-frame horizontally regardless of breakpoint for both image and placeholder` | 画像あり・画像なし双方で `image-carousel` が `flex justify-center`（非 `justify-start`）、`image-carousel-frame` が非 `absolute`・非 `left-0` であること |
| AC-3 | `integration` | `frontend/src/pages/__tests__/LoRAsPage.test.tsx`, `TagsPage.test.tsx` | `[REQ-376/AC-7]`（更新）および `[REQ-439/AC-3] removes max-md-only centering hack and centers thumbnail frame across breakpoints` | `max-md:` ハックが存在せず、両画面で `image-carousel` が常時 `justify-center` を持つこと |
| AC-3 | `e2e` | `frontend/e2e/assetCardDragAndLayout.spec.ts` | 親 Desktop Step: `[REQ-439/AC-3] Desktop 1280x800 で画像あり・画像なしフレームが水平中央配置される` / 親 Mobile Step: `[REQ-439/AC-3] Mobile 375x667 で画像あり・画像なしフレームが水平中央配置される` | Desktop・Mobile 双方かつ画像あり・画像なし双方で `Math.abs((frame.left - card.left) - (card.right - frame.right)) <= 2`（縦長 2:3 等で `frame.width < card.width` の状態） |
| AC-4 | `unit` | `frontend/src/components/__tests__/ImageCarousel.test.tsx` | 既存 `ImageCarousel responsive portrait frame`（`200x320`, `220x320`, placeholder, ratio 2:3 -> 1:1） | 面積比 `0.58`（誤差 3 桁）、アスペクト比維持、リサイズ追従、`0`/`NaN` ガード全件 PASS |
| AC-4 | `e2e` | `frontend/e2e/assetCardDragAndLayout.spec.ts` | 親 Desktop Step: `[REQ-439/AC-4] REQ-334 の画像面積契約（約58%・設定アスペクト比）が維持される` | 実ブラウザ実測で `frame.width / frame.height` が設定比率（誤差 ±0.03）かつ `(frame.width * frame.height) / (card.width * card.height)` が 0.55〜0.60 の範囲内 |
| AC-5 | `scenario` | Gate 1〜3 全スイート | Gate 1 + Gate 2 + Gate 3 + `verify_test_naming.py --strict` + `verify_ui_invariants.py` | 全コマンド終了コード 0、想定外 skip / 欠落 0 件 |

---

## 3. テスト配置計画（`[W-DD-PLACE]`）

| AC | 新規 test() | 理由 | 相乗り先のファイル | 親の test() | 挿入位置 | 追加する test.step |
| --- | --- | --- | --- | --- | --- | --- |
| AC-1 | なし | - | `frontend/src/components/__tests__/ImageCarousel.test.tsx` | `ImageCarousel responsive portrait frame` | end of `describe` | `[REQ-439/AC-1] renders overlay wrapper with pointer-events-none and interactive children passthrough` |
| AC-1 | なし | - | `frontend/src/pages/__tests__/LoRAsPage.test.tsx` | `REQ-376: Mobile LoRA Card Layout & Scroll Unification` | end of `describe` | `[REQ-439/AC-1] keeps drag handle unobstructed by ImageCarousel overlay on thumbnail-equipped LoRA card` |
| AC-1 | なし | - | `frontend/src/pages/__tests__/TagsPage.test.tsx` | `REQ-376: Mobile TagSet Card Layout & Scroll Unification` | end of `describe` | `[REQ-439/AC-1] keeps drag handle unobstructed by ImageCarousel overlay on thumbnail-equipped TagSet card` |
| AC-1 | あり | 既存の Lane A E2E に `/loras`・`/tags` カード画面を検証する親 `test()` が存在しないため、Desktop 代表ビューポート (`1280x800`) の機能親 `test()` を 1 件新設する（SPEC_TEST_ARCHITECTURE §4.1.5 (a)） | `frontend/e2e/assetCardDragAndLayout.spec.ts` | `[REQ-439/AC-1] Desktop 1280x800: LoRAs/Tags カードのドラッグハンドル到達性・操作非競合・水平中央配置` | top of file | `[REQ-439/AC-1] LoRAs サムネ付きカードのドラッグハンドル到達性とD&D並び替え` / `[REQ-439/AC-1] Tags サムネ付きカードのドラッグハンドル到達性とD&D並び替え` |
| AC-2 | なし | - | `frontend/src/pages/__tests__/LoRAsPage.test.tsx` | `REQ-376: Mobile LoRA Card Layout & Scroll Unification` | after `[REQ-439/AC-1]` | `[REQ-439/AC-2] keeps edit, delete, hover scrubbing, and card click non-conflicting on thumbnail-equipped LoRA card` |
| AC-2 | なし | - | `frontend/src/pages/__tests__/TagsPage.test.tsx` | `REQ-376: Mobile TagSet Card Layout & Scroll Unification` | after `[REQ-439/AC-1]` | `[REQ-439/AC-2] keeps edit, delete confirmation dialog, and card click non-conflicting on thumbnail-equipped TagSet card` |
| AC-2 | なし | - | `frontend/e2e/assetCardDragAndLayout.spec.ts` | `[REQ-439/AC-1] Desktop 1280x800: LoRAs/Tags カードのドラッグハンドル到達性・操作非競合・水平中央配置` | after `[REQ-439/AC-1]` steps | `[REQ-439/AC-2] 編集・削除確認ダイアログ・複数作例ホバースクラブが非競合で動作する` |
| AC-3 | なし | - | `frontend/src/components/__tests__/ImageCarousel.test.tsx` | `ImageCarousel responsive portrait frame` | after `[REQ-439/AC-1]` | `[REQ-439/AC-3] centers image-carousel-frame horizontally regardless of breakpoint for both image and placeholder` |
| AC-3 | なし | - | `frontend/src/pages/__tests__/LoRAsPage.test.tsx` | `REQ-376: Mobile LoRA Card Layout & Scroll Unification` | after `[REQ-439/AC-2]` | `[REQ-439/AC-3] removes max-md-only centering hack and centers thumbnail frame across breakpoints` |
| AC-3 | なし | - | `frontend/src/pages/__tests__/TagsPage.test.tsx` | `REQ-376: Mobile TagSet Card Layout & Scroll Unification` | after `[REQ-439/AC-2]` | `[REQ-439/AC-3] removes max-md-only centering hack and centers thumbnail frame across breakpoints` |
| AC-3 | なし | - | `frontend/e2e/assetCardDragAndLayout.spec.ts` | `[REQ-439/AC-1] Desktop 1280x800: LoRAs/Tags カードのドラッグハンドル到達性・操作非競合・水平中央配置` | after `[REQ-439/AC-2]` step | `[REQ-439/AC-3] Desktop 1280x800 で画像あり・画像なしフレームが水平中央配置される` |
| AC-3 | あり | 既存の Lane A E2E に `/loras`・`/tags` の Mobile (`375x667`) 親 `test()` が存在せず、Desktop とビューポート前提が異なるため（SPEC_TEST_ARCHITECTURE §4.1.4・§4.1.5 (a)(b)） | `frontend/e2e/assetCardDragAndLayout.spec.ts` | `[REQ-439/AC-3] Mobile 375x667: LoRAs/Tags カードの水平中央配置とドラッグハンドル到達性` | after Desktop `test()` | `[REQ-439/AC-3] Mobile 375x667 で画像あり・画像なしフレームが水平中央配置される` / `[REQ-439/AC-1] Mobile 幅でサムネ付きカードのドラッグハンドルにイベントが到達する` |
| AC-4 | なし | - | `frontend/e2e/assetCardDragAndLayout.spec.ts` | `[REQ-439/AC-1] Desktop 1280x800: LoRAs/Tags カードのドラッグハンドル到達性・操作非競合・水平中央配置` | end of Desktop `test()` (5th step <= 6) | `[REQ-439/AC-4] REQ-334 の画像面積契約（約58%・設定アスペクト比）が維持される` |

- **E2E ケース数予算確認**: 既存 27 件 + 新規 2 件（Desktop 1 + Mobile 1）= **29 件**（上限 40 件以内）。各親 `test()` のステップ数は Desktop = 5 ステップ、Mobile = 2 ステップ（いずれも上限 6 ステップ以内）。

---

## 4. Red Team 境界・異常系シナリオ（Gate 3 重点検証）
1. **複数作例ホバー中のドラッグハンドル到達性**:
   - `thumbnail_path` + `snapshot_paths`（計3枚）を持つカード上で一度ホバーして `z-10` のホバースクラブ領域が DOM に出現した状態でも、左上ドラッグハンドル（`z-20`）の座標で `document.elementFromPoint` がドラッグハンドル自身を返すこと。
2. **Tags 削除確認ダイアログ展開時の操作性**:
   - サムネ設定済み TagSet カードの削除ボタン押下で `role="alertdialog"`（`top-12 z-30`）が開いたとき、ダイアログ内の「キャンセル」「削除」ボタンがクリック可能であり、背景のドラッグハンドルやカードクリックへ貫通しないこと。
3. **縦長アスペクト比（`2:3`）での画像あり／画像なし混在カード中央配置**:
   - 同一カテゴリ内に「サムネありカード」と「No Preview カード」を並べて表示し、Desktop `1280x800`・Mobile `375x667` の双方で左右ギャップ差 `<= 2px` を同時に満たすこと。
4. **ドラッグハンドルクリック時の詳細モーダル非起動**:
   - サムネありカードのドラッグハンドルを単クリックした際、`e.stopPropagation()` により詳細モーダルが開かないこと。
5. **非同期リサイズ／不正寸法ガード**:
   - `ResizeObserver` から `width = 0` や `NaN` が通知されても `image-carousel-frame` の幅・高さが `NaN` にならず直前の有効値を維持すること（Unit 層既存＋維持確認）。

---

## 5. リスク評価とフルスイート・フォールバック条件
- **変更リスク分類**: **`low`**
  - 根拠: 変更対象はフロントエンドのUIコンポーネント1個（`ImageCarousel.tsx`）とページ2画面（`LoRAsPage.tsx`, `TagsPage.tsx`）のレイアウト・`pointer-events` 制御のみ。インフラ、検証基盤、権限、共有フィクスチャ、依存関係、DB スキーマ、マイグレーション、公開 API 契約は一切変更しない。
- **適用検証プロファイル**: `.agents/verification.json` に従い **V1 Baseline（デフォルト）** を強制適用する（V2 への自律オプトインは禁止）。
- **Mandatory Full-Suite Fallback トリガー（OR 条件）**:
  - 以下のいずれかに該当した場合（またはリスク／環境が不明な場合）、局所テストやキャッシュ結果の再利用を禁止し、テスターは Gate 1〜3 のフルディスカバリ検証をフレッシュに実行する:
    1. 高リスク領域（インフラ・検証・権限・共有フィクスチャ・依存関係・スキーマ・公開契約）への波及が判明した場合
    2. 追跡対象入力・実行引数・環境変数に変化があった場合
    3. カード所有範囲外への未検証影響が検出された場合
    4. テスト収集数の不整合、空収集、非対応アダプタ、想定外 skip が発生した場合
    5. モック・意味論・カバレッジ欠陥、またはフレーキーテストが観測された場合

---

## 6. 実行環境と収集設計
- **計算資源制約**: 全テスト CPU / RAM のみ（Zero-GPU）。ComfyUI / LM Studio 等の外部サービスには一切接続しない。
- **必須検証コマンド**:
  - Gate 1:
    - `backend\.venv\Scripts\python scripts/verify_ui_invariants.py`
    - `cd frontend; npm run typecheck`
    - `cd frontend; npx vitest run src/utils src/components/**/__tests__`
    - `backend\.venv\Scripts\python -m mypy backend`
    - `backend\.venv\Scripts\python -m pytest backend/tests/unit`
  - Gate 2:
    - `backend\.venv\Scripts\python scripts/run_full_suite.py`
  - Gate 3（レーンA）:
    - `backend\.venv\Scripts\python scripts/run_e2e.py`
  - 規約検証:
    - `backend\.venv\Scripts\python scripts/verify_test_naming.py --strict`
- **レーンB**: 不要（設計書 §4 参照）。
