# REQ-440 Implementation Plan: 生成トップのプレビュー（選択画像の位置維持・原画への確実な切替・タップ対象の一致）

## 1. Overview & Feasibility
- **PBI**: [REQ-440](docs/backlog/pbi/active/REQ-440.md)
- **設計書**: [REQ-440 設計書](docs/design/REQ-440.md)
- **テスト計画**: [REQ-440 テスト計画](docs/design/REQ-440-test-plan.md)
- **調査レポート**: [docs/incident_report_generate_reload_preview.md](docs/incident_report_generate_reload_preview.md)（セクション6の期待動作を優先。リロード時に最新へ自動で切り替える案は採らない）
- **実現可能性**: **Feasible**。フロントエンドのみの修正で、API・DB・OpenAPI・WebSocket・バックエンドは変えない。
- **リスク分類・検証プロファイル**: `unknown`（high として扱う）。症状は未再現で、モバイル経路と一覧が古い原因が未解決。**V1 Baseline**、V2 オプトイン不可。
- **レーンB（システム疎通 E2E）**: **不要**（`SPEC_TEST_ARCHITECTURE.md §4.1.3` の5契機のいずれにも該当しない）。

## 2. Root Causes（コード読解で確認）
1. `DesktopLayout.tsx:784-789` が、一覧に文字列一致しない選択画像を先頭（`LATEST`）に差し込む。
2. `useGenerateDisplayState.ts` の identity が `/api/comfy/view` を正規化しないため、`t` の有無だけ違う同一画像（snapshot 由来は `t` あり、残存履歴由来は `t` なし）が別物になり、選択が一致せず一覧で重複する（`SPEC_GENERATE.md:320` に反する）。
3. `GenerateParallelPreview.tsx:358-385` が、リロード後の一覧読込による先頭追加でも自動追従 ON なら選択を最新へ移す。初回に選択タイルを中央に置く処理も無い。
4. `ProgressivePreviewImage` のリセット effect が、先に処理された原画の `onLoad` を打ち消す。タイル key に index を含むため先頭追加で全タイルが再マウントされる。
5. タイルの onClick が選択直後に前回レンダーの選択値を読む `handleOpenModalPreview` を呼ぶ。

## 3. Impacted Specifications & SSoT
- `docs/logs/REQ-440/audit/doc-map.txt`: 自動マッピング 0 件（`No mapped documents found`）。
- `docs/specs/SPEC_GENERATE.md` §2-9（L215 自動追従、L320 identity、L321 リロード時の差分同期、L458 再接続時の同期）:
  - L215 の生成完了時の自動追従は変えない。
  - L320・L321 は既に「identity で重複させない」「リロードで選択を維持する」と定めており、本修正はそれに実装を合わせる。
  - 追記（クロージャ時に反映）: L321 の直後に「リロード後の選択とリール表示 (REQ-440)」の項を加える。文面は設計書 §3.4。
- `docs/specs/SPEC_TEST_ARCHITECTURE.md` §4.1.3（レーンB判定）、§4.1.5（`test.step` 相乗り、6 ステップ以下）、§8.6（E2E 総数 ≤ 40・Gate 3 予算）を守る。E2E 総数は 27 件のまま。

## 4. Task Decomposition & Mermaid DAG
| Task | 内容 | 所有ファイル | 依存 |
| --- | --- | --- | --- |
| `REQ-440-T1` | identity 共通化（`imageIdentityKey` / `findImageIndexByIdentity`）、一覧の重複排除、読込完了判定 `isDisplayListSettled`、選択の正規化と AC-3 の最新選択、自セッション上限 8→200、`handleOpenModalPreview(image?)` | `frontend/src/utils/thumbnailUrl.ts`、同テスト、`useGenerateDisplayState.ts`、同テスト 2 ファイル | なし |
| `REQ-440-T2` | リールの `onOpen(image)`、key を画像に、原画の読込状態の修正、初回アンカー（リロード後に選択タイルを中央へ）、先頭追加で選択を変えない | `GenerateParallelPreview.tsx`、同テスト | なし |
| `REQ-440-T3` | `DesktopLayout` の差し込み廃止・identity 照合・接続、REQ-386 テスト 2 件の期待値更新 | `DesktopLayout.tsx`、`DesktopLayout.test.tsx`、`GenerationProgress.test.tsx`、`previewLayoutIntegration.test.tsx` | T1, T2 |
| `REQ-440-T4` | 実ブラウザでリロード後の位置・中央・ぼかし非残存を確認する `test.step` を既存の親に 1 件追加 | `frontend/e2e/generateMobileGallery.spec.ts` | T3 |

