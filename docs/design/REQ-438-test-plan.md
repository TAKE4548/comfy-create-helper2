# REQ-438 実行可能テスト計画

- **検証プロファイル**: V1 Default Baseline（`.agents/verification.json`）
- **リスク分類**: `high`（DBマイグレーション `steps.py`、ワークフロー永続化契約 `routers/workflows.py`、生成時パラメータ注入契約を変更するため、V2 オプトイン禁止・V1 全量フォールバック必須）
- **レーンB**: 要（`SPEC_TEST_ARCHITECTURE.md §4.1.3` 契機1「API / DB の変更」に該当）

---

## 1. 自動テスト Baseline 検証 (CLI Verification)

### Gate 1: 静的型チェック＆高速単体ロジック
- **UI 不変条件チェック**: `backend\.venv\Scripts\python.exe scripts/verify_ui_invariants.py`
- **OpenAPI 契約同期チェック**: `backend\.venv\Scripts\python.exe scripts/verify_openapi_sync.py`
- **テスト命名規約チェック**: `backend\.venv\Scripts\python.exe scripts/verify_test_naming.py --strict`
- **Backend 型チェック**: `backend\.venv\Scripts\python.exe -m mypy backend`
- **Frontend 型チェック**: `npm.cmd --prefix frontend run typecheck`
- **Backend Unit Tests**: `backend\.venv\Scripts\python.exe -m pytest backend/tests/unit`
- **Frontend Unit Tests**: `backend\.venv\Scripts\python.exe scripts/run_in_dir.py frontend npm.cmd exec -- vitest run src/utils src/components/__tests__`
- **期待値**: 全コマンド Exit code 0（型エラー・規約違反・テスト失敗 0 件）。

### Gate 2: フル統合テストスイート（フィルタなし全量発見）
- **コマンド**: `backend\.venv\Scripts\python.exe scripts/run_full_suite.py`
  - 内訳: `backend\.venv\Scripts\python.exe -m pytest -n auto` + `cd frontend; npm test`（全ユニット・統合・コンポーネントテストを無フィルタで新規実行）
- **期待値**: 全テスト PASS (Exit code 0)。局所実行やキャッシュ流用での代替は禁止。

### Gate 3: 実ブラウザ E2E 検証 + レーンB システム疎通検証
- **通常 Gate 3（レーンA・`@critical`）**: `backend\.venv\Scripts\python.exe scripts/run_e2e.py`
- **レーンB（システム間疎通・必須）**: `backend\.venv\Scripts\python.exe scripts/run_e2e_system.py`
  - 根拠: `SPEC_TEST_ARCHITECTURE.md §4.1.3` 契機1（API / DB 変更）。既存の固定シナリオ群（一時 SQLite DB マイグレーション起動・保存リロード復元・WS 疎通）を実バックエンドで検証する（シナリオの新設・増設は §4.1.3 により禁止のため既存シナリオを使用）。
- **期待値**: レーンA・レーンBともに Exit code 0（1 件でも FAIL なら受入不可）。

---

## 2. テスト階層マッピングと配置計画

### 2.1 Execution Tier & Case Hierarchy
- **Tier 1 (Unit + PBT)**: `frontend/src/utils/__tests__/{seedInputResolver,workflowParamInjector,seedBatch,generationRecord}.test.ts`（純粋ロジック、own-key 検証、`fast-check` PBT）。
- **Tier 2 (Integration)**:
  - Backend API & DB: `backend/tests/integration/api/test_workflows.py`（Hypothesis PBT 含む）、`backend/tests/integration/legacy/test_workflows_diff_api.py`（FastAPI TestClient + SQLite in-memory）。
  - Backend Migration: `backend/tests/integration/models/test_migrations.py`（`step_038` 修復＆冪等性）。
  - Frontend Hook & Component Integration: `useMasterMappingRows.test.ts`, `WorkflowModalMultiStage.test.tsx`, `WorkflowAdaptiveStaging.test.tsx`, `NodeRemapModal.test.tsx`, `useWorkflowManagement.seed.test.ts`, `WorkflowDiffReplaceModal.test.tsx`, `WorkflowConnectionSection.test.tsx`（HTTP 境界のみモック）。
- **Tier 3 (E2E)**:
  - レーンA（`scripts/run_e2e.py`）: レイアウト／DOM 変更なしのため新規ステップ追加なし、既存全 `@critical` 回帰実行。
  - レーンB（`scripts/run_e2e_system.py`）: Frontend↔Backend↔一時 SQLite DB（`step_038` 含む起動・保存復元）の実疎通確認。

