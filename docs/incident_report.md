# Incident Triage Report: カード画面（LoRAs/Tags）でサムネイル設定時にドラッグハンドル操作が無効化されサムネイルも左上に偏る不具合

<incident_metadata>
- Created_At: 2026-11-28 18:22:09
- Investigation_Status: INVESTIGATION_COMPLETED_AWAITING_PBI
- Classification: Type A: Implementation Defect
</incident_metadata>

---

## 1. Executive Summary & Symptoms

<incident_summary>
- Observed_Symptom: LoRAs画面およびTags画面のカード一覧において、(1) サムネイル（または作例画像）が設定されているカードでは左上のドラッグハンドルによるドラッグ＆ドロップ並び替えが効かない（サムネイル未設定カードでは動作する）、(2) デスクトップ幅（768px以上）を中心にサムネイル画像がカード上部の左上に偏って表示される。
- Reproducibility: 100% (Confirmed)
- Impact_Scope: Under Evaluation
</incident_summary>

## 2. Root Cause Isolation & Evidence

<root_cause_analysis>
- Defect_Classification: Type A: Implementation Defect
- Root_Cause_Mechanism: ImageCarousel.tsx および呼び出し元カード（LoRAsPage.tsx / TagsPage.tsx）の2点の実装不具合が原因。(1) ドラッグハンドル無効化: LoRAsPage.tsx:515-529 および TagsPage.tsx:472-486 はドラッグハンドルボタンをカード直下に absolute top-2 left-2 z-20 で配置し、後続兄弟要素として ImageCarousel を描画している。ImageCarousel.tsx:160 のルート要素は position: relative のみで z-index が auto（スタッキングコンテキストを作らない）一方、画像あり分岐（images.length > 0）の ImageCarousel.tsx:223 が子要素ラッパーとして <div className='absolute inset-0 pointer-events-auto z-30'> を全面に描画している。そのため親カードのスタッキングコンテキスト上で z-30 の透明オーバーレイが z-20 のドラッグハンドルを覆い、ポインタ／マウス／タッチイベントを横取りして dnd-kit の listeners が発火しなくなる（画像なし分岐 ImageCarousel.tsx:119-155 にはこの z-30 ラッパーが存在しないためサムネ未設定時は発症しない。また副次的に z-10 のホバースクラブ領域や z-20 の複数選択チェックボックスも z-30 配下に隠れる）。(2) サムネイル左上偏り: ImageCarousel.tsx:171 が画像フレーム（[data-testid='image-carousel-frame']）を absolute left-0 top-0 で左上固定しており、親要素の flex justify-center が効かない（画像なし分岐の ImageCarousel.tsx:140 も justify-start を含む）。REQ-376 の修正（LoRAsPage.tsx:535, TagsPage.tsx:492）で追加された中央寄せクラス（max-md:[&>[data-testid=image-carousel-frame]]:left-1/2 max-md:[&>[data-testid=image-carousel-frame]]:-translate-x-1/2 max-md:[&.justify-start]:justify-center）が max-md:（768px未満のモバイル）限定だったため、デスクトップ幅（768px以上）で画像幅 < カード幅となる縦長比率設定時にサムネイルが左上に偏る。
- Failure_Location: `frontend/src/components/ImageCarousel.tsx:140,171,223, frontend/src/pages/LoRAsPage.tsx:518,535, frontend/src/pages/TagsPage.tsx:475,492`
</root_cause_analysis>

## 3. Remediation Strategy & SSoT Synchronization

<remediation_strategy>
- Proposed_Action: 1. ImageCarousel.tsx:223 のオーバーレイラッパーを pointer-events-none に変更（子要素の編集・削除ボタン・確認ダイアログ側で pointer-events-auto を明示）するか、ドラッグハンドルの z-index / DOM配置を見直して ImageCarousel のルートに独立スタッキングコンテキストまたは適切な重なり順を設定し、サムネ有無にかかわらずドラッグハンドル（およびホバースクラブ領域）のイベント到達を保証する。2. ImageCarousel.tsx:140,171 のフレーム配置をブレイクポイント非依存で水平中央配置（例: absolute left-0 top-0 を廃止して親の flex justify-center に従わせる、または left-1/2 -translate-x-1/2 を常時適用し、画像なし分岐の justify-start も justify-center に統一）へ修正し、LoRAsPage.tsx:535 / TagsPage.tsx:492 の max-md: 限定ハックを整理する。3. サムネ設定済みカードで実DOMの重なり順・イベント到達およびデスクトップ／モバイル双方の中央配置を検証するユニットテスト・E2E回帰テストを追加する。
- SSoT_Update_Required: No (Pure implementation bug fix)
- Recommended_Route: engineer (/dev-impl)
</remediation_strategy>

## 4. Linked Work Items

<linked_artifacts>
- PBI_ID: REQ-439
</linked_artifacts>
