---
id: REQ-440-test-plan
title: "検証計画: REQ-440 生成トップのプレビュー（選択位置の維持・原画切替・タップ対象）"
pbi_id: REQ-440
status: ready
tags:
  - test-plan
  - bug
  - frontend
related_paths:
  - docs/backlog/pbi/active/REQ-440.md
  - docs/design/REQ-440.md
  - frontend/src/utils/__tests__/thumbnailUrl.test.ts
  - frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.test.tsx
  - frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.residual.test.tsx
  - frontend/src/pages/GeneratePage/components/__tests__/GenerateParallelPreview.test.tsx
  - frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx
  - frontend/src/pages/GeneratePage/components/__tests__/GenerationProgress.test.tsx
  - frontend/e2e/generateMobileGallery.spec.ts
---

# REQ-440 検証計画書（Test Plan）

## 1. テスト方針と実行階層
判定ロジック（identity、読込完了、選択の解決、タップ対象）は unit / integration で検証し、実ブラウザでしか確かめられない物理挙動（リロード後のスクロール中央位置、画像読込後の表示状態、IndexedDB の persisted query 復元を経た再表示）だけを E2E（レーンA）に置く。

| Tier | 対象ファイル | 検証対象 |
| --- | --- | --- |
| `unit` | `frontend/src/utils/__tests__/thumbnailUrl.test.ts` | `imageIdentityKey` / `findImageIndexByIdentity`（PBT を含む） |
| `unit` | `frontend/src/pages/GeneratePage/components/__tests__/GenerateParallelPreview.test.tsx` | `ProgressivePreviewImage` の読込状態、初回アンカー、先頭追加時の選択、タイル onClick |
| `integration` | `frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.test.tsx` | 一覧の identity 重複排除・選択の正規化、`handleOpenModalPreview(image)` |
| `integration` | `frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.residual.test.tsx` | 実 store + 実 QueryClient + `IsRestoringProvider` + 残存履歴 API（HTTP 境界で遮断）での読込完了判定と AC-3 / AC-4 |
| `integration` | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx`, `GenerationProgress.test.tsx` | `DesktopLayout` + 実 `GenerateParallelPreview` の組み立て（差し込み廃止、identity 照合、タップ） |
| `e2e` | `frontend/e2e/generateMobileGallery.spec.ts` | Desktop 1280x800 で選択 → `page.reload()` → 本来の index・中央・`LATEST` に最新・ぼかし無し |
| `scenario` | Gate 1〜3 全体 + §4 Red Team | 境界・異常・保全シナリオ |

---

## 2. AC トレーサビリティ（Stable Runner ID）
Vitest の runner ID は `<file> > <describe> > <it title>`、Playwright は親 `test()` のタイトル + `test.step` タイトル。

| AC | Tier | ファイル | テスト名（`[REQ-440/AC-n]` タグ付き） | 判定基準 |
| --- | --- | --- | --- | --- |
| AC-1 | unit | `GenerateParallelPreview.test.tsx` | `GenerateParallelPreview > [REQ-440/AC-1] centers the restored selected tile at its own index once it appears in the list` | `images` 到着後に選択タイル（index 3）が `aria-selected="true"`、`reel.scrollLeft` がそのタイル中央位置、`onSelect` 未呼び出し |
| AC-1 | unit | `GenerateParallelPreview.test.tsx` | `GenerateParallelPreview > [REQ-440/AC-1] keeps the restored selection when images are prepended during list loading with auto-follow on` | `previewAutoFollow=true` で `selectedImage` が先頭以外のまま先頭追加しても `onSelect` が呼ばれない。`selectedImage === images[0]` の先頭追加では index 0 を中央に置く |
| AC-1 | integration | `DesktopLayout.test.tsx` | `[REQ-440/AC-1] renders the selected image at its real index without inserting it at LATEST` | `displayImages=[a,b,c,d]`、`selectedImg=c` でタイル数 4、index 2 が `aria-selected`、index 0 の `aria-label` が `画像 a を開く` |
| AC-1 | e2e | `generateMobileGallery.spec.ts` | 親 `[REQ-435/AC-9] Desktop Generate 1280x800: 進捗表示維持とステージ折り畳み・Sticky見出し保持` / step `[REQ-440/AC-1][REQ-440/AC-5] Desktop: リロード後も選択画像が本来の位置でリール中央に表示されぼかしが残らない` | リロード後、index 3 のタイルが `aria-selected="true"`、中心差 ≤ 4px、index 0 のタイルに 1 枚目の画像と `LATEST` |
| AC-2 | unit (PBT) | `thumbnailUrl.test.ts` | `imageIdentityKey > [REQ-440/AC-2] treats /view and /api/comfy/view URLs that differ only by t or host as the same image` | fast-check: 任意の filename/subfolder/type で key 一致。filename/subfolder/type のいずれかが違えば key 不一致 |
| AC-2 | unit | `thumbnailUrl.test.ts` | `findImageIndexByIdentity > [REQ-440/AC-2] prefers exact match and falls back to identity match` | 完全一致を優先、無ければ identity 一致、空・null は -1、非 view URL は文字列一致のみ |
| AC-2 | integration | `useGenerateDisplayState.test.tsx` | `[REQ-440/AC-2] deduplicates /api/comfy/view images that differ only by t and normalizes the selection to the listed URL` | `t` 付き・無しの同一画像が `sortedDisplayImages` に 1 件、`setSelectedImg` が一覧側 URL で呼ばれる |
| AC-2 | integration | `DesktopLayout.test.tsx` | `[REQ-440/AC-2] highlights the listed tile by identity when the selected URL differs only by t` | タイル数は一覧と同じ、該当 index が `aria-selected` |
| AC-3 | integration | `useGenerateDisplayState.residual.test.tsx` | `[REQ-440/AC-3] selects the latest image after the list settles when the selected image is absent` | 残存履歴 `complete` かつ snapshot ありで、一覧外の `selectedImg` が `sortedDisplayImages[0]` になる |
| AC-3 | integration | `useGenerateDisplayState.residual.test.tsx` | `[REQ-440/AC-3] treats a failed residual sync as settled and selects the latest image` | `residualHistory` が reject → `error`、選択が最新 |
| AC-3 | integration | `DesktopLayout.test.tsx` | `[REQ-440/AC-3] does not insert an unlisted selected image into the reel` | タイル数が一覧と同じ、`画像 <selected> を開く` が存在しない |
| AC-4 | integration | `useGenerateDisplayState.residual.test.tsx` | `[REQ-440/AC-4] keeps the stored selection while the list is loading` | 復元中（`IsRestoringProvider value={true}`）、`generationSnapshot: null`、残存履歴が未解決（`checking`）の各状態で `selectedImg` が変わらず `isDisplayListSettled === false` |
| AC-4 | integration | `useGenerateDisplayState.residual.test.tsx` | `[REQ-440/AC-4] keeps the selection when the selected image arrives with the residual merge` | 残存履歴の応答で選択画像が一覧に入った後、`selectedImg` が保たれる（最新へ移らない） |
| AC-5 | unit | `GenerateParallelPreview.test.tsx` | `GenerateParallelPreview > [REQ-440/AC-5] shows the full image without blur when the full image is already complete at mount` | `HTMLImageElement` の `complete=true`・`naturalWidth>0` でマウント直後に `preview-full` が `opacity-100`、`preview-thumbnail` 無し |
| AC-5 | unit | `GenerateParallelPreview.test.tsx` | `GenerateParallelPreview > [REQ-440/AC-5] does not reset loaded tiles when a new image is prepended` | 読込済みタイルの `preview-full` 要素が先頭追加の前後で同一ノード（再マウント無し）かつ `opacity-100` |
| AC-5 | e2e | 上記 AC-1 の e2e step | 同上 | 選択タイル内に `preview-thumbnail` が 0 件、`preview-full` の computed opacity が `1` |
| AC-6 | unit | `GenerateParallelPreview.test.tsx` | `[REQ-383/AC-12] clicking reel tile selects image and calls onOpen for detail modal`（期待値更新） | `onOpen` が `'img-2'` を引数に 1 回呼ばれる |
| AC-6 | integration | `useGenerateDisplayState.test.tsx` | `[REQ-440/AC-6] opens the image passed to handleOpenModalPreview even from a stale render` | 選択 A のレンダーで得た関数に B を渡すと `modalPreviewIndex` が B の index、`isModalPreviewOpen=true` |
| AC-6 | integration | `DesktopLayout.test.tsx` | `[REQ-383/AC-12] clicking tile in desktop preview invokes onOpenModal`（期待値更新）と `[REQ-440/AC-6] opens the tapped tile on the first tap while another image is selected` | `selectedImg=img-1` で `img-2` をタップ → `handleOpenModalPreview` が `'img-2'` で呼ばれる |
| 全 AC | scenario | Gate 1〜3 | Gate 1 + Gate 2 + Gate 3 + `verify_test_naming.py --strict` + `verify_ui_invariants.py` | 全コマンド終了コード 0、想定外 skip・収集欠落 0 件 |

---

## 3. テスト配置計画（`[W-DD-PLACE]`）

| AC | 新規 test() | 理由 | 相乗り先のファイル | 親の test() | 挿入位置 | 追加する test.step |
| --- | --- | --- | --- | --- | --- | --- |
| AC-1 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/GenerateParallelPreview.test.tsx` | `GenerateParallelPreview` | end of `describe` | `[REQ-440/AC-1] centers the restored selected tile at its own index once it appears in the list` / `[REQ-440/AC-1] keeps the restored selection when images are prepended during list loading with auto-follow on` |
| AC-1 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `DesktopLayout - REQ-339 Resource Monitor Relocation` | after `[REQ-383/AC-12] clicking tile in desktop preview invokes onOpenModal` | `[REQ-440/AC-1] renders the selected image at its real index without inserting it at LATEST` |
| AC-1 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-435/AC-9] Desktop Generate 1280x800: 進捗表示維持とステージ折り畳み・Sticky見出し保持` | after the `[REQ-434/AC-14]` step (existing 5 steps; the added step becomes the 6th) | `[REQ-440/AC-1][REQ-440/AC-5] Desktop: リロード後も選択画像が本来の位置でリール中央に表示されぼかしが残らない` |
| AC-2 | なし | - | `frontend/src/utils/__tests__/thumbnailUrl.test.ts` | new `describe('imageIdentityKey')` / `describe('findImageIndexByIdentity')` in the same file | end of file | `[REQ-440/AC-2] treats /view and /api/comfy/view URLs that differ only by t or host as the same image` / `[REQ-440/AC-2] prefers exact match and falls back to identity match` |
| AC-2 | なし | - | `frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.test.tsx` | `REQ-333-T21: image identity and availability` | after `normalizes legacy Comfy hosts and deduplicates by filename/subfolder/type identity` | `[REQ-440/AC-2] deduplicates /api/comfy/view images that differ only by t and normalizes the selection to the listed URL` |
| AC-2 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `DesktopLayout - REQ-339 Resource Monitor Relocation` | after `[REQ-440/AC-1]` case | `[REQ-440/AC-2] highlights the listed tile by identity when the selected URL differs only by t` |
| AC-3 | なし | - | `frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.residual.test.tsx` | `useGenerateDisplayState residual history sync` | end of `describe` | `[REQ-440/AC-3] selects the latest image after the list settles when the selected image is absent` / `[REQ-440/AC-3] treats a failed residual sync as settled and selects the latest image` |
| AC-3 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `DesktopLayout - REQ-339 Resource Monitor Relocation` | after `[REQ-440/AC-2]` case | `[REQ-440/AC-3] does not insert an unlisted selected image into the reel` |
| AC-4 | なし | - | `frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.residual.test.tsx` | `useGenerateDisplayState residual history sync` | after `[REQ-440/AC-3]` cases | `[REQ-440/AC-4] keeps the stored selection while the list is loading` / `[REQ-440/AC-4] keeps the selection when the selected image arrives with the residual merge` |
| AC-5 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/GenerateParallelPreview.test.tsx` | `GenerateParallelPreview` | after `maintains thumbnail fallback if full-size WebP fails to load [REQ-362/AC-7]` | `[REQ-440/AC-5] shows the full image without blur when the full image is already complete at mount` / `[REQ-440/AC-5] does not reset loaded tiles when a new image is prepended` |
| AC-5 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-435/AC-9] Desktop Generate 1280x800: 進捗表示維持とステージ折り畳み・Sticky見出し保持` | same step as AC-1 | `[REQ-440/AC-1][REQ-440/AC-5] Desktop: リロード後も選択画像が本来の位置でリール中央に表示されぼかしが残らない` |
| AC-6 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/GenerateParallelPreview.test.tsx` | `[REQ-383/AC-12] clicking reel tile selects image and calls onOpen for detail modal` | existing case (assertion update) | `onOpen` called with `'img-2'` |
| AC-6 | なし | - | `frontend/src/pages/GeneratePage/hooks/__tests__/useGenerateDisplayState.test.tsx` | `REQ-264: auto-follow and lock behavior in useGenerateDisplayState` | end of `describe` | `[REQ-440/AC-6] opens the image passed to handleOpenModalPreview even from a stale render` |
| AC-6 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `DesktopLayout - REQ-339 Resource Monitor Relocation` | after `[REQ-440/AC-3]` case | `[REQ-440/AC-6] opens the tapped tile on the first tap while another image is selected` |