### 2.2 Seam Map 要約
- **Integrated (real code)**: FastAPI router + `workflow_input_resolver` + `workflow_scanner._match_binding_entries` + `workflow_diff_engine` + SQLite ORM/migrations、Frontend runtime utils + hooks + mapping modals。
- **Severed (external I/O only)**: ComfyUI (`:8188`) / LM Studio (`:1234`) / Manager (`:8899`) のみトランスポート層で遮断。内部ビジネスロジックのモック禁止。

### 2.3 配置計画 [W-DD-PLACE]
※チケット番号付きテストファイルの新設は禁止（`REQ-356`）。すべて既存ファイルへ配置する。

| AC | 新規 test() | 理由 | 相乗り先のファイル | 親の test() | 挿入位置 | 追加する test.step |
| --- | --- | --- | --- | --- | --- | --- |
| AC-1 | なし | `resolveSeedInputKey` の不整合 `input_name` スキップと `fast-check` 性質テストを既存スイートへ追加するため | `frontend/src/utils/__tests__/seedInputResolver.test.ts` | `resolveSeedInputKey` | `describe('resolveSeedInputKey')` 末尾 | `[REQ-438/AC-1] 不存在 input_name をスキップし実在 fallback を返す・PBT` |
| AC-1 | なし | `getInitialParams` / `injectWorkflowParams` の専用Seed・レガシーSeed双方での実在キー検証を追加するため | `frontend/src/utils/__tests__/workflowParamInjector.test.ts` | `workflowParamInjector` | `describe('[REQ-423] Seed injection robustness...')` 直後 | `[REQ-438/AC-1] SamplerCustom へ誤った input_name='seed' があっても noise_seed へ注入し inputs.seed を作らない` |
| AC-1 | なし | `prepareSeedBatch` の不整合 `input_name` フォールバックと全候補不在エラー拒否を追加するため | `frontend/src/utils/__tests__/seedBatch.test.ts` | `prepareSeedBatch` | `describe('prepareSeedBatch')` 末尾 | `[REQ-438/AC-1] SamplerCustom の不整合 input_name をスキップし noise_seed を採用・不在時拒否` |
| AC-1 | なし | `buildGenerationRecord` が実在 `noise_seed` 値を記録し未存在 `seed` キーを参照しないことを検証するため | `frontend/src/utils/__tests__/generationRecord.test.ts` | `buildGenerationRecord` | `describe('buildGenerationRecord')` 末尾 | `[REQ-438/AC-1] 不整合 input_name を無視し実送信された noise_seed を記録する` |
| AC-2 | あり | FastAPI TestClient 経由で POST/PUT(mappings・json_bodyのみ)/copy/rollback 全4経路と Hypothesis 性質テストを追加するため | `backend/tests/integration/api/test_workflows.py` | `test_req438_ac2_backend_normalizes_input_name_across_all_write_paths` | `test_req423_ac2_workflow_duplicate_preserves_mapping_input_names` 直後 | `-` |
| AC-3 | なし | `useMasterMappingRows` のノード付け替え時に旧/他ノードの `input_name` を流用しないケースを追加するため | `frontend/src/hooks/__tests__/useMasterMappingRows.test.ts` | `useMasterMappingRows` | `describe('useMasterMappingRows')` 末尾 | `[REQ-438/AC-3] ノード変更時は scanMatch/saved の旧 input_name を引き継がない` |
| AC-3 | なし | `UploadWorkflowModal` / `RescanModal` のノード変更・別バリアント非流用を既存 describe に追加するため | `frontend/src/components/__tests__/WorkflowModalMultiStage.test.tsx` | `UploadWorkflowModal multi-stage slots` | 各 `describe` 末尾 | `[REQ-438/AC-3] ノード変更時に旧・別バリアントの input_name を保存ペイロードへ混入しない` |
| AC-3 | なし | `AdaptiveWorkflowWiring` のノード変更時に旧 `input_name` を破棄する検証を追加するため | `frontend/src/pages/SettingsPage/components/__tests__/WorkflowAdaptiveStaging.test.tsx` | `AdaptiveWorkflowWiring Component` | `describe('AdaptiveWorkflowWiring Component')` 末尾 | `[REQ-438/AC-3] ノード変更時は旧 input_name を引き継がず省略する` |
| AC-3 | なし | `NodeRemapModal` のノード変更時に旧 `input_name` を省略し `variant_id` を維持する検証を追加するため | `frontend/src/pages/DatasetStudioPage/components/__tests__/NodeRemapModal.test.tsx` | `NodeRemapModal component` | `describe('NodeRemapModal component')` 末尾 | `[REQ-438/AC-3] ノード変更時は旧 input_name を破棄し variant_id のみ維持する` |
| AC-3 | なし | `useWorkflowManagement.handleUpdateMapping` で Master 変更時に旧 `input_name` と旧 `variant_id` を破棄する検証を追加するため | `frontend/src/pages/GeneratePage/hooks/__tests__/useWorkflowManagement.seed.test.ts` | `useWorkflowManagement seed mappings` | `describe('useWorkflowManagement seed mappings')` 末尾 | `[REQ-438/AC-3] Master変更時は旧 input_name と旧 variant_id を引き継がない` |
| AC-3 | なし | `WorkflowDiffReplaceModal` が置換確定時に `variant_id` を保持し `input_name` を送らないことを検証するため | `frontend/src/components/__tests__/WorkflowDiffReplaceModal.test.tsx` | `WorkflowDiffReplaceModal` | `describe('WorkflowDiffReplaceModal')` 末尾 | `[REQ-438/AC-3] 置換確定時に role_migrations の variant_id を維持する` |
| AC-3 | なし | `WorkflowConnectionSection` がスマート置換保存で `variant_id` 付きマッピングを送信することを検証するため | `frontend/src/pages/SettingsPage/components/__tests__/WorkflowConnectionSection.test.tsx` | `WorkflowConnectionSection` | `describe('WorkflowConnectionSection')` 末尾 | `[REQ-438/AC-3] スマート置換保存で variant_id を欠落させない` |
| AC-3 | あり | `POST /api/workflows/{id}/diff-analyze` が `role_migrations` に `variant_id` を返すことを検証するため | `backend/tests/integration/legacy/test_workflows_diff_api.py` | `test_req438_ac3_diff_analyze_preserves_variant_id` | ファイル末尾 | `-` |
| AC-4 | あり | `step_038` が `SamplerCustom` の `input_name='seed'` を `'noise_seed'` へ修復し 2 回実行で冪等であることを検証するため | `backend/tests/integration/models/test_migrations.py` | `test_req438_ac4_step_038_repairs_invalid_input_names_idempotently` | ファイル末尾 | `-` |

