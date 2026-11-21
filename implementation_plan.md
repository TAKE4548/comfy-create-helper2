# REQ-434 Implementation Plan: Generateプロンプト編集の再設計（モバイル欄切替・欄全体翻訳への一本化・タグチップ展開編集）

## 1. Overview & Feasibility
- **PBI**: [REQ-434](docs/backlog/pbi/active/REQ-434.md)
- **設計書**: [REQ-434 設計書](docs/design/REQ-434.md)
- **テスト計画**: [REQ-434 テスト計画](docs/design/REQ-434-test-plan.md)
- **実現可能性**: **Feasible**。既存の `POST /api/translate/prompt` API、`useMappingStageGroups`、および `TagChipEditor`（`useChipHistory` / `useChipParser` / `useGenerationStore.promptChips`）の基盤を維持したまま、フロントエンドの UI・フック構成を再設計することで AC-1〜AC-20 をすべて満たせる。
- **レーンB（疎通 E2E）判定**: **不要**（Backend / OpenAPI / DB 変更なし。既存翻訳 API 契約のみ利用）。

## 2. Task Decomposition & Mermaid DAG
- `REQ-434-T1` (`code` / `frontend`): 共有 `TagChip` / `TagChipEditor` のその場展開編集化、チップ単位翻訳（`TagChipTranslationCard`）撤去、単一展開調停、`onCommit` / `onEditorFocusChange` 追加
- `REQ-434-T2` (`code` / `frontend`): 欄全体自動和訳フック（`useFieldTranslation`）、Desktop 非被覆フローティングパネル（`PromptTranslationPanel`）、Mobile 非モーダル・リサイズ可能ボトムシート（`MobileTranslationSheet`）の新設
- `REQ-434-T3` (`code` / `frontend`): 旧日英翻訳モーダル（`PromptTranslationModal` / `usePromptTranslation`）の完全撤去、Desktop/Mobile 統合、Mobile 見出しドロップダウン切替と非アンマウントによる状態・Undo/Redo 履歴保持
- `REQ-434-T4` (`code` / `frontend`): 実ブラウザ E2E 物理検証の追加・更新（`frontend/e2e/generateMobileGallery.spec.ts`、REQ-435 タブ検証追従含む）
- `REQ-434-T5` (`document` / `docs`): `SPEC_GENERATE.md` / `SPEC_COMMON.md` の SSoT 同期および `REQ-384.md` の置換整理メモ追記

```mermaid
graph TD
  T1["REQ-434-T1: TagChipEditor展開編集・チップ翻訳廃止 (code)"]
  T2["REQ-434-T2: useFieldTranslation・Desktopパネル・Mobileシート新設 (code)"]
  T3["REQ-434-T3: Generate統合・Mobileドロップダウン・旧翻訳モーダル廃止 (code)"]
  T4["REQ-434-T4: 実ブラウザE2E物理検証追加・更新 (code)"]
  T5["REQ-434-T5: SSoT仕様書同期・REQ-384置換整理 (document)"]

  T1 --> T3
  T2 --> T3
  T3 --> T4
  T3 --> T5
```

## 3. Trade-offs & Risks
1. **Mobile 全プロンプト欄の非アンマウント（`hidden`）保持**:
   - 欄切替時に `TagChipEditor` を unmount すると内部 `useChipHistory`（Undo/Redo 履歴）が消失するため、全欄を mount 維持し非選択欄を `hidden` / `display: none` で隠す方式を採用（Desktop の既存挙動と同等負荷）。
2. **Anima テキストモードでの 600ms デバウンス採用**:
   - 区切り文字（`,` / `.`）と `blur` の即時確定に加え、文途中の編集でも自動和訳が追従するよう 600ms の入力停止デバウンスを追加した。バックエンド翻訳キャッシュにより API 負荷は限定的。
3. **Desktop フローティングパネルの右側優先＋上下フォールバック配置**:
   - 通常幅では右ペイン側へ配置してエディタと水平非交差とし、768px 付近や左ペイン拡大時のみフォーカス要素・展開チップを避けて上下配置＋`maxHeight` クランプを行う。
4. **既存 REQ-435 E2E テストの追従**:
   - `frontend/e2e/generateMobileGallery.spec.ts` L1185 の旧モバイルプロンプトタブ計測を、新設の見出しドロップダウン（`#mobile-prompt-field-select`）計測へ更新する。
5. **`REQ-384` の整理**:
   - チップ密度は変更しない（非対象）。編集操作・共有適用範囲の確定を `REQ-434` が引き継ぐ旨を `SPEC_COMMON.md` と `REQ-384.md` に記録する（`REQ-384` のアーカイブ移動は人間レビュー承認後・クローズ時に実施）。

## 4. Verification Contract (V1 Default Baseline — High Risk)
- **Gate 1**: `scripts/verify_ui_invariants.py` / `scripts/verify_test_naming.py --strict` / `npm.cmd --prefix frontend run typecheck` / Frontend & Backend Unit Tests
- **Gate 2**: `scripts/run_full_suite.py`（フィルタなしフルスイート）
- **Gate 3**: `scripts/run_e2e.py`（レーンA `@critical` 全件 + Red Team 境界シナリオ）