```mermaid
graph TD
  REQ-440-T1["REQ-440-T1: identity 共通化・読込完了判定・選択の解決・タップ対象 (hook)"]
  REQ-440-T2["REQ-440-T2: リールの原画切替・初回アンカー・先頭追加・onOpen(image)"]
  REQ-440-T3["REQ-440-T3: DesktopLayout の差し込み廃止・identity 照合"]
  REQ-440-T4["REQ-440-T4: リロード後の位置維持 E2E (test.step)"]
  REQ-440-T1 --> REQ-440-T3
  REQ-440-T2 --> REQ-440-T3
  REQ-440-T3 --> REQ-440-T4
```
- T1 と T2 は並列に実行できる。最大深度 3。

## 5. Verification Strategy
- **環境の用意（このワークツリーには `frontend/node_modules` と `backend/.venv` が無い）**:
  - Frontend: ワークツリーの `frontend` で `npm ci`（推奨）。E2E 用に Chromium が無ければ `npx playwright install chromium`。
  - Python 系スクリプト: メインチェックアウトの `C:\Users\audih\ws\comfy-create-helper2\backend\.venv\Scripts\python.exe` をワークツリーのルートで使うか、`backend\.venv` をそこへのジャンクションにする（作成前にリンク種別と参照先を確認し、検証後に削除する）。
  - 採った方法を検証記録に書く。
- **カード内の局所確認**: 各カードの §検証コマンド（`vitest -t "REQ-440"` ほか）。受け入れの根拠にはしない。
- **受け入れ（V1 Baseline、最終候補で新たに実行）**:
  - Gate 1: `verify_ui_invariants.py`、`npm run typecheck`、`npx vitest run src/utils src/components/**/__tests__`、`mypy backend`、`pytest backend/tests/unit`
  - Gate 2: `backend\.venv\Scripts\python scripts/run_full_suite.py`
  - Gate 3（レーンA）: `backend\.venv\Scripts\python scripts/run_e2e.py`（3 回計測で §8.6 予算を確認。E2E 総数 27 件）
  - 規約: `verify_test_naming.py --strict`、`workflow_validator.py test-hygiene REQ-440`
  - レーンB: 実行しない（不要判定）。

## 6. Trade-off Disclosure
1. **一覧外の選択（AC-3）は store の選択を最新に書き換える**。保存・個別プレビュー・履歴ペインの強調が見えている選択と一致する。代わりに、自セッション表示を切り替えて戻しても元の選択には戻らない。表示だけ最新にする案は、保存操作が見えない画像を対象にする不整合が残るため採らない。
2. **読込完了の判定**は「persisted query 復元済み」「snapshot 受信済み」「残存履歴が complete / partial / error」の3条件。snapshot が届かない間は選択を保持し、リールでは選択タイルが強調されない（AC-4 を優先）。判定直後の 1 レンダー遅れは store と query キャッシュの読み直しで吸収するが、タブ復帰時の `history-fetched` による全置換は対象外。
3. **自セッション一覧の上限 8→200**: 差し込み廃止後、固定モードでも 9 枚目の生成で選択が一覧から押し出されて最新に移るのを防ぐ。自セッション表示のタイル数が最大 200 に増える（全セッション表示は既に 200）。**要確認（Q-1）**。
4. **初回アンカー**は利用者の最初の操作か選択変更まで選択タイルを中央に保つ。1 回だけ中央に置く案は画像の縦横比の読込でずれ、時間で打ち切る案は検証しにくい。
5. **リール側の `onSelect(images[0])` を削除**: 生成完了時の追従は store が選択を設定するので維持される。他セッションの完了で選択が最新に移る現在の挙動は無くなる（仕様は自セッションの完了時だけ追従）。
6. **REQ-386 テスト 2 件の期待値変更**: 差し込みを前提にした期待値を、実際の完了時の一覧更新順（完了画像が一覧の先頭に入る）に合わせる。意図（完了画像の即時表示）は維持。**要確認（Q-2）**。
7. **E2E の相乗り先**: リール専用の親は 6 ステップで満杯のため、リロードで設定を保つ fixture を持つ `[REQ-435/AC-9] Desktop ...` に相乗りする。総数は増えないが、親の主題と別の検証が同居する。
8. **AC-5 の検証限界**: jsdom はキャッシュ済み画像の読込順を再現できないため、`complete` 済み画像を与える unit と、実ブラウザでの最終状態確認で担保する。レースそのものの再現は保証しない。

## 7. Open Questions & Unresolved
- **Q-1**: 自セッション一覧の上限を 8 から 200 に変えてよいか。
- **Q-2**: `GenerationProgress.test.tsx` の `[REQ-386/AC-2]`・`[REQ-386/AC-3]` の期待値変更を受け入れるか。
- **U-1（未解決）**: モバイルでの症状の経路。`MobileLayout` には該当する経路が無い。幅 768px 以上の端末（タブレット・横向き）では `DesktopLayout` が使われるため、そこで起きている可能性があるが、端末情報が無く確認できない。本修正で `DesktopLayout` 経路は直る。
- **U-2（未解決）**: 一覧自体が古いまま表示される原因（persisted query の復元、snapshot と残存履歴の到着順、persist の 1 秒遅延など）。再現できず特定していない。本 PBI では扱わない。