### 2.4 AC-to-Case マッピング（安定ランナーID）
| AC | テストケースID / タグ | 実行ティア | 確認内容 |
|---|---|---|---|
| AC-1 | `seedInputResolver.test.ts` `[REQ-438/AC-1]`, `workflowParamInjector.test.ts` `[REQ-438/AC-1]`, `seedBatch.test.ts` `[REQ-438/AC-1]`, `generationRecord.test.ts` `[REQ-438/AC-1]` | Tier 1 | `SamplerCustom` (`noise_seed`) に `input_name='seed'` があっても `inputs.seed` を新規作成せず `inputs.noise_seed` へ注入・バッチ検証・履歴記録が一致する。候補全不在時はエラー拒否。 |
| AC-2 | `test_workflows.py::test_req438_ac2_*` `[REQ-438/AC-2]` | Tier 2 | `POST /api/workflows`, `PUT /api/workflows/{id}` (`mappings` 更新 / `json_body` のみ更新双方), `POST /copy`, `POST /rollback` のすべてで `BindingRuleSet` + `json_body[node_id].inputs` による正規化が動作。 |
| AC-3 | `useMasterMappingRows.test.ts`, `WorkflowModalMultiStage.test.tsx`, `WorkflowAdaptiveStaging.test.tsx`, `NodeRemapModal.test.tsx`, `useWorkflowManagement.seed.test.ts`, `WorkflowDiffReplaceModal.test.tsx`, `WorkflowConnectionSection.test.tsx`, `test_workflows_diff_api.py` `[REQ-438/AC-3]` | Tier 2 | FE 全 6 経路でノード/Master変更時に旧/別バリアントの `input_name` を流用せず、差分置換で `variant_id` が欠落しない。 |
| AC-4 | `test_migrations.py::test_req438_ac4_*` `[REQ-438/AC-4]` | Tier 2 | `step_038` が汚染レコード 58 件相当の `SamplerCustom` (`input_name='seed'`) を `'noise_seed'` へ修復し、2 回目実行がノーオペレーション（冪等）。 |

