---
id: REQ-434-test-plan
pbi: docs/backlog/pbi/active/REQ-434.md
design: docs/design/REQ-434.md
status: draft
tags:
  - test-plan
  - generate
  - mobile
  - desktop
  - shared-component
---

# REQ-434 テスト計画書

## 1. リスク評価とフルスイートフォールバック方針

- **変更リスク分類**: **`high`**
  - **根拠**: 共有部品 `TagChipEditor` / `TagChip` の公開 Props（`onCommit`, `onEditorFocusChange`）および操作モデル（ポップオーバー撤去→展開編集）を変更し、Generate / Tag Set / LoRA / Studio の 4 画面に波及する。また `PromptTranslationModal` / `usePromptTranslation` / `TagChipTranslationCard` の削除を伴う。
- **適用検証プロファイル**: **V1 Baseline（デフォルト・全ゲート新規独立実行）**
  - `.agents/verification.json` に従い、V2 オプトインは適用しない。
  - Gate 1（型チェック・UI 不変条件・単体テスト）、Gate 2（フルテストスイート探索）、Gate 3（レーンA 実ブラウザ E2E `@critical` および Red Team シナリオ）をすべて最終候補上で独立新規実行する。
- **レーンB (`run_e2e_system.py`) 判定**: **不要**（Backend / OpenAPI / DB 変更なし。既存 `POST /api/translate/prompt` 契約のみを利用）。
- **フルスイートフォールバック条件（OR 条件）**:
  - 共有部品・公開 Props・複数画面に波及する高リスク変更（本 PBI が該当）。
  - テストコレクション数の減少・空コレクション・予期しない skip 増加・命名規約違反（`scripts/verify_test_naming.py --strict`）。
  - トランスポート層以外での内部ロジックモックやカバレッジ欠損、フレーキーテスト発生。

---

## 2. 実行環境・コレクション設計

- **実行環境**: Windows / Node.js（Vitest + jsdom + MSW, Playwright Chromium）/ Python（`backend/.venv/Scripts/python.exe`）。Zero-GPU（CPU/RAM のみ）で完結。
- **テスト命名・配置規約（SPEC-TESTING v2.1 / REQ-356）**:
  - ファイル名・ディレクトリパスにチケット番号（`req434` 等）を含めない。
  - すべての追加テストケース（`it` / `test.step` / `test`）に `[REQ-434/AC-n]` プレフィックスを付与する。
  - 規約検証コマンド: `backend\.venv\Scripts\python scripts/verify_test_naming.py --strict`
- **固定コマンド（最終候補の独立検証）**:
  - Gate 1:
    - `backend\.venv\Scripts\python scripts/verify_ui_invariants.py`
    - `npm.cmd --prefix frontend run typecheck`
    - `backend\.venv\Scripts\python scripts/run_in_dir.py frontend npm.cmd exec -- vitest run src/utils src/components/**/__tests__`
  - Gate 2:
    - `backend\.venv\Scripts\python scripts/run_full_suite.py`
  - Gate 3:
    - `backend\.venv\Scripts\python scripts/run_e2e.py`（レーンA `@critical` 全件）

---

## 3. 実行階層 (Execution Tiers) と AC トレーサビリティマトリクス

