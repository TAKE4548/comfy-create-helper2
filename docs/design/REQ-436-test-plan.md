# REQ-436 実行可能テスト計画

- **PBI**: [REQ-436](../backlog/pbi/active/REQ-436.md) / 設計書: [REQ-436.md](./REQ-436.md) / 処置対応表: [REQ-436-e2e-disposition.md](./REQ-436-e2e-disposition.md)
- **検証プロファイル**: V1 Default Baseline（`.agents/verification.json`）。V2 は採用しない
- **リスク分類**: **high**（Gate 3 の実行経路 `scripts/run_e2e.py`、共有テスト設定 `frontend/playwright.config.ts`、検証インフラ（レーンB の runner）の変更を含む）
- **対象ファイル（PBI Surface、2026-11-21 承認）**: `frontend/playwright.config.ts`（T1）、`frontend/playwright.system.config.ts`（新規、T8）、`scripts/run_e2e_system.py`（新規、T8）、`scripts/run_e2e.py`（T1）、`frontend/e2e/`（PBI Surface の承認文言は「`frontend/e2e/`（`prod/` は確認のみ（変更しない）の対象。[2026-11-21 ユーザー承認]）」。`prod/` は AC-16 で確認のみ行い変更しない。設計書 O1 は 2026-11-21 ユーザー承認で解消済み）、`frontend/src/**/__tests__/`、`docs/backlog/pbi/active/REQ-396.md`・`docs/backlog/pbi/active/REQ-429.md`（[2026-11-21 ユーザー承認]。doc 側 REQ-436-T13・T14 が AC-17 の追記を担う。設計書 O2 は解消済み）、`.agents/verification.json`（変更不要）、`.agents/context.md`（Gate 3 の記述。doc 側）、`docs/specs/SPEC_TEST_ARCHITECTURE.md`（doc 側）。`README.md` は対象外（AC-10 の検索範囲には含むが編集しない）
- **レーンB の要否（本 PBI）**: **要**。契機 4（E2E 基盤の変更: `scripts/run_e2e.py`・`frontend/playwright.config.ts` の変更とレーンB 自体の新設）に該当するため、最終検証で `run_e2e_system.py` を1回実行し記録する（設計書 §3.1 の判定）
- **レーンB の実行時間**: 上限なし。実測時間だけを記録し、時間で FAIL にしない（doc 側 REQ-436-T11 と同じ）
- **予算値（承認済み（2026-11-21）、設計 §11.3 Q1）**: E2E 総ケース 40 件以下、Gate 3 中央値 60 秒以下・最大 75 秒以下（確定記録 `docs/logs/REQ-436/audit/budget-decision.md`）
- **基準コミット（2026-11-21 ユーザー承認）**: 一覧・収集件数・`prod/` の差分の確認は **`795d7e2`**。Gate 3 の時間の基準（中央値 170.3 秒・最大 183.0 秒）は **`f2f3bf0`** で計測した値を再利用する（`frontend/e2e`・`frontend/playwright*.ts`・`scripts/run_e2e.py` に `f2f3bf0..795d7e2` の差分がないため。再計測しない）。根拠: `docs/logs/REQ-436/measurement/ac1-measurement.md` §4
- **`prod/` の一覧の取得**: `frontend/e2e/prod/initialJsTransfer.spec.ts` は環境変数 `PROD_LABEL` がないと収集時に例外を出す。`playwright.prod.config.ts` の `--list` はすべて `PROD_LABEL=baseline` を付けて実行する
- **命名違反の解消（2026-11-21 ユーザー承認）**: PBI Surface に `backend/tests/integration/legacy/test_comfy_proxy.py`・`backend/tests/integration/models/test_migrations.py` を追加（テスト名のみ。判定に関わる docstring だけを変え、テストの論理は変えない）。命名違反 24 件のうち、T2 は `headerMenuOverlay.spec.ts`、T4 は `generateMobileGallery.spec.ts` の違反を0にする（各4件。移管先でも新しい違反を作らない）。残りの 16 件（backend 2、frontend 5 ファイルの 14）は新カード T9 が改名し、リポジトリ全体の `--strict` が終了コード 0 になることを確認する。T1 の `--strict` は「T1 の変更で 24 件を超えない」で判定する。改名は §8 の対照表に従う（確定 12・未確定 12。未確定はユーザー判断待ち）
- **判定範囲（承認済み（2026-11-21））**: AC-6 は `frontend/e2e/` 直下の spec（`prod/` は対象外、Q3）。AC-10 は運用資産 `frontend/`・`scripts/`・`.agents/`・`docs/specs/`・`README.md`（`docs/` の履歴・PBI・設計は対象外、Q4）。AC-12 は `--require-gate intake-wish` の判定を対象外とし、intake 記録は walkthrough への転記と `audit-evidence` の形式チェックだけを確認する（Q5）

---

## 1. Execution Tier & Case Hierarchy

| Tier | 種別 | 内容 | コマンド |
| --- | --- | --- | --- |
| unit | Vitest（移管先 22 ファイルを明示パスで指定。§7 の注記） | 移管ケースのうち純粋関数・単一コンポーネント（`headerMenuPlacement`、`ResourceHoverMonitor` など） | §7 の「1（本 PBI の移管先 Vitest）」のコマンド |
| integration | Vitest（Gate 2 FE フルスイート） | 移管ケースのうち画面・フック統合（`pages/**/__tests__`、transport 境界のモック） | `cd frontend; npm test`（局所: `npx vitest run <path> -t "<テスト名>"`） |
| e2e | Playwright レーンA（Gate 3） | 物理挙動の `@critical` 27 件（計画。2026-11-21 ユーザー承認の親の統合後。統合前は 31 件） | `backend\.venv\Scripts\python scripts/run_e2e.py` |
| scenario | Playwright レーンB（専用コマンド、Gate 3 外） | 実ブラウザ ↔ 実バックエンド ↔ 一時DB の 4 シナリオ | `backend\.venv\Scripts\python scripts/run_e2e_system.py` |
| static | 命名・タグ・viewport・prod 不変の静的照合 | §5 のコマンド | §5 |

本 PBI の Gate 3 baseline の Red Team は §4 で定義する。

---

## 2. AC-to-Case Mapping