---

## 3. Red Teaming (境界値・異常系シナリオ) [Gate 3 Baseline]

1. **プロトタイプ汚染・継承プロパティ遮断 (`[REQ-438/AC-1]`)**:
   - **手順**: `Object.create({ seed: 999 })`（own key なし）へ `input_name: 'seed'`, `param_name: 'seed'` を渡して `resolveSeedInputKey` / `prepareSeedBatch` / `injectWorkflowParams` を呼び出す。
   - **期待結果**: 継承プロパティ `seed` を誤採用せず `null` / 例外拒否となること。
2. **配線済み（Graph Reference）キーのエイリアス切替禁止 (`[REQ-438/AC-1]`)**:
   - **手順**: `inputs: { seed: ['10', 0], noise_seed: 123 }` に対して `input_name: 'seed'`（実在する配線済みキー）で `prepareSeedBatch` / `injectWorkflowParams` を実行する。
   - **期待結果**: `SPEC_GENERATE.md:118` 準拠で `noise_seed` へ勝手にフォールバックせず、配線エラーとして拒否すること。一方 `inputs: { noise_seed: 123 }`（`seed` 自体が未存在）の場合は `noise_seed` へ正常解決すること。
3. **`json_body` のみ更新時のバックエンド自動修復 (`[REQ-438/AC-2]`)**:
   - **手順**: `KSampler` (`inputs: { seed: 1 }`) 向けに `input_name='seed'` で保存済みのワークフローに対し、`mappings` を送らず `json_body` のみ `SamplerCustom` (`inputs: { noise_seed: 1 }`) へ `PUT /api/workflows/{id}` で差し替える。
   - **期待結果**: `wf.mappings` の `input_name` が自動的に `'noise_seed'` へ再正規化され、その後 `POST /rollback` すると履歴側 `KSampler` の `'seed'` へ正しく復元・再正規化されること。
4. **ルール未一致の虚偽 `input_name` クリア＆欠落ノード保護 (`[REQ-438/AC-2][REQ-438/AC-4]`)**:
   - **手順**: `node_id` が `json_body` に存在するが `inputs` に無い `input_name='bogus'` かつ一致する `BindingRuleEntry` も無いケースを `PUT` および `step_038` に投入し、同時に `json_body='{}'` で `node_id` が存在しないレガシー行も混在させる。
   - **期待結果**: 前者は虚偽値 `'bogus'` が残留せず `""` にクリアされ、後者（`node_id` 不在）は破壊されず既存 `input_name` を保持すること。
5. **環境・収集要件**:
   - 全テストは Zero-GPU（CPU/RAM のみ）で完結し、実 DB（`db/prompt_surgeon.db`）は一切読み書きしない（SQLite `:memory:` または一時ディレクトリのみ使用）。
   - `workflow_validator.py test-hygiene REQ-438` により `TEST_ACCRETION_VIOLATION` が 0 件であること。

---

## 4. 第三者監査 (Subagent Audit)
- **監査役**: `qa-auditor`（`subagent-audit` Skill。読み取り専用の軽量サブエージェント）
- **機械チェック**: Gate 1〜3（レーンB 含む）がすべて PASS で、`python "C:\Users\audih\.gemini\config\skills\agent-tooling-maintenance\helpers\workflow_validator.py" test-hygiene REQ-438` が終了コード 0 のときだけ監査役を起動する。失敗したら起動せずに止める。
- **入力**: (1) PBI とテスト計画のパス、(2) 変更差分 `docs/logs/REQ-438/audit/diff.patch` と変更ファイル一覧 `docs/logs/REQ-438/audit/changed-files.txt`、(3) Gate 1〜3（レーンB含む）の記録とログのパス。親の会話履歴は渡さない。
- **再監査**: 1 回まで。2 回目も FAIL なら INCONCLUSIVE として利用者に判断を求める。起動できなければ INCONCLUSIVE。
- **記録**: `subagent_audit_result` を `docs/logs/REQ-438/audit/dev-verify-<attempt>.md` に保存し、`workflow_validator.py audit-evidence REQ-438 --file docs/logs/REQ-438/audit/dev-verify-<attempt>.md` で確認する。