| AC | 検証内容の要約 | Tier | 検証ファイル（ルート相対） | 安定ケース ID / メタデータ |
| --- | --- | --- | --- | --- |
| AC-1 | 幅767px以下でタブ行・開閉ボタンが無く、見出しドロップダウンで全欄選択可能 | `integration`, `e2e` | `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-1]` |
| AC-2 | 見出しドロップダウン切替で選択欄のみ表示され、切替前欄の無効タグ・テキスト・Undo/Redo履歴を保持 | `integration` | `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx` | `[REQ-434/AC-2]` |
| AC-3 | 同一ロール異ステージの複数欄で各選択肢にステージ名と項目名が含まれ区別可能 | `integration` | `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx` | `[REQ-434/AC-3]` |
| AC-4 | Generate / Tag Set / LoRA / Studio の全画面でチップ単位翻訳ボタンと和訳カードが存在しない | `unit`, `integration` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `[REQ-434/AC-4]` |
| AC-5 | Desktop/Mobile で日英翻訳ダイアログと起動ボタンが存在せず、`Ctrl+Enter` が生成を1回のみ実行 | `integration` | `frontend/src/pages/GeneratePage/sections/__tests__/GenerateModalsOverlay.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx`, `frontend/src/pages/GeneratePage/hooks/__tests__/useGeneratePageState.test.tsx` | `[REQ-434/AC-5]` |
| AC-6 | Desktop チップモードでタグ確定（カンマ・Enter・Tab・展開編集確定）時にフローティング和訳パネルが有効タグのみの和訳へ自動更新 | `unit`, `integration` | `frontend/src/components/TagChipEditor/__tests__/TagChipEditor.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `[REQ-434/AC-6]` |
| AC-7 | Desktop テキスト（Anima）モードで確定（区切り文字・blur・600msデバウンス）時にフローティング和訳パネルが自動更新 | `unit`, `integration` | `frontend/src/components/TagChipEditor/__tests__/TagChipEditor.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `[REQ-434/AC-7]` |
| AC-8 | Desktop 和訳パネルが入力行・展開チップ入力欄を覆わず、欄外フォーカス移動で閉じる | `unit`, `integration`, `e2e` | `frontend/src/pages/GeneratePage/components/__tests__/PromptTranslationPanel.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-8]` |
| AC-9 | Mobile 翻訳ボタンタップで下端から和訳ボトムシートが開き欄全体の和訳を表示 | `unit`, `integration`, `e2e` | `frontend/src/pages/GeneratePage/components/__tests__/MobileTranslationSheet.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-9]` |
| AC-10 | Mobile 和訳ボトムシートの上端ハンドルドラッグで高さ追従・保持・入力欄非隠蔽範囲クランプ | `unit`, `e2e` | `frontend/src/pages/GeneratePage/components/__tests__/MobileTranslationSheet.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-10]` |
| AC-11 | Mobile 和訳ボトムシート表示中に上側の欄を閉じずに編集・確定でき和訳が自動更新 | `integration`, `e2e` | `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-11]` |
| AC-12 | 取得中・失敗・空応答・タイムアウトの文字表示、取得中の直前和訳保持、旧本文の古い結果破棄 | `unit`, `scenario` | `frontend/src/pages/GeneratePage/hooks/__tests__/useFieldTranslation.test.ts`, `frontend/src/pages/GeneratePage/components/__tests__/PromptTranslationPanel.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/MobileTranslationSheet.test.tsx` | `[REQ-434/AC-12]` |
| AC-13 | チップテキスト部クリック/タップでポップオーバーが開かずその場展開し入力欄が1つだけ表示 | `unit` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `[REQ-434/AC-13]` |
| AC-14 | 120文字以上の長文タグが横スクロールせず折り返し、4行まで自動伸長し超過分は縦スクロール | `unit`, `e2e` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-14]` |
| AC-15 | 展開パネル内の有効/無効切替・強度調整（0.5〜2.0、1.0で通常タグ復帰）・削除が従来同等 | `unit` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `[REQ-434/AC-15]` |
| AC-16 | Enter/Blurで強度維持確定クローズ、Escapeで取消クローズ、IME変換確定Enterでは確定も改行もしない | `unit` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `[REQ-434/AC-16]` |
| AC-17 | 展開中の入力欄で Delete/Backspace/Space/Ctrl+D が文字編集のみ行いチップ操作を発火しない | `unit` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `[REQ-434/AC-17]` |
| AC-18 | 別チップ展開時に先行展開チップが確定クローズし同時展開チップが常に1つ | `unit` | `frontend/src/components/TagChipEditor/__tests__/TagChipEditor.test.tsx` | `[REQ-434/AC-18]` |
| AC-19 | 幅767px以下の展開チップ内各操作が44×44px以上かつ固定生成バーとボトムナビに隠れない | `unit`, `e2e` | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx`, `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-19]` |
| AC-20 | 非展開チップのD&D並び替え・×削除・Undo/Redo・テキスト切替・LoRA/TagSet追加・コピペ・有効タグ生成payload維持 | `unit`, `integration`, `scenario` | `frontend/src/components/TagChipEditor/__tests__/TagChipEditor.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx`, `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx` | `[REQ-434/AC-20]` |