| AC | Tier | ケース（安定 ID・メタデータ） | 判定 |
| --- | --- | --- | --- |
| AC-1 | 計測 | `docs/logs/REQ-436/measurement/ac1-measurement.md`（371 件、中央値 170.3 秒・最大 183.0 秒、1 FAIL を記録） | 設計フェーズで記録済み |
| AC-2 | doc | SPEC の予算 MUST 条件（doc-verify。`docs/design/REQ-436-doc.md`、REQ-436-T11） | 確定値（40 件以下、中央値 60 秒以下・最大 75 秒以下。2026-11-21 承認）が SPEC と本計画で一致 |
| AC-3 | doc | SPEC の E2E 節の4点（doc-verify。`docs/design/REQ-436-doc.md`、REQ-436-T10） | 4点の記載 |
| AC-4 | static | `cd frontend; npx playwright test --list` の `Total: N tests`（§5 S-1） | N ≤ 40（計画 27） |
| AC-5 | e2e | `run_e2e.py` を3回連続 fresh 実行。`test()` の runner ID は「`spec:line › タイトル`」、step は親 ID + step タイトル | 3回とも終了コード 0、失敗・flaky 0、中央値 ≤ 60 秒・最大 ≤ 75 秒。CPU 負荷 60% 超の計測は無効 |
| AC-6 | static | §5 S-3・S-4、§4 RT-10 | `frontend/e2e/` 直下の spec で使用サイズが 1280x800・375x667 だけ、viewport 条件の `test.skip` 0 件。`frontend/e2e/prod/` は本番バンドル用の別設定のため対象外（AC-16 で不変。Q3 承認済み（2026-11-21）） |
| AC-7 | scenario | `frontend/e2e/system/backendConnectivity.spec.ts` の `[REQ-436/AC-7] Lane B: ...` 4 件（LB-1〜LB-4）。§5 S-5 | `run_e2e_system.py` で 4 passed。既定設定の `--list` に `system/` 0 件 |
| AC-8 | static | 処置対応表 371 行と、整理後の `--list`・Vitest の追加ケースの突き合わせ（§4 RT-9） | 空欄 0、`E2E に残す`/`test.step に統合` の行がすべて整理後に存在、`Vitest へ移管` 89 行がすべて存在 |
| AC-9 | integration | 処置対応表の Vitest 移管 89 件（22 ファイル） | 各ファイル `npx vitest run <path>` で全件 PASS、テスト名が処置表と一致（`[REQ-xxx/AC-n]` 保持） |
| AC-10 | static | §5 S-6 | 運用資産（`frontend/`、`scripts/`、`.agents/`、`docs/specs/`、`README.md`）で `@legacy-e2e` 0 件（`docs/` の履歴・PBI・設計は対象外。Q4 承認済み（2026-11-21））、`run_e2e.py`・`verification.json` に退避レーン用の実行経路なし |
| AC-11 | integration | `cd frontend; npm test` を SPEC §8.2 の方法で3回（Duration 内訳つき） | 中央値 ≤ 125 秒・最大 ≤ 140 秒、収集件数の増加 = +89（一覧系の基準 `795d7e2` との差。`f2f3bf0..795d7e2` に `frontend/` の差分はない） |
| AC-12 | static | 改名は T2・T4・T9 が §8 の対照表で行う（2026-11-21 ユーザー承認。改名はテスト件数を変えない: FE・BE の収集件数は改名の前後で同じ）。§5 S-8（`verify_test_naming.py --strict`）、S-9（`audit-evidence REQ-436` の形式チェック）、S-10（intake 記録の walkthrough 転記） | verify_test_naming はエラー・警告なしで終了し、audit-evidence は形式チェックを通過する。`--require-gate intake-wish` の判定は対象外（Q5 承認済み（2026-11-21）） |
| AC-13 | doc | context.md Gate 3 と SPEC §6（doc-verify。`docs/design/REQ-436-doc.md`、REQ-436-T12・REQ-436-T15） | AC-5 の計測値と一致 |
| AC-14 | e2e | `frontend/e2e/headerHoverCard.spec.ts` の `test()` `[REQ-346/AC-2] A4 hover continuity: moving the real pointer from the monitor through the gap into the card keeps it open @1280x800` | 検査コードが整理前（L162〜L190）と同一（`page.mouse.move(..., { steps: 15 })`、`toBeVisible`、上端差 ≤ 1、水平差 ≤ 1 ×2、ギャップ中点のヒットテスト）で PASS。2026-11-21 ユーザー承認により、同じ `test()` に A4 の 5 step（§3）を統合する。本文の順序は A4 の 5 step が先で、本検査は 5 step の後の最後の段階として実行する（2026-11-21 ユーザー決定）。検査コードは `test.step` で包まない |
| AC-15 | e2e | `run_e2e.py` をバックエンド稼働中と停止中で各1回（§4 RT-4） | 両方とも全件 PASS で結果一致。停止はユーザーに依頼し、確認できなければ pending |
| AC-16 | static + e2e | §5 S-7 と `cd frontend; npx playwright test --config playwright.prod.config.ts`（本番 build 前提。SPEC §5.1 の手順） | `prod/` と `playwright.prod.config.ts` の差分 0、テスト名一覧が整理前と同一、PASS 件数が整理前と同じ |
| AC-17 | doc | REQ-396・REQ-429 の追記（設計 §8.2・§8.3 が入力。doc-verify。`docs/design/REQ-436-doc.md`、REQ-436-T13・REQ-436-T14） | 追記の存在と内容 |

整理前の `prod/` の基準（テスト名一覧）は T1 の Engineer が着手前に §5 S-7 の `--list` で取得して報告する。PASS 件数の基準は tester が整理前の基準コミット `795d7e2` で取得する（`795d7e2` の `prod/` 一覧は `PROD_LABEL=baseline` で 39 件・6 ファイル。計測記録 §4）。

---

## 3. Test Placement Plan（`[W-DD-PLACE]`）

レーンA の既存ケースは、処置対応表どおり既存 spec の中で親 `test()` へ統合する（新しい spec ファイルは作らない）。親 `test()` は統合のための新規で、理由は処置表の根拠（下表の AC-8 行）。Vitest 移管は既存ファイルへの追加だけで、新規ファイルは作らない。新規ファイルは次の4種だけ: `frontend/e2e/support/viewports.ts`（T1。代表2幅の共通定数 `DESKTOP`/`MOBILE`、テストケースを持たない）、`frontend/e2e/system/*`（T8。レーンB の spec `backendConnectivity.spec.ts`。既存の受け皿がないため）、`frontend/playwright.system.config.ts`（T8。レーンB の収集設定）、`scripts/run_e2e_system.py`（T8。レーンB の runner）。

