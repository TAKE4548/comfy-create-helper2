# Incident Triage Report: SamplerCustom等のSeed注入が誤ったinput_nameによりComfyUI実入力へ渡らずランダムSeedが無効化される（全マッピング保存・置換経路およびランタイム解決の網羅不具合）

<incident_metadata>
- Created_At: 2026-11-22 22:53:12
- Investigation_Status: INVESTIGATION_COMPLETED_AWAITING_PBI
- Classification: Type A: Implementation Defect
</incident_metadata>

---

## 1. Executive Summary & Symptoms

<incident_summary>
- Observed_Symptom: Seedをランダムに設定して画像を複数枚生成しても、生成履歴・メタデータ（__prompt_surgeon_metadata_v1 / param_values）上はランダムなSeed値に変わっているにもかかわらず、出力される画像が毎回完全に同一になる。実DB（db/prompt_surgeon.db）の最新ジョブ群（Workflow 82 色々2）では Sampler_Seed がノード 1260:1436:1396（SamplerCustom、実入力は noise_seed: 759346278989710）に紐づいているが workflow_mappings.id=5283 の input_name が 'seed' になっており、全体でも全183件のSeedマッピング中58件で同様の不一致（SamplerCustom に対し input_name='seed'）が存在する。
- Reproducibility: 100% (Confirmed)
- Impact_Scope: Under Evaluation
</incident_summary>

## 2. Root Cause Isolation & Evidence

<root_cause_analysis>
- Defect_Classification: Type A: Implementation Defect
- Root_Cause_Mechanism: 2層の実装不具合が複合し、ノード付け替え・ワークフロー置換を含む全保存経路と実行時解決の両面で RuleSet および実ノード入力との整合性が失われている。(1) マッピング保存・付け替え・置換経路で誤った/古い/空の input_name が永続化される: [FE] (a) UploadWorkflowModal.tsx:123-131 が node_id 一致確認なし・master_id フォールバックで別ノード/別Variantの input_name を保存、(b) useMasterMappingRows.ts:171-174（RescanModal/UploadWorkflowModal共用）が選択中 node_id との一致を確認せず slotMatched/savedSlot の input_name を流用、(c) AdaptiveWorkflowWiring.tsx:103-119 がノード変更時に prev.input_name をそのまま引き継ぎ、(d) WorkflowDiffReplaceModal.tsx:20,121-150 → WorkflowConnectionSection.tsx:486-495（+ workflow_diff_engine.py:546-560）がワークフロー置換時に input_name・variant_id を欠落させた {master_id, node_id} のみを送信、(e) NodeRemapModal.tsx:138-181（Dataset Studio）がノード変更時に旧 m.input_name を引き継ぎ、(f) useWorkflowManagement.ts:172-180 が Master 変更時に旧 m.input_name を引き継ぎ。[BE] (g) workflows.py の create_workflow(327-368)・update_workflow(182-249)・copy_workflow(68-95)・rollback_workflow(286-324) が json_body[node_id].inputs および Variant の BindingRuleSet と突き合わせた input_name 検証・再解決を行わずそのまま保存（json_body のみ更新時も含む）、(h) migrations/steps.py:1094-1112 および seeder.py:254-270 が実ノード入力・RuleSet を見ず mapping_masters.param_name（'seed'）を一律設定したため既存58件が汚染された。(2) 実行時のSeed入力解決が SSoT（SPEC_GENERATE.md:118 REQ-353: 現在の node.inputs に存在する own key へ適用し新規キーを作成しない）に違反: seedInputResolver.ts:8-10・workflowParamInjector.ts:137-139,314-316,369-373・seedBatch.ts:43-45・generationRecord.ts:47-55 が mapping.input_name の node.inputs 実在チェック（hasOwnProperty）をせず無条件採用するため、SamplerCustom に存在しない inputs['seed'] を新規追加し本来の inputs['noise_seed'] は固定値のまま ComfyUI へ送信され、メタデータだけランダム値になる。
- Failure_Location: `frontend/src/utils/seedInputResolver.ts:8-10, frontend/src/utils/workflowParamInjector.ts:137-139,314-316,369-373, frontend/src/utils/seedBatch.ts:43-45, frontend/src/utils/generationRecord.ts:47-55, frontend/src/components/UploadWorkflowModal.tsx:123-131, frontend/src/hooks/useMasterMappingRows.ts:171-174, frontend/src/components/AdaptiveWorkflowWiring.tsx:103-119, frontend/src/components/WorkflowDiffReplaceModal.tsx:20, frontend/src/pages/SettingsPage/components/WorkflowConnectionSection.tsx:486-495, frontend/src/pages/DatasetStudioPage/components/NodeRemapModal.tsx:138-181, frontend/src/pages/GeneratePage/hooks/useWorkflowManagement.ts:172-180, backend/app/services/workflow_diff_engine.py:546-560, backend/app/routers/workflows.py:68-95,182-249,286-324,327-368, backend/app/seeder.py:254-270, backend/app/migrations/steps.py:1094-1112`
</root_cause_analysis>

## 3. Remediation Strategy & SSoT Synchronization

<remediation_strategy>
- Proposed_Action: 1. [バックエンド単一防衛線・RuleSet正規化] workflows.py に共通ヘルパーを導入し、create_workflow / update_workflow（mappings更新・json_body更新双方）/ copy_workflow / rollback_workflow の全経路で、各 mapping の input_name が json_body[node_id].inputs に実在するか検証し、空または不整合な場合は Variant の BindingRuleSet（_match_binding_entries）を用いて対象ノードの実入力名へ自動再解決・正規化する。seeder.py も実ノード入力/RuleSet基準に揃える。2. [フロントエンド全ノード付け替え・置換経路の修正] UploadWorkflowModal.tsx・useMasterMappingRows.ts・AdaptiveWorkflowWiring.tsx・NodeRemapModal.tsx・useWorkflowManagement.ts で、node_id または master_id 変更時に旧 input_name を引き継がないようにする。また WorkflowDiffReplaceModal.tsx / workflow_diff_engine.py / WorkflowConnectionSection.tsx のワークフロー置換経路でも variant_id を保持しつつ新ノードの input_name がバックエンドで正しく再解決されるようにする。3. [ランタイム解決のSSoT準拠] seedInputResolver.ts・workflowParamInjector.ts・seedBatch.ts・generationRecord.ts で mapping.input_name を採用する前に必ず node.inputs の実在 own key（hasOwnProperty かつ !== undefined）を検証し、不一致時は param_name / fallback_param_names の実在キーへフォールバックする（未存在キーは新規作成せずエラー拒否）。4. [既存DB修復マイグレーション] 既存 workflow_mappings で input_name が json_body[node_id].inputs に存在しない行（SamplerCustom に 'seed' が入った58件等）を Variant の BindingRuleSet と実ノード入力から修復する冪等マイグレーションを追加する。5. [回帰テスト] ランタイム実在検証、全FE経路（新規/再スキャン/配線変更/ワークフロー置換/Dataset Studio/Master変更）、BE全4経路（create/update/copy/rollback）および修復マイグレーションの回帰テストを追加する。
- SSoT_Update_Required: No (Pure implementation bug fix)
- Recommended_Route: engineer (/dev-impl)
</remediation_strategy>

## 4. Linked Work Items

<linked_artifacts>
- PBI_ID: REQ-438
</linked_artifacts>