---

## 4. テスト配置計画 (`[W-DD-PLACE]`)

| AC | 新規 test() | 理由 | 相乗り先のファイル | 親の test() | 挿入位置 | 追加する test.step |
| --- | --- | --- | --- | --- | --- | --- |
| AC-1 | あり | 既存 Mobile Generate テストは既に 5 steps あり、AC-1/AC-9/AC-10/AC-11/AC-19 の物理検証を追加すると 6-step 上限を超えるため同ファイル内で分割する | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-1] Mobile Generate 360px: 見出しドロップダウン・和訳シートリサイズ・展開チップ44px検証` | end of file | `[REQ-434/AC-1] モバイル見出しドロップダウン切替とタブ行・開閉ボタン不在` |
| AC-2 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx` | `describe('MobileLayout')` | end of describe | `[REQ-434/AC-2] ドロップダウン切替で無効タグ・テキスト・Undo/Redo履歴を保持する` |
| AC-3 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx` | `describe('MobileLayout')` | end of describe | `[REQ-434/AC-3] 同ロール異ステージの選択肢がステージ名と項目名で区別できる` |
| AC-4 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `describe('TagChip')` | end of describe | `[REQ-434/AC-4] チップ単位の翻訳ボタンと和訳カードが存在しない` |
| AC-5 | なし | - | `frontend/src/pages/GeneratePage/sections/__tests__/GenerateModalsOverlay.test.tsx` | `describe('GenerateModalsOverlay')` | end of describe | `[REQ-434/AC-5] 日英翻訳モーダルが存在せずCtrl+Enterが生成を1回だけ実行する` |
| AC-6 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `describe('DesktopLayout')` | end of describe | `[REQ-434/AC-6] Desktopチップ確定で有効タグのみの和訳パネルが自動更新される` |
| AC-7 | なし | - | `frontend/src/pages/GeneratePage/components/__tests__/DesktopLayout.test.tsx` | `describe('DesktopLayout')` | end of describe | `[REQ-434/AC-7] Desktop Animaテキストモード確定で和訳パネルが自動更新される` |
| AC-8 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-435/AC-9] Desktop Generate 1280x800: 進捗表示維持とステージ折り畳み・Sticky見出し保持` | after `[REQ-435/AC-18]` step | `[REQ-434/AC-8] Desktop和訳パネルが入力行・展開チップを覆わずフォーカス外で閉じる` |
| AC-9 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-1] Mobile Generate 360px: 見出しドロップダウン・和訳シートリサイズ・展開チップ44px検証` | after `[REQ-434/AC-1]` step | `[REQ-434/AC-9][REQ-434/AC-10][REQ-434/AC-11] 和訳ボトムシートの非モーダル表示・ハンドルリサイズ・自動更新` |
| AC-10 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-1] Mobile Generate 360px: 見出しドロップダウン・和訳シートリサイズ・展開チップ44px検証` | inside `[REQ-434/AC-9][REQ-434/AC-10][REQ-434/AC-11]` step | - |
| AC-11 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-1] Mobile Generate 360px: 見出しドロップダウン・和訳シートリサイズ・展開チップ44px検証` | inside `[REQ-434/AC-9][REQ-434/AC-10][REQ-434/AC-11]` step | - |
| AC-12 | なし | - | `frontend/src/pages/GeneratePage/hooks/__tests__/useFieldTranslation.test.ts` | `describe('useFieldTranslation')` | end of describe | `[REQ-434/AC-12] 取得中・失敗・空応答・タイムアウト・遅延旧応答破棄の状態遷移` |
| AC-13 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `describe('TagChip')` | end of describe | `[REQ-434/AC-13] クリックでポップオーバーが開かずその場展開し単一入力欄を表示する` |
| AC-14 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-435/AC-9] Desktop Generate 1280x800: 進捗表示維持とステージ折り畳み・Sticky見出し保持` | after `[REQ-434/AC-8]` step | `[REQ-434/AC-14] 120文字以上の展開チップが横スクロールせず4行伸長・縦スクロールする` |
| AC-15 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `describe('TagChip')` | end of describe | `[REQ-434/AC-15] 展開パネル内の有効無効切替・強度調整・削除が従来同等に動作する` |
| AC-16 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `describe('TagChip')` | end of describe | `[REQ-434/AC-16] Enter/Blur確定・Escape取消・IME変換確定Enter抑止` |
| AC-17 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChip.test.tsx` | `describe('TagChip')` | end of describe | `[REQ-434/AC-17] 展開入力欄でのDelete/Backspace/Space/Ctrl+Dがチップ操作へ漏洩しない` |
| AC-18 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChipEditor.test.tsx` | `describe('TagChipEditor')` | end of describe | `[REQ-434/AC-18] 別チップ展開時に先行展開チップを確定クローズし単一展開を維持する` |
| AC-19 | なし | - | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-434/AC-1] Mobile Generate 360px: 見出しドロップダウン・和訳シートリサイズ・展開チップ44px検証` | after `[REQ-434/AC-9][REQ-434/AC-10][REQ-434/AC-11]` step | `[REQ-434/AC-19] 360px展開チップ内操作が44x44px以上かつ固定バー・ボトムナビに隠れない` |
| AC-20 | なし | - | `frontend/src/components/TagChipEditor/__tests__/TagChipEditor.test.tsx` | `describe('TagChipEditor')` | end of describe | `[REQ-434/AC-20] D&D並び替え・×削除・Undo/Redo・テキスト切替・有効タグ出力が維持される` |

※既存 `generateMobileGallery.spec.ts` の `[REQ-435/AC-1]` ステップ内 L1185（廃止された `prompt-tab:Positive Prompt` の計測）は、新設の `#mobile-prompt-field-select` の 44×44px 計測へ追従更新する。