| AC | 新規 test() | 理由 | 相乗り先のファイル | 親の test() | 挿入位置 | 追加する test.step |
| --- | --- | --- | --- | --- | --- | --- |
| AC-7 | あり | 実バックエンド疎通のシナリオを置ける既存 spec がない（レーンA は実バックエンドに依存してはならない） | `frontend/e2e/system/backendConnectivity.spec.ts` | `[REQ-436/AC-7] Lane B: 起動から初期ロードまで、一時DBのシードデータが実バックエンド経由で表示される` | 新規ファイルの先頭 | - |
| AC-7 | あり | 同上（シナリオ LB-2） | `frontend/e2e/system/backendConnectivity.spec.ts` | `[REQ-436/AC-7] Lane B: 設定の作成を保存し page.reload() 後も一時DBから復元される` | LB-1 の後 | - |
| AC-7 | あり | 同上（シナリオ LB-3） | `frontend/e2e/system/backendConnectivity.spec.ts` | `[REQ-436/AC-7] Lane B: WebSocket 通知が別のページの画面に反映される` | LB-2 の後 | - |
| AC-7 | あり | 同上（シナリオ LB-4） | `frontend/e2e/system/backendConnectivity.spec.ts` | `[REQ-436/AC-7] Lane B: 外部サービス遮断時、生成要求が失敗として表示され一時DBの状態が壊れない` | LB-3 の後 | - |
| AC-14 | なし | - | `frontend/e2e/headerHoverCard.spec.ts` | `[REQ-346/AC-2] A4 hover continuity: moving the real pointer from the monitor through the gap into the card keeps it open @1280x800` | 本文の最後（A4 の 5 step の後。ビューポートのループを外す） | - |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] workflow @1280x800: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] kebab @1280x800: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] future @1280x800: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] workflow @375x667: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] kebab @375x667: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] pill @375x667: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-1] future @375x667: ヘッダーメニュー展開パネルの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuOverlay.spec.ts` | `[REQ-346/AC-6] 1280x800⇔375x667 リサイズ中のパネル追従と640px境界での閉鎖` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuRoutes.spec.ts` | `[REQ-346/AC-1] Generate 1280x800: ヘッダーメニューの実ルート配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuRoutes.spec.ts` | `[REQ-346/AC-1] Generate 375x667: ヘッダーメニューの実ルート配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/headerMenuRoutes.spec.ts` | `[REQ-346/AC-6] Generate: 1280x800⇔375x667 のレイアウト境界リサイズ` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-372/AC-3] Mobile 375x667: ギャラリー→ボトムシート→全画面ビューアの往復` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-431/AC-1] Mobile 375x667: カルーセルとスワイプジェスチャー` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/generateMobileGallery.spec.ts` | `[REQ-383/AC-1] Desktop 1280x800: 履歴リールの物理スクロールと配置`（§8 P-1 で `AC-1..3` から改名。2026-11-21 ユーザー承認） | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/generatePresetTabs.spec.ts` | `[REQ-402/AC-3] Desktop 1280x800: 画面外タブを閉じる操作のスクロール追従` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/generatePresetTabs.spec.ts` | `[REQ-402/AC-12] Mobile 375x667: タブのタッチジェスチャー` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/settingsResponsive.spec.ts` | `[REQ-365/AC-1] Settings Desktop 1280x800: レイアウトとダイアログの物理配置` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/settingsResponsive.spec.ts` | `[REQ-365/AC-2] Settings Mobile 375x667: レイアウトと到達性` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | あり | 処置表の `test.step に統合` 行の統合先（解像度・RT-* の重複を1つの親へ集約） | `frontend/e2e/serverManager.spec.ts` | `[REQ-380/AC-1] Manager UI ↔ サンドボックス: メモリ解放要求の受付と拒否` | ファイル内の既存ケースを置き換える位置 | 処置表で本親を統合先とする行の整理前タイトル（最大6） |
| AC-8 | なし | - | `frontend/e2e/headerHoverCard.spec.ts` | `[REQ-346/AC-2] A4 hover continuity: moving the real pointer from the monitor through the gap into the card keeps it open @1280x800` | 本文の先頭側（ホバー継続の検査（不変）より前。検査は本文の最後） | 処置表で本 `test()` を統合先とする5行（#55・#57・#58・#59・#61）の整理前タイトル。2026-11-21 ユーザー承認（§3.1） |
| AC-8 | なし | - | `frontend/e2e/settingsResponsive.spec.ts` | `[REQ-365/AC-2] Settings Mobile 375x667: レイアウトと到達性` | 本親の元の6 step の後 | 旧親 `[REQ-365/AC-9]`（5 step）と `[REQ-433/AC-2]`（3 step）の分の整理前タイトル（#302・#316・#340・#349・#356、#365・#366・#355）。統合後 14 step。2026-11-21 ユーザー承認（§3.1） |
| AC-8 | なし | - | `frontend/e2e/settingsResponsive.spec.ts` | `[REQ-365/AC-1] Settings Desktop 1280x800: レイアウトとダイアログの物理配置` | 本親の元の6 step の後（末尾） | 旧親 `[REQ-381/AC-12]`（2 step）の分の整理前タイトル（#360・#361）。統合後 8 step。2026-11-21 ユーザー承認（§3.1） |

### 3.1 新規の親 `test()` の根拠（SPEC §4.1.5 の (a)/(b)）

SPEC §4.1.5（doc 側 REQ-436-T10 が新設）は、独立した `test()` の新設を (a) 親にできる既存の `test()` がない新機能の最初の1件、(b) 親に入れられない前提の違い（ビューポート、fixture、タグ）がある場合、の2つに限る。上表の `あり` の行を次のとおり判定した。共通の前提: 整理前の各 spec には「幅 × 検査」ごとの独立した `test()` しかなく、代表2幅で検査をまとめる親として使える既存の `test()` はない（既存の `test()` はすべて処置表で親へ統合されるか削除される）。既存の親に入れられる検査は、新しい親を作らずにその親へ統合した（例: `serverManager` の6件は1つの親へ）。(a)/(b) に当たらなかった4つの親は、2026-11-21 ユーザー承認により既存の親へ統合した（下の「(a)/(b) に当たらない親の統合」）。同じ前提のまま6 step を超える場合だけ、SPEC §4.1.5 の「6 step 以下」の規則に従い機能内の下位シナリオで親を分けた（該当行に明記）。

| 親の `test()`（ファイル） | 区分 | 理由 |
| --- | --- | --- |
| LB-1〜LB-4（`system/backendConnectivity.spec.ts`） | (a) | レーンB の疎通は新機能で、実バックエンドに接続できる既存の親がない（レーンA は実バックエンドに依存してはならない）。LB-2〜LB-4 は LB-1 に step として入れない: 各シナリオは独立した `page`・一時DB の状態を前提にし、AC-7 がシナリオ数（3〜5）を `test()` の数で数えるため |
| `workflow`/`kebab`/`future @1280x800`（`headerMenuOverlay.spec.ts`） | (b) | ビューポート（Desktop）と fixture（ハーネスで開くアクション `ACTIONS` が異なる）。1アクションあたり5〜6 step のため、3アクションを1親にすると6 step を超える |
| `workflow`/`kebab`/`pill`/`future @375x667`（同上） | (b) | ビューポート（Mobile）が Desktop の親と異なり、fixture（アクション）が親ごとに異なる。`pill` は Mobile 専用 |
| `[REQ-346/AC-6] 1280x800⇔375x667 リサイズ…`（同上） | (b) | ビューポートの前提が固定幅でなく、表示中に 1280x800 と 375x667 の間でリサイズする。固定幅の親に入れると後続 step の幅の前提が崩れる（加えて `workflow @1280x800` の親は 5 step で、2 step を足すと7 step になる） |
| `Generate 1280x800`/`Generate 375x667`（`headerMenuRoutes.spec.ts`） | (b) | ビューポートが親ごとに異なり、fixture（実 Generate ルート）がハーネスの親（`headerMenuOverlay.spec.ts`）と異なる |
| `Generate: 1280x800⇔375x667 のレイアウト境界リサイズ`（同上） | (b) | 固定幅でなく 768px 境界をまたぐリサイズが前提（加えて `Generate 1280x800` の親は既に 6 step） |
| `[REQ-372/AC-3] Mobile 375x667: ギャラリー…`（`generateMobileGallery.spec.ts`） | (b) | ビューポート（Mobile）。既存の `describe('Mobile Viewport (375x667)')` の前処理を使う（6 step） |
| `[REQ-431/AC-1] Mobile 375x667: カルーセル…`（同上） | (b) | fixture（既存の `describe('Mobile Carousel & Swipe Gestures')` のスワイプ送出ヘルパーとその前処理）が上の Mobile 親と異なる。両方を1親にすると 6 + 6 = 12 step で6 step も超える |
| `[REQ-383/AC-1] Desktop 1280x800: 履歴リール…`（同上。§8 P-1） | (b) | ビューポート（Desktop） |
| `[REQ-402/AC-3] Desktop 1280x800: 画面外タブ…`（`generatePresetTabs.spec.ts`） | (b) | ビューポート（Desktop） |
| `[REQ-402/AC-12] Mobile 375x667: タッチジェスチャー`（同上） | (b) | ビューポート（Mobile）と fixture（`browser.newContext({ hasTouch: true })` のタッチ対応コンテキスト） |
| `[REQ-365/AC-1] Settings Desktop 1280x800…`（`settingsResponsive.spec.ts`） | (b) | ビューポート（Desktop）。旧親 `[REQ-381/AC-12]` の2 step を統合して 8 step（2026-11-21 ユーザー承認） |
| `[REQ-365/AC-2] Settings Mobile 375x667: レイアウトと到達性`（同上） | (b) | ビューポート（Mobile）。旧親 `[REQ-365/AC-9]`・`[REQ-433/AC-2]` の 8 step を統合して 14 step（2026-11-21 ユーザー承認） |
| `[REQ-380/AC-1] Manager UI ↔ サンドボックス`（`serverManager.spec.ts`） | (b) | fixture（アプリでなく Manager サンドボックスを開く。`beforeAll` でサンドボックスを起動）。このファイルの6件はすべてこの1親に統合する |

#### (a)/(b) に当たらない親の統合（2026-11-21 ユーザー承認）

前回の判定で (a)/(b) に当たらない、または根拠が弱いとした4つの親は新設しない。step 数の目安 6 を超える統合はユーザーが承認した（2026-11-21）。

| 旧親（新設しない） | 旧 step | 統合先 | 統合後の step | 判断 |
| --- | --- | --- | --- | --- |
| `[REQ-346/AC-1] A4 hover card @1280x800`（`headerHoverCard.spec.ts`） | 5 | `[REQ-346/AC-2] A4 hover continuity: moving the real pointer from the monitor through the gap into the card keeps it open @1280x800`（`E2E に残す`） | 5 | 同じファイル・同じ幅・同じ前処理（`openSettings`）で、このファイルに残る `test()` はこれだけ。A4 の 5 step を先に置き、ホバー継続の検査は本文の最後に不変のまま置き、`test.step` で包まない（AC-14。2026-11-21 ユーザー決定）。最初の step で画面を開き、検査は自身の `openSettings` で開き直す。断続失敗する検査を最後に置くため、検査が失敗してもその実行で A4 の 5 step の検証は済んでいる |
| `[REQ-365/AC-9] Settings Mobile 375x667: ボトムシート…`（`settingsResponsive.spec.ts`） | 5 | `[REQ-365/AC-2] Settings Mobile 375x667: レイアウトと到達性` | 14 | 同じ幅（Mobile）。前提（ダイアログを開いた状態）は step の先頭で作る |
| `[REQ-433/AC-2] Settings Mobile 375x667: ステータスランプ…`（同上） | 3 | 同上 | 同上 | 同じ幅。実タッチの step（#355）は step の中で `hasTouch` の別コンテキストを作る（整理前どおり） |
| `[REQ-381/AC-12] Settings: ネイティブの離脱確認…`（同上） | 2 | `[REQ-365/AC-1] Settings Desktop 1280x800: レイアウトとダイアログの物理配置` | 8 | 整理前の 768x900 はデスクトップレイアウト側の幅。ページ離脱を伴うため親の末尾の2 step に置く |

- **新しい件数**: レーンA の `test()` は **27 件**（`E2E に残す` 8 + 新規の親 19）。step の合計は 109。予算 40 件以下を満たす
- **機械チェック**: `workflow_validator.py` の `MAX_STEPS_PER_TEST = 6` により、実装後の `test-hygiene REQ-436` は `[REQ-365/AC-1] Settings Desktop 1280x800: レイアウトとダイアログの物理配置`（8 step）と `[REQ-365/AC-2] Settings Mobile 375x667: レイアウトと到達性`（14 step）で `E2E_STEP_LIMIT_EXCEEDED` を出す見込み（警告。終了コードは変わらない）。出た場合は出力とユーザー承認（2026-11-21）を検証記録に残し、validator は変更しない

各親 `test()` の step は、処置対応表で「移管先・統合先」がその親になっている行の整理前タイトル（1親あたり最大6。例外は上表の Settings の2つの親で、2026-11-21 ユーザー承認）。親別の step 数は処置対応表「ファイル別・親 `test()` 別の件数」。`workflow_validator.py test-hygiene REQ-436` の `E2E_UNPLANNED_TEST` は REQ-436 の AC タグを持つ `test()` だけが対象で、上表の AC-7 の4件が宣言済みである。

Vitest 移管の配置（89 件）は、処置対応表の `Vitest へ移管` 行がそのまま配置計画である（ファイル・テスト名・1行1ケース）。新しい `describe` を作る場合も既存ファイルの中に置く。

---

## 4. Red Team（Gate 3 baseline の境界・異常系）

| ID | 観点 | 手順 | 期待 |
| --- | --- | --- | --- |
| RT-1 | レーンB の混入 | 既定設定で `npx playwright test --list` を実行し、`system` を含む行を数える | 0 件 |
| RT-2 | タグ漏れ | `npx playwright test --list --grep-invert @critical`（既定設定） | 0 件（全 `test()` が `@critical`） |
| RT-3 | `--grep` 上書き | `run_e2e.py -g "<存在しないタイトル>"` | テストなしで非0終了（`@critical` が追加されていない）。引数なしのときは `--grep @critical` が付く |
| RT-4 | 隔離（AC-15） | バックエンド停止中に `run_e2e.py` | 稼働中と同じ件数・結果 |
| RT-5 | ホバー継続の検出力 | AC-14 の `test()` を `--repeat-each=10` で単独実行（各回、A4 の 5 step の後、最後の段階としてホバー継続の検査を実行） | 10/10 PASS。失敗時は失敗位置（どの step か、最後の検査か）と値を REQ-429 へ記録（許容値は変えない） |
| RT-6 | レーンB の副作用 | `run_e2e_system.py` の前後で `db/prompt_surgeon.db` の更新時刻・サイズと `git status --short` を比較し、:8000 の PID を確認 | 変化なし。:8000 の PID は同一 |
| RT-7 | レーンB の外部遮断（PBI AC-3: 外部 AI・画像生成サービスと Manager（:8899）の直前だけを遮断） | LB-4 の実行中、ComfyUI・LM Studio には runner が渡した接続拒否のポートだけが使われ、Manager（:8899）は `page.route` のスタブだけが応答する。`/api/*`・`/api/ws` は実バックエンドへ届く | LB-4 が PASS し、失敗表示が出る |
| RT-8 | レーンB のポート衝突 | ポート 8010 を占有した状態で `run_e2e_system.py` | 起動前に非0終了し、:8000 には接続しない |
| RT-9 | 件数の不一致 | 処置表の `Vitest へ移管` 89 行のテスト名を、各移管先ファイルの `npx vitest run <path> -t "<テスト名>"` で確認 | 89/89 存在。過不足は FAIL と全件 fallback |
| RT-10 | viewport 条件の skip | §5 S-4 | viewport を条件とする skip 0 件 |

---

## 5. 静的照合コマンド（リポジトリ直下、Git Bash）

| ID | AC | コマンド | 期待 |
| --- | --- | --- | --- |
| S-1 | AC-4 | `cd frontend && npx playwright test --list` の最終行 | `Total: N tests`（N ≤ 40） |
| S-2 | AC-4 | `cd frontend && npx playwright test --list --grep-invert @critical` | 0 件 |
| S-3 | AC-6 | `git grep -n -E -e "setViewportSize" -e "viewport:" -e "width: *[0-9]{3,4}" -- ":(glob)frontend/e2e/*.spec.ts" "frontend/e2e/support/" "frontend/playwright.config.ts"` | 判定対象は `frontend/e2e/` 直下の spec。サイズの数値リテラルは `support/viewports.ts` と既定 config だけで、値は 1280x800・375x667 だけ。spec は `DESKTOP`・`MOBILE` を参照する。`:(glob)` を付けないと git の pathspec の `*` が `/` をまたいで `prod/`・`system/` も一致するため必須 |
| S-3b | （C3、AC-6 の判定外） | `git grep -n -E -e "setViewportSize" -e "viewport:" -e "width: *[0-9]{3,4}" -- "frontend/e2e/system/" "frontend/playwright.system.config.ts"` | レーンB も `DESKTOP`・`MOBILE` だけを使う（設計契約 C3 の確認。AC-6 の判定には含めない） |
| S-4 | AC-6 | `git grep -n -E "test\.skip\(" -- ":(glob)frontend/e2e/*.spec.ts"` | `frontend/e2e/` 直下の spec で viewport を条件にするものが 0 件 |
| S-5 | AC-7 | `backend\.venv\Scripts\python scripts/run_e2e_system.py` と `cd frontend && npx playwright test --list` で `system` を含む行の数 | 4 passed、0 件 |
| S-6 | AC-10 | `git grep -n "@legacy-e2e" -- frontend scripts .agents docs/specs README.md`、`git grep -n -i "legacy" -- scripts/run_e2e.py .agents/verification.json` | どちらも 0 件。検索範囲は運用資産だけ（`docs/` の履歴・PBI・設計は対象外。Q4 承認済み（2026-11-21）） |
| S-7 | AC-16 | `git diff --stat 795d7e2 -- frontend/e2e/prod frontend/playwright.prod.config.ts` と `cd frontend && PROD_LABEL=baseline npx playwright test --config playwright.prod.config.ts --list` | 差分 0、一覧が整理前（`795d7e2`、`Total: 39 tests in 6 files`）と同一 |
| S-8 | AC-12 | `backend\.venv\Scripts\python scripts/verify_test_naming.py --strict`（実行後に `git checkout -- docs/design/REQ-356-test-mapping.md`。§8.3） | 終了コード 0、エラー・警告なし（リポジトリ全体。整理前は 24 件の違反。T9 の完了条件で 0 にし、最終検証で再確認する。途中のカード（T1）は「24 件を超えない」で判定する。2026-11-21 ユーザー承認） |
| S-9 | AC-12 | `python <GLOBAL_HELPERS>/workflow_validator.py audit-evidence REQ-436`（`--require-gate` を付けない。walkthrough 作成後に実行） | 形式チェックを通過する（終了コード 0）。`--require-gate intake-wish` の判定は対象外（Q5 承認済み（2026-11-21））。walkthrough 作成前の `AUDIT_EVIDENCE_FILE_MISSING` は未実施の扱いで、PASS にしない |
| S-10 | AC-12 | walkthrough の `## 第三者監査の記録` を目視で確認 | intake の記録（`docs/logs/REQ-436/audit/intake-wish.md`、attempt 1・2 の FAIL とゲート INCONCLUSIVE、補足 `intake-wish-3-supplementary.raw.md`）が改変なしで転記されている |

---

## 6. Environment & Collection Design

- **実行環境**: Windows 11、Node 22、Playwright 1.64.1（chromium）、`backend\.venv`（Python 3.12）。CPU/RAM のみ（GPU 不要）。レーンA は :8000 の状態に依存しない。レーンB はポート 8010 と一時ディレクトリを使い、:8000・:5173 を使わない
- **収集**:
  - レーンA: 既定 `frontend/playwright.config.ts`（`testDir: './e2e'`、`testIgnore: ['**/prod/**', '**/system/**']`、既定 viewport 1280x800）。`run_e2e.py` が `--grep @critical` を付ける
  - レーンB: `frontend/playwright.system.config.ts`（`testDir: './e2e/system'`、workers 1、retries 0、`forbidOnly: true`）
  - 本番バンドル: `frontend/playwright.prod.config.ts`（変更なし）
  - Vitest: 既存の `frontend/vite.config.ts` の収集（変更なし。新規ファイルなし）
- **出力先の注意**: `frontend/test-results/.last-run.json` は Git 管理下にある。検証で Playwright を実行するときは `--output=<Git 管理外の一時領域>` を付けるか、実行後に `git status` で差分がないことを確認する
- **凍結候補**: dev-verify は最終候補（T1〜T8 完了後のツリー）で Gate 1〜3 を fresh に実行し、識別子（`verification.json` の identity）を記録する。候補が変わったら再記録する
- **Full-Suite Fallback の条件（OR）**: high リスク（本 PBI は常に該当）、収集件数の宣言値（E2E: 計画 27 件、Vitest: +89 件）との不一致、空収集、想定外の skip、flaky（AC-5 の3回中のリトライ成功を含む）、モックの水準違反（内部ロジックのパッチ）、未確認の影響範囲。該当時は Gate 2 と Gate 3 を全件 fresh で再実行する

---

## 7. Gate コマンド（`.agents/context.md`・`.agents/verification.json` の固定コマンド）

| Gate | コマンド |
| --- | --- |
| 1 | `backend\.venv\Scripts\python.exe -m mypy backend`、`backend\.venv\Scripts\python.exe -m pytest backend/tests/unit`、`backend\.venv\Scripts\python.exe scripts/run_in_dir.py frontend npm.cmd exec -- vitest run src/utils src/components/**/__tests__`（`verification.json` の固定コマンド。本 PBI では変更しない。下の注記）、`backend\.venv\Scripts\python.exe scripts/verify_ui_invariants.py`、`npm.cmd --prefix frontend run typecheck` |
| 2 | `backend\.venv\Scripts\python.exe scripts/run_full_suite.py` |
| 3 | `backend\.venv\Scripts\python.exe scripts/run_e2e.py` |
| レーンB（Gate 外） | `backend\.venv\Scripts\python.exe scripts/run_e2e_system.py` |
| 1（本 PBI の移管先 Vitest） | `backend\.venv\Scripts\python.exe scripts/run_in_dir.py frontend npm.cmd exec -- vitest run src/components/common/header/__tests__/headerMenuPlacement.test.ts src/components/common/__tests__/unifiedHeaderIntegration.test.tsx src/components/common/header/__tests__/ResourceHoverMonitor.test.tsx src/components/common/__tests__/PageHeader.test.tsx src/hooks/__tests__/useComfyFreeMemory.test.ts src/pages/GeneratePage/components/__tests__/MobileLayout.test.tsx src/pages/GeneratePage/__tests__/GeneratePage.test.tsx src/pages/GeneratePage/__tests__/previewAutoFollow.test.ts src/pages/GeneratePage/hooks/__tests__/usePresetTabClose.integration.test.tsx src/pages/GeneratePage/components/__tests__/DesktopLayout.tabs.test.tsx src/pages/GeneratePage/components/__tests__/SnapshotRestoreModal.test.tsx src/components/__tests__/ProfileBulkEditModal.test.tsx src/pages/SettingsPage/__tests__/SettingsPage.test.tsx src/pages/SettingsPage/components/__tests__/SettingsTabBar.test.tsx src/pages/SettingsPage/components/__tests__/SettingsDraftBoundary.test.tsx src/pages/SettingsPage/components/__tests__/MappingMasterSection.test.tsx src/pages/SettingsPage/components/__tests__/SpeechToneSection.test.tsx src/pages/SettingsPage/hooks/__tests__/useSettingsCommit.test.tsx src/components/__tests__/MappingMasterEditModal.test.tsx src/pages/SettingsPage/components/__tests__/WorkflowConnectionSection.test.tsx src/pages/SettingsPage/context/__tests__/SettingsDraftContext.test.tsx src/pages/SettingsPage/hooks/__tests__/useSettingsTab.test.tsx` |

**Gate 1 の Vitest 範囲の注記**: `verification.json` の固定コマンドの引数 `src/components/**/__tests__` は、`run_in_dir.py` 経由で argv のまま渡ると Vitest のファイル名フィルタとして解釈され、POSIX シェルから直接実行するとシェルが先に展開する（`globstar` の有無で `**` の深さが変わる）。このため `src/components/common/header/__tests__`（`headerMenuPlacement.test.ts`・`ResourceHoverMonitor.test.tsx`）のような深さ2のディレクトリが含まれるかは実行環境に依存し、保証できない。また `src/pages/**`・`src/hooks/**` の移管先はもともと範囲外である。

- 本 PBI の Gate 1 では、固定コマンドに加えて上表の「1（本 PBI の移管先 Vitest）」を実行する。このコマンドはグロブを使わず、処置表「移管先 Vitest ファイル別の件数」の 22 ファイル（合計 89 件）を `frontend/` からの相対パスで列挙するため、Windows と POSIX で同じファイル集合になる
- 期待: 22 ファイルすべてが収集され、失敗 0・skip 0。収集ファイル数が 22 でなければ収集の不一致として Full-Suite Fallback の条件に該当する
- 固定コマンド自体の見直し（`verification.json` の変更）は本 PBI の範囲外（D7）。必要なら別 PBI で扱う
- 移管ケースの網羅の根拠は Gate 2（`run_full_suite.py` の `npm test`、ファイル指定なし）に置く

---

## 8. テスト名の改名対照表（AC-12。2026-11-21 ユーザー承認）

- **目的**: `backend\.venv\Scripts\python scripts/verify_test_naming.py --strict` の命名違反 24 件（基準: `795d7e2` の作業ツリー）を解消する。決定（2026-11-21 ユーザー承認）: AC は旧名の REQ ID が示す元の PBI（`docs/backlog/pbi/archive/`・`active/`）を読んで特定する。範囲表記（`AC-1..3` など）は先頭（代表）の AC 番号にする。候補 AC があるものはその AC へ改名し、候補 AC がないものは名前から PBI 識別子を外す（§8.2。2026-11-21 ユーザー承認）
- **24 件の出典**: architect が `docs/design/REQ-356-test-mapping.md`（Git 管理下、最終更新 `f2f3bf0`。作業ツリーの差分なし）の `| VIOLATION |` 行から抽出し、各テスト名が現行ファイルの記載行に1件ずつ存在することを `grep -F` で確認した。件数 24 は main session の保存出力（`FAILED: 24 violations found`）と一致する。ファイル別の内訳は architect の抽出で、main session が検証したものではない。`--strict` は再実行していない
- **判定の仕組み（`scripts/verify_test_naming.py` の読み取り）**: `validate_test_name`（L37〜L53）は、名前に `REQ-<数字>`（L46）または `req<数字>`（L47。前が英字でない場合）を含むときだけ `[REQ-xxx/AC-n]`（`PBI_PATTERN`、L22）を求め、PBI 参照を含まない名前は適合とする（L52 のコメント「Non-PBI test cases are strictly allowed」。同ファイルの自己テスト L374〜L379 も同じ）。TS は `it(`・`test(`（`.only`/`.skip`/`.concurrent`/`.todo` を含む）のタイトルだけを収集し（`TS_TEST_PATTERN`、L113〜L116）、`test.step(` と `describe(` のタイトルは収集しない。Python は `test` で始まる関数の docstring と関数名に `PBI_PATTERN` があれば適合とし（L76〜L78）、なければ「関数名＋docstring 先頭行」を `validate_test_name` で判定する（L89〜L90）。関数名に `[` は書けないため、backend の改名は docstring の先頭行に `[REQ-xxx/AC-n] ` を付ける（関数名は変えない。pytest のノード ID は不変）
- **規約の文言との関係**: `.agents/context.md` L37 は「テストケース名（`it` / `def test_*`）には必ず `[REQ-xxx/AC-n]` プレフィックスを付与してPBIトレーサビリティを確保する」と記す。チェッカーはこれを PBI 参照を含む名前にだけ強制する（同スクリプト L7「PBI-linked test cases must follow '[REQ-xxx/AC-n]' convention」）。識別子を外した6件はチェッカーでは適合だが、PBI への追跡性はなくなる（ユーザー承認済みのトレードオフ）。チェッカーの論理と `.agents/context.md` は変えない
- **適用先**: 改名は名前が置かれる場所（E2E の `test.step`、親 `test()`、Vitest の `it()`、pytest の docstring）すべてに適用する。処置対応表（`REQ-436-e2e-disposition.md`）の該当行（#17・#19・#20・#22・#247〜#250 と親 `[REQ-383/AC-1..3] Desktop 1280x800: …`）の名前の文字列は、本表が優先する（処置・件数は変わらないため処置表は編集しない）
- **不変の条件**: すべての改名で、テストの本体・アサーション・モック・`describe` の構造・pytest のマーカー・関数名・件数を変えない。変えるのは名前の文字列（backend は docstring の先頭行）だけ
- **AC-9 との関係**: AC-9 の「移管元のテスト名の `[REQ-xxx/AC-n]` プレフィックスが保たれていること」の判定で、本表の行（R-08 と R-01〜R-04）は本表の新名と照合する（旧名の `AC-10..11`・`RedTeam` は `[REQ-xxx/AC-n]` の形ではない）。R-04 は旧名に `[REQ-xxx/AC-n]` がなく新名も識別子なし（§8.2）のため、保つべきプレフィックスはない。PBI の文言は変えない
- **件数**: 24 行（T2 4・T4 4・T9 16）＋予防 1 行（P-1）。処置の内訳は **AC改名 18**（従来の確定 12 と、2026-11-21 ユーザー承認の R-01・R-02・R-03・R-11・R-20・R-24 の6）、**識別子除去 6**（R-04・R-09・R-10・R-14・R-19・R-21）。未確定は 0

### 8.1 対照表

「処置」列: `AC改名` は `[REQ-xxx/AC-n]` への改名、`識別子除去` は PBI 識別子を名前から外す（§8.2）。「2026-11-21 承認」の印がある行は、§8.2 の決定ブロック（2026-11-21 ユーザー承認）で処置が決まった行。

| # | カード | ファイル（現行の行） | 旧名 | 新名 | 根拠（PBI ファイル:行、補助根拠） | 処置 |
| --- | --- | --- | --- | --- | --- | --- |
| R-01 | T2 | `frontend/e2e/headerMenuOverlay.spec.ts` L240 → 移管先 `headerMenuPlacement.test.ts` | `[REQ-346/RedTeam] 幅320: 全アクションのパネルが左右 >= 0 かつ画面内` | `[REQ-346/AC-5] 幅320: 全アクションのパネルが左右 >= 0 かつ画面内` | PBI `docs/backlog/pbi/archive/REQ-346.md` L35（AC-5）。補助: `docs/design/REQ-346.md` L264（「Red Team（範囲外・AC対象外）… 幅 320」） | AC改名（2026-11-21 承認） |
| R-02 | T2 | 同 L249 → 移管先 `headerMenuPlacement.test.ts` | `[REQ-346/RedTeam] 高さ280: 全アクションで末尾到達` | `[REQ-346/AC-3] 高さ280: 全アクションで maxHeight が画面内に収まりスクロール可能になる`（処置表の移管後の名の REQ 部分だけを置き換え） | PBI `docs/backlog/pbi/archive/REQ-346.md` L33（AC-3）。補助: `docs/design/REQ-346.md` L264（高さ 280） | AC改名（2026-11-21 承認） |
| R-03 | T2 | 同 L256 → 移管先 `unifiedHeaderIntegration.test.tsx` | `[REQ-346/RedTeam] 連続トグル10回後にパネルは1つ以下` | `[REQ-346/AC-4] 連続トグル10回後にパネルは1つ以下` | PBI `docs/backlog/pbi/archive/REQ-346.md` L34（AC-4）。補助: `docs/design/REQ-346-test-plan.md` L117（RT-6） | AC改名（2026-11-21 承認） |
| R-04 | T2 | 同 L263 → 移管先 `unifiedHeaderIntegration.test.tsx` | `[REQ-346/RedTeam] 別アクションを開くと前のアクションが閉じる` | `別アクションを開くと前のアクションが閉じる` | 元 PBI: REQ-346。`docs/design/REQ-346-test-plan.md` L117（Red Team RT-6）由来。PBI L31〜L38 に対応する AC がない | 識別子除去（2026-11-21 承認） |
| R-05 | T4 | `frontend/e2e/generateMobileGallery.spec.ts` L732（step へ統合） | `[REQ-383/AC-1..3] Desktop: continuous horizontal reel, initial center alignment with edge margins, and wheel inertia snap` | `[REQ-383/AC-1] Desktop: continuous horizontal reel, initial center alignment with edge margins, and wheel inertia snap` | `docs/backlog/pbi/archive/REQ-383.md` L74（AC-1）。範囲表記の先頭 | AC改名 |
| R-06 | T4 | 同 L808（step へ統合） | `[REQ-383/AC-5..6] Desktop: latest and oldest jump buttons cancel inertia and center target tiles` | `[REQ-383/AC-5] Desktop: latest and oldest jump buttons cancel inertia and center target tiles` | 同 L78（AC-5）。範囲表記の先頭 | AC改名 |
| R-07 | T4 | 同 L840（step へ統合） | `[REQ-383/AC-7..8] Desktop: history thumbnail click centers preview in normal mode, suppressed in multi-select mode` | `[REQ-383/AC-7] Desktop: history thumbnail click centers preview in normal mode, suppressed in multi-select mode` | 同 L80（AC-7）。範囲表記の先頭 | AC改名 |
| R-08 | T4 | 同 L909 → 移管先 `frontend/src/pages/GeneratePage/__tests__/previewAutoFollow.test.ts` | `[REQ-383/AC-10..11] Desktop: auto-follow and session filter bidirectional sync between reel toolbar and history pane` | `[REQ-383/AC-10] Desktop: auto-follow and session filter bidirectional sync between reel toolbar and history pane` | 同 L83（AC-10）。範囲表記の先頭 | AC改名 |
| P-1 | T4 | 同ファイルの新しい親 `test()`（予防。24 件には含まない） | `[REQ-383/AC-1..3] Desktop 1280x800: 履歴リールの物理スクロールと配置`（設計時の計画名） | `[REQ-383/AC-1] Desktop 1280x800: 履歴リールの物理スクロールと配置` | 同 L74（AC-1）。計画名のままでは新しい違反になる | AC改名（予防） |
| R-09 | T9 | `frontend/src/components/common/__tests__/SystemStatusBadge.test.tsx` L274 | `[REQ-364/LC-1] shows start button and calls systemManagerApi.action in PROD when frontend is stopped` | `shows start button and calls systemManagerApi.action in PROD when frontend is stopped` | 元 PBI: REQ-364。`docs/design/REQ-364-test-plan.md` L35（ライフサイクル基準 LC-1）由来。PBI `docs/backlog/pbi/archive/REQ-364.md` L52〜L57（AC-1〜AC-6）に対応する AC がない | 識別子除去（2026-11-21 承認） |
| R-10 | T9 | 同 L301 | `[REQ-364/LC-2] disables action button while lifecycle action is in flight` | `disables action button while lifecycle action is in flight` | 元 PBI: REQ-364。test-plan L36（LC-2）由来。PBI L52〜L57 に対応する AC がない | 識別子除去（2026-11-21 承認） |
| R-11 | T9 | 同 L338 | `[REQ-364/LC-3] calls stop frontend action and navigates to prod URL in DEV mode` | `[REQ-364/AC-5] calls stop frontend action and navigates to prod URL in DEV mode` | PBI `docs/backlog/pbi/archive/REQ-364.md` L56（AC-5）。補助: test-plan L37（LC-3） | AC改名（2026-11-21 承認） |
| R-12 | T9 | 同 L366 | `[REQ-364/RT-1] preserves complex URL parameters, queries, and hashes during switch URL generation` | `[REQ-364/AC-5] preserves complex URL parameters, queries, and hashes during switch URL generation` | PBI L56（AC-5）・L57（AC-6）。test-plan L33・L34 の判定基準（`buildSwitchUrl` の生成 URL）をテストが直接検査する。複数 AC のため先頭 | AC改名 |
| R-13 | T9 | 同 L395 | `[REQ-364/RT-2] dynamically reflects custom ports for all services in badge and monitor without layout distortion` | `[REQ-364/AC-1] dynamically reflects custom ports for all services in badge and monitor without layout distortion` | PBI L52（AC-1）・L55（AC-4）。test-plan L29・L32。複数 AC のため先頭 | AC改名 |
| R-14 | T9 | 同 L418 | `[REQ-364/RT-3] recovers from ServerManager action errors gracefully and disables controls when managerAvailable is false` | `recovers from ServerManager action errors gracefully and disables controls when managerAvailable is false` | 元 PBI: REQ-364。test-plan L58〜L62（Red Team RT-3）由来。PBI L52〜L57 に対応する AC がない | 識別子除去（2026-11-21 承認） |
| R-15 | T9 | `frontend/src/pages/GeneratePage/components/__tests__/GenerateParallelPreview.test.tsx` L490 | `[REQ-383/RT-1] handles empty images array without NaN or crashing` | `[REQ-383/AC-1] handles empty images array without NaN or crashing` | `docs/design/REQ-383-test-plan.md` L41（RT-1: AC-1, AC-2, AC-5, AC-6）。PBI `REQ-383.md` L74（AC-1）。先頭 | AC改名 |
| R-16 | T9 | 同 L506 | `[REQ-383/RT-4] anchors scroll position on prepended new image when previewAutoFollow is false` | `[REQ-383/AC-1] anchors scroll position on prepended new image when previewAutoFollow is false` | 同 test-plan L41（RT-4: AC-1, AC-10）。PBI L74（AC-1）。先頭 | AC改名 |
| R-17 | T9 | `frontend/src/pages/GeneratePage/hooks/__tests__/useGeneratePageState.test.tsx` L242 | `should integrate with useMultiSelect state without synchronizing preview image on modifier click (REQ-383/AC-8)` | `[REQ-383/AC-8] should integrate with useMultiSelect state without synchronizing preview image on modifier click` | 旧名末尾の `(REQ-383/AC-8)`。PBI `REQ-383.md` L81（AC-8） | AC改名 |
| R-18 | T9 | `backend/tests/integration/legacy/test_comfy_proxy.py` L328 `TestComfyProxyAPI.test_prune_disk_cache_if_needed`（docstring L329） | docstring `4,000件超過時に古い順に…（定数を縮小して同じ論理を検証、REQ-394）。` | docstring の先頭に `[REQ-394/AC-2] ` を付ける（関数名・本文は不変） | `docs/design/REQ-394.md` L142（REQ-394-T3: `test_comfy_proxy.py` → AC-2）。PBI `docs/backlog/pbi/archive/REQ-394.md` L35（AC-2） | AC改名 |
| R-19 | T9 | `frontend/src/components/common/__tests__/Modal.test.tsx` L540 | `[REQ-408/RT-1] clamps negative deltaY to 0 when dragged upwards` | `clamps negative deltaY to 0 when dragged upwards` | 元 PBI: REQ-408。PBI `docs/backlog/pbi/archive/REQ-408.md` L50（Inferred points「上方向ドラッグの抑制」）由来。L43〜L47 に対応する AC がない | 識別子除去（2026-11-21 承認） |
| R-20 | T9 | 同 L560 | `[REQ-408/RT-2] safely resets position on touchCancel without triggering onClose` | `[REQ-408/AC-2] safely resets position on touchCancel without triggering onClose` | PBI `docs/backlog/pbi/archive/REQ-408.md` L44（AC-2）。補助: `docs/design/REQ-408.md` L112（Fault Injection の touchCancel） | AC改名（2026-11-21 承認） |
| R-21 | T9 | 同 L579 | `[REQ-408/RT-3] respects disableSwipeToClose prop even on mobile viewports` | `respects disableSwipeToClose prop even on mobile viewports` | 元 PBI: REQ-408。PBI L51（Inferred points「opt-out できるプロパティ」）由来。補助: `docs/design/REQ-408.md` L98〜L99。対応する AC がない | 識別子除去（2026-11-21 承認） |
| R-22 | T9 | `frontend/src/pages/GeneratePage/components/__tests__/MobileImageSheet.test.tsx` L620 | `[REQ-431/Bug-1] preserves DOM node identity and transitions directly via absolute-index coordinates on carousel commit` | `[REQ-431/AC-1] preserves DOM node identity and transitions directly via absolute-index coordinates on carousel commit` | `docs/design/REQ-431-test-plan.md` L84（AC-1, AC-2）。PBI `docs/backlog/pbi/active/REQ-431.md` L45（AC-1）。先頭 | AC改名 |
| R-23 | T9 | 同 L670 | `[REQ-431/Bug-2] sets overscrollBehaviorY while open, restores on close, and calls preventDefault on native touchmove except when scrollTop > 0` | `[REQ-431/AC-4] sets overscrollBehaviorY while open, restores on close, and calls preventDefault on native touchmove except when scrollTop > 0` | 同 test-plan L87（AC-4, AC-6）。PBI L48（AC-4）。先頭 | AC改名 |
| R-24 | T9 | `backend/tests/integration/models/test_migrations.py` L712 `test_req417_seed_initial_data_creates_rulesets_and_variants`（docstring L713） | docstring `Verify seed_initial_data populates RuleSets, NodeSelectors, and links Variants with role, binding_rule_set_id, node_selector_id.` | docstring の先頭に `[REQ-417/AC-1] ` を付ける（関数名・マーカー・本文は不変） | PBI `docs/backlog/pbi/archive/REQ-417.md` L68（AC-1）。関数名に `req417` があっても docstring の `PBI_PATTERN` で適合する（チェッカー L76〜L78） | AC改名（2026-11-21 承認） |

### 8.2 2026-11-21 ユーザー承認の決定（旧「未確定 12 件」の処置）

以下のブロック全体が **2026-11-21 ユーザー承認** の決定である。

- **候補 AC へ改名（6件）**: R-01 → `REQ-346/AC-5`（`docs/backlog/pbi/archive/REQ-346.md` L35）、R-02 → `REQ-346/AC-3`（同 L33）、R-03 → `REQ-346/AC-4`（同 L34）、R-11 → `REQ-364/AC-5`（`docs/backlog/pbi/archive/REQ-364.md` L56）、R-20 → `REQ-408/AC-2`（`docs/backlog/pbi/archive/REQ-408.md` L44）、R-24 → `REQ-417/AC-1`（`docs/backlog/pbi/archive/REQ-417.md` L68）。名前の `[REQ-xxx/...]` 部分だけを置き換え、残りの文言は変えない（backend は docstring の先頭に付ける）
- **識別子の除去（6件）**: 名前から `[REQ-xxx/...]` を丸ごと外し、PBI に紐づかないテストにする。理由は、いずれも元の PBI の Red Team・Inferred points、または設計で足した基準に由来し、対応する AC がないため（下表）
- **チェッカーとの照合**: 除去後の6件の名前は `REQ-<数字>`・`req<数字>` を含まないため、`validate_test_name` の L52 の分岐（PBI 参照のない名前は適合）で適合する（architect が 2026-11-21 の設計時に、`scripts/verify_test_naming.py` の `validate_test_name` と `PBI_PATTERN` だけを読み込んで新名 12 件（R-24 は docstring）を評価し、12 件とも適合（`True`）を得た。`run_full_verification`・`--strict` は実行しておらず、`docs/design/REQ-356-test-mapping.md` は再生成されていない（実行前後の `git diff --quiet` は終了コード 0）。リポジトリ全体の 0 件は T9 の手順4で確認する）。チェッカーの論理は変えない
- **不変の条件**: 12 件とも、テストの本体・アサーションは変えない

| # | 元の PBI | 旧名 | 新名 | 除去の理由 |
| --- | --- | --- | --- | --- |
| R-04 | REQ-346 | `[REQ-346/RedTeam] 別アクションを開くと前のアクションが閉じる` | `別アクションを開くと前のアクションが閉じる` | Red Team（`docs/design/REQ-346-test-plan.md` L117 の RT-6）由来。PBI `REQ-346.md` L31〜L38 に対応する AC がない |
| R-09 | REQ-364 | `[REQ-364/LC-1] shows start button and calls systemManagerApi.action in PROD when frontend is stopped` | `shows start button and calls systemManagerApi.action in PROD when frontend is stopped` | 設計で足したライフサイクル基準（`docs/design/REQ-364-test-plan.md` L35 の LC-1）由来。PBI `REQ-364.md` L52〜L57 に対応する AC がない |
| R-10 | REQ-364 | `[REQ-364/LC-2] disables action button while lifecycle action is in flight` | `disables action button while lifecycle action is in flight` | 同上（test-plan L36 の LC-2）。対応する AC がない |
| R-14 | REQ-364 | `[REQ-364/RT-3] recovers from ServerManager action errors gracefully and disables controls when managerAvailable is false` | `recovers from ServerManager action errors gracefully and disables controls when managerAvailable is false` | Red Team（test-plan L58〜L62 の RT-3）由来。PBI L52〜L57 に対応する AC がない |
| R-19 | REQ-408 | `[REQ-408/RT-1] clamps negative deltaY to 0 when dragged upwards` | `clamps negative deltaY to 0 when dragged upwards` | Inferred points（PBI `REQ-408.md` L50「上方向ドラッグの抑制」）由来。L43〜L47 に対応する AC がない |
| R-21 | REQ-408 | `[REQ-408/RT-3] respects disableSwipeToClose prop even on mobile viewports` | `respects disableSwipeToClose prop even on mobile viewports` | Inferred points（PBI L51「opt-out できるプロパティ」）由来。対応する AC がない |

- 影響: 未確定は 0 になる。T2 は R-01〜R-04 の移管を新名で完了でき、T9 は完了条件（リポジトリ全体の `--strict` が終了コード 0）を判定できる。識別子を除去した6件は、`docs/design/REQ-356-test-mapping.md` の再生成で「PBI 紐づけなし」として数えられる
- 新名と同じタイトルのテストは移管先・同一ファイルにない（architect が `frontend/src`・`frontend/e2e` を `grep -F` で確認した）

### 8.3 `--strict` 実行の副作用（class_b として記録）

`verify_test_naming.py` は実行のたびに `docs/design/REQ-356-test-mapping.md`（Git 管理下）を再生成する。T1・T2・T4・T9 の確認で `--strict` を実行するときは、実行前に `git diff --quiet -- docs/design/REQ-356-test-mapping.md` で未コミットの変更がないことを確かめ（変更があれば実行せず Coordinator へ返す）、実行後すぐに `git checkout -- docs/design/REQ-356-test-mapping.md` で戻す。完了報告の `class_b_edits` にこのファイルを「再生成と復元。正味の差分 0」として記録する（2026-11-21 ユーザー承認）。完了時に基準ファイルを更新するかは Coordinator が決める