- **E2E ケース数**: 既存 27 件のまま（新規 `test()` 無し）。親 `[REQ-435/AC-9] ...` は 5 → 6 ステップ（上限 6 以内）。
- **相乗り先の選定理由**: リール専用の親 `[REQ-383/AC-1] Desktop 1280x800: 履歴リールの物理スクロールと配置` は既に 6 ステップ。`[REQ-435/AC-9]` の fixture（`setupResponsiveGenerate`）は `sessionStorage` ガードでリロード後も localStorage を保ち、自セッションのみ表示で 8 枚の `/view?filename=imgN.png` をリールに出す。
- **Gate 3 時間**: リロード 1 回と待機が増える（目安 +2〜4 秒）。§8.6 の予算（中央値 ≤ 60 秒、最大 ≤ 75 秒、実績中央値 51.07 秒）の範囲内の見込みだが、検証者が 3 回計測で確認する。

---

## 4. Red Team 境界・異常・保全シナリオ（Gate 3 重点）
1. **自動追従 ON でのリロード**（既定値）: 選択 index 3 → リロード → 先頭追加（snapshot マージ・残存履歴）が起きても選択が index 3 のまま（AC-1 unit + e2e）。
2. **生成完了時の自動追従の保全**: 自動追従 ON で自セッションの生成が完了し store が最新を選択した場合、リールが index 0 を中央に置く（R-5 の unit。`previewAutoFollow.test.ts` と `[REQ-386/*]` の既存ケースが PASS のまま）。
3. **固定モードの保全**: 自動追従 OFF で先頭追加されても選択とスクロール位置が保たれる（既存 `[REQ-383/AC-1] anchors scroll position on prepended new image when previewAutoFollow is false` が PASS）。
4. **`t` 違いの同一画像**: snapshot 由来（`t` あり）と残存履歴由来（`t` なし）が同時に一覧に来ても 1 件、選択が一致（AC-2）。
5. **自セッションのみ表示で他セッション画像を選択中**: 一覧読込後に最新へ移る（AC-3）。`t` なし URL の他セッション画像が自セッション一覧から除外される。
6. **残存履歴の失敗**: 不正応答・例外で `error` → 読込完了扱い（AC-3）。`partial` も同様。
7. **snapshot 未到着**: 選択を保持し、最新へ移さない（AC-4）。
8. **原画の読込失敗**: `onError` でサムネイルを保持する既存挙動が変わらない（`maintains thumbnail fallback ... [REQ-362/AC-7]` が PASS）。
9. **ライブプレビュー中**: `previewImage` がある間は選択の正規化・最新選択を行わない（T1 の effect ガード）。
10. **複数選択モード**: `centerRequest` 抑止の既存挙動（`[REQ-383/AC-8]`）が PASS のまま。

