# REQ-438 Implementation Plan: SamplerCustom等のSeed注入不整合の網羅修正（全保存・置換経路およびランタイム解決）

## 1. Overview & Feasibility
- **PBI**: [REQ-438](docs/backlog/pbi/active/REQ-438.md)
- **設計書**: [REQ-438 設計書](docs/design/REQ-438.md)
- **テスト計画**: [REQ-438 テスト計画](docs/design/REQ-438-test-plan.md)
- **実現可能性**: **Feasible**。既存の `SPEC_GENERATE.md:118`（REQ-353）および `BindingRuleSet`（`_match_binding_entries`）に適合させる不具合修正（Type A）であり、OpenAPI スキーマ破壊や UI レイアウト変更を伴わずにバックエンド単一防衛線・DB修復マイグレーション・フロントエンド全6経路・ランタイム Seed 解決を一貫修正できる。
- **リスク分類・検証プロファイル**: `high`（DBマイグレーション・ワークフロー永続化契約・生成注入契約を変更するため V1 Default Baseline 必須・V2 オプトイン禁止）。
- **レーンB（システム疎通 E2E）判定**: **要**（`SPEC_TEST_ARCHITECTURE.md §4.1.3` 契機1「API / DB の変更（ルーター入出力・DBマイグレーション）」に該当するため、通常の Gate 3 に加えて `backend\.venv\Scripts\python.exe scripts/run_e2e_system.py` を必須実行する）。

## 2. Impacted Specifications & SSoT
- `docs/logs/REQ-438/audit/doc-map.txt`: 自動マッピング 0 件。
- 関連正本仕様:
  - `docs/specs/SPEC_GENERATE.md`（§2-5 専用Seedの実入力解決 REQ-353、L118）: 既存の規定（「現在の `node.inputs` に存在する最初の own key へ適用し、新規キーを作成しない」）へ実装を合わせるものであり、仕様書本体の改定は不要。
  - `docs/specs/SPEC_SETTINGS.md`（§BindingRuleSet, L194）: `BindingRuleSet` / `BindingRuleEntry` による優先度付き実入力解決を維持。
  - `docs/specs/SPEC_TEST_ARCHITECTURE.md`（§4.1.3 レーンB、§4.1.5 配置規則）: レーンB実行要否の明記と既存テスト相乗り規則を遵守。

## 3. Task Decomposition & Mermaid DAG
- `REQ-438-T1` (`code` / `backend`): バックエンド単一防衛線（`workflow_input_resolver.py` 新設、`workflows.py` create/update[mappings・json_bodyのみ双方]/copy/rollback 適用、`seeder.py` 適用）および `workflow_diff_engine.py` の `RoleMigration.variant_id` 伝播
- `REQ-438-T2` (`code` / `backend`): 既存 DB 汚染レコード（`SamplerCustom` に `input_name='seed'` 等）を修復する冪等マイグレーション `step_038_repair_workflow_mapping_input_names` の実装
- `REQ-438-T3` (`code` / `frontend`): ランタイム Seed 入力解決（`seedInputResolver.ts`, `workflowParamInjector.ts`, `seedBatch.ts`, `generationRecord.ts`）の `node.inputs` own-key 実在検証徹底（`fast-check` PBT 含む）
- `REQ-438-T4` (`code` / `frontend`): FE ノード付け替え・新規・再スキャン・Master 変更 5 経路（`useMasterMappingRows.ts`, `UploadWorkflowModal.tsx`, `AdaptiveWorkflowWiring.tsx`, `NodeRemapModal.tsx`, `useWorkflowManagement.ts`）の旧/別バリアント `input_name` 流用廃止
- `REQ-438-T5` (`code` / `frontend`): FE ワークフロー差分置換経路（`api/types.ts`, `WorkflowDiffReplaceModal.tsx`, `WorkflowConnectionSection.tsx`）での `variant_id` 保持

```mermaid
graph TD
  T1["REQ-438-T1: BE単一防衛線 & diff variant_id伝播 (backend)"]
  T2["REQ-438-T2: DB修復マイグレーション step_038 (backend)"]
  T3["REQ-438-T3: FEランタイムSeed解決 SSoT準拠 (frontend)"]
  T4["REQ-438-T4: FEノード/Master変更5経路修正 (frontend)"]
  T5["REQ-438-T5: FEワークフロー差分置換 variant_id維持 (frontend)"]
  T1 --> T5
```

## 4. Trade-off Disclosure
1. **REQ-423 既存テストとの仕様衝突と更新**:
   - `REQ-423` で導入された 4 件のテスト（`WorkflowAdaptiveStaging.test.tsx:565`, `NodeRemapModal.test.tsx:184`, `useWorkflowManagement.seed.test.ts:221`, `test_workflows.py:1112`）が、「ノード変更・Master変更・ノード未存在キー指定時にも旧 `input_name` を保持する」挙動を前提としており、それが今回の実害（`SamplerCustom` に `'seed'` が残留し全 58 件が汚染）の直接原因であった。同一ノード・同一 Master かつ実在キーの保持は維持しつつ、変更時・不整合時は旧値を破棄して再解決する契約へテスト期待値を更新する。
2. **Backend 正規化で `BindingRuleSet` に一致しない不整合 `input_name` の扱い**:
   - `400/422` で保存を拒否すると手動編集やレガシー設定インポートの可用性を損なうため、`json_body[node_id].inputs` が存在して `input_name` が実在せず `BindingRuleSet` にも一致しない場合は `""`（空文字）へ正規化し、ランタイム側の `param_name` / `fallback_param_names` 解決へ安全にフォールバックさせる。
3. **`step_038` におけるノード未存在行の保全**:
   - `test_migrations.py` の `step_033` テスト等が `workflows.json_body='{}'` のダミーワークフローで `input_name='seed'` を期待するため、`step_038` は `json_body[node_id].inputs` が実際に辞書として存在する行のみを修復・浄化対象とする。

## 5. Verification Plan
- **Gate 1**: `verify_ui_invariants.py`, `verify_openapi_sync.py`, `verify_test_naming.py --strict`, `mypy backend`, `npm --prefix frontend run typecheck`, Backend Unit (`pytest backend/tests/unit`), Frontend Unit (`vitest run src/utils src/components/__tests__`)
- **Gate 2**: `backend\.venv\Scripts\python.exe scripts/run_full_suite.py`（無フィルタ全量実行）
- **Gate 3**: `backend\.venv\Scripts\python.exe scripts/run_e2e.py`（レーンA） + `backend\.venv\Scripts\python.exe scripts/run_e2e_system.py`（レーンB・必須）