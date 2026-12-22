# Prompt Surgeon — Generate ページ仕様書 (SPEC_GENERATE)

**バージョン**: 2.11
**最終更新**: 2026-11-21
**実装ファイル**: `frontend/src/pages/GeneratePage.tsx`（モジュール分割完了済み）

> 関連仕様書: [SPEC_SUMMARY.md](./SPEC_SUMMARY.md) / [SPEC_COMMON.md](./SPEC_COMMON.md) / [REQ-332設計](../design/REQ-332.md) / [REQ-332検証計画](../design/REQ-332-test-plan.md) / [REQ-334設計](../design/REQ-334.md) / [REQ-334検証計画](../design/REQ-334-test-plan.md) / [REQ-334-T10正本同期](../backlog/task/archive/REQ-334-T10.md) / [REQ-347設計](../design/REQ-347.md) / [REQ-347-T10正本同期](../backlog/task/active/REQ-347-T10.md) / [REQ-344設計](../design/REQ-344.md) / [REQ-344検証計画](../design/REQ-344-test-plan.md) / [REQ-344最小差分検証記録](../design/REQ-344-minimal-verification.md) / [REQ-354稼働検証記録](../design/REQ-354-verification.md) / [REQ-346設計](../design/REQ-346.md) / [REQ-383設計](../design/REQ-383.md) / [REQ-383検証計画](../design/REQ-383-test-plan.md) / [REQ-427設計](../design/REQ-427.md) / [REQ-434設計](../design/REQ-434.md) / [REQ-435設計](../design/REQ-435.md)

---

## 1. 概要

ComfyUI ワークフローを選択し、プロンプト・パラメータを編集して画像生成を実行するメインページ。
画面幅768px以上では`DesktopLayout`、768px未満では`MobileLayout`を同一ルート `/` 内で切り替える。レスポンシブ境界と共通ナビゲーションは[SPEC_COMMON.md](./SPEC_COMMON.md)に従う。

---

## 2. デスクトップレイアウト (`DesktopLayout`)

画面最上部グローバルヘッダー + 全幅プリセットタブバー + 入力左ペイン/プレビュー右ペイン構成。幅800pxでは入力ペイン330pxを確保し、右側の永続ActionBarとプレビューを維持する。

デスクトップ右カラム（画面幅768px以上）の閲覧モデルは以下の3階層として定義される（REQ-383）：
1. **メインプレビュー**: 直近結果の連続横スクロールリール閲覧・比較（`GenerateParallelPreview`）
2. **履歴**: 大量結果の俯瞰・ジャンプ・複数選択（`GenerationGallerySection`）
3. **詳細表示**: 単一画像の拡大確認・メタ情報照会（`HistoryModalPreview`）

メインプレビューと履歴は、最新画像を先頭（`index 0`）とする同一の時系列画像列に対する縮尺・密度の異なる2つの操作ビューであり、単一の共有状態（`previewAutoFollow` / `filterOwnSession`）に基づき双方向に即時連動・同期する。また、デスクトップ表示でのメインプレビュー横スクロールおよび履歴の開閉・選択操作中に、`document.body` に横スクロールバー（`overflow-x`）を発生させない不変条件を維持する（AC-14）。

```
┌────────────────────────────────────────────────────────────────┐
│ [Global Header] タイトル / ワークフロー選択 / Anima / Settings  │
├────────────────────────────────────────────────────────────────┤
│ [Preset Tabs Bar] プリセットタブ一覧（全幅・横スクロール）      │
├──────────────────────────────┬─────────────────────────────────┤
│  左カラム（入力・設定）        │  右カラム（プレビュー・履歴）    │
│  - ツールバー: プリセット名   │  - メインプレビュー（連続リール）│
│    Undo/Redo, Add Set, 管理 │  - 履歴サムネイル（最新-first）  │
│  - LLM Audit パネル          │  - スナップショット              │
│  - Prompt 入力（stage group）  │  - 生成コントロール              │
│  - 翻訳 / シーン生成ボタン   │  - 永続ActionBar                 │
│  - LoRA / TagSet アセット    │                                 │
│  - パラメータ入力             │  - 生成 / batch / snapshot保存  │
│  - マッピング確認             │                                 │
└──────────────────────────────┴─────────────────────────────────┘
```

デスクトップ入力ペインは Prompt と Parameter を水平仕切りで分け、それぞれ独立したスクロール領域とする。各領域は既存のマッピングのみを対象にし、ワークフローstageの順序でstage groupを連続表示する。各groupの見出しは領域内スクロールに追従し、次groupが上端へ到達すると表示見出しを切り替える。stage groupingはDesktopのPrompt/ParameterおよびMobileのParameter（`MobileLayout` の `ParamPanel` に `stageGrouping={true}` と `workflowId` を渡す、REQ-435）で有効にする。`ParamPanel` の `stageGrouping` prop 既定値は `false` を維持し、Mobile Prompt（REQ-434 でドロップダウン切替となるためステージグループ化・折り畳み対象外）や既存未指定呼び出し元（`AdaptiveWorkflowWiring` 等）の表示・操作を変更しない。

入力ペインの上端には物理paddingを置かず、sticky見出しは高さ36px・不透明背景とする。上端の余白が必要な場合は本文側に設ける。通常時とgroup境界追従時の見出し表示、および入力欄を覆わないことを維持する。工程見出しの可視文字はStageMaster.nameのみとし、stageKeyを重ねて表示しない。nameが空白の場合は既定fallbackを使い、長名・同名の識別情報はARIA、title、data属性で提供する。schemaに独立したstage display_nameはなく、Prompt項目の `WorkflowMapping.display_name` とは別契約である。

- **ステージ折り畳みと `localStorage` 永続化 (`StageInputGroup`, `useStageCollapseState`, REQ-435)**:
  - Desktop の Prompt 欄、および Desktop / Mobile の Parameters 欄（`collapsible={true}`）では、36px sticky 見出し内の全幅トグルボタン（クリック／タップ／`Enter`／`Space`）で該当ステージの入力欄だけを折り畳み・展開できる（Mobile Prompt 欄は対象外）。ボタンは開閉アイコンと `aria-expanded` / `aria-controls` を提供し、Mobile（幅 767px 以下）では `::before` により上下 4px 拡張して 44px の有効タップ領域を確保する。
  - 本体は `hidden`（`display: none`）で非表示化し、Desktop で折り畳んだ状態でも `<section>`（36px）と sticky 見出しの切り替え・非被覆を維持する。入力値（`paramValues` / `promptChips` / `seedMode` / `seed`）は `useGenerationStore` に保持されるため、折り畳んだステージの値も生成要求・ParamSync 同期・プリセット切替にそのまま反映され、消失・改変されない。
  - 開閉状態はブラウザーの `localStorage` キー `prompt-surgeon-stage-collapsed-v1` に `{ version: 1, collapsed: Record<string, string[]> }` 形式で永続化する（端末間同期なし）。レコードキーは `${workflowId}:${pane}`（`pane` は `'prompt' | 'parameters'`）とし、ワークフローごと・欄ごとに独立管理・復元する。
  - 初回表示時（キー未登録または該当 `${workflowId}:${pane}` 不在）は全ステージを展開状態（`collapsed = false`）とする。ワークフロー変更等で存在しなくなったステージのキー（stale keys）が保存されていても照合されず安全に無視し、トグル保存時に有効キー一覧があれば自動整理する。破損 JSON・バージョン不一致・`QuotaExceededError` 時も例外を送出せず全展開へ安全フォールバックする。

### 2-1. ヘッダー

