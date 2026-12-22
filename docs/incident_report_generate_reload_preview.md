# Incident Triage Report: 生成トップのプレビュー: リロード後に最新にならない・ぼやけたまま・前の画像が開く

<incident_metadata>
- Created_At: 2026-12-22 19:03:12
- Investigation_Status: INVESTIGATION_COMPLETED_AWAITING_PBI
- Classification: Type A: Implementation Defect
</incident_metadata>

---

## 1. Executive Summary & Symptoms

<incident_summary>
- Observed_Symptom: PC/モバイルで、(1) リロード後にプレビューが最新にならないことがあり、数回のリロードで最新になる (2) 最新だがぼやけたままで、個別プレビューでは鮮明 (3) 最新プレビューをタップすると前に見ていた画像が個別プレビューに開き、戻って再タップすると正しい
- Reproducibility: 未再現(コード解析のみ)。(3)はコード上決定的。(2)は読込順の競合。(1)は読込順に依存
- Impact_Scope: 生成トップのプレビュー表示。(3)と(2)は DesktopLayout の並列プレビューで確認。モバイル専用レイアウトで(2)(3)が起きる経路は特定できていない
</incident_summary>

## 2. Root Cause Isolation & Evidence

<root_cause_analysis>
- Defect_Classification: Type A: Implementation Defect
- Root_Cause_Mechanism: [3: Type A 確度高] タイル onClick が onSelect(image) 直後に onOpen() を呼ぶが、onOpen=handleOpenModalPreview は前回レンダーの previewImage/selectedImg を参照するクロージャのため、選択変更前の画像 index を開く。2回目は再レンダー済みのため正しい。 [2: Type A 確度中・未再現] ProgressivePreviewImage は useEffect で isFullLoaded=false に戻す。キャッシュ済み原画の onLoad がこの effect より先に発火すると false に上書きされ、blur サムネイルが残り原画は opacity-0 のまま。個別プレビューは素の img なので鮮明。 [1: Type B 確度中] selectedImg は localStorage から復元され、初回 snapshot は previous=null のため自動追従しない。SPEC_GENERATE.md:321 はリロード時に history を再取得せず既存の選択・順序を維持すると定め、自動追従(:215)は生成完了時のみ定義。最新への移動は GenerateParallelPreview の先頭追加検知がマウント後に働いた場合だけ起きるため読込順で結果が変わる。表示件数が上限200のときは件数が増えず検知されない。モバイルには先頭追加検知がなく、選択画像は追従しない。一覧自体が古くなる場合の要因(IndexedDB キャッシュ復元と snapshot の到着順、persist の1秒遅延)は未確定。 [付記] useGenerateDisplayState の imageIdentity は /view のみ正規化し /api/comfy/view は文字列比較のため、t= の有無が違う同一画像が重複し得る(未再現)。
- Failure_Location: `frontend/src/pages/GeneratePage/hooks/useGenerateDisplayState.ts:689; frontend/src/pages/GeneratePage/components/GenerateParallelPreview.tsx:39-53; frontend/src/store/slices/connectionSlice.ts:88`
</root_cause_analysis>

## 3. Remediation Strategy & SSoT Synchronization

<remediation_strategy>
- Proposed_Action: (3) 開く対象の画像を引数で渡す(または store の最新値を読む)。(2) リセット effect をやめ、画像URLを key にして再マウントするか、読込状態を URL と対で保持し complete 済みも判定する。(1) SPEC に『リロード時、自動追従 ON なら確定した最新画像を選択する / OFF なら選択を維持する』を追加し、読込順に依存しない実装にする。各項目は失敗するテストで再現してから修正する。
- SSoT_Update_Required: Yes (症状1のみ: docs/specs/SPEC_GENERATE.md にリロード時の追従を追記。症状2・3は不要)
- Recommended_Route: dev-coordinator (/dev-design)
</remediation_strategy>

## 4. Linked Work Items

<linked_artifacts>
- PBI_ID: REQ-440
</linked_artifacts>

## 5. 追加調査: 「最新の位置に前回選んだ画像が来る」(利用者の追加報告)

- 機構(コード上確定): `frontend/src/pages/GeneratePage/components/DesktopLayout.tsx:784-786` は、selectedImg が表示一覧に文字列一致で含まれない場合、一覧の先頭(index 0、`LATEST` 表示)に差し込む。REQ-386 (9f8fa8b1) の実装。セクション2の症状1の説明(選択の復元と読込順)より、こちらが直接の原因。分類は Type A。
- 一覧に含まれない条件(どれが利用者の事象かは未確定・未再現):
  1. 一覧の読込前(一時的)
  2. 「自セッションのみ」で、選択画像が他セッションのもの
  3. 選択画像が一覧の上限200件より古い
  4. 同じ画像でも URL が異なる(残存履歴の URL は `t=` を持たない: `backend/app/services/residual_history.py:207`)。この場合は一覧内に同じ画像が重複する
- モバイル専用レイアウトにはこの差し込みがなく、モバイルでの経路は未特定。
- 修正案の差し替え: 一覧にない選択画像を先頭に差し込まない(表示する場合も LATEST 扱いにしない)。一覧との照合は filename/subfolder/type で行う。リロード時は自動追従 ON なら最新を選択する。

## 6. 利用者が指定した期待動作(セクション3・5の症状1の修正案に優先)

- リロード後も選択状態は保持してよい。ただし選択画像を `LATEST`(index 0)に置かず、リール内の本来の位置のまま表示する。
- リロード時に最新画像へ自動で切り替える案は取り下げる。生成完了時の自動追従(SPEC_GENERATE.md:215)は変えない。
- 実装上の必要点: `GenerateParallelPreview.tsx` には初回表示で選択タイルへスクロールする処理が見当たらないため、一覧の読込後に選択タイルを中央に表示する。
- 提案(未承認): 選択画像が一覧に無い場合は差し込まず、最新画像を表示する。一覧の読込完了前は、その判定をしない。