---

## 5. Red Team 境界・異常系シナリオ（Gate 3 検証対象）

1. **競合レース（Out-of-Order 応答）**: テキスト A の翻訳要求（遅延 800ms）の進行中にテキスト B へ確定し、テキスト B の翻訳（100ms）が先に返った後、遅れてテキスト A の応答が到着しても画面に A の和訳が上書きされないこと（AC-12）。
2. **タイムアウト後の遅延応答**: 10 秒タイムアウト表示後に遅延応答が到着してもエラー状態が古い結果で上書きされないこと、および「再試行」ボタンで復帰できること（AC-12）。
3. **無効タグのみの欄での和訳**: 全チップが無効（`enabled: false`）になった場合、有効タグ文字列が空となり、無効タグの和訳が表示されないこと（AC-6, AC-20）。
4. **日本語 IME 変換確定の誤爆防止**: `compositionstart` → `keydown(Enter, isComposing=true / keyCode=229)` → `compositionend` のシーケンスでチップが閉じず、改行も挿入されないこと（AC-16）。
5. **展開チップ編集中の他チップ切替（レイアウトシフト耐性）**: チップ A を展開して文字編集した直後にチップ B をクリックしても、A の編集内容が確定保存されて閉じ、B が確実に展開すること（AC-18）。
6. **極端なドラッグリサイズ境界**: モバイル 360×640 画面でボトムシートのハンドルを画面最上端（`y = 0`）または最下端（`y = 640`）までドラッグしても、シート高さが `[120px, maxHeight]` にクランプされ、上側のプロンプト入力欄が完全に隠れないこと（AC-10）。
7. **狭幅 Desktop（768px）での非被覆保証**: 画面幅 768px で右ペインに余白が不足しても、`PromptTranslationPanel` が上下フォールバックへ切り替わり、入力行および展開チップの `<textarea>` の bounding box と交差しないこと（AC-8）。
8. **展開パネル表示中の `Ctrl+Enter` 生成**: Desktop フローティングパネルまたは Mobile ボトムシート表示中に `Ctrl+Enter` を押しても、生成が 1 回だけ実行されること（AC-5）。