---

## 5. リスク評価とフルスイート・フォールバック
- **リスク分類**: **`unknown`**（high として扱う）。
  - 根拠: 症状は未再現で、モバイル経路（U-1）と一覧が古い原因（U-2）が未解決。共有ユーティリティ（`thumbnailUrl.ts`）への関数追加と、表示一覧の重複排除規則の変更（`/api/comfy/view` を identity で扱う）を含む。インフラ・スキーマ・公開 API・依存関係の変更は無い。
- **検証プロファイル**: **V1 Baseline**。V2 オプトインは不可（unknown を low に丸めない）。
- **フルスイート・フォールバック条件（OR）**: いずれかが起きた場合、局所結果やキャッシュを使わず Gate 1〜3 を新たに全件実行する。
  1. 所有ファイル外への影響（他画面の一覧・履歴表示、store）が見つかった。
  2. 追跡入力・引数・環境変数（`node_modules` の用意方法を含む）が変わった。
  3. 収集件数の不一致、空収集、想定外の skip / fixme、E2E 総数の増減（27 件以外）。
  4. モック・意味論・カバレッジの欠陥、またはフレーキー（特に E2E の中央位置判定）。
  5. カード間の選択（T1〜T3 の新ケース）が互いを前提に通っていることが証明できない。

---