| 要素 | ID / 識別子 | 説明 |
|---|---|---|
| 接続インジケーター | — | 8000番のメインAPI/イベント接続状態を表示する。ComfyUI上流WebSocketの状態はバックエンドが管理する。 |
| ワークフロー選択 | `#workflow-select` | セレクトボックス。「+ 新しいワークフローを追加」が先頭オプション |
| ワークフロー設定メニュー | `#workflow-actions-btn` | ベースモデル紐付け・デフォルト保存／リセット・名前変更・複製・ノード再スキャンを含む展開メニュー。ヘッダー下へ重ねて展開し、ヘッダー高さで切り詰めずメニュー内スクロールで末尾へ到達できる（[SPEC_COMMON §4-4-1](./SPEC_COMMON.md#4-4-1-共通ヘッダー展開アクション契約req-346) 参照） |
| ワークフロー管理 | `#workflow-manage-btn` | 名称変更・複製（`POST /copy`）モーダルを開く |
| Presets ボタン | `#presets-toggle-btn` | プリセット管理パネル（`PresetManagerPanel`）の開閉 |
| Bypass ボタン | `#bypass-toggle-btn` | ノードバイパス設定モーダル（`BypassSettingsModal`）の開閉 |
| Param Sync ボタン | `#param-sync-btn` | パラメータ連動同期モーダル（`ParamSyncModal`）の開閉 |
| Rescan ボタン | `#rescan-btn` | ワークフローマッピングの再スキャン（`RescanModal`）を開く |
| Settings ボタン | `#settings-toggle-btn` | ComfyUI URL 設定ポップオーバーの開閉 |

### 2-2. LLM 支援パネル (Audit / Translate / Scene Generator)

アクセントカラーは `accent-purple`（`#7C6FDD`）を使用。外部 API はタイムアウト監視（翻訳: 10秒、シーン/監査: 30秒）を行い、失敗時はトースト警告を表示して安全にフォールバックする。

1. **LLM Audit パネル (`AuditPanel.tsx`)**:
   - 監査タイプの選択（`interference` / `vocabulary` / `physical`）
   - Intent 入力（やりたいこと・変更したいこと）
   - 実行結果: 干渉タグ（無効化イベント発行）、語彙サジェスト（追加イベント発行）
2. **プロンプト欄全体の自動和訳 (`useFieldTranslation.ts` / `PromptTranslationPanel.tsx` / `MobileTranslationSheet.tsx`, REQ-434)**:
   - チップ単位和訳カードおよび旧翻訳モーダルを廃止し、各プロンプト欄の有効チップ列（`enabled: true`）から生成した英語プロンプト全文を日本語へ自動翻訳（英語→日本語）する。
   - 翻訳リクエストはプロンプト確定通知（`onCommit`：チップモードでの展開編集確定・強度変更・追加・削除・有効無効トグル・D&D 並び替え・Undo/Redo、およびテキストモード／Anima テキストモードでの (1) 区切り文字（`,` / `.`）入力時、(2) フォーカス離脱（`blur`）時、(3) `600ms` 入力停止デバウンス確定時（`textCommitDebounceMs` 既定 `600`））を契機に発火し、展開編集中の 1 文字入力ごとには発火しない。
   - **Desktop (`PromptTranslationPanel.tsx`)**: 編集対象のプロンプト欄へフォーカスが移った際または確定通知（`onCommit`）時にフローティング和訳パネルを自動表示して和訳を自動更新し、フォーカスが当該プロンプト欄および和訳パネルの双方の外へ移った時点で自動的に閉じる（手動で閉じた場合は同一欄の編集中は再オープンを抑止し、別欄へフォーカスが移った時点で再開する）。パネルの配置はアクティブな入力行およびその場展開中チップの `<textarea>` を決して覆い隠さない非重複配置とし、プロンプト欄の右隣配置を第一候補とし、右側余白が不足する場合はフォーカス要素・展開チップ矩形を避けて下方または上方へ自動退避する。
   - **Mobile (`MobileTranslationSheet.tsx`)**: 見出し行の和訳トグルボタンから開閉する非モーダル（`role="region"`、背面のプロンプト編集操作を遮断しない）・高さドラッグリサイズ可能な下部ボトムシートとして和訳を表示し、開閉状態・シート高さを保持したままプロンプト確定に追従して自動更新する。
   - 取得中（直前和訳の維持）、失敗、空応答、タイムアウトの状態表示および古い非同期応答の破棄（レースコンディション防止）は `useFieldTranslation.ts` で一元管理する。
3. **シーン自動生成 (`SceneGeneratorModal.tsx`)**:
   - 日本語のシチュエーション文章から、各ロール（背景・構図・ポーズ・表情等）への最適なプロンプトタグを自動分解・一括生成。

### 2-3. プロンプト入力パネル

ワークフローの既存 `mappings` のうち `input_type === "textarea"` のフィールドだけを動的生成する。各フィールドは [TagChipEditor](./SPEC_COMMON.md#3-tagchipeditor-コンポーネント) で表示する。Desktopでは所属stageごとに連続したgroupへ配置し、各groupのsticky見出しをスクロール境界で切り替える。未マッピングのstage/roleの入力欄は追加しない。Mobileでは従来の「プロンプトタブ行＋開閉ボタン」を廃止し、見出しドロップダウン（ステージ名＋項目名を区別表示し、切替時も各欄の `promptChips` 状態および Undo/Redo 履歴を保持、REQ-434）で複数プロンプト欄を切り替える。
- DesktopのPrompt項目名は、非空の `WorkflowMapping.display_name` を加工せず表示する。未設定時は `param_name`、`role`、`プロンプト` の順にfallbackする。項目名は16px/24px/600の独立したh4行とし、copy/history/assetsおよびmode controlは次のwrap可能なtoolbar行へ置く。独立したmode captionは省略し、Mobile/Studioの既定captionと機能は維持する。また、Desktopではフォーカス中のプロンプト欄に対してフローティング和訳パネル（`PromptTranslationPanel.tsx`）を自動表示し、欄全体の確定プロンプトに対する日本語和訳をリアルタイムに参照できる（§2-2 参照、REQ-434）。
- Desktopのclipboard menuはstart配置、全幅anchor、最大幅100%で入力root内に収める。他の呼び出し元はdefault end配置を維持する。collapse controlのsr-only descriptionにはstageKeyと元roleを含め、可視設定名を追加しない。
- 各プロンプトフィールドに「+ LoRA / TagSet を追加」ボタンを配置。
- 「テキスト入力モード切替」エスケープハッチを完備。
- **構造化チップ（`promptChips`）の状態管理と保持規則**:
  - プロンプトのトークン構造（無効タグ `enabled: false` を含む配列）は、グローバルストア `useGenerationStore.promptChips`（`Record<string, TagChip[]>`）および `GenerationSet.promptChips` を SSoT として一元管理される。
  - アコーディオンの開閉、モバイル画面のタブ切り替え、Multi-Set切替・追加・複製を行っても、無効タグの状態は破棄されず完全に維持される。
  - セクションコピペ機能（`PromptSectionClipboardMenu`）や外部からの平文プロンプト文字列更新時、`TagChipEditor` は `chipsProp` を維持しつつ最新文字列を検知して正しくチップへ再パース・更新を行う。
  - プリセット切り替え時、`DesktopLayout` および `MobileLayout` で `key={`${activeSetId}-${role}`}` を適用することによりコンポーネントの再初期化を担保し、`multiSetSlice.loadPresetData` において `paramValues` から初期 `promptChips` を自動構築することで、プロンプトの消失・空欄化を防止する。
  - 生成要求時（単一セット / Multi-Set）は、機械的導出ヘルパー `getEffectiveParamValues` により有効タグ（`enabled: true`）のみが抽出された平文mapが作成され、ParamSyncを経た凍結graph/param valuesとしてGeneration batch APIへ渡される。バックエンドworkerがComfyUIへ上流投入するため、ブラウザーからComfyUIへ直接投入しない。無効タグは生成payloadや生成metadataに混入しない。

### 2-4. アセットパネル（LoRA / TagSet の適用）

`appliedAssets: Record<role, AppliedAsset[]>` で管理。role 単位でアセットを紐づける。
- アセットの有効/無効トグルで対応プロンプトフィールドに自動追加/除去。
- LoRA 追加時: `loraPromptString`（`<lora:filename:strength>`）とトリガーワードを注入。
- TagSet 追加時: タグ（または選択されたサブセット）を対応 role のプロンプトに追加。

### 2-5. パラメータ入力パネル (`ParamPanel.tsx`)

`input_type` が `int` / `float` / `select` / `lora_stack` / `select_sampler` / `select_scheduler` / `boolean` / `seed` / `image` の既存マッピングだけを動的生成する。DesktopおよびMobile（`MobileLayout` から `stageGrouping={true}` と `workflowId` を指定、REQ-435）では所属stageごとに連続groupへ配置し、ステージ見出し表示と折り畳み（`localStorage` キー `prompt-surgeon-stage-collapsed-v1` の `${workflowId}:parameters` に永続化、初期全展開・stale key 無視、契約詳細は §2 参照）を提供する。Desktop では Prompt 領域とは独立したスクロールと sticky 見出しの境界切替を行い、Mobile では同一ロール・異ステージのパラメータを所属ステージごとに区別可能とする。未マッピングのstage/roleの入力欄は追加しない。`stageGrouping` prop 自体の既定値は `false` とし、`AdaptiveWorkflowWiring` 等、`stageGrouping` 未指定の既存呼び出し元の表示を変えない。

- **サンプラ・スケジューラ選択 UI**: ComfyUI の `/object_info` から動的取得（オフライン時は定数フォールバック）。
- **動的 LoRA スタック UI (`LoraStackEditor.tsx`)**: 最大10スロットの動的追加・削除・詰め直し、説明文照合表示。
- **固定パラメータ**: Batch Size（枚数入力）、Seed（🎲 Shuffle / 🔒 Fixed）。
- **参照画像入力（`image`、REQ-427）**: `ImageParamField` を表示する。ラベル、サムネイル（Desktop 64px / Mobile 56px 角、未指定時は「未指定」）、「履歴/スナップショットから選択」（主導線）、「アップロード」、フィールド全体への D&D、フィールドにフォーカスがあるときだけ有効なペーストを提供する。選択またはアップロードが成功したときだけ参照トークンを値として更新する。非画像、20MB 超、サーバーエラー、通信失敗ではエラーを表示し、既存の値とサムネイルを変更しない。操作ボタンは 44×44px 以上（`min-h-11 min-w-11`）とする。処理中は操作を無効化し、後から開始した要求の結果だけを反映する。サムネイルを取得できない（削除済み等）場合は「プレビューを表示できません」と表示し、値は保持する。ParamSync の slave 表示では操作できない。クリア操作は提供しない。ストアと API の詳細は §6-4 を参照する。
- **専用Seed欄**: `seed` mappingはslotごとに固定値またはランダムを選ぶ。Seed値はrole別に保存し、モードはmaster/variantの安定slot単位で保存する。legacy global Seedとは別のSSoTであり、専用欄の値をglobal Seedへ同期・上書きしない。legacy global Seed欄と専用欄が同じworkflowにあっても、それぞれ独立して扱う。自動移行は行わない。
- **専用Seedの実入力解決 (REQ-353)**: `GET /api/workflows/{workflow_id}` の `WorkflowRead.mappings` はmappingごとにeffective master metadataを返す。master metadataはworkflow mappingのdirect `master_id`を優先し、未設定の場合は`variant.master`を使う。`param_name`をprimary、nullableな`fallback_param_names`を登録順のaliasとして扱う（省略/null/空配列はaliasなし）。現在のnode inputsに存在する最初のown keyへ値を適用する。専用Seedで未登録の`value`、`noise_seed`等を推測したり、新しい入力keyを作成したりしない。primary/fallbackのいずれも存在しない場合は生成要求全体をComfyUI送信前に説明付きで拒否する。既存keyが配線（graph reference）なら他aliasへ切り替えず拒否する。初期値、バッチ検証、graph注入、生成履歴は同じ解決規則を使い、履歴値は送信graphの解決済みkeyから取得する。`value`入力を使うmappingはprimaryまたはfallbackとして明示登録する。legacy非seed global Seedおよび非seed一般parameterの既存処理は維持する。API schemaの同期・稼働比較とE2E証拠は[REQ-354稼働検証記録](../design/REQ-354-verification.md)を参照する。
- 固定値は10進整数で、JavaScript安全整数範囲（`0..Number.MAX_SAFE_INTEGER` = `9007199254740991`）を許容する（REQ-414）。ワークフロー取り込み時にこれを超える64bit大整数値がノードに存在した場合は、安全にフォールド（modulo）して安全整数として正規化する。バッチでは0始まりのindexを加算し、全件が範囲内か投入前に検証する。1件でもoverflowがあれば要求全体を拒否し、部分投入しない。ランダム値は各項目について ComfyUI WebUI 標準互換の範囲（`0..1125899906842624` = `2^50`）で生成する（重複を許す）。
- 同期対象Seedは同期親の確定実値を子へ共有し、子側で再抽選・再加算しない。モードmetadataの欠落・破損・未知形式、およびgraph参照Seedは専用Seedとして曖昧に解釈せず、投入前に拒否する。snapshot復元は保存済みSeed値とmodeを固定値として扱い、復元時にランダム化しない。

stage groupは入力欄の表示だけを整理する。role、`promptChips`、ParamSync、Seed値・modeおよび各入力値の既存保存・同期契約は変更しない。未マッピングのrole/fieldを生成入力欄へ追加する候補範囲の拡張はREQ-348の対象とする。

#### REQ-358 workflow mappingの無効化

workflowのMapping設定で無効にしたstage slotは、生成要求に使うworkflow cloneからだけ除外する。対象state keyはvariant slotの `v:<variant_id>` またはlegacy slotの `m:<master_id>`。`mapping_slot_states` の値が明示 `false` のmappingだけを、生成用 `mappings` 配列から元の順序を保って除外する。state省略、key欠落、trueは有効として保持する。`null`またはvariant未指定は、masterのslotが1つ、または保存role/既知master legacy roleとcomputed_roleが一意に完全一致する場合にそのvariant keyを参照し、なければlegacy keyへfallbackする。identity用定義には非活性variantも含める。複数slotへnode title/stage名から推定しない。これにより保存前の旧mappingにもv:falseが効き、Seedを含む無効slotの生成入力を表示しない。

さらに、`generationWorkflow` による生成用マッピング選別において、ワークフロー個別の `mapping_slot_states`（明示 `false` の除外）の評価に加え、マスタ側のステージバリアント有効フラグ（`variant.is_enabled !== false`、`SlotDefinition.variantEnabled` 経由）を評価する。マスタ側で無効化されたバリアント（`variantEnabled === false`）および全バリアントが無効なマスタのレガシーマッピング（`variant_id == null`）を生成用 `workflow.mappings` 配列から除外する。これにより、パラメータ入力枠（ParamPanel）・プロンプト枠への表示および ComfyUI ワークフロー JSON へのパラメータ/プロンプト注入を遮断する。マスタ側で有効なバリアント（`variantEnabled !== false`）かつワークフロー個別で無効化されていない（`mapping_slot_states` が `false` でない）マッピングは正常に保持される（REQ-413）。

無効slotのmappingはworkflowの保存データ、履歴、rollback、copy、exportに保持し、画面からの再有効化に備える。DB 上の `workflow_mappings` レコード自体は削除せず保持し、マスタ側でバリアントが再有効化された場合に即時復旧する（REQ-413）。保持対象は実在する `mapping_masters` / `mapping_variants` に紐づく無効スロットであり、削除済み旧マスタや存在しないバリアントを参照する孤立マッピング（Orphaned Mappings）は保存時およびマイグレーション `Step 031` で除外・浄化される（REQ-369）。生成用cloneのfilterは元workflow、元mapping配列、record、state objectを変更しない。全件有効の場合も生成用workflowと配列は独立したcloneとする。無効mappingの除外はComfyUI graph自体のnodeやexecutionを停止せず、既存のparam/prompt/seed注入経路へ値を渡さないためのworkflow mapping選別である。

### 2-6. ワークフロープリセット (`PresetManagerPanel.tsx`, `usePresetState.ts`)

- 現在のプロンプト値、パラメータ値、適用アセット、バッチ枚数、シード設定を一括で名前付きプリセットとして保存。
- **端末間（マルチデバイス）同期とSSoT整合性 (REQ-229, REQ-255)**:
  - バックエンドDBを絶対的なSSoTとして扱い、5秒ポーリング（`refetchInterval: 5000`）およびウィンドウフォーカス時（`refetchOnWindowFocus: true`）に最新プリセットを取得。
  - **マージ順序とローカル編集値保護 (REQ-278, REQ-281)**:
    - サーバー同期時、`rawMappedSets` は Dirty 認識型 SSoT 同期を採用。ローカルで未編集（Clean）のプリセットはサーバー（React Query / DB）の最新値でインメモリセット（`sets`）を自動更新し、編集中の未保存（Dirty）プリセットのみローカル差分を保持する。これにより他端末の更新をローカルの古いメモリ値で上書き破棄することを根絶。
    - 新規プリセット作成（Add Set / 別名保存）時は `loadPresetData` により `paramValues`（L1 UI入力バッファ）と `sets`（L2 タブインメモリキャッシュ）をアトミックに同時更新し、React Query キャッシュ（L3）の同期注入および `presetUpdatedAtRef`（L4）の初期化を行うことで、直前に開いていたプリセットへの誤上書きや誤オートセーブ発火を完全に防ぐ。
    - 単一セット利用時（`existingSets.length === 1`）の `activeSetId` 未確定時フォールバックをメイン Effect にも統一適用し、未保存セット全体の再初期化を抑止。
    - 下流の `useGenerateAction.ts` からは過剰な対症療法的フォールバックをクリーンアップし、ストアが保持する最新の `GenerationSet` をシンプルかつ決定論的に ComfyUI 投入ペイロードへ注入する単一責任パイプラインを確立。
  - **Multi-Set タブ切り替えとメモリ内キャッシュ保護 (REQ-255, REQ-281)**:
    - Multi-Set タブバーで別プリセットのタブをクリックした際、`handleSelectPresetTab` の先頭で `flushAutoSave` を同期実行する。進行中のデバウンスタイマーを即時キャンセルし、最新ドラフトをメモリへ反映して保存要求を開始する。既存の切替契約はPUTのACK待機を意味しない。
    - 切替先プリセットが他端末で更新されている場合（`updated_at` の進み）、自端末で未編集（Clean）ならサーバー最新版を自動ロードし、編集中の未保存状態（Dirty）なら即座に競合解消モーダルを表示する。
    - 全プリセットの更新タイムスタンプ（`presetUpdatedAtRef`）をバックグラウンドポーリング時にも継続追跡し、非アクティブなプリセットに対する他端末更新の検知脱落を根絶。
  - **プリセットタブのメニュー統合と一括クローズ ([REQ-402](../design/REQ-402.md), [REQ-435](../design/REQ-435.md))**:
    - `PresetTabItem` から独立した閉じる（`×`）ボタンを廃止し、各タブの操作ボタンを統合メニューボタン（`data-preset-menu-trigger`、`<MoreHorizontal />`）1つのみに統合する。各タブの `PresetTabCloseMenu` は、この統合メニューボタンのタップ／クリック、タブの右クリック（`onContextMenu`）、またはタブ名領域の500ms長押し（`touch`/`pen`、8px移動キャンセル）のいずれから開いても同じメニューと対象集合を使い、メニュー表示だけでは選択タブや入力値を変更しない。画面幅767px以下では下部シート、768px以上ではデスクトップメニュー（`role="menu"`）を表示する。portalによりナビゲーション等より上の重なり順で表示し、長押し後の解放クリックは一度だけ無視する。
    - メニュー先頭（インデックス0）には単件操作の **「このタブを閉じる」** を配置し、続けて一括クローズ3項目（「左のタブをすべて閉じる」「右のタブをすべて閉じる」「他のタブを閉じる」）を並べる。「このタブを閉じる」は `pending` 中のみ無効化し、選択するとメニューを閉じたうえで呼び出し元の単件保存・クローズ規則（`removeSet`）を実行する。キーボード操作（Desktop の `ArrowDown`/`ArrowUp`/`Home`/`End`/`Escape`、Mobile の `Tab` トラップ）は「このタブを閉じる」を含む全有効項目を巡回する。
    - 基準タブCに対する「左のタブをすべて閉じる」は表示順で左にある全タブ（例: A B）のみ、「右のタブをすべて閉じる」は右にある全タブ（例: D E）のみ、「他のタブを閉じる」は基準タブ以外（例: A B D E）を対象とする。対象集合は現在開いているタブ（`sets` のうち `openPresetIds` に含まれるもの）から作り、画面外の開いたタブも含む。閉じているプリセットは対象にしない。基準タブCは常に残し、targetが空になる操作は無効とする。
    - 一括クローズは各対象の最新ドラフト保存ACKを待ち、全targetが安全な場合にだけタブを閉じる。保存失敗、409、通信断、部分的なサーバー保存成功を含む失敗では、全タブとdraftを保持し、失敗原因を表示して既存の復旧経路へ移る。503や通信断では返された実際のエラー理由を示し、同じ一括クローズ操作を再試行できることを案内する。409では既存の競合モーダルが原因と解決選択肢（サーバー最新版を採用、この端末の編集で上書き、別名で両方保存）を示す。成功したサーバー保存をロールバックしない。active tabが残る場合は維持し、閉じる場合は基準タブをactiveにする。閉じる操作はタブを非表示にするだけでプリセットを削除せず、管理画面から再表示できる。open/active状態は再訪時に復元する。メニューは外側クリックまたはEscapeで閉じ、通常のselect/check/横scrollを維持する。
  - **未保存ガード (`isDirty`)**:
    - ローカル編集がない状態（`!isDirty`）で他端末による更新（`updated_at` の進み）を受信した場合は、`currentStore.loadPresetData` によりUIおよびストアを即時自動同期。
    - ローカルに未保存の編集がある状態（`isDirty`）で他端末の更新を受信した場合、ローカルドラフトを勝手に上書きせず、競合状態へ移行。
  - **競合解決モーダル (`PresetConflictModal.tsx`)**:
    - 409 Conflict発生時または未保存時のサーバー更新検知時に起動。
    - **PC表示 (`md:grid-cols-2`)**: 「サーバー最新版（他端末での編集）」と「この端末の編集（ローカルドラフト）」を左右2カラムで比較表示し、差分項目をハイライト表示。
    - **モバイル表示 (`md:hidden`)**: タブボタンによりサーバー版とローカル版を切り替え比較。
    - **3つの解決アクション**:
      1. **サーバー最新版を採用**: ローカル編集を破棄し、サーバー最新データをストアへ適用。
      2. **この端末の編集で上書き**: サーバー最新の更新日時をベースとしてローカル内容を強制保存。
      3. **別名で両方保存（推奨）**: ローカル編集を `Set 1 (別端末の編集)` などの別名プリセットとして新規作成・二重保存。
    - 複数プリセットが競合した場合に備えた競合プリセット切り替えタブUIを完備。
- **TagChipEditor テキスト入力同期保証 (REQ-255)**:
  - テキスト入力モードにおいて、入力中の文字列が外部 `chipsProp` の再通知によって勝手に巻き戻されたり消去されたりしないよう、自己更新フラグ（`isInternalChangeRef`）により親ストアからのエコーバックを遮断し、生の入力テキストが即座に `onChange`（`paramValues`）へ安全に反映される。
  - テキスト入力モードからチップモードへの切替時、またはフォーカス離脱（Blur）時に `parseToChips` によりチップ構造へ確定変換される。
- **プリセット適用のフォールトトレランス**:
  - ワークフローのノード構成変更や BaseModel 差異により存在しない mapping role の値が含まれる場合、存在する role のみを適用し、欠落した role は安全にスキップして警告トーストを表示する。
- プリセットのワンクリックロード、更新、削除、並び替え（`PUT /api/presets/reorder`）、一括削除・編集（`ProfileBulkEditModal`）に対応。
  - **プリセット一括編集モーダル (`ProfileBulkEditModal`)**:
    - **タブ構成**: 「プロンプト」「パラメータ」の2タブ構成（旧LoRAタブはパラメータタブ内へ一元化統合）。
    - **プロンプト一括編集**: 単語・タグの追加（先頭 `prefix` / 末尾 `suffix`、境界カンマ自動補正 `prependToPrompt` / `appendToPrompt`）、検索・置換、共通タグ削除、アセット（TagSet/LoRA）のトリガータグ追加。
    - **パラメータ一括編集**:
      - 一般パラメータ: 個別有効化チェックボックス付きの入力（数値、選択肢等）。サンプラ（`select_sampler`）およびスケジューラ（`select_scheduler`）は `comfyObjectInfo`（`/object_info`）から動的取得した選択肢を優先表示し、ComfyUI 未接続・定義不在時は `ParamPanel` の定数フォールバック（`DEFAULT_SAMPLERS` / `DEFAULT_SCHEDULERS`）を用いて確実に選択肢を描画する。
      - **参照画像 (`image`、REQ-427)**: `ImageParamSection` が `ImageParamField` を再利用して表示し、チェック ON かつ画像選択済みのロールだけを既存の `paramPatch` 経路で、選択中の全プリセットへ同一の参照トークンとして適用する。未選択または OFF のロールは各プリセットで変更しない。画像の選択・アップロードが失敗した場合は直前の画像を保持する。一括 PUT の途中失敗は既存の一括適用規則（エラートースト、成功分は保存済み、ロールバックなし）に従い、同じ画像で再実行すれば揃う。クリア操作は提供しない。画面の詳細は [SPEC_COMMON §5-4](./SPEC_COMMON.md) を参照する。
      - **LoRA Stack (`lora_stack`)**:
        - 個別有効化チェックボックスを完備。
        - **差分編集モード**: `computeCommonLoras` により選択プリセット全件で共通適用されているLoRA（積集合）を自動抽出し、共通LoRAの削除指定（除外）や強度更新、および新規LoRAの追記（追加スロット）が可能。
        - **ComfyUIモデル連携**: 通常の `LoraStackEditor` と同様に、ComfyUI 側認識済みモデル（`/api/loras/comfy-models`）と連携し、DB未登録LoRA（`Unregistered` バッジ付き）も検索・選択・一括反映可能。登録済みLoRAは登録名（説明文・モデル名）を優先表示。
        - **完全上書きモード**: `LoraStackEditor` を用いて、既存LoRAスロットを全置換する新スロット群を一括設定可能（`activeBaseModelId` 連携対応）。
        - `usePresetState.handleBulkEditApply` により各プリセットへ `loraStackOps` が正確に反映・永続化される。
  - **プリセット状態管理アーキテクチャの責務分離 (REQ-284)**:
    - 巨大化していた `usePresetState.ts`（旧1,379行）を統合ファサードフックとして再設計し、以下の責務別サブフックおよび純粋サービスへ完全分離：
      - `services/presetBulkPatcher.ts`: 一括編集適用ロジック（`computePresetPatch`）を外部APIやReact Hookから独立した純粋関数として抽出。
      - `hooks/usePresetHistory.ts`: Undo/Redoスタックの `sessionStorage` 管理および入力要素フォーカス時ガード付き `Ctrl+Z` / `Ctrl+Y` キーボードショートカット制御。
      - `hooks/usePresetConflict.ts`: 409 OCC 競合状態管理および「サーバー最新採用」「ローカル上書き」「別名新規保存」の3-way解決ハンドラ。
      - `hooks/usePresetAutoSave.ts`: 1,000ms デバウンスタイマー、プロパティ順序非依存等価判定（`isStateEqual` / `isRecordEqual`）、およびジョブ投入直前の同期的インメモリ即時反映（`flushAutoSave`）。
      - `hooks/usePresetStoreSync.ts`: Multi-Setタブ切り替え時の直前タブ先行フラッシュ、5秒間隔ポーリングによる他端末更新検知、およびSSoT同期。
      - `hooks/presetStateUtils.ts`: 共通型定義（`HistoryState`, `PresetConflictData`, `UpdatePresetArgs`）およびタイムスタンプ正規化・差分判定。
    - プリセットタブ一括クローズは `pages/GeneratePage/components/PresetTabItem.tsx` / `PresetTabCloseMenu.tsx` がタブ項目・メニュー表示を担当し、`frontend/src/store/presetTabClose.ts` が閉じる対象とactive tabの選定を担当する。`PresetTabItem` と `PresetTabCloseMenu` は `DesktopLayout` / `MobileLayout` から描画される。ACK待ちの一括処理は通常の `flushAutoSave` に対する保証追加ではなく、当該操作専用の保存完了barrierである（REQ-402）。

### 2-7. ノードバイパス設定 (`BypassSettingsModal.tsx`)

- ワークフロー JSON を解析し、アップスケーラーや FaceDetailer 等の特定ノードをバイパス（無効化）するプロファイルを管理・適用。
- プロファイルごとの一括バイパス編集（`ProfileBulkEditModal`）に対応。

### 2-8. パラメータ同期グループ (`ParamSyncModal.tsx`)

- マスターロール（例: `Sampler_Steps`）の値変更時に、スレーブロール（例: `FDetailer_Steps`）の値を自動連動・同期。
- 同期の単位はワークフロー mapping の `role`（REQ-336 のロール×ステージ。バリアントがある mapping は `computed_role`）とする。代表（マスター）と同期先は role 文字列で保存する。
- 代表の選択肢は、ワークフロー mapping の role をステージ順に並べた一覧とする。同じ role 文字列は1候補にまとめ、代表自身は同期先候補に出さない。同期先候補は代表と同じ `input_type` の role に限り（代表と同じマスターの別ステージのバリアントを含む）、異なる `input_type` の role は設定画面で同期先として選択できない。同じ role 文字列になる複数ステージ（例: `custom_role_override` による重複）は、最初に現れたステージ名の1候補にまとまり、ステージ別に個別同期できない。
- 候補ラベルは、ステージを解決できる場合 `{stageName} / {displayName}`、解決できない mapping は displayName のみとする。候補の2行目に `Role: {role}` を表示する。代表の選択肢は `{label} ({role})` とする。候補の並びは stage 順とする。
- 型判定（`input_type`）は、候補 mapping の `input_type` を優先する。ない場合はマスター一覧の role に対応する `input_type` で補う。どちらもない role は型不明として、設定画面の同期先候補に出さない。
- 表示名は、mapping の `display_name`、マスター一覧の `display_name`、role の順に採用する。
- 同期は生成時に、送信する実効値へ適用する（`applyParamSync`）。ストアの入力値（`paramValues`）は書き換えない。同期先に選んでいない項目、および解除した同期先は代表の変更に追従せず、自身の入力値（ストアの値）を使う。無効グループ（`is_enabled: false`）は適用しない。`input_type` が seed の role を含むグループは本経路では適用せず、REQ-353 の専用経路で扱う。
- 保存した代表と同期先は、同じワークフローで ParamSync を再表示したときに復元される。ステージ付き role は保存・再取得で往復し、API・スキーマは変更しない。
- 代表および同期先の候補生成（`buildParamSyncCandidates`）は `groupMappingsByStage` に基づき、マスタ側で `is_enabled === false` となっているステージバリアントのマッピングを同期先・代表候補から除外する（REQ-413）。
- 自己参照の禁止以外の競合・循環規則は従来どおりとし、本変更では追加しない。

### 2-9. メインプレビュー & キュー管理

- 生成中: WebSocket 経由の進捗バー表示。PC・モバイルの進捗率文字は整数へ丸め、バー幅の計算精度は維持する。進捗通知だけでpreview URLを合成せず、実画像URLの受信時だけ更新する。
- 完了後: 高解像度画像表示（ダウンロード、スナップショット保存）。
- **プレビュー自動追従 / 固定トグル (REQ-264, REQ-372, REQ-383)**:
  - プレビュー右上共有ツールバー（`DesktopLayout`、`data-testid="generate-reel-toolbar"`）、履歴ペイン（`GenerationGallerySection`、`#preview-autofollow-toggle-desktop` / `#preview-autofollow-toggle-mobile`）、モバイル画像シート（`MobileImageSheet`）、および全画面モーダルプレビュー（`HistoryModalPreview`）において、ワンタップで「自動追従（Auto-Follow）」と「固定（Lock）」を切り替え可能。プレビュー上部と履歴ペインは単一の共有状態（`previewAutoFollow`）として即時双方向同期する（AC-10）。
  - **自動追従**: 自セッションの生成完了時に、プレビュー表示およびフォーカスモーダルが自動的に最新の生成画像へ切り替わり、メインプレビューリールでは最新画像（`index 0`）を水平中央へスクロール移動・中央表示する（デフォルト: 有効）。完了原画を選ぶ時はその完了job自身の旧プレビューだけを解除し、後続jobが画像未受信でも旧frameで原画を覆わない。後続jobの実frameを受信済みならそのframeを維持し、進捗だけで消さない。
- **固定**: 新規生成が完了しても、現在閲覧している画像の表示を維持（REQ-240 と同様の閲覧コンテキスト保護）。過去画像の閲覧中または固定時は、新着画像が先頭に追加されてもスクロールアンカーを補正し、視覚的なジャンプを防止する。
- **即時ジャンプ**: 固定状態から自動追従を ON に切り替えた際、即座に最新画像へ表示がジャンプ。
  - 設定値は `localStorage` (`prompt-surgeon-preview-auto-follow`) に永続化される。

- **プレビュー分割と連続横スクロールリール閲覧 (REQ-334, REQ-339, REQ-362, REQ-383)**:
  - `DesktopLayout`の分割比率はドラッグ操作で変更し、保存した比率を次回表示時に復元する。比率サイクル操作で最大状態の次を選ぶと開始比率に戻す。幅800pxでは左入力ペインを330pxとし、右側にプレビューと生成アクションを残す。
  - **連続横スクロールリール化 (AC-1)**:
    旧来のページ送り式（利用可能横幅に収まる枚数ごとのページ分割・矢印切替）を廃止し、最新画像を論理上の先頭（`index 0`、左端）として右方向へ進むほど過去画像となる最新-first固定の連続横スクロールリール（`GenerateParallelPreview`）を導入。ソート順を反転する操作は表示しない。
  - **初期中央配置と端部余白 (AC-2)**:
    初期表示時（`scrollLeft = 0`）は端部スクロール余白により最新画像（先頭、`index 0`）の中心をプレビュー領域の水平中央に配置する。先頭（最新）および末尾（最古）のいずれの端点画像も、画像自体の表示幅を圧縮せずにプレビュー水平中央へ吸着・配置できる端部スクロール余白（先頭 `marginLeft` / 末尾 `marginRight`）を確保する。
  - **ホイール慣性スクロールと停止時中央吸着 (AC-3)**:
    マウスホイール（縦ホイール入力から横移動インパルスへの変換）およびトラックパッドの横入力による連続横スクロールをサポート。連続入力時でも不要な振動や入力相殺による急停止を起こさず滑らかに減衰し、減衰停止後に最も中心に近い画像がプレビュー水平中央へ吸着する（※モック検証時の初期参考基準値: 縦ホイール係数 `0.38`、横係数 `0.28`、減衰率 `0.89`、停止閾値 `0.35`）。
  - **混在アスペクト比維持と領域内表示 (AC-4)**:
    縦長・正方形・横長（2:1等）の画像が混在する場合でも、各画像の元アスペクト比を維持して均一な基準高（プレビュー有効高ベース）に揃え、横長画像には最大幅上限（viewport幅の約 `0.86` 倍基準等）を設けて高さを比例調整することで、画像やタイルがプレビュー領域を上下・左右にはみ出さず、細長い空枠や枠内での極端な縮小を防止する。
  - **プレビュー右上共有ツールバーと端点ジャンプ (AC-5, AC-6, AC-10, AC-11)**:
    プレビュー右上に時系列方向と一致させた順序で `← 最新へ`、`最古へ →`、`最新追従`、`自セッション`、`履歴` を整列配置する。
    - `← 最新へ`（AC-5）: ユーザーが過去画像側へスクロール移動している状態（目安閾値 `scrollLeft >= 72px` 等）で動的に表示し、押下契機で即座に進行中のスクロール慣性を停止して最新画像（`index 0`）をプレビュー水平中央へ移動・中央表示する。
    - `最古へ →`（AC-6）: 履歴に複数画像がある状態で常時利用可能とし、押下契機で即座に進行中のスクロール慣性を停止して最古画像（末尾）をプレビュー水平中央へ移動・表示する（単一画像時は disabled）。
    - `最新追従`（AC-10）: 履歴を開かずに通常プレビュー上部から直接操作可能とし、履歴ペイン側のトグルと単一の共有状態（`previewAutoFollow`）として双方向に即時連動・同期する。
    - `自セッション`（AC-11）: 履歴を開かずに通常プレビュー上部から直接操作可能とし、履歴ペイン側のトグルと単一の共有状態（`filterOwnSession`）として双方向に即時連動・同期して表示対象画像群へ反映する。
    - `履歴`（AC-9）: 履歴ペイン（`GenerationGallerySection`）の展開・折りたたみをトグル操作する。
  - **詳細プレビューモーダル連携 (AC-12)**:
    リール内の各画像タイルをクリックした際、進行中の慣性を即座に停止して対象画像を選択し、既存の詳細プレビューモーダル（`HistoryModalPreview.tsx`）を起動して拡大確認・メタ情報照会・追従トグル・Close操作を提供する。
  - **キーボードナビゲーション**:
    リールフォーカス時の `Home`（進行中慣性を停止し最新画像を水平中央表示）、`End`（進行中慣性を停止し最古画像を水平中央表示）、`ArrowLeft` / `ArrowRight`（進行中慣性を停止し隣接/横方向スクロール移動）をサポート。入力/ダイアログ内のキー操作を親の画像ナビゲーションへ重複伝播させない。
  - **プログレッシブプレビュー表示と三位一体キャッシュ高速化 (REQ-362)**:
    - `GenerateParallelPreview`でフルサイズWebP（`/api/comfy/view`）をロード中、キャッシュ済みサムネイルWebP（`/api/comfy/thumbnail`）をプレースホルダーとして先行描画し、ロード完了時にフェード切り替えを行う。フルサイズ画像ロード失敗時はサムネイル表示をフォールバックとして維持する。
    - **完全ゼロプローブ配信**: `/api/comfy/thumbnail` および `/api/comfy/view` は、メモリまたはローカルディスクキャッシュ（`db/thumbnail_cache/`, `db/full_cache/`）ヒット時にComfyUI本体への存在確認（HEAD通信）を一切行わず、5ms以内で即座に返却する。
    - **先行フルサイズWebP生成**: ジョブ完了時（WebSocket `executed` 受信時）、サムネイル生成と並行してQuality 90のフルサイズWebPをディスクキャッシュへ非同期先行生成する。
    - **200件三位一体整合**: ComfyUI履歴ウィンドウ（200件）、フルサイズWebPキャッシュ（220件超過時に古い順に200件へパージ）、SQLite `prompt_metadata`（未完了ジョブを保護した上で200件上限維持）の3者を200件で厳密に整合・同期する。
  - 生成状態はbatch全体と現在のnode/stepの進捗を分けて表示する。所要時間・残り時間が不明な場合は推測せず「未取得」と表示する。
- **右側ActionBar**: 生成、batch生成、snapshot保存、Queue管理はプレビュー側に常時残るActionBarで操作する。左入力ペインには生成実行ボタンを重複配置しない。
- **ジョブ割り込み / キャンセル**:
  - 生成要求は `POST /api/generation/batches` でメインAPI（8000番）へ送信する。`BatchRequest` は `request_id`、既存の利用者session identity、scope（`normal` / `studio`）、凍結itemsを持ち、Studioではproject IDを持つ。フロントエンドはワークフロー・graph・パラメータ・適用アセットを要求ごとに凍結し、受付DB transactionのcommit後に返る `202 Accepted` を受付完了とする。上流ComfyUIへの送信と専用 `client_id` はバックエンドが管理し、利用者の `session_id` と混同しない。上流POSTの結果が不明な場合は `unconfirmed` とし、自動再送しない。
  - ブラウザーは共有WebSocket `/api/ws` からGenerationのsnapshot/eventを受け取る。snapshotは `epoch` / `revision` と全状態を一体で扱い、古いrevisionやepochを現在状態へ部分mergeしない。WebSocket再接続中もAPI上のジョブ受付はバックエンドが処理し、ブラウザー接続断を理由に受付済ジョブを取り消さない。
  - **snapshot の配信窓**: snapshot（WS配信と `GET /api/generation/state`）の `jobs` は、次の和集合の job 全件とする。「全状態」とはこの配信窓の全状態を指し、一体性（epoch/revision と部分 merge 禁止）は維持する。
    - 非終端job（queued / submitting / running / unconfirmed）全件
    - 非終端jobを1件以上含む batch の全job
    - 現在の `normal_group_id` に属する全job
    - 直近20個の batch（受付時刻の新しい順）の全job
    - session ごとに直近10件の解除済み（released）job
  - **配信窓の補足**: 窓に含まれる batch と現在の `normal_group_id` の group は、単位ごとに欠けず含まれる。したがって、窓内の通常生成 group と Studio batch の N/F、および session ごとの解除済み直近10件の表示は、全件時と同じになる。窓の外にある batch と group は含まれないことがある。現在の `normal_group_id` が空のとき、「現在の `normal_group_id` に属する job」の条件は対象なしとする。`batches` は窓内 job の batch だけを含む。
  - **窓外 job の扱い**: 取消・記録解除・プレビュー取得・画像 availability などの job 単位操作は、配信窓に含まれない job も job_id / prompt_id で照会して従来どおり判定する（終端済みは already_terminal 等、存在しなければ not found）。
  - **非機能制約**: バックエンドは Generation 状態の取得で、イベントループを全件 DB 読込・全件 JSON 解析で占有してはならない。状態取得は revision と現在の `normal_group_id` が変わらない限り再計算しない。プレビューフレーム受信時は generation_jobs の全件再読込を行わない。状態取得（revision と現在の `normal_group_id` の読込を含む）が失敗した場合、`GET /api/generation/state` は型付きの 503 を返し、部分的な状態を返さない。
  - **上流不通時のログ**: ComfyUI 不通で reconcile が連続して失敗する間、詳細な例外（stack trace）付きの記録は失敗開始時の1回に限り、その後は間隔を空けた要約記録とする。回復時に回復した旨を1回記録する。
  - **SQLite 接続設定**: バックエンドの SQLite 接続は WAL モードと busy_timeout（5秒）を設定する。WAL の `-wal` / `-shm` ファイルは DB 本体と一体のデータであり、キャッシュとして削除しない。
  - **保持方針**: DB 上の終端 job 記録の保持上限（REQ-333 の 1000件方針）は変えない。配信窓は DB の保持件数と独立に有界である。
  - 通常生成の `normal_group_id` は通常生成のまとまりを示し、session IDやStudioのproject IDとは別である。履歴の「自セッションのみ」は表示対象を切り替えるだけで、全体キャンセルの範囲を狭めない。他sessionの待機表示はこのfilterが有効な場合に限る。異なるscopeの待機jobがある場合は別scopeの待機を優先し、scopeを併記する。
  - 通常生成の進捗母数 `N` は取消済み・解除済み・状態未確認のjobを除外し、完了数 `F` は成功・失敗の合計とする。失敗は通知したうえで進捗上の完了として扱う。取消後のNと進捗率は残存jobから再計算する。状態未確認の件数は進捗と別に『状態未確認 n件』として表示し、待機中・実行中・準備中と同じ表示にしない。
  - Studio Step 1の各生成batchは独立したrequest/batchとして扱い、通常生成のgroupや他Studio batchへ合算しない。各batchの `N` はそのrequestの対象数、`F` は成功・失敗の合計とし、失敗は通知して完了として進める。キャンセルjobは進捗母数から除外し、batch停止後は停止済みとして表示する。解除済みjobは `N` から除外する（状態未確認はStudioの `N` に残る）。project scopeを示す場合はproject名を併記できる。Studioのstep遷移自体は本節の対象外。
  - Job管理は単件取消、待機queueのみ取消、実行中と待機queueの全取消を提供する。表示には凍結済みmetadataからsnapshotのprompt名/抜粋、node名とstep進捗を対応jobごとに示す。単件は選択行のIDだけを送る。一括操作は初期値「全生成（Studioを含む）」で、追加選択肢「通常生成のみ」を選べる。scopeはsession表示filterと独立し、通常生成のみは全sessionの識別済み通常jobだけを取消対象にし、Studio/未分類jobを保護する。保護対象が実行中または待機中の場合は、通常生成の実行中割り込みを見送り、skippedと保護理由を示して一括取消完了扱いにしない。部分成功/未確認の結果は表示したまま、利用者が次の操作を選べる。
  - 待機jobの取消は、取消前queueで対象が待機中であること、上流ACKが有効であること、成功した取消後queueでrunning/pendingの双方に不在であること、成功したhistory照会にterminal記録がないことを合わせて確認した場合に限り確認済みとする。queue不在だけ、ACKだけ、照会失敗、またはrunningへ遷移した競合は `unconfirmed` とする。`unconfirmed` のjobは確認済み終了ではないため `already_terminal` を返さず、単件・一括いずれも取消結果に確認済みの範囲と未確認を区別して含める（解除済みの記録に対する取消は `not_cancelled`）。一括取消（`mode=all|queued`, `scope=all|normal`）では、上流キューに実在しない prompt_id 保持 active ジョブも未確認項目として走査・回収し、DB 上のステータスを `unconfirmed` に更新した上で取消応答 `items` に `outcome="unconfirmed"` として含め、HTTP 202 Accepted を返却する。実行中jobの割り込みはterminal状態を確認できるまで成功としない。対象のない全取消は、取消前後queue照会とACKがすべて成功し空であることを確認する。
  - 単件待機jobの削除は3秒間の予約として表示し、期限前のUndoまたはモーダルを閉じる操作で予約timerを解除する。この期間は取消APIを呼ばない。timer満了時は`only_queued` guardを付け、実行中へ移ったjobを割り込まない。
  - 正常完了を確認できた場合だけ一括操作を完了扱いにしてモーダルを閉じる。部分成功、未確認、protected jobによる割り込みskippedは確認済み・未確認の結果を表示してモーダルを維持する。処理後も状態未確認のまま残る記録は未確認の項目として必ず報告し、完了扱いにしない。キャンセルを失敗toastとして重複通知しない。
  - 再起動後に孤立した送信待ち（prompt_id 未確定の queued/submitting）は、待機として表示せず『状態未確認』の記録として表示する（自動再送しない）。
  - ジョブ管理は「状態未確認の記録」を待機キューと別の欄で表示し、各行に「取消を試行」と「記録を解除」を、欄に「状態未確認をすべて解除」を提供する。上流 ComfyUI クラッシュ・再起動後の reconcile または取消操作によって `unconfirmed` に遷移した記録は、本欄から直ちに手動解除（`/api/generation/release`）可能となり、待機・実行中・未確認の全表示から安全に除去できる。解除は確認ダイアログで『記録のみが対象でComfyUI側の取消ではない』『実行有無を確認しない』『待機へ戻らず自動再送しない』ことを示してから実行し、解除結果は解除できた件数と解除できなかった件数を分けて示す。解除済みの記録は同欄の折りたたみで直近10件を確認できる。Generate画面のQueueボタンには状態未確認の件数を併記する。
- **参照画像（ref画像）の受付検証と供給（REQ-427）**:
  - 受付（`POST /api/generation/batches`、新規 request のみ）: 各 item の graph の入力値から参照トークン（完全一致）を収集し、ストアで実在を確認する。確認と同時に原本の猶予期間を延長する（touch）。欠落が1件でもあれば何も commit せず、422 `ref_image_not_found` で要求全体を拒否する（job を作らない）。上流 ComfyUI へは受付時に通信しない。
  - worker: `submitting` 遷移後、`bridge.submit` の直前にトークンがあれば、ストアの原本を ComfyUI の `POST /upload/image`（`type=input`、`subfolder=prompt_surgeon_ref`、`overwrite=true`、タイムアウト 30 秒）へ供給する。返却された `<subfolder>/<name>` へトークンを置換した graph だけを `/prompt` へ投入する。ファイル名は `<sha256>.<ext>` のため、同一画像の再供給は上書きとなり冪等である。
  - 供給に失敗した場合（ストアに原本がない、`/upload/image` の失敗、不正な応答）は、job を `failed`（理由は日本語、outcome `failed`）にし、`/prompt` を送らない。自動再試行はしない。上流投入前にサービスが停止した場合も `failed`（理由「上流投入前にサービスが停止しました」）とする。
  - トークンを含まない graph は供給処理を通らず、従来どおり投入される。
- キーボードナビ: `←` / `→` キーでサムネイル切替（リールフォーカス時は `ArrowLeft` / `ArrowRight` による横スクロール移動）。
- Generateページの`Ctrl+Enter`はモーダルダイアログが開いていないときだけ生成を1回実行する（プロンプト欄全体の和訳パネルおよびモバイル和訳ボトムシートは非モーダル `role="region"` であるため、`Ctrl+Enter` による生成実行を妨げない）。`S` / `Space`は実際のプレビューにフォーカスがある場合だけsave/open操作に使い、入力欄の編集キー・IME変換・repeat・dialog内・`defaultPrevented`イベントは予約操作として横取りしない。

#### Generate通信・Manager復旧境界

- メインアプリのAPIおよび共有イベント接続は8000番を使用する。ブラウザーはGeneration APIと `/api/ws` に接続し、ComfyUIへのWebSocket/HTTP上流通信はバックエンドが仲介する。上流接続に使うComfyUI `client_id` はバックエンド専用である。
- Managerの管理UIはメインアプリ設定ページのシステム欄から使う。8000番のメインアプリが停止している場合の復旧操作には、既存8899番Managerの埋め込みFEを使う。
- `SYSTEM_STATS` の2.5秒配信と `VRAM_RECOVERED` は既存の型・意味を維持し、Generation snapshotの更新周期へ統合・変更しない。REQ-432 では `SYSTEM_STATS` に判定結果の任意フィールド（`vram_guard_free_gb`、`vram_own_residual_gb`、`vram_hold_reason`、`vram_measure_source`）を加え、`vram_safe` の意味を判定用空き基準へ改訂した（詳細は §5-4 の 5）。既存フィールドの型と2.5秒周期は変更しない。

### 2-10. PCリソース監視 HUD & モバイルチップ (REQ-288)

ComfyUI と連携した画像生成実行時のハードウェアリソース（CPU, RAM, GPU, VRAM）消費状況をリアルタイムに可視化し、VRAM 逼迫によるクラッシュ（OOM）を未然に防止する機能。

- **バックエンド配信基盤 (`/api/ws`)**:
  - FastAPI WebSocket エンドポイント `/api/ws` から 2.5 秒間隔で `SYSTEM_STATS` メッセージを Discriminated Union 形式でブロードキャスト。
  - CPU, RAM（使用量/総量/比率）、GPU 使用率、VRAM（使用量/総量/比率）をサンプリング。
  - Windows 環境（REQ-289, REQ-290）では `WindowsGpuMonitor`（DXGI による VRAM 総量動的検出およびプライマリ GPU LUID 抽出 + PDH による全エンジン網羅 `\GPU Engine(*)\Utilization Percentage` サンプリング）により、物理エンジン別プロセス合算の最大値（MAX across all engines）をタスクマネージャー準拠で算出。ComfyUI 画像生成やローカル LLM（LM Studio / Ollama）等のテンソル演算（Compute エンジン）負荷を確実に反映する。Linux/ROCm 環境では `rocm-smi` から取得し、取得不可時は `null`（UI 表示上は `--`）として安全にフォールバック。
  - Windows の VRAM 使用量（REQ-432）: PDH `\GPU Adapter Memory(*)\Dedicated Usage` のうち、DXGI で選んだ primary LUID に一致するインスタンス（小文字化した名前に `luid_<primary LUID>_` を含むもの）だけを合算する。同一 LUID の複数 `phys_N` は合算する。primary LUID が未解決、または一致するインスタンスが 0 件の場合は全インスタンスを合算する（使用量を過大に見積もる安全側の扱い。0 を返さない）。`SYSTEM_STATS` の `vram_used_gb` / `vram_pct` とヘッダー表示の VRAM 使用量も同じ基準とする。
  - 既知の制約（REQ-432）: ComfyUI を WSL2 で動かす場合、Windows 側計測では ComfyUI が `vmwp.exe`（WSL VM ワーカー）として見え、`/free` 後の PDH 上の反映は約 12 秒遅れる（2026-11-16 計測、`docs/logs/REQ-432/vram-measurement.md`）。生成ガードは ComfyUI 基準の値を主に用いるため、この遅延は通常経路の判定に影響しない（§5-4 の 1）。
- **フロントエンド連携 & 省電力設計 (`useSystemStats.ts`, `systemWsService.ts`)**:
  - 再接続時に指数バックオフ（1s, 2s, 4s, 最大10s）を適用。
  - Page Visibility API（`document.visibilityState === 'hidden'`）により、タブ非アクティブ時は接続を自動 suspend して CPU/GPU 負荷と描画を抑制し、タブ復帰時に resume。
- **ブラウザー保存量の推定表示 (`useBrowserStorageUsage.ts`)**:
  - localStorage と sessionStorage を別々に計測し、キーと値の文字列長合計に2 bytesを掛けて推定する（`Σ(key.length + value.length) × 2 bytes`）。これは各UTF-16コード単位の概算であり、ブラウザーの実使用容量・割当上限を示さない。
  - localStorageは現在のorigin全体、sessionStorageは現在のタブの値を対象とする。保存内容そのものは表示しない。
  - 初回表示時と可視状態で2.5秒ごとに計測する。hidden中は計測を停止し、visible復帰時に即時計測して周期を再開する。hardware stats用WebSocketの値や配信周期とは独立して計測する。
  - APIへのアクセス、列挙・読み取りが拒否された場合、列挙中に内容が変化した場合、または安全な整数範囲を超える場合は「取得不可」と表示する。数値は1 MiB未満をKiB、それ以上をMiBで小数1桁表示する。
- **UI 表示コンポーネント**:
  - **デスクトップ (`ResourceGaugeChips.tsx`, REQ-339)**: プレビューエリア内の重畳オーバーレイ（旧HUD）を撤去し、Global Header（`<h1>Generate</h1>` の右側コントロール領域）へ `ResourceGaugeChips` として移設配置。プレビューエリアの画像表示を遮蔽せず100%解放しつつ、各指標（CPU/RAM/GPU/VRAM）の現在値とストレージ推定量（localStorage/sessionStorage）をヘッダー部で常時視認可能とする。
  - **モバイル (`ResourceGaugeChips.tsx`, REQ-289)**: `MobileLayout.tsx` マウント時に `useSystemStats()` を起動し、ヘッダー1段目（`<h1>Generate</h1>` の右側、`justify-between` スペース）にコンパクトなチップ群として表示。2段目のワークフロー/設定行との幅競合・押し潰れを解消。
  - localStorage/sessionStorageの推定量もデスクトップヘッダーとモバイルチップに表示する。REQ-312の表示整理方針に従って重複を抑え、表示行数を3行に固定しない。今回の指標追加による行数増加を許容する。
  - **段階的警告カラー**: 通常時は `zinc-400`、85% 超過時は警告カラー `amber-400`、95% 超過時は危険カラー `red-400` へ視覚的警告を通知。取得不可時は `--`（`zinc-500`）表示。

### 2-11. サムネイルストリップ

- 表示対象: `filterOwnSession`（自セッション）/ 全履歴切替。プレビュー上部共有ツールバーの「自セッション」ボタンと単一の共有状態（`filterOwnSession`）として即時双方向同期（AC-11）。
- タブ: `history`（生成履歴）/ `snapshots`（保存済みスナップショット）。
- 表示順: 最新-first固定（`index 0` が最新画像、右方向・下方向へ過去画像）。メインプレビューリールと同一の論理時系列順序に固定され、ソート順切替UIは廃止（AC-1）。
- **通常クリック時の双方向同期 (AC-7)**: 履歴展開時、通常モード（単一選択）で任意の履歴サムネイルをクリックした際、対象画像を選択状態にするとともにメインプレビューの進行中慣性を停止し、該当画像へスクロール移動してプレビュー水平中央に表示する。
- **複数選択時のスクロール抑止 (AC-8)**: 複数選択モード中（または `Ctrl` / `Meta` / `Shift` 等の複数選択修飾キー押下時）に履歴サムネイルをクリックして選択／解除する場合は、選択状態のみを更新しメインプレビューのスクロール位置を移動・ジャンプさせない。
- **履歴ローカルClose導線 (AC-9)**: 履歴展開時、プレビューと履歴の境界バーに `⌄ 履歴を閉じる` ボタンを配置し、押下により履歴ペインが閉じてメインプレビューの表示領域が履歴展開前の通常表示高へ復帰する（プレビュー右上の `履歴` ボタンとも状態同期）。
- 複数選択一括保存: `Ctrl/Shift/長押し` で複数選択し、一括でスナップショットとしてアルバム保存可能。選択解除も可能（AC-13）。
- 履歴画像URLは同一originの `/view` 表現へ正規化し、`filename` / `subfolder` / `type` / `t` を保持する。一覧には既存thumbnailを使い、main/拡大表示には同一originのview URLを使う。旧hostと新hostの同一画像はfilename・subfolder・type identityで重複表示しない。`t` はURL/cache bust用で画像identityには含めない。
- 試行履歴の表示可否はPrompt Surgeonバックエンドが自立保持するWebPキャッシュ（最新200件フルサイズ・サムネイル）およびSQLiteメタデータを正本（SSoT）とする。Gallery rowのthumbnail描画時を含め、上流ComfyUIへの原画存在確認プローブ（HEAD/GET availability probe）は一切行わない（ゼロプローブ）。上流ComfyUI側の一時ファイル削除や404発生にかかわらず、BEキャッシュが存在する試行画像はギャラリー履歴から除外されることなく安定して表示・再利用される。明示再試行は同じthumbnail URLで行い、再試行操作は画像行の選択に伝播しない。保存Snapshot branchには適用しない。
- persisted queryの復元完了後、有効な非空の表示済みhistoryをbaselineとして、document reload epochごとに一度だけBE差分同期を行う。baselineが空なら要求しない。reloadで全件GETやhistory(200)の再取得、表示query全置換を行わず、BEが保持する未表示候補だけを既存表示へ追加する。既存項目のURL・相対順・選択・metadataは維持する。照合・追加はfilename/subfolder/type identityで行い、同一画像の重複を作らない。
- **リロード後の選択とリール表示 (REQ-440)**: リロード後は保存された選択を保持し、選択画像を一覧の本来の位置のまま選択状態でリール中央に表示する。一覧外の選択画像を先頭（`LATEST`）へ差し込んで表示してはならない。一覧の読込（persisted query の復元、Generation snapshot の受信、差分同期の complete / partial / error）が終わるまでは、一覧に無いことを理由に選択を変えない。読込後に filename/subfolder/type identity で一覧に無い場合（200件上限の超過、自セッションのみ表示での他セッション画像など）は、最新画像（index 0）を選択する。リロードや一覧読込に伴う先頭追加では選択を最新へ切り替えない（自動追従は自セッションの生成完了時だけ）。リールのタイルをタップすると、タップした画像を個別プレビューで開く。原画の読込完了後（キャッシュ済みで即時完了した場合を含む）はサムネイルのぼかしを残さない。
- ComfyUI原画の確認プローブは廃止され、試行履歴・保存Snapshot branchの双方においてComfyUIファイル不在を理由とした強制除外は行わない。保存済みSnapshotの本体、params、表示は試行履歴と独立して保持する。サムネイル寸法/aspect比、cache品質・原画cache回復、30件local/1000件server metadata上限、IndexedDBの10分maxAgeを含む既存データライフサイクルは従来仕様を維持する。

---

## 3. モバイルレイアウト (`MobileLayout`)

画面幅 767px 以下で自動適用されるシングルカラム縦スクロール構成。

### 3-1. 常駐プレビューの撤去と画像確認アーキテクチャ (REQ-372)

- **常駐プレビューの撤去**:
  画面幅 767px 以下において、画面上部に常駐していた固定プレビューコンテナ（旧105px〜220px）を撤去し、プロンプト編集・タグ編集の有効縦スクロール領域を最大化する。PC表示（768px以上）ではプレビューを従来どおり維持する。
- **分離型画像確認フロー（サムネイル → ボトムシート → 全画面ビューア）**:
  画像の確認は常駐プレビューではなく、以下の3段階の遷移で行う：
  1. **3列正方形グリッド（サムネイル一覧）**: ページの縦スクロールに従う3列正方形グリッドで履歴画像を一覧表示。
  2. **画像ボトムシート (`MobileImageSheet`)**: サムネイルタップにより下端起点ボトムシート（`max-h-[88dvh]`）が展開し、元の縦横比（`max-h-[60dvh] object-contain`）で拡大確認。
  3. **全画面ビューア**: ボトムシート内画像タップで背景黒（`bg-black`）のエッジツーエッジ全画面ビューアへ切り替わり、没入閲覧を提供。

### 3-2. 最上部固定ステータスヘッダーと生成完了導線 (`MobileLayout.tsx`, REQ-372, REQ-435)

- 画面最上部に24px高のステータスヘッダー（`data-testid="mobile-sticky-status-header"`）を常時固定配置する。
- **生成中進捗表示（単一進捗バー＋`n/m` 文字表示、REQ-435）**:
  - 生成中（`displayProgressActive === true`）は、画面上唯一の進捗バー（`[role="progressbar"]`）として、上部ステータスヘッダー下端に **実行中 job の進捗バー 1 本のみ**（`data-testid="mobile-running-job-progress-bar"`、`displayNodePercentage`）を描画する。補助ステータス行（`data-testid="mobile-progress-section"`）にあった重複する全体進捗バー・詳細ノード進捗バーは描画せず、1 行のメタ情報（スピナー、経過秒数、`ETA`、`Queue` 件数クリック導線）のみを表示する。
  - ヘッダー内に全体進捗テキスト **`n/m`**（`data-testid="mobile-overall-progress-text"`、`selectMobileOverallProgress`）、実行中ノード名、`{Math.round(displayNodePercentage)}%`、および `ETA` をリアルタイム表示する。
  - `n/m` の算出規則（§2-9 の進捗定義と整合）: `m` は今回の生成要求の有効 job 総数（`cancelled` / `released` / `unconfirmed` は除外し、キャンセル発生時は `m` を減算して残存 job で再計算）、`finished` は `succeeded` + `failed` の合計（失敗 job も進捗上の完了として数える）、`n` は完了件数＋1（全件完了時は `m/m`）。`m <= 0` のときは `n/m` を表示しない（`generationSnapshot` 不在時は `activeBatch` から同等にフォールバック算出）。
  - VRAM 解放待ち・他セッション生成中・Ready 状態の表示・操作導線は維持する（Ready 時も余分な 0% 進捗バーを出さない）。また、Desktop（`DesktopLayout.tsx`、幅 768px 以上）の進捗表示（全体バー＋ノードバー＋経過時間＋ETA）は変更しない。
- **生成完了通知と導線**: ジョブ完了直後、ヘッダー右側に「生成完了: 最新画像を表示」アクション導線を表示。タップするとアクティブセグメントが `history`（履歴タブ）へ自動切替され、最新の生成画像を選択・スクロール表示する。

### 3-3. 履歴3列正方形グリッド (`GenerationGallerySection.tsx`, REQ-372)

- モバイル時の横スクロールレール（`overflow-x-auto`）を完全廃止。
- ページの縦スクロールに従う3列縦スクロールグリッド（`grid grid-cols-3 gap-2 py-2`）を採用し、全履歴画像へ迷わず到達可能とする。
- サムネイルは `aspect-square rounded-lg border-2 object-cover` による正方形トリミングで描画。
- 履歴0件時は空状態メッセージを表示し、架空画像は描画しない。

### 3-4. 画像ボトムシート (`MobileImageSheet.tsx`, REQ-372, REQ-431)

- サムネイルタップで下端起点ボトムシート（`max-h-[88dvh]`）が展開。
- シート中央で画像を元のアスペクト比（`max-h-[60dvh] object-contain`）で表示。
- シートヘッダーにタイトル、画像ダウンロードボタン（`#download-btn-mobile`）、スナップショット保存ボタン、閉じるボタンを配置。
- フッターに「画像をタップして全画面で確認」ガイダンスを配置。
- **左右スワイプによる画像送り（REQ-431）**:
  - 3枚ウィンドウ（現在画像＋前後各1枚）による指追従 `translateX` スライドカルーセルを採用し、閾値未満の移動では中央へスナップ復帰する。
  - 論理順序は履歴リスト（最新-first、`index 0` が最新）に一致し、左スワイプで1つ古い画像（`index + 1`）、右スワイプで1つ新しい画像（`index - 1`）へ切り替わる。
  - 先頭（最新）および末尾（最古）での外側スワイプ時は減衰抵抗を適用したうえで非ループ停止する（先頭⇔末尾の循環遷移は行わない）。
  - スワイプで表示画像が切り替わると、ヘッダーのタイトル・画像ダウンロード（`#download-btn-mobile`）・スナップショット保存ボタンの対象も表示中の画像へ即時連動する。
- **スワイプダウンによる閉じる操作（REQ-408 統一・REQ-431）**:
  - 縦スワイプ（下方向）でボトムシートを閉じられる。閉じ判定の閾値は下移動 80px 以上、または高速フリック（速度 > 0.5px/ms かつ下移動 > 30px）とする。
  - 最初の移動方向による方向ロック（水平移動優位時は左右画像送り、垂直移動優位時は下スワイプ閉じ候補）を適用し、両操作の誤発火を防ぐ。
  - スクロール可能領域が先頭（`scrollTop === 0`）にある場合を優先して下スワイプ閉じを判定する。
- 閉じる操作（閉じるボタン・Backdropタップ・Escape・下スワイプ）でシートを閉じた際、最後に表示していた画像で背後の履歴選択状態を同期し、履歴グリッドのスクロール位置を維持する（REQ-431）。
- 画像読込失敗時は ImageOff アイコンと案内文を表示し、レイアウト崩れを防止する。

### 3-5. 全画面ビューアとスクリーン制御 (`MobileImageSheet.tsx`, REQ-372, REQ-431)

- ボトムシート内画像タップで、シートのクローム（ヘッダー・ハンドル・フッター）を非表示化し、黒背景（`bg-black`）の全面ビューア（`w-full h-full object-contain`）へ切り替える。
- 全画面ビューア表示中も、ボトムシートと同一の3枚ウィンドウ指追従 `translateX` スライドによる左右スワイプ画像送り（左スワイプで1つ古い画像、右スワイプで1つ新しい画像、先頭・末尾は減衰抵抗後に非ループ停止）を利用でき、全画面解除してボトムシートへ復帰した後も切り替え後の画像表示を維持する（REQ-431）。
- 全画面ビューア表示中は下スワイプによるシート閉じ操作を無効化する（REQ-431）。
- 右上に `safe-area-inset-top` を考慮した 44×44px 以上のフローティング閉じるボタンを配置。
- **Fullscreen API 制御**: `requestFullscreen()` を呼び出してブラウザUIを非表示化。非対応環境（iOS Safari等）や権限拒否時は CSS 100dvh 全面表示へ安全に縮退フォールバックする。
- **Screen Wake Lock API 制御**:
  - 全画面ビューア表示中（`isFullscreen === true`）かつフォアグラウンド（`document.visibilityState === 'visible'`）時に `navigator.wakeLock.request('screen')` を取得し、画面の自動消灯を抑止。
  - 全画面解除時（画像タップ・右上閉じるボタン・Escape・OS戻る操作・fullscreenchange）、シート復帰時、タブ切替時、画面非表示時（`document.visibilityState === 'hidden'`）に直ちに `release()` して解除。
  - バックグラウンドから復帰時（`visibilitychange`）は全画面表示中であれば再取得を試行。
  - API非対応環境や拒否時も例外を捕捉して非阻害で閲覧を継続。
- 画像タップ・右上閉じるボタン・Escapeキー・OS戻る操作で全画面を解除し、ボトムシートへ復帰する。

### 3-6. 複数選択モードの保護 (`GenerationGallerySection.tsx`, REQ-372)

- サムネイル長押しで複数選択モードを起動。
- 複数選択モード中は、サムネイルタップ時に画像ボトムシートを開かず、当該画像の選択・解除トグル処理を実行する。
- 選択件数表示、全選択、選択解除、スナップショット一括保存、モード終了ツールバー操作を維持する。

### 3-7. 常駐プレビュー機能移行対応表 (REQ-372, REQ-431)

常駐プレビューが担っていた全6機能の移行先と操作仕様：

| 機能項目 | 移行先コンポーネント | 具体的操作仕様・UI導線 | 移行判定 |
| :--- | :--- | :--- | :--- |
| 1. 進捗・ETA・キュー数表示 | 最上部固定ステータスヘッダー (`MobileLayout.tsx`) | 24px固定ヘッダー内にリアルタイム描画。生成完了直後に新画像到達導線を表示 | 移行維持 |
| 2. 自動追従 / 固定 | 履歴ツールバー (`GenerationGallerySection.tsx`) | `#preview-autofollow-toggle-mobile` ボタンで新画像自動選択と手動固定をトグル。ボトムシート／全画面での手動左右スワイプ操作自体は `previewAutoFollow` トグル状態を変更しない（REQ-431） | 移行維持 |
| 3. 画像ダウンロード | 画像ボトムシート (`MobileImageSheet.tsx`) | シートヘッダーの `#download-btn-mobile` ボタンから表示中画像を直接保存 | 移行維持 |
| 4. スナップショット保存 | 画像ボトムシート / 複数選択バー | ボトムシート保存ボタンおよび履歴複数選択バーからスナップショット保存モーダルを起動 | 移行維持 |
| 5. 画像エラー表示 | 履歴サムネイル / ボトムシート / 全画面 | 履歴サムネイルに再試行バッジ、シートおよび全画面に ImageOff アイコンと案内文を表示 | 移行維持 |
| 6. 複数選択モード | 3列履歴グリッド (`GenerationGallerySection.tsx`) | サムネイル長押しで起動。選択モード中はタップでシートを開かず個別トグルを実行 | 移行維持 |

### 3-8. 入力およびコントロール規約

モバイルのプロンプト欄切替は旧来の横スクロールプロンプトタブ行および開閉ボタンを廃止し、見出し行のドロップダウン（所属ステージ名＋項目名を区別表示、切替時も各欄の `promptChips` および Undo/Redo 履歴を保持、REQ-434）によって省スペースかつ360px幅でも折り返し・重なりなしに選択できる。また、モバイルの欄全体和訳は非モーダル・高さドラッグリサイズ可能な下部和訳ボトムシート（`MobileTranslationSheet.tsx`）として提供し、シートを開いたまま背面のプロンプトチップ編集・スクロールを継続できる（REQ-434）。
チェックボックス、ラジオ、レンジスライダー、各種ボタン等の非テキスト入力操作時にもGenerate Batchアクションバーを維持して操作可能とし、下部スクロールコンテナにはpb-[calc(54px+env(safe-area-inset-bottom)+72px)]のパディングを確保してアクションドックとの重なりを防止する。
プリセットマネージャーはmax-h-[75dvh]のボトムシートとして動作し、Safari下部アドレスバーによる被りを抑止するとともに、全選択/解除・保存・Scene Generator等のアクションバーを最下部にピン留め固定する。
パラメータパネル（ParamPanel.tsx）はラベル幅とセレクト/ステッパーを1行に収めるスマートレイアウトを採用し、アセット追加モーダル（AddAssetModal.tsx）はパディングを14px（p-3.5）に引き締めてモバイル表示を最適化する。
リソースホバーモニター（ResourceHoverMonitor.tsx）は、640px以上で資源チップへのホバー時に幅250pxのリソース詳細カード（hover型、`HeaderDropdown` の `hoverBridge` 付き）を、640px未満でVRAMピル（幅96px）のタップ時に幅240pxのリソース詳細オーバーレイ（click型）を表示する。いずれのパネルも `HeaderDropdown`（§4-4-1）でbodyへportalし、fixedでヘッダー下端＋6pxに配置する。重なり順は `--z-header-menu`（60）により、ボトムナビ（50）より前面・共通Modal（100）より背面とし、ヘッダータイトルの隠蔽やモーダルとの衝突を防止する。ActionBarは高さ54pxの共通bottom navigationとsafe-area上部に常時配置する。操作対象は44px以上とする。デスクトップのホバーカードは内容を `role=group`（`aria-label="リソース詳細"`）で包み、ツールチップ用の role は付与しない。両パネルの末尾には「ComfyUI メモリ解放」ボタン群（`data-testid="resource-free-memory"`）を置く（REQ-412）。このメモリ解放操作の有効条件・理由文言・送信経路は [SPEC_SETTINGS.md のsystemタブ（§3）](SPEC_SETTINGS.md#3-レイアウトと状態5タブ) のComfyUI行（「ComfyUIのメモリ解放」）と共通である。

- **モバイル Hit-Slop 密度整理と Desktop コンパクト寸法 (REQ-435)**:
  - `index.css`（`@media (max-width: 767px)`）のグローバル 44px 規則は他画面のタップ領域保護のため維持しつつ、Mobile Generate の密度整理対象（セクションタブ 3 ボタン、プリセットタブ外枠／選択／チェック／統合メニューボタン、プロファイル行 `#undo-btn-mobile` / `#redo-btn-mobile` / `#manage-presets-btn-mobile` / `#add-set-btn-mobile`、プロンプト見出しドロップダウンおよびプロンプトツールバーの `PromptSectionClipboardMenu`・和訳トグル・`#add-asset-btn-mobile-*`）には `data-tap-target-exempt` を付与し、視覚外形の高さを 28px（`h-7`）または 32px（`h-8`）へスリム化する。
  - 各要素は `relative touch-manipulation before:absolute before:content-['']` による透明 Hit-Slop 疑似要素（`border` 付き要素は padding-box 基準で上下左右 2px を補正）で **有効タップ領域 44×44px 以上** を維持する。幅広ボタン／タブは横拡張 `0`（`before:inset-x-0`）、アイコン専用ボタン同士は親コンテナの `gap >= 2 × 横拡張量` として隣接タップ領域の非重複を保証し、横スクロール列の `py-2` / `py-1.5` 確保と角丸ラッパーからの `overflow-hidden` 除去で Hit-Slop の切り詰めを防ぐ。対象ボタンはすべて `:focus-visible` による可視フォーカスリングを維持する。
  - Desktop（幅 768px 以上、`md:`）に残っていたモバイル向けの 44px 最小寸法・余白は除去し、44px 未満のコンパクト寸法とする（`PresetTabItem` 外枠 28px・内部 24px / `md:before:hidden`、`#desktop-preset-tabs-bar` 約 40px、右側アクションボタン `#queue-open-btn` / `#generate-btn` / `#save-snapshot-btn` 36px）。なお、共通 `TagChipEditor` / `TagChip` のチップ寸法・余白は REQ-435 の変更対象外とする。

### 3-9. 提供機能

| 機能 | 提供 |
|---|---|
| 生成実行 & 進捗表示（WebSocket）| ✅ |
| バッチ生成サムネイル履歴 | ✅ |
| プロンプト編集（見出しドロップダウン切替 + TagChipEditor / 和訳ボトムシート）| ✅ |
| パラメータ確認・編集（CFG・Steps・Batch）| ✅ |
| シード切り替え（Random / Fixed）| ✅ |
| プリセット適用・切替 | ✅ |
| スナップショット保存 | ✅ |
| 接続中 ComfyUI 設定（URL）| ✅ |
| マッピング再スキャン (Rescan) | ✅ |

---

## 4. 状態管理（Zustand スライス構成 & 切断回復）

`store/useGenerationStore.ts` は機能別にスライス分割して管理。

```
frontend/src/store/
  slices/
    connectionSlice.ts   — WebSocket 接続状態、ノード情報、プレビュー画像
    jobQueueSlice.ts     — キュー管理、履歴、プロンプト投入、キャンセル
    multiSetSlice.ts     — パラメータ値、プリセット、適用アセット、シード
    bypassSlice.ts       — バイパスプロファイル、キャッシュ
    paramSyncSlice.ts    — パラメータ同期グループ、キャッシュ
  services/
    systemWsService.ts       — /api/ws共有接続とmessage購読の集約
  useGenerationStore.ts  — ルートストア結合（39行）
```

- **WebSocket 切断回復・キープアライブ (REQ-266)**:
  - **キープアライブ (Ping 送信)**: 接続確立中、25秒周期で定期的なキープアライブ Ping（`{"type":"ping"}`）を送信し、非アクティブ放置時における Chromium / OS のアイドルタイムアウト切断を能動防止する。
  - **指数バックオフ自動再接続**: `onClose` または `onError` 検知時、指数バックオフ（1s → 2s → 4s → 8s → 最大15s）で自動再接続を自律的・継続的に試行する。接続確立時にリトライ間隔を初期値（1秒系）へリセットする。
  - **タブ復帰時（VisibilityChange / Focus）即時回復**: ブラウザタブが非アクティブからアクティブ（`visibilityState === 'visible'` または `focus`）に復帰した際、WebSocket が未接続状態（`!isConnected`）であれば待機タイマーを待たずに即座に再接続初期化（`initialize({ force: true })`）を能動トリガーする。
  - **状態同期**: 再接続時は `GET /api/generation/state` と共有WebSocketの最新Generation snapshotを使ってjob状態を同期し、履歴画像の再取得はAPI経由のhistory照会で行う。進捗はsnapshot、表示履歴はhistoryデータを正本とし、上流queue/historyの欠落だけで取消済み・完了を推定しない。document reload epochの差分同期は、persisted query復元済みの非空baselineに対して一度だけ行い、空baselineでは要求しない。BE候補窓は既存の最新200件に限り、同期は最大20 page/200検査とする。上限到達などで全候補を検査できない場合はpartial状態を示し、自動タイマー再試行をしない。200件より古い履歴の回復は保証しない。

---

## 5. ワークフロー JSON へのパラメータ注入

生成実行時に `workflowParamInjector.ts`（純粋関数）を用いて以下を一元注入：
1. `paramValues` → input_type に応じた型変換・ノード入力代入
2. LoRA スタックノードの動的展開・余剰キークリア
3. バイパス対象ノードのバイパス処理
4. legacy global Seedの従来処理と、専用`seed` mappingの確定処理を分離する。専用Seedはslotごとに値/modeを解決し、固定時はbase + 0始まりbatch index、ランダム時は各jobのComfyUI互換安全乱数値（`0..1125899906842624`）を生成する（REQ-414）。同期親子は親の実値を共有する。専用Seedは全バッチの範囲（`0..Number.MAX_SAFE_INTEGER`）・metadata・対応graphを検証し、全件が有効な場合だけ投入する（境界外や曖昧な設定は要求全体を事前拒否）。
   - 実入力名は`param_name`、続いて登録済み`fallback_param_names`の順に既存own inputから解決する。seed mappingでは暗黙の`value` fallbackや未登録keyの追加をしない。解決不能または選択keyがgraph referenceの場合は、ComfyUIへのPOST前に要求全体を拒否する。初期表示と履歴記録もこの解決済みkeyを使う。
5. `input_type: 'image'`（REQ-427）は、`paramValues[role]` が参照トークン（完全一致）の場合にだけ、対象ノードの入力へトークンを代入する。入力名は `input_name`、空なら `param_name`、それも空なら `image` とする。値が空またはトークン形式でない場合は対象入力を変更せず、元のワークフロー JSON の値をそのまま投入する。初期値（`getInitialParams`）は、対象入力の値がトークンならその値、それ以外は空文字とする。ComfyUI 側の参照名への置換はバックエンド worker が行う（§2-9）。ワークフロー単位の無効化（REQ-358 の `mapping_slot_states`）またはマスタ側のバリアント無効化（REQ-413）された `image` 型は、入力欄の表示にも注入にも使われない。無効化の解除で、入力欄と注入対象が復帰する。

### 5-2. 生成前バイパス処理およびスキーマ整合性保証 (REQ-230)

1. **バイパス前提条件（ComfyUI スキーマキャッシュ）**:
   - 有効化されたバイパスプロファイル（`bypassProfiles` の `is_enabled: true` かつ `bypassed_node_ids.length > 0`）が存在する場合、ノードの入出力スロットを安全に繋ぎ替えるために ComfyUI のノード定義スキーマ（`/api/comfy/object_info`）が必要となる。
2. **フェイルセーフ防御**:
   - 生成実行時（単一生成 `handleGenerate` / セット生成 `handleGenerateSets`）、アクティブなバイパスノードが存在するにもかかわらず `comfyObjectInfo` が未取得（空オブジェクトまたは未ロード）の場合、不完全なワークフロー投入による画像破損や意図しないノード接続破壊を防止するため、キュー投入を即座に中断する。
   - ユーザーへはエラートースト「`ComfyUIのノードスキーマ情報を取得できていないため、バイパス処理を実行できません。ComfyUIの接続を確認してください。`」を表示し、状態の破損（activeBatch の先行初期化やキュー投入）を防ぐ。
3. **ComfyUI 接続復帰時の自動再検証・取得**:
   - ComfyUI 接続が確立（`isConnected: true`）された契機で `comfy-object-info` クエリを自動再検証（`invalidateQueries`）し、最新スキーマを同期する。

### 5-3. パラメータ変更即時生成・セット整合性保証 (REQ-277, REQ-279)

1. **実行時最新ストア状態の取得 (`useGenerateAction`)**:
   - `handleGenerate` および `handleGenerateSets` の呼び出し時、フック生成時のクロージャスナップショットではなく、Zustand ストアから直接最新状態（`useGenerationStore.getState()`）を取得してキュー投入ペイロードを構築する。
   - これにより、パラメータ変更直後（1秒未満・オートセーブ非同期通信中）に即座に生成ボタンが押下された場合でも、画面表示中の最新 `paramValues`、`batchSize`、`seedMode`、`seed` を凍結したBatchRequestとしてメインAPIへ渡す。
2. **厳格なアクティブセット特定と他セット汚染防止 (REQ-279)**:
   - セットごとのパラメータマージにおいて、`String(setItem.id) === String(currentActiveSetId)` による型安全比較を行う。
   - `currentActiveSetId` が `null` または未設定の場合、あるいはアクティブセットではないセットに対しては画面の入力値（`currentParamValues` や画面の `batchSize`/`seed`）を強制上書き・マージせず、各セット自身の保持パラメータ（`setItem.paramValues` 等）を忠実に尊重して投入する。
   - チェック状態のセット数やセット総数に応じた安易なフォールバック（別セットへの画面値誤爆）を完全に遮断し、セット間の独立性を担保する。
3. **インメモリ先行同期 (`multiSetSlice` / `usePresetState`)**:
   - オートセーブ（`flushAutoSave`）実行時、バックエンドへの非同期 PUT 完了を待たず即座にインメモリの activeSet を最新 `currentState` で更新し、ストア内の整合性を維持する。タブ切替時の既存同期flushもデバウンスタイマー取消・最新draftのメモリ反映・保存要求開始までを保証し、PUT ACKを待つものではない。生成直前には同じ即時メモリ反映により最新状態をpayloadへ渡す。プリセットタブ一括クローズだけは全targetの保存ACKを待つ専用barrierを使い、失敗時は全タブ/draftを保持する（REQ-402）。
   - `multiSetSlice.updateActiveSet` においても、`activeSetId` が `null` の場合は安全にガードされ、他セットへの不要な上書きを防ぐ。

### 5-4. 生成前他プロセスVRAM競合防止と待機通知 (REQ-260)

1. **VRAM受付後ゲート（Preflight Guard）**:
   - BatchRequestの受付とユーザー操作はWebSocket接続や現在のVRAM空き量を待たずに行い、workerがComfyUI上流へ送る直前に判定する。判定は判定のたびに新規取得した値で行い（REQ-432。`ResourceMonitorService.sample_guard_status`、2.5秒周期の監視キャッシュ値は使わない）、低VRAMなら未投入jobをworker側で待機させる。ブラウザーが待機を監視・表示することは、ブラウザーからの上流送信やworker状態の代替を意味しない。
   - 判定値（REQ-432）: 判定用空き `vram_guard_free_gb` が安全基準値（`app_settings` の `vram_min_free_gb`、既定 6.0GB。`resource_monitor` の初期値と一致）を下回る場合、受付済みrequestを維持して上流投入を保留する（`vram_safe` = 判定用空き ≥ 安全基準値）。`vram_free_gb` は物理空き（primary アダプタ）のまま変更しない。受付済jobの通常キャンセルと、低VRAM wait中の未投入分キャンセルは区別する。
   - 判定用空き（REQ-432、契約 C1）: ComfyUI `/system_stats` の `devices[0]` について、総量 T（`vram_total`）、デバイス空き F（`vram_free`）、torch 予約量 R（`torch_vram_total`）、予約内の未使用量 Rf（`torch_vram_free`）とする。自セッション残留 `vram_own_residual_gb` = R、判定用空き `vram_guard_free_gb` = clamp((F − Rf) + R, 0, T)。GiB 換算は `bytes / 1024**3` とし、小数第 2 位で丸める。ComfyUI は保持モデルを次の実行時に自ら退避・回収するため、自セッション残留だけを理由に保留しない。同じ ComfyUI を他クライアントが使う場合、その保持分も同じ扱いとなる。
   - 再評価（REQ-432）: 初回判定は即時に行う。保留中の再評価は 1 ジョブあたり 1.0 秒間隔とし、各再評価のたびに新規取得する（0.2 秒ごとの `/system_stats` 呼び出しを避けるため）。
   - フォールバック（REQ-432）: ComfyUI の値が取得できない（timeout 1.0 秒、接続失敗、HTTP エラー、非 JSON、`devices` 欠落、不正値）場合は、primary アダプタのホスト空き VRAM で判定する。このとき占有元は区別できないため保留理由は `unattributed` とする。双方とも取得不能なら判定不能のため保留しない（従来どおり）。
   - 自動 /free（REQ-432）: 生成完了後に Backend が ComfyUI `/free` を自動実行することはしない（モデル再ロード待ちを毎回招き、Windows 側計測の反映遅延も解消しないため）。手動の「メモリ解放」（SPEC_SETTINGS §3、REQ-380/REQ-412）は従来どおり。
2. **専用ステータス表示 & UIフィードバック (AC-2)**:
   - 待機状態中は生成進行UI上に専用ステータスおよび「空き容量 / 必要容量 / 待機経過秒数」をリアルタイム表示する。WebSocketからの2.5秒周期プッシュにより、空き容量表示は自動追従する。
   - 保留理由（REQ-432、AC-2）: `external`（自セッション残留を除いても不足 = 他プロセス等の占有）と `unattributed`（ComfyUI の値が取得できず、ホスト値で判定したため占有元を判別できない）を区別する。自セッション残留は保留理由にならない。
   - 表示（REQ-432）: `external` は従来の「VRAM解放待ち（他プロセスの終了待機中）」（モバイルのバナーは「VRAM解放待ち（待機中）」）。`unattributed` はデスクトップで「VRAM解放待ち（占有元を判別できません）」、モバイルのバナーで「VRAM解放待ち（占有元未確認）」。理由欠落（旧 Backend）は `external` と同じ文言とする。待機表示の「空き」は判定用空き（`vram_guard_free_gb`、欠落時は `vram_free_gb`）を表示する。
3. **長時間待機通知 (AC-3)**:
   - 待機状態が10秒以上継続した場合、画面上へ警告トーストを発行し、待機中である旨をユーザーへ明示する。`external` のときは他プロセス（ローカルLLM等）の完了待機中である旨とする。`unattributed` のときは「占有元を判別できません」とする（REQ-432）。Backend は同じ条件で `reason`、`guard_free_gb`、`min_free_gb`、`source` を含む警告ログを出す。
4. **即時待機キャンセル (AC-4)**:
   - 待機中、ユーザーはステータスバーやアクションバーの「待機キャンセル」から当該accepted requestの未投入jobだけを取り消せる。FEは既存のguard付きjob cancelを使い、取消時点でqueuedかつprompt ID未確定のjobだけをbackendが原子的に対象とする。ComfyUI上流へ既投入のjob、running job、Studioや別requestは中断しない。ブラウザー接続断はworkerを停止しない。
5. **WebSocketプッシュ駆動の自動再開 (AC-5)**:
   - workerは新しいVRAM状態を評価して安全になった待機jobを上流へ送る。FEは `SYSTEM_STATS`（`vram_safe: true`）または `VRAM_RECOVERED` とGeneration snapshotで待機表示を更新し、上流投入を重ねて行わない。通常の2.5秒SYSTEM_STATS周期を変更しない。
   - `SYSTEM_STATS` 追加フィールド（REQ-432、任意）: `vram_guard_free_gb`（判定用空き、GiB）、`vram_own_residual_gb`（自セッション残留、GiB）、`vram_hold_reason`（`external` / `unattributed` / null）、`vram_measure_source`（`comfyui` / `host` / null）。既存フィールドの型と2.5秒周期は維持する。`vram_safe` は判定用空きに基づく値へ意味を改訂する。`vram_free_gb` は物理空きのまま。`VRAM_RECOVERED` の形式と発火条件（`vram_safe` が false から true）は維持する。REST `/api/settings/vram` の返却キーは変更しない。

### 5-5. キュー投入失敗理由通知 (REQ-307)

1. `handleGenerate` と `handleGenerateSets` は、キュー投入に失敗した対象・バッチ位置・失敗理由・投入結果（失敗または結果未確認）を対応づけて記録し、処理終了後に一つのエラートーストへ行単位で集約して表示する。確定した失敗は「キュー投入に失敗しました」、通信タイムアウト等で結果未確認の場合は「キュー投入を確認できませんでした」と表示する。理由を取得できない場合は「理由を特定できませんでした」と表示し、トーストは `persistent: true` として全文を読めるようにする。
2. 単一生成は `batchSize` が 1 の場合に番号を省略し、複数回投入では `i/N` を付ける。複数セット生成は、各行を `[セット名] (i/N)` と理由で対応づける。
3. 失敗したジョブは `failed` 状態にし、後続の投入を継続する。キャンセルによる中断では失敗通知を表示しない。キュー取得更新が失敗しても、集約済みの投入失敗通知を表示する。

---


## 6. スナップショット保存および生成時パラメータ永続化 (REQ-227)

- **個別保存**: `AddSnapshotToAlbumModal` からアルバム選択・新規作成して `POST /api/snapshots`。
- **一括保存**: サムネイル複数選択時に `Promise.all` で並列保存。
- **派生スナップショット**: 親スナップショット ID（`source_snapshot_id`）を保持。親スナップショット削除時も DB の `SET NULL` により派生画像は独立して保持される。
- **生成時メタデータ永続化とスナップショット復元**:
  - 生成要求ごとに固定したworkflow ID、graph、param values、適用アセットをbatch itemとしてメインAPIへ渡す。バックエンドは受付時の同一DB transactionで `GenerationJob` と凍結metadataを保存し、commit後に `202 Accepted` を返す。最初にComfyUI prompt IDが確認された時点で、workflow ID・param values・applied assetsをprompt metadata recordへ同一transactionで対応付ける。妥当な `__prompt_surgeon_metadata_v1` があればそのrecord内に `queued_at` とprompt IDを追記し、それ以外のparam valuesは変更しない。生成完了時刻を受付時刻や既存 `created_at` の別意味として保存しない。
  - 生成記録のローカルreader `readLocalRecordedMetadata` は同期的にlocalStorageから一致する `prompt-surgeon-meta-*` 記録を読む。local記録がない場合の非同期resolverはserver metadataを照会する。prompt metadataはTanStack Queryの永続cacheには含めない。
  - スナップショット保存時は画像 URL の `t` からローカル/server記録を照会して保存する。記録欠落時に現在の入力値から生成条件を補完しない。保存済み `params` は空値を含めて正本とし、保存後に元のメタデータ記録が整理されても保存内容は独立して残る。
  - ローカルの `prompt-surgeon-meta-*` は生成時メタデータの一時キャッシュとして最大30件を保持する。新規記録の書き込み前に整理し、incoming record用の枠を先に確保して既存記録をtimestamp降順で残す（同時刻はkey順）。初回利用時も既存キャッシュをこの上限へ移行する。壊れたJSON、objectでない値、timestampが欠落・不正な記録は有効記録より先に削除する。保存済み画像のSnapshot `params` はキャッシュと独立した保存内容であり、キャッシュ整理の対象にしない。整理によりサーバー未保存の記録が失われる場合がある。サーバーのprompt metadataは最大1000件を維持し、非同期server保存を続ける。未保存画像の無期限保持は行わない。
  - スナップショットの `params` には、保存時点の生成記録に含まれるLoRA付属trigger setを `__metadata_associations_v1` にも保持する。このキーは生成時の不変記録とは別の現在関連情報である。

---

## 6-2. 履歴プレビューモーダル (`HistoryModalPreview.tsx`)

- メインプレビュー（`GenerateParallelPreview`）のリール内画像タイルをクリックした際、本詳細プレビューモーダルが起動し、3階層閲覧モデルの「詳細表示」として機能する（AC-12）。
- 単一画像の拡大確認、およびスナップショット未保存の画像であっても URL の `t` パラメータからメタデータを照会し、`<Info />` ボタンより生成時パラメータ（アスペクト比、サンプラー、スケジューラー、ステップ数、CFG、シード値、プロンプト）の確認パネルを表示可能。
- `Escape` キー押下または閉じるボタン操作により、モーダルが閉じてメインプレビューへ安全に復帰可能（AC-12）。
- **追従/固定トグルボタン (REQ-264)**:
  - ヘッダー右側（Close ボタン左隣）にトグルボタンを配置。
  - 自動追従時は `Play` アイコン（アクセントグリーン）、固定時は `Pause` アイコン（ニュートラルグレー）で現在の状態を直感的に視認可能。
  - フォーカス閲覧中に新着画像が生成された場合、自動追従時（Play）は最新画像に切り替わり、固定時（Pause）は現在の表示位置（画像 URL）をブレずに維持。

---

### 6-3. 生成画像メタ情報（REQ-316）
- 生成画像の情報パネルは、Prompts と Parameters & Assets を切り替えて表示する。プロンプト欄は生成時の名前・role・順序と全文を示し、欄ごとの開閉・全開閉・コピーを提供する。記録された空欄と未記録を区別し、記録の完全性が不明な場合は警告する。文字数はUnicode書記素単位で算出し、clipboard失敗を通知する。
- Parameters & Assets には生成記録のmapping値および保存済みparamsの追加キーを名前付きで表示する。false、0、空文字、null、配列、objectを保持し、内部予約キーは通常項目として表示しない。実寸と比率は画像読込時のpixel寸法から導出し、画像形式は取得可能なMIME情報を表示する。
- 生成記録は投入graphに含まれる実使用seed、欄構成、workflow ID/名前、適用アセットとLoRA値を保持する。生成時入力のbypass状態・graph値・記録不足を区別する。過去に記録されていない内容を現在のworkflow/master/inputから推定復元しない。
- Workflow、Prompt ID、キュー受付時刻、メタ情報保存時刻、生成完了時刻、画像保存時刻は意味を分けて表示する。version1 recordのoptional `completed_at`は成功jobの実`finished_at`を同じtransactionで記録する。旧履歴は対応する成功jobが残る場合だけ取得時のcopyへ補い、時刻の根拠がないものは未記録とする。保存日時から完了日時を推測しない。現在のアルバム所属は生成時の事実と混同しない。
- LoRA、汎用適用TagSet、LoRA付属trigger setは別種の情報として表示する。保存済み画像では現在の汎用TagSet/trigger set関連をdraft編集し、追加・削除・保存・キャンセルできる。生成プレビューは読取専用。編集はtyped snapshot PATCHで関連だけを更新し、生成記録、LoRAのrole/strength、画像・アルバム等を変更しない。PATCH失敗時はdraftを保持して失敗を表示する。
- `prompt-surgeon-meta-*` のローカル生成時メタデータcacheはlocalStorageで最大30件とし、新規保存前にtimestamp順で整理する。破損・不正timestampの記録を先に削除し、incoming recordの枠を確保する。同期readerによる初回表示と、local記録がない場合のserver fallback、および不足する生成完了日時だけのserver補完を使う。Snapshot `params` はこのcache上限に含めず、保存済み生成記録を保持する。サーバーprompt metadataの上限1000件と非同期保存を維持する。旧画像の未記録値の再構成、未保存画像の無期限保持は行わない。API query cacheのIndexedDB保存契約は[SPEC_COMMON 6](./SPEC_COMMON.md)を参照する。
- 実装は局所typecheck/対象テストで確認済み。統合3-Gate、全体回帰、ブラウザーシナリオ、quota拒否時の実ブラウザー動作および実際のComfyUI生成を含む検証は、最終確認の記録ができるまで完了扱いにしない。設計・AC・実装タスクは[REQ-316](../design/REQ-316.md)と[REQ-332](../design/REQ-332.md)を参照。

## 6-4. 参照画像（ref画像）ストア・API・自動クリーンアップ（REQ-427）

### 6-4.1 目的と保存場所
- 参照画像（AnimaRefAdapter、Openpose 等の `LoadImage` 系入力）は、履歴・スナップショット・ComfyUI のファイルを直接参照せず、アプリ内ストアへ**原本バイト列のまま**取り込んでから使う。直接参照しない理由は次のとおり。
  1. ComfyUI の output と履歴キャッシュは最新 200 件で整理されるため、直接参照すると後で画像が消える。
  2. Snapshot 画像は WebP（quality 90）へ再エンコード済みで、制御画像が劣化し得る。
  3. ComfyUI の再起動・URL 変更・input フォルダの削除に影響されない。生成のたびに worker がストアから供給し直す。
  4. ファイル名を内容ハッシュ（sha256）とするため、同一画像は1ファイルで済み、再供給も冪等になる。
- 保存場所は `settings.snapshot_path` の親ディレクトリ直下の `ref_images/`（本番既定 `db/ref_images/`）とする。原本は `<sha256>.<png|jpg|webp>`、サムネイルは `thumbs/<sha256>.webp`（長辺 256px、WebP quality 80）である。ストアのルートは操作ごとに解決する。
- 参照トークンは `refimg:<sha256>.<png|jpg|webp>` であり、`^refimg:([0-9a-f]{64})\.(png|jpg|webp)$` に完全一致するものだけを有効とする。`ref_id` は `<sha256>.<ext>` である。拡張子は Pillow が検出した形式（PNG / JPEG / WEBP）から決定し、ファイル名や Content-Type は使わない。

### 6-4.2 API `/api/ref-images`
| メソッド/パス | 入力 | 成功 | 失敗 |
|---|---|---|---|
| `POST /api/ref-images/upload` | multipart `file` | 201 `RefImageRead` | 415 `unsupported_media_type`（非画像・破損・PNG/JPEG/WebP 以外）、413 `too_large`（20 MiB 超または 5,000 万画素超）、422 `empty_file` |
| `POST /api/ref-images/import` | JSON `RefImageImportRequest` | 201 `RefImageRead` | 422（パス区切り・`..`・不正な type・必須項目の欠落）、404 `source_not_found`、502 `upstream_unavailable`、415/413 は upload と同じ |
| `GET /api/ref-images/{ref_id}` | `ref_id`（`<sha256>.<ext>`） | 200 原本（`image/png` 等） | 404 `not_found`（形式不一致を含む） |
| `GET /api/ref-images/{ref_id}/thumbnail` | 同上 | 200 WebP（長辺 256px） | 404 `not_found` |

- 原本とサムネイルの応答は `Cache-Control: public, max-age=86400` とし、`immutable` は付けない（GC の猶予計算と整合させるため）。
- エラー本文は `detail: {"code": <code>, "message": <日本語メッセージ>}` とする。
- `RefImageRead` は `token`、`ref_id`、`media_type`、`width`、`height`、`byte_size`、`view_url`、`thumbnail_url` を持つ。`RefImageImportRequest` は未知のフィールドを拒否し、`source`（`history` / `snapshot`）、`filename`、`subfolder`、`type`（`output` / `temp`、既定 `output`）、`snapshot_id` を持つ。
- `upload` は multipart `file` を上限 +1 バイトまでだけ読む。画像の検証（形式、`verify`、5,000 万画素の上限、DecompressionBomb）は保存前に行う。
- `import` の `source: history` は、ComfyUI の `/view`（`filename`、`subfolder`、`type`）で原本を取得する。ComfyUI が 404 を返した場合、または上流が 404 以外の失敗・接続失敗となった場合は、既存のフルサイズ WebP キャッシュを使う。どちらも得られなければ 404 `source_not_found`、上流失敗かつキャッシュ無しは 502 `upstream_unavailable` とする。
- `import` の `source: snapshot` は、`snapshot_id` の `Snapshot.image_path` の basename を `settings.snapshot_path` 配下で解決し、同ディレクトリ配下であることを検証する。Snapshot やローカル画像が無ければ 404 `source_not_found`。

### 6-4.3 猶予期間と touch
- 猶予は原本ファイルの mtime から 72 時間とする。mtime が 72 時間以内の画像は、参照の有無にかかわらず削除しない。
- mtime は次の契機で現在時刻に更新する（`STORE_LOCK` の下で行う）。
  - upload / import（新規保存時、および同一内容が既に存在する場合）
  - 生成受付（`claim`。存在確認と更新を原子的に行う）
  - 原本・サムネイルの GET（同一画像は 1 時間に 1 回まで）
- 72 時間の根拠: 原本・サムネイルの `Cache-Control` は 24 時間のため、再表示された画像は「キャッシュ失効 24 時間＋touch 抑制 1 時間」以内に再取得されて猶予が延長される。72 時間はこれに対して十分な余裕を持たせた値である。

### 6-4.4 自動クリーンアップ（GC）の契機と参照収集
- **契機**: アプリの lifespan 起動後 60 秒で初回実行し、以降 6 時間周期で実行する。プロセス内で同時に走る GC は 1 つだけとする。処理は別スレッドで行い、API・起動・生成を妨げない。アプリ終了時にタスクを cancel する。
- **参照収集（DB 全テーブル・全列の汎用走査）**: `sqlite_master` から `sqlite_%` を除くテーブル一覧を取得し、全テーブルの全列の値を 1 つの読み取りトランザクションで走査する。文字列（bytes は UTF-8 で復号）に含まれる `refimg:([0-9a-f]{64})\.(png|jpg|webp)`（部分一致。JSON 内の入れ子文字列も対象）を参照として収集する。プリセット値、Multi-Set、Snapshot と生成記録の `params`、生成履歴のメタデータ、生成ジョブ（キュー中・実行中・終端）、ワークフロー定義と履歴、アプリ設定などは個別に列挙しないため、保存場所が増えても走査の更新は不要であり、将来追加されたテーブルも自動的に対象になる。
- **二段階削除**: 1 回目の収集で「未参照かつ mtime が 72 時間超」の候補を作る。候補が 1 件以上ある場合だけ 2 回目の収集を行い、両方の収集で未参照の候補だけを削除対象とする。各削除は `STORE_LOCK` の下で mtime を再確認し、なお猶予超過の場合にだけ原本とサムネイルを削除する。1 回の実行での削除上限は 500 件とし、残りは次回に回す。
- GC は DB に書き込まない（読み取り専用）。

### 6-4.5 fail-safe と対象ファイルの限定
- 次のいずれかが起きた回は、1 件も削除せず中止する（warning を 1 回記録し、次の周期まで待つ）。
  - ストアルートの不存在、またはストア内の列挙の失敗
  - テーブル一覧の取得失敗、いずれかのテーブルや行の読み取り例外（1 回目の収集）
  - 2 回目の収集の失敗
- 削除対象は次のものに限る。
  - ストアルート直下の `^[0-9a-f]{64}\.(png|jpg|webp)$` に一致する通常ファイル（シンボリックリンクは除外）
  - `thumbs/` 直下の `^[0-9a-f]{64}\.webp$` のうち、対応する原本が無く mtime が猶予を超えたもの
  - ルート直下の `.tmp_*`（mtime が 1 時間を超えたもの。書き込み途中の残骸）
- `db/snapshots`、`full_cache`、ComfyUI の input（`prompt_surgeon_ref/` を含む）、DB およびその WAL / SHM ファイルには触れない。

### 6-4.6 削除後の挙動
- 猶予内の参照は touch により保護される。受付時の `claim` は原本の猶予も延長するため、受付後・送信前に削除されることはない。
- DB 外にあり猶予を超えて残った参照（ブラウザーの未保存ドラフト、閉じたタブ等）は、次のとおり明示的に扱う。
  - 表示: サムネイル取得が 404 になると「プレビューを表示できません」を表示し、値（トークン）は保持する。
  - 生成: 受付時に欠落を検出し、422 `ref_image_not_found` で要求全体を拒否する。画像を「未指定」として無断で生成することはしない。利用者が画像を選び直せば復旧する。
  - 受付後に欠落が見つかった場合は、worker が `failed` にし `/prompt` を送らない（§2-9）。
- DB 外の参照はサーバーから観測できないため、猶予期間と touch で大半を吸収する。残余リスクは、一括編集で画像を選んだまま 72 時間を超えて適用しなかった場合を含め、この挙動で扱う。

---

## 7. コンポーネント & フック構成

```
pages/GeneratePage/
  components/
    DesktopLayout.tsx           — PC/タブレット用 2カラムレイアウト（配置特化）
    MobileLayout.tsx            — モバイル用シングルカラムレイアウト（配置特化）
    PresetTabItem.tsx            — 個別タブの選択・統合メニューボタン（REQ-402, REQ-435）
    PresetTabCloseMenu.tsx       — 右クリック・長押し・統合メニューボタンから開くタブ操作メニュー（単件・一括クローズ、REQ-402, REQ-435）
    GenerateParallelPreview.tsx — 連続横スクロールリールプレビュー・端点ジャンプ・共有コントロール（REQ-383）
    AuditPanel.tsx              — LLM 診断パネル
    ParamPanel.tsx              — パラメータ入力フォーム群
    AddAssetModal.tsx           — LoRA/TagSet 追加モーダル
    AppliedAssetChips.tsx       — 適用アセットチップ一覧
    PromptTranslationPanel.tsx  — Desktop プロンプト欄全体フローティング和訳パネル（REQ-434）
    MobileTranslationSheet.tsx  — Mobile 非モーダル・リサイズ可能和訳ボトムシート（REQ-434）
    SettingsPopover.tsx         — ComfyUI 接続設定
  sections/
    GenerateModalsOverlay.tsx    — 共通モーダル群・トースト通知の集約オーバーレイ（REQ-282）
    SetTabsBar.tsx               — プリセットタブ一覧・追加・Undo/Redo制御バー（REQ-282）
    GenerationGallerySection.tsx — 生成画像・履歴・スナップショットギャラリー & 追従制御（REQ-282, REQ-383）
  hooks/
    useGeneratePageState.ts     — Generate ページの全体状態統合
    useGenerateAction.ts        — 生成キュー投入・バッチ処理
    usePresetState.ts           — プリセット CRUD・一括操作
    useWorkflowManagement.ts    — ワークフロー選択・複製・管理
    useWorkflowParams.ts        — パラメータ初期化・キャッシュ
    useFieldTranslation.ts      — プロンプト欄全体の確定時自動和訳（英語→日本語）連携（REQ-434）
    useSceneGenerator.ts        — シーン生成 API 連携
    useSnapshotActions.ts       — スナップショット保存
    useImageNavigation.ts       — キーボード・画像切替
    useGalleryInteraction.ts    — ギャラリー選択・双方向同期・スクロール連携（REQ-383）
```

### 7-1. モーダルの読込条件

Generate 配下のモーダル・パネルは `components/common/LazyBoundary.tsx` の `LazyModalHost` で読み込む。chunk は各ホストが初めて必要になった時点で取得する。

- **常時 mount 型（`mode="latch"`）**: 初回に開くまで取得せず、初回オープン後は閉じても mount を維持する（内部 state の寿命は従来どおり）。対象は `AddSnapshotToAlbumModal`・`HistoryModalPreview`・`JobManagementModal`・`ProfileBulkEditModal`・`PresetConflictModal`。
- **条件 render 型（`mode="while-open"`）**: 開いている間だけ取得・mount し、閉じると unmount する。対象は `RescanModal`・`UploadWorkflowModal`・`WorkflowManageModal`・`PresetManagerPanel`（親の表示条件の内側）・`SceneGeneratorModal`・`BypassSettingsModal`・`ParamSyncModal`・`SaveAsTagSetModal`。
- **読込中**: 開いている間だけ、モーダル名を付けた局所の読込表示（`role="status"`）を出す。閉じている間は何も出さない。
- **取得失敗**: chunk 取得失敗だけを局所で処理し、`role="alert"` の局所エラー（「{モーダル名}を読み込めませんでした。ページを再読み込みすると回復する場合があります。」と「閉じる」「ページを再読み込み」）を表示する。ページ全体・入力済みプロンプトは失われない。chunk 取得失敗以外の描画例外は局所で握らず、外側へ再 throw する。
- `DesktopLayout`／`MobileLayout` は遅延化しない。コピー作成ダイアログと通知（トースト）は静的に描画する。

---

*本ドキュメントは現行の GeneratePage 実装に準拠した正本です。*


## REQ-334 最終時間表示契約

管理ジョブのETAは表示中の集約進捗と実行開始時刻、従来生成は全体進捗と生成開始時刻を使用する。開始時刻・有効な進捗・経過時間の根拠がないときは「未取得」。既知の経過時間・ETAは整数秒表示で、VRAM値・Seed・Queue件数とともに等幅字体・等幅数字を用いる。アセット追加のLoRA強度は既存0〜2範囲内で0.05刻み、範囲未定義のスタック倍率へ新たな範囲を課さない。

## REQ-344 GeneratePage回帰テスト契約

GeneratePage回帰テストは既存の13ケースを維持し、workflow未ロード時のDesktop/Mobileボタンdisabled状態から、workflow解決後にボタンがenabledになる状態遷移を対象とする。非同期テストは `get(1)` を待ち、deferred mockを広範囲の非同期`act`の外でresolveし、QueryClientのsuccessを待ってからボタンを再取得してenabledをassertする。この記述はテストの同期方法とカバレッジを記録するもので、製品/APIの動作を変更せず、将来の無条件な成功率も保証しない。詳細は[REQ-344設計](../design/REQ-344.md)、[検証計画](../design/REQ-344-test-plan.md)、[最小差分検証記録](../design/REQ-344-minimal-verification.md)を参照。