## 6. 実行環境と収集設計
- **計算資源**: CPU / RAM のみ（Zero-GPU）。ComfyUI・LM Studio・Manager には接続しない。
- **依存の用意（このワークツリーには `frontend/node_modules` と `backend/.venv` が無い）**:
  - Frontend: ワークツリーの `frontend` で `npm ci` を実行する（推奨。メインチェックアウトの `package-lock.json` と同じ依存を独立に入れる）。代替として `frontend/node_modules` をメインチェックアウトの `node_modules` へのジャンクションにする場合は、リンク種別と参照先を確認し、検証後に削除する。
  - Backend 系スクリプト: メインチェックアウトの仮想環境の Python（`C:\Users\audih\ws\comfy-create-helper2\backend\.venv\Scripts\python.exe`）を、カレントディレクトリをワークツリーのルートにして実行する。Gate 1 の固定コマンド（`.agents/verification.json`）が `backend\.venv\Scripts\python.exe` を相対参照する場合は、同様のジャンクション（`backend\.venv`）で用意し、検証後に削除する。
  - どちらの方法を採ったかを検証記録に書く（フォールバック条件 2 の判定に使う）。
- **収集**: Vitest は `frontend/vitest.config` の既定収集（ファイル名フィルタ無しの `npm test`）。Playwright は既定 `frontend/playwright.config.ts`（`--list` で 27 件）。
- **必須コマンド（ワークツリーのルートから）**:
  - Gate 1: `backend\.venv\Scripts\python scripts/verify_ui_invariants.py` / `cd frontend; npm run typecheck` / `cd frontend; npx vitest run src/utils src/components/**/__tests__` / `backend\.venv\Scripts\python -m mypy backend` / `backend\.venv\Scripts\python -m pytest backend/tests/unit`
  - Gate 2: `backend\.venv\Scripts\python scripts/run_full_suite.py`（FE `npm test` と BE `pytest -n auto`）
  - Gate 3（レーンA）: `backend\.venv\Scripts\python scripts/run_e2e.py`（3 回計測で §8.6 予算を確認。局所実行は `scripts/run_e2e.py e2e/generateMobileGallery.spec.ts`。wrapper が `cwd=frontend` で Playwright に引数を渡すため `frontend/` からの相対パスで指定する）
  - 規約: `backend\.venv\Scripts\python scripts/verify_test_naming.py --strict`、`python C:\Users\audih\.claude\skills\agent-tooling-maintenance\helpers\workflow_validator.py test-hygiene REQ-440`
- **レーンB**: 不要（設計書 §4）。
- **凍結候補の再記録**: 最終レビュー後の候補（コミット前の作業ツリー）で Gate 1〜3 を新たに実行し、結果を `docs/logs/REQ-440/` に記録する。途中の局所実行結果は受け入れの根拠にしない。
