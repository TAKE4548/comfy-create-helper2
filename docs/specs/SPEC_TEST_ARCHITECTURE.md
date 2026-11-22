# Prompt Surgeon — テストアーキテクチャ設計仕様書 (SPEC_TEST_ARCHITECTURE)

**バージョン**: 2.4 (正式確定)
**最終更新**: 2026-11-21
**ステータス**: 正式確定 (REQ-436 完了同期)
**対象**: `frontend/src`（テスト・`test/utils`）, `frontend/e2e`, `backend/tests`
**原本**: `tmp/prompt_surgeon_test_architecture.html`（SPEC-TESTING v2.1 / Product x Test Seam Map）

> 関連仕様書: [SPEC_COMMON.md](./SPEC_COMMON.md) / 関連PBI: REQ-356（テストスイート再構成）, REQ-394（テスト実行時間の劣化解消と性能予算）, REQ-436（E2E の2レーン再編と予算）

---

## 1. 概要

製品側の実アーキテクチャ（React / FastAPI / SQLite / ComfyUI / LM Studio）と、テスト側の境界（Seam）を対応付け、「どこを本物で動かし、どこで切断・モック化するか」を定義する。
標準的な Test Boundaries / Seams（Hexagonal Architecture、Martin Fowler の Subcutaneous Test）の考え方に基づく。

**設計原則**:
- ビジネスロジックの中核は **100% 本物のコード** を動かす。
  - Frontend: UIコンポーネント → カスタムフック → Zustand → React Query
  - Backend: FastAPIルーター → サービス層 → SQLAlchemy ORM
- モックを挟むのは、速度低下・非決定性（副作用・漏洩）を生む **ネットワークI/O（fetch / WebSocket / httpx）・ディスク物理書き込み・DB永続化トランザクション** の境界のみ。
- エージェントによる内部関数の独断パッチを禁止し、所定の境界（`conftest.py` / `test/utils`）のみを使う。

---

## 2. 製品アーキテクチャ x テスト境界マップ (Seam Map)

| # | 製品レイヤー | 本番コンポーネント | テスト境界 | 実行ゲート |
|---|---|---|---|---|
| 1 | クライアントUI (React 18 / DOM / CSS) | `GeneratePage`, `DesktopLayout`, `MobileLayout`, `TagChipEditor`, `ActionBar`, `SettingsPage`, `position: sticky`, `scrollTop`, `dnd-kit` | **境界A**: 純粋UIパーツ(Unit)はモックゼロで検証 / **境界B**: 物理レイアウト（sticky・実スクロール・D&D）は Playwright のみ。jsdom の擬似スクロールテストは禁止（偽陽性防止） | Gate 1 / Gate 3 |
| 2 | クライアント状態・通信 (Zustand / Query / WebSocket) | `useGenerationStore`, `persistClient`(IndexedDB), `systemWsService`, `api/client.ts` | **境界C**: Zustand は `resetTestStore(..., true)` で完全置換初期化 / **境界D**: React Query は `gcTime: 0` の短命Clientでキャッシュ隔離 / **境界E**: WebSocket は `MockWebSocketController` で決定論的制御 / **境界F**: `api/client.ts` で実通信を100%遮断 | Gate 2 (FE) |
| 3 | サーバーアプリケーション (FastAPI) | Routers (`workflows.py`, `snapshots.py`, `presets.py`), Services (`SnapshotService`, `MappingService`), Pydantic v2 | **境界G**: `TestClient(app)` で直接呼び出し（Uvicorn起動不要）。Router・Service・Pydanticバリデーションは本物を実行。サービス関数の内部モンキーパッチ禁止（I/O境界のみ遮断） | Gate 2 (BE) |
| 4 | インフラ・外部データ (SQLite / Disk / ComfyUI / LM Studio) | `db/prompt_surgeon.db`, `db/snapshots/*.png`, ComfyUI(:8188), LM Studio(:1234) | **境界H (DB)**: `sqlite:///:memory:` + SAVEPOINT Commit Interceptor で全テスト後ロールバック / **境界I (Disk)**: `pytest tmp_path` でテスト毎に隔離・消去 / **境界J (External)**: `respx` で `httpx` トランスポート層を遮断 | Gate 2 (BE) |

メリット: リファクタリング耐性（モック境界がI/Oなので内部関数分割でテストが壊れない）、AIエージェントの暴走防止、二重テスト・漏れの撲滅。

---

## 3. 多層防護（Defense-in-Depth）モック＆データ分離

| 層 | 対象 | 内容 |
|---|---|---|
| Backend 第1層 | SAVEPOINT + Commit Interceptor（SQLAlchemy / StaticPool） | セッション開始時にテーブル作成を1回のみ実行。サービス層で `db.commit()` が呼ばれても外側のトランザクションは確定させず、新しいSAVEPOINTを自動再作成。テスト終了時に完全ロールバック |
| Backend 第2層 | 外部HTTPトランスポート遮断（respx） | ComfyUI(:8188) / LM Studio(:1234) への通信を `httpx` トランスポート層で遮断。未定義通信は即例外化 |
| Backend 第3層 | ファイルシステムサンドボックス（`tmp_path`） | `settings.snapshot_dir` をテスト固有の一時フォルダへ差し替え。本番 `db/snapshots/` への書き込みをゼロにする |
| Frontend | 5層ステート完全分離（Zustand / Query / WebSocket / idb） | Zustand `setState(..., true)` 完全置換、React Query `gcTime: 0`、`fake-indexeddb` 破棄、`MockWebSocketController` によるイベント完全制御、`networkGuard` による実通信遮断 |

---

## 4. テストピラミッド

| 階層 | 比率目安 | ゲート | 内容 | 実行時間 (実績) |
|---|---|---|---|---|
| E2E / 実ブラウザ | 約5% | Gate 3 | Playwright (Headless)。レーンA（物理挙動のみ。sticky追従・実スクロール・dnd-kit 物理D&D・実タッチ・ホバー継続など）。通常の Gate 3 はレーンAだけを実行する。代表2幅（Desktop 1280x800 / Mobile 375x667）。配置規約は §4.1 | 中央値 51.07秒・最大 52.33秒（27 ケース。REQ-436/AC-5。§8.7） |
| 統合・ドメイン | 約25% | Gate 2 | Frontend: Vitest（既定 jsdom、DOM 不要の .test.ts は node。§8.3）（Hook+Store+Query結合）/ Backend: pytest + TestClient（SAVEPOINT Rollback）。状態遷移・API通信・DB整合性の網羅検証 | BE並列: 中央値 29.4秒 / FE全体: 中央値 111.7秒 (局所: 3〜15秒) ※計測条件と予算は §8 |
| 単体・ロジック | 約70% | Gate 1 | Frontend: 純粋関数（`seedBatch`, parser）・単一UIパーツ / Backend: 純粋サービス・計算ロジック・Pydantic。モック不要・DB不要 | BE単体: 0.55秒 / FE単体: 3〜5秒 |

※単体・局所の実績は REQ-356 時点の値で、REQ-394 では再計測していない。Gate 2 全体の実績は REQ-394（2026-10-25）、E2E の実績は REQ-436（計測日 2026-11-21）の再計測値。

### 4.1 E2E の2レーン構成と配置規約 (REQ-436)

E2E（Playwright）は、実ブラウザでしか検証できない物理挙動を確認する **レーンA** と、Frontend・Backend・DB の疎通を確認する **レーンB** の2つに限定する（MUST）。本節の「MUST」「MUST NOT」は §8.1 と同じく、検証者が FAIL と判定する条件を指す。

#### 4.1.1 配置の判断

| 検証したい内容 | 置く層 |
|---|---|
| jsdom で検証できない実ブラウザの物理挙動 | E2E レーンA（§4.1.2） |
| Frontend ↔ Backend ↔ DB の疎通 | E2E レーンB（§4.1.3。シナリオは固定） |
| 上記以外（描画内容、状態遷移、閾値・分岐のロジック、`transform` 文字列の一致、モーダル内の状態分岐、リクエスト内容の組み立て） | Vitest（§4 の統合・単体層）。E2E に置いてはならない（MUST NOT） |

#### 4.1.2 レーンA（物理挙動）

- **対象**: jsdom で検証できない物理挙動だけ（MUST）。
  1. `position: sticky` の追従と実スクロール
  2. オーバーレイの重なり・ヒットテスト
  3. `dnd-kit` の物理ドラッグ&ドロップ
  4. 実タッチ操作・スワイプの座標移動
  5. 実ポインターの移動によるホバー継続（`[REQ-346/AC-2] A4 hover continuity` 相当。実ポインターでモニターからギャップを通ってカードへ移動してもカードが開いたままで、ブリッジとモニターの水平位置の差が 1px 以下であること）
  6. 横溢れの防止（`document.body` とコンテナのはみ出し）
  7. 実ブラウザの計算スタイルと寸法（タップ領域 44×44px など）
  8. ブレークポイントによる Desktop / Mobile の構造差とボトムシート
- **通信境界**: モック応答にする。HTTP の `/api/*` と、アプリの WebSocket（`/api/ws`）は、ブラウザのネットワーク境界（`page.route` / `page.routeWebSocket`）で遮断する。実バックエンド（:8000）・実DB（`db/prompt_surgeon.db`）に依存してはならず（MUST NOT）、バックエンドの稼働・停止で結果が変わってはならない（MUST）。
- **実行**: 通常の Gate 3（`scripts/run_e2e.py`）が実行するのはこのレーンだけ（MUST）。レーンAの全テストに恒久タグ `@critical` を付け、Gate 3 は `@critical` だけを実行する（MUST）。移行用の一時タグと退避レーンは存在しない。
- **`serverManager.spec.ts` の位置づけ（明示的な例外・2026-11-21 承認）**: Server Manager の UI と専用サンドボックスの疎通を検証する `serverManager.spec.ts` は、「物理挙動のみ」の例外としてレーンAに残す。この spec も、ユーザーの :8000 のバックエンドと実DB（`db/prompt_surgeon.db`）に依存してはならない（MUST NOT）。
- 上記以外のアプリを開かない HTML ハーネスや、管理下のサンドボックスを使う spec の許可先は、Gate 3 の隔離規定（REQ-396）で定める。本節はそれを先取りしない。

#### 4.1.3 レーンB（システム間疎通）

- **位置づけ**: レーンBは §1 のモック原則（ネットワーク I/O を遮断する）に対する、E2E 層の限定的な例外である。遮断するのは外部AI・画像生成サービスと Manager（:8899）の直前だけ（PBI AC-3）で、それ以外は実物を動かす。
- **構成**: 実ブラウザ ↔ 実バックエンド ↔ 一時DB。DB はこのレーン専用の一時DB で、本番の `db/prompt_surgeon.db` を使ってはならない（MUST NOT）。バックエンドはこのレーン専用のポートで起動・終了し、:8000 のユーザーのプロセスを使用・停止してはならない（MUST NOT）。
- **遮断位置**: 外部AI・画像生成サービス（ComfyUI :8188、LM Studio :1234）と Manager（:8899）への接続の直前**だけ**を遮断する。これ以外の箇所に遮断を足してはならない（MUST NOT）。Frontend→Backend の HTTP・WebSocket と Backend→DB は実物のまま動かす。
- **シナリオ**: 3〜5 件に固定する（MUST）。(a) 起動から初期ロード、(b) 保存操作から `page.reload()` 後の復元まで、(c) WebSocket 通知の画面への反映、の3種を含め、残りは 0〜2 件とする。追加・入れ替えは人間のレビューを経て本節と §8.6 を改訂して行い、暗黙に増やしてはならない（MUST NOT）。
- **配置**: `frontend/e2e/system/` の専用ファイルに集め、専用の Playwright 設定 `frontend/playwright.system.config.ts` で収集する。既定の `frontend/playwright.config.ts` は `testIgnore` でこのディレクトリを除外し、通常の Gate 3 の実行一覧にレーンBのテストを含めない（MUST）。
- **コマンド**: `backend\.venv\Scripts\python scripts/run_e2e_system.py`（バックエンド・一時DB・Vite の起動と終了を自律で行う専用ラッパー）。通常の Gate 3 には含めない。
- **実行契機（2026-11-21 承認の5契機）**: 次のいずれかに該当する PBI の検証では、通常の Gate 3 に加えてレーンBを実行し、結果を検証記録に残す（MUST）。
  1. API / DB の変更（API 契約: OpenAPI スキーマ、ルーターの入出力、WebSocket のメッセージ種別。DB: モデル・スキーマ・マイグレーション）
  2. Frontend の API/WS クライアント（`api/client.ts`、`systemWsService` など）または Vite proxy の変更
  3. Backend の起動構成の変更
  4. E2E 基盤の変更（レーンB自体、`scripts/run_e2e*.py`、Playwright 設定）
  5. リリース前（リリース用のタグ付け・ブランチ統合の前）

  契機に該当するかは設計フェーズで判定し、設計書に「レーンB: 要／不要」を書く。該当しない PBI では実行しない（Gate 3 の時間予算を守るため）。契機に該当する PBI でレーンBが FAIL した場合、受入を PASS としてはならない（MUST NOT）。
- **根拠**: レーンBが検出するのは Frontend・Backend・DB の間の契約のずれで、UI の変更だけの PBI では起きにくい。毎回実行すると一時DB とバックエンドの起動で Gate 3 が長くなる。一方、契約変更を Gate 2 のモック（境界F・G）だけで通すと、双方が同じ誤りを持つ限り検出できない。

#### 4.1.4 代表ビューポート

- E2E で使うビューポートは **Desktop `1280x800`** と **Mobile `375x667`** の2種類だけ（MUST）。他の幅（`360x780`、`390x844`、`375x812`、`640x800`、`768x1024`、`1024x768` など）を `test.use` や `setViewportSize` に指定してはならない（MUST NOT）。
- 同じ検証を複数の幅で繰り返さない。検証が対象とする挙動が一方の幅にだけある場合は、その幅1つで実行する（例: 実ポインターのホバーは Desktop、実タッチのスワイプは Mobile）。構造差そのものを検証する場合に限り、2幅で実行する。
- ビューポート条件による `test.skip`（幅によって実行を飛ばす分岐）を使ってはならない（MUST NOT）。幅が合わないテストは、その幅で実行しない構成（`describe` の分割や幅ごとの `test.use`）にする。
- 本節の規則の対象は `frontend/e2e/` 直下の spec（レーンA）とレーンB（`frontend/e2e/system/`）である。`frontend/e2e/prod/` は本番バンドル用の別設定のため対象外とする（§4.1.6）。

#### 4.1.5 新しい E2E 検証の追加規則（`test.step`）

- 新しい E2E 検証は、その機能の **既存の親 `test()` に `test.step` として追加する**（MUST）。step のタイトルには `[REQ-xxx/AC-n]` を付ける（§5.3）。
- 回帰ケース（`RT-*`）を、新しい独立した `test()` として追加してはならない（MUST NOT）。回帰を再現する検証は、該当機能の親 `test()` の `test.step` にする。
- 独立した `test()` を新設してよいのは、(a) 親にできる既存の `test()` がない新機能の最初の1件、(b) 親に入れられない前提の違い（ビューポート、fixture、タグ）がある場合、の2つだけとする。理由を、設計のテスト計画（`docs/design/<PBI>-test-plan.md` の配置計画表）に書く。
- 親の `test()` 1件あたりの `test.step` は 6 個以下にする。共通の検証ヘルパー（`workflow_validator.py` の E2E 衛生検査）が 7 個以上を `E2E_STEP_LIMIT_EXCEEDED` として警告するため、超える場合は機能内の下位シナリオごとに親 `test()` を分ける（その件数は §8.6 に数える）。
  - この 6 個は目安であり、E2E 衛生検査は超過を警告（`E2E_STEP_LIMIT_EXCEEDED`。終了コードは変わらない）として報告する。親の `test()` が 6 個を超えてよいのは、その機能の SPEC の節に例外として、ユーザーの承認日と理由（その親 `test()` にこれ以上安全に分けられる切り口がなく、§8.6 のケース数予算を維持するため）を記録した場合に限る。
  - 記録済みの例外は次の2つの親である（2026-11-21 ユーザー承認）。Settings Desktop（REQ-365/AC-1）の親（8 step）と、Settings Mobile（REQ-365/AC-2 mobile）の親（14 step）。
- `test.step` が失敗すると、同じ `test()` の後続の step は実行されない。互いに独立して失敗を見たい検証は、`expect.soft` を使うか、別の親 `test()` に分ける。
- §8.6 の総ケース数は `test()` の数で、`test.step` は数えない。

#### 4.1.6 本番バンドル E2E（`frontend/e2e/prod/`）の位置づけ

- `frontend/e2e/prod/` はレーンAにもレーンBにも属さず、E2E の総ケース数と Gate 3 の時間予算（§8.6）に数えない。§5.1 のとおり `playwright.prod.config.ts` で収集し、既定の Gate 3 の対象外とする。
- REQ-436 の再編は、このディレクトリと `playwright.prod.config.ts` を変更しない。spec の一覧、テスト名、`playwright.prod.config.ts` による収集設定、件数を維持し、再編の前後で同じ件数が PASS することを確認する（MUST）。本節のレーン・ビューポート・`test.step` の規則は `prod/` に適用しない。変更が必要な場合は、別の PBI で §5.1 とあわせて扱う。

#### 4.1.7 共通 WebSocket 遮断の例外（レーンB）

- アプリの WebSocket（`/api/ws`）は、レーンAでは常にブラウザのネットワーク境界で遮断し、実バックエンドへ中継しない（MUST）。共通ヘルパー化と、中継への退行を検出する確認は REQ-396 が定める。
- レーンBは、WebSocket 通知の実反映を検証するため `/api/ws` を実バックエンドへ接続させる。これを遮断規定の **唯一の明示的な例外** とする。例外は `frontend/e2e/system/` の spec に限り、通常の Gate 3 では実行されない。
- レーンBの存在を、レーンAの spec が遮断を省く根拠にしてはならない（MUST NOT）。外部AI・画像生成サービス（ComfyUI・LM Studio）と Manager（:8899）の実物への接続は、レーンBでも許可しない（遮断位置は §4.1.3）。

#### 4.1.8 既知の残存リスク（物理検証の範囲縮小・REQ-436）

- 代表ビューポートを2幅に絞り、同じ検証を複数の幅で繰り返さないため、次の物理検証は E2E から外れる。**既知の残存リスクとして受け入れる**（2026-11-21 ユーザー承認）。
  - 640〜1279px の中間幅での配置・表示
  - 短い高さ（280px、360px、450px）での配置・表示
  - 折り返しヘッダー（700x900）の配置・表示
- 配置の計算ロジックは Vitest（既存の property-based テストを含む）で検証を続ける。一方、ブレークポイント境界付近の CSS の退行は、E2E では検出できなくなる。
- このリスクを理由に、代表2幅以外の幅を E2E へ再導入してはならない（MUST NOT）。検出が必要になった場合は、人間のレビューを経て本節と §4.1.4 を改訂する。

---

## 5. ディレクトリ配置規約 (As-Built / 確定)

PBI番号入りのフラットなファイル名（例: `e2e_req347_*.test.tsx`, `test_req334_*.py`）を廃止し、責務と実行コストで階層化・コロケーションする（AC-1, AC-2, AC-3 準拠）。

### 5.1 Frontend

```
frontend/src/
  utils/**/__tests__/                # 【Unit / Gate 1】純粋関数・計算ロジック（モックゼロ）
    seedBatch.test.ts, mappingStageGroups.test.ts 等
  components/**/__tests__/           # 【Unit / Gate 1】単一UIパーツ（PropsとDOMイベントのみ）
    TagChip.test.tsx, LlmSettingsSection.test.tsx 等
  hooks/**/__tests__/                # 【Unit / Gate 1】純粋カスタムフック
  pages/**/__tests__/                # 【Integration / Gate 2】画面・状態統合（Store + QueryClient結合）
    GeneratePage.test.tsx, SettingsPage.test.tsx 等
  test/utils/                        # 【共通ヘルパー】
    storeHelpers.ts                  # resetTestStore(overrides, true)
    queryHelpers.ts                  # createTestQueryClient() (gcTime: 0)
    wsHelpers.ts                     # MockWebSocketController
    networkGuard.ts                  # 実fetch/WebSocket検出・遮断ガード
frontend/e2e/                        # 【E2E Playwright】実ブラウザのみ（§4.1）
  generateMobileGallery.spec.ts      # 【レーンA / Gate 3 / @critical】Mobile ギャラリー・ボトムシート・スワイプ・トグル寸法・Desktop 履歴リール物理スクロール
  generateParamImageField.spec.ts    # 【レーンA / Gate 3 / @critical】Generate 画像パラメータ欄の寸法・ピッカー（ボトムシート / ダイアログ）
  generatePresetTabs.spec.ts         # 【レーンA / Gate 3 / @critical】プリセットタブのスクロール追従とタッチジェスチャー
  generateSnapshotRestore.spec.ts    # 【レーンA / Gate 3 / @critical】Mobile スナップショット復元ボタンの横溢れ防止とシートモーダル
  headerHoverCard.spec.ts            # 【レーンA / Gate 3 / @critical】実ポインター移動によるホバーカード継続表示（Desktop）
  headerMenuOverlay.spec.ts          # 【レーンA / Gate 3 / @critical】ハーネス上のヘッダーメニュー展開パネルの物理配置と境界リサイズ
  headerMenuRoutes.spec.ts           # 【レーンA / Gate 3 / @critical】実ルート上のヘッダーメニュー展開パネル配置と境界リサイズ
  profileBulkEditImage.spec.ts       # 【レーンA / Gate 3 / @critical】プロファイル一括編集の画像パラメータ欄・ピッカー重なりと Escape 閉鎖（Mobile）
  serverManager.spec.ts              # 【レーンA / Gate 3 / @critical】Server Manager UI ↔ 専用サンドボックスのメモリ解放疎通（§4.1.2 例外）
  settingsResponsive.spec.ts         # 【レーンA / Gate 3 / @critical】Settings 画面の Desktop / Mobile 物理レイアウト・ダイアログ配置・到達性
  stickyHeader.spec.ts               # 【レーンA / Gate 3 / @critical】sticky ヘッダーのスクロール追従（Desktop & Mobile）
  fixtures/                          # ヘッダーメニュー検証用ハーネス（header-menu-harness.html, headerMenuHarness.tsx）
  support/                           # 共通定義（viewports.ts: DESKTOP 1280x800 / MOBILE 375x667）
  system/                            # 【レーンB / 専用コマンド】Frontend↔Backend↔一時DB の疎通（4 シナリオ）
    backendConnectivity.spec.ts      # 初期ロード・保存と reload 復元・WebSocket 通知・外部サービス遮断時の失敗処理
  prod/                              # 【本番バンドル E2E】playwright.prod.config.ts で収集（REQ-436 では変更しない）
frontend/playwright.config.ts        # 既定（Gate 3）。system/ と prod/ を testIgnore で除外
frontend/playwright.system.config.ts # レーンB
frontend/playwright.prod.config.ts   # 本番バンドル
```

`frontend/e2e/prod/` は本番バンドル専用の E2E で、`playwright.prod.config.ts` で収集する。既定の Gate 3 `playwright.config.ts` は `testIgnore: ['**/prod/**']` により対象外とする。圧縮なしの静的サーバ（`e2e/prod/support/serveDist.mjs`。バックエンドの SPA 配信と同じく非圧縮）で配信した本番 build を対象に、初回 JS 転送量・chunk 構成・全 route・chunk 取得失敗を検証する。レーンBは §4.1.3 のとおり専用ディレクトリ・専用設定・専用コマンドで実行し、通常の Gate 3 には含めない。

### 5.2 Backend

```
backend/tests/
  conftest.py                        # 【基盤】DB (SAVEPOINT) / Client / respx / tmp_path Fixtures
  unit/                              # 【Unit / Gate 1】DB非接続・純粋ロジック (0.55秒)
    test_schemas.py, test_config.py, test_helpers.py
  integration/                       # 【Integration / Gate 2】DB (SAVEPOINT Rollback) / API
    api/                             # ルーター別HTTPエントリー（TestClient経由）
      test_workflows.py, test_snapshots.py, test_presets.py
    services/                        # サービスクラスとDBの結合
      test_snapshot_service.py, test_mapping_service.py
    models/                          # ORMリレーション・マイグレーション整合性
      test_model_relations.py, test_migrations.py
    legacy/                          # 移行済みレガシーテスト（随時リファクタ対象）
  governance/                        # 【メタ検証 / Gate 1-2】CI・リポジトリ規約
    test_openapi_contract.py         # OpenAPI スキーマ一致検証
    test_vram_guard.py               # VRAM ガード・GPU 排他制御
    test_no_req_naming.py            # テストファイル名規約検証 (AC-1/AC-2)
```

pytest 設定は `backend/pytest.ini`（Backend 配下での実行用）とリポジトリ直下の `pytest.ini`（Gate 2 の実行用。§8.4）の 2 つ。`backend/tests/` 直下に設定ファイルは置かない。

### 5.3 PBIトレーサビリティ規約 & 検証スクリプト

- **命名フォーマット**: テストケース名（`it("...", ...)` / `def test_*(...):`）に `[REQ-xxx/AC-n]` の形式でPBI番号と受入基準番号をプレフィックスとして付与する。ファイル名からPBI番号を外しても、`grep -rn "REQ-350" tests/` で該当テストを逆引き可能。
- **ファイル名規約**: テストファイル名・ディレクトリパスへの `req\d+` や `REQ-\d+` の含入は厳禁（AC-1/AC-2）。
- **検証スクリプト**: `scripts/verify_test_naming.py`
  - 新規PRやCIチェックにて `python scripts/verify_test_naming.py --strict` を実行することで、規約違反（PBI番号不正・チケット名ファイル）を0件として厳格ゲートする。
  - PBI番号に紐づかない汎用・ガバナンステストは「PBI紐づけなし」として集計・通過可能（ガバナンスパラドックス防止、AC-15準拠）。

---

## 6. 実行ゲート（エージェント開発用 3段階）

| ゲート | コマンド（推奨） | 実績実行時間 | 目的 |
|---|---|---|---|
| Gate 1: 静的検証 + 単体 | `npm run typecheck && mypy backend && pytest backend/tests/unit` | ~4.5秒 (FE型: 3.5s, BE型: 0.4s, BE単体: 0.55s) | 型エラー・純粋ロジックの即時検出 |
| Gate 2: 統合テストスイート | FE: `npm test` (または局所 `vitest run src/pages`)<br>BE: `pytest -n auto` (並列) | BE並列: 中央値 29.4秒 (逐次: 80.2秒)<br>FE全体: 中央値 111.7秒 (局所: 3〜15秒)<br>予算は §8.2 | Store・API・DB状態遷移の検証 (SAVEPOINT Rollback) |
| Gate 3: 最小限ブラウザE2E（レーンA） | `backend\.venv\Scripts\python scripts/run_e2e.py`（または `python scripts/run_e2e.py`）※1 | 中央値 51.07秒・最大 52.33秒（27 ケース、Headless 2 workers。REQ-436/AC-5、計測日 2026-11-21。§8.7） | 物理スクロール・sticky追従・実ブラウザ描画などレーンAの物理挙動の検証 (Desktop 1280x800 / Mobile 375x667) |

※1: `scripts/run_e2e.py` は Vite dev server（ポート 5173）を自律起動・終了する正式な Gate 3 ラッパーである。`npx playwright test` を直接実行することは正式な Gate 3 ではなく、前提として dev server（`http://localhost:5173`）が事前に起動されている必要がある。dev server 未起動の状態で直接実行した場合、接続拒否（`net::ERR_CONNECTION_REFUSED`）によりテストが失敗する。

※2: レーンB（Frontend↔Backend↔一時DB の疎通）は通常の Gate 3 に含めない。専用コマンド `backend\.venv\Scripts\python scripts/run_e2e_system.py` を、§4.1.3 の実行契機に該当する PBI で、通常の Gate 3 に加えて実行する。

局所実行の例:
- Backend 単体: `pytest backend/tests/unit`
- Backend API統合: `pytest backend/tests/integration/api/test_workflows.py`
- Frontend 単体: `vitest run src/utils src/components/**/__tests__`
- Frontend 画面統合: `vitest run src/pages/GeneratePage`
- E2E 局所実行（正式）: `backend\.venv\Scripts\python scripts/run_e2e.py <spec_path>` (例: `e2e/stickyHeader.spec.ts`)
- E2E 局所実行（直接実行・dev server 5173 起動前提）: `cd frontend; npx playwright test <spec_path>`
- E2E レーンB（専用）: `backend\.venv\Scripts\python scripts/run_e2e_system.py`

---

## 7. 実装基盤: `backend/tests/conftest.py`（SAVEPOINT + Commit Interceptor）

```python
import os
import sys
import pytest
import respx
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

# Ensure backend root is on sys.path for robust imports across all test runners
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.config import settings
from app.database import Base, engine
from app.main import app
from app import models  # Register all models with Base.metadata


@pytest.fixture(scope="session")
def db_engine():
    """In-memory SQLite engine with all metadata tables pre-created."""
    eng = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=eng)
    yield eng
    Base.metadata.drop_all(bind=eng)
    eng.dispose()


@pytest.fixture
def db_session(db_engine):
    """Isolated DB session wrapped in a SAVEPOINT with automatic commit interceptor."""
    connection = db_engine.connect()
    transaction = connection.begin()
    nested = connection.begin_nested()
    session = Session(bind=connection)

    @event.listens_for(session, "after_transaction_end")
    def restart_savepoint(sess, trans):
        nonlocal nested
        if trans.nested and not trans._parent.nested:
            nested = connection.begin_nested()

    yield session
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture(autouse=True)
def isolated_snapshot_dir(tmp_path, monkeypatch):
    """Isolate snapshot storage to a temporary directory to prevent writing to production db/snapshots."""
    test_snapshot_dir = tmp_path / "snapshots"
    test_snapshot_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "snapshot_dir", str(test_snapshot_dir))
    return test_snapshot_dir


@pytest.fixture(autouse=True)
def mock_external_services():
    """Intercept and block all unauthorized external HTTP calls (ComfyUI :8188, LM Studio :1234, etc.)."""
    with respx.mock(assert_all_called=False) as respx_router:
        yield respx_router


@pytest.fixture(autouse=True)
def clean_dependency_overrides():
    """Ensure FastAPI dependency overrides are always cleaned up after each test."""
    yield
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def verify_db_pool_clean():
    """Ensure no SQLAlchemy connection leak exists after each test execution."""
    yield
    assert engine.pool.checkedout() == 0, (
        f"DB session/connection leak detected! Checked out connections: {engine.pool.checkedout()}"
    )
```

---

## 8. テスト性能予算と環境選択方針 (REQ-394 / REQ-436)

### 8.1 目的と適用範囲

- 本節は Gate 2（フルスイート）の実行時間の上限（性能予算）と、それを支えるテスト実行環境の選択方針を規範として定める。あわせて、Gate 3（E2E）の予算を §8.6 で定める。
- 適用対象: リポジトリ直下から実行する `cd frontend; npm test` と `backend\.venv\Scripts\python -m pytest -n auto`（`scripts/run_full_suite.py` が呼ぶコマンド）。Gate 1 と局所実行（`vitest run <path>`、`pytest <path>`）は対象外で、§4・§6 の目安に従う。Gate 3（E2E）の予算は §8.6 で定める。
- 「MUST」は検証者が FAIL と判定する条件、「目安」は参考値で FAIL 条件ではない。

### 8.2 性能予算

| 項目 | 予算 | 区分 |
|---|---|---|
| FE `cd frontend; npm test` の wall | 中央値(3回) ≤ 125秒、最大 ≤ 140秒 | MUST |
| BE `python -m pytest -n auto`（ルート）の wall | 中央値(3回) ≤ 36秒、最大 ≤ 42秒 | MUST |
| ルート `pytest --collect-only` の pytest 内計時 | パス指定 `backend/tests tests` の 1.25 倍以内 | MUST |
| BE 逐次 `python -m pytest` の wall | ≤ 105秒 | 目安 |

- 計測は 3 回連続で行い、中央値と最大で判定する。各計測の前後の CPU 負荷（`Win32_Processor.LoadPercentage`）の平均が 60% を超えた計測は**無効**とし、再計測する。無効な計測を PASS の根拠にしてはならない（MUST NOT）。
- 予算を超過した場合（有効計測で）、検証者は FAIL として報告し設計へ戻す（MUST）。予算を暗黙に緩めてはならない（MUST NOT）。予算の改訂は人間のレビューを経て本節を更新することで行う。
- 収集件数は、PBI が宣言した追加・削除だけで変動してよい。意図しない増減、想定外の skip・xfail・deselect は FAIL とする（MUST）。
- FE の実行時間は Duration 内訳（environment / collect / tests など）とともに記録する（MUST）。環境初期化（environment）の累計が全体を支配するため、内訳なしの wall だけの記録は不十分である。

### 8.3 Frontend の環境選択方針

- 既定の環境は `jsdom`（`frontend/vite.config.ts`）。`.test.tsx`（描画を伴うテスト）は jsdom のままとする（MUST）。
- DOM を使わない `.test.ts` は、ファイル先頭に `// @vitest-environment node` を置いて node 環境で実行する。付与できるのは、`--environment node` で実行して全件 PASS したファイルだけ（MUST）。静的な grep や目視だけで DOM 非依存と判定してはならない（MUST NOT）。`window`/`navigator` のスタブで足りるか、jsdom の実挙動が検証の根拠かを確認し、後者は jsdom に残す。
- 環境切替の機構は docblock とする。`environmentMatchGlobs` によるパス列挙は採用しない（設定ファイルへの集中は将来の vitest 更新で廃止されうる。docblock はテストと同居し、付け忘れは安全側の jsdom に倒れる）。
- 環境カナリア: node 環境（`typeof document === 'undefined'`）と既定 jsdom（`typeof document === 'object'`）を 1 件ずつ検証するテストを常設し、docblock の効きと既定環境の維持を検知する（MUST）。
- 並列度と隔離: pool は `forks`、maxForks は既定、`isolate: true` を `frontend/vite.config.ts` に明示する（MUST）。`isolate: false` は使ってはならない（MUST NOT）。計測で、ファイル間の状態リークにより `No queryFn was passed` が無限に出力されて実行がハングしたため。`vmThreads` / `vmForks` は、msw の `WritableStream` 未定義や `location` 再定義不可で多数のファイルが失敗するため現行構成では採用しない。maxForks の変更（6〜10）や threads への変更は、計測で有意差がなかった（負荷変動に埋もれた）ため行わない。これらを変更する場合は、状態リーク検証と複数回計測をセットにして本節を改訂する。
- 実行時間の長いテストは、実タイマーの待ち（デバウンスなど）を `vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })` と `advanceTimersByTimeAsync` に揃えて縮める。アサーションの削除・緩和、テスト件数の増減は行わない（MUST NOT）。

### 8.4 Backend の収集範囲と待ち時間の方針

- リポジトリ直下の `pytest.ini` に `testpaths = backend/tests tests` を宣言する（MUST）。これにより、無引数の収集が `db/`（画像キャッシュ）・`docs/`・`frontend/` を走査しない。`-n auto` は各ワーカーで収集するため、走査コストは全ワーカーに乗る。`backend/pytest.ini`（`testpaths = tests`）は Backend 配下での実行用で、本規定の影響を受けない。
- 固定の待ち時間（サーバーの監視間隔、HTTP サーバの shutdown ポーリング、ディスクキャッシュの閾値となる大量ファイル作成など）は、待ち時間の定数・閾値定数・`poll_interval` 引数だけをテスト内で縮めて、検証内容を変えずに短縮する（MUST）。内部のビジネスロジックを差し替えて短縮してはならない（MUST NOT。§1 と同じ原則）。縮める定数に対して、本番値が変わっていないことを別アサーションで固定する。
- 実行時間削減のために、実検証を Gate 2 から外すマーカー除外（`slow` の既定除外など）を使ってはならない（MUST NOT）。収集件数が変わり、実モデル検証などが Gate 2 から消えるため。

### 8.5 実績（再計測）

| 項目 | 実績 | 予算 |
|---|---|---|
| FE `npm test`（247 ファイル / 2609 テスト） | 中央値 111.7秒、最大 116.4秒（Duration 内訳: environment 789.79秒 / collect 321.20秒 / tests 158.96秒） | 中央値 ≤ 125秒、最大 ≤ 140秒 |
| BE `pytest -n auto`（777 件） | 中央値 29.4秒、最大 31.1秒 | 中央値 ≤ 36秒、最大 ≤ 42秒 |
| BE 逐次 `pytest` | 80.2秒 | ≤ 105秒（目安） |
| ルート `--collect-only` / パス指定 | 1.68秒 / 1.655秒 | パス指定の 1.25 倍以内 |

- 計測日 2026-10-25。環境: Windows 11 Home、CPU 13th Gen Intel(R) Core(TM) i5-13400F、16 論理 / 10 物理コア。有効な各計測の CPU 負荷は 21.5〜54.0%（60% 以下。各計測の前後値の平均で判定）。FE の Duration 内訳（environment / collect / tests）は計測 2 回目（Duration 中央値の回）の値で、3 回の各項目の中央値とも一致する（vitest の内訳は workers 合算値で wall ではない）。値の出典は `docs/logs/REQ-394/final-summary.md`（git 管理外の計測記録）。
- 旧実績（REQ-356 時点の FE ~38秒 / BE並列 ~30秒 / BE逐次 ~89秒）は計測条件が不明で、REQ-394 の再計測でも再現できなかったため、上表の値に置き換えた。
- FE の予算は旧実績の水準に届かない。残る時間の大部分はファイル単位の jsdom 初期化で、これ以上の短縮（happy-dom への切替、projects 分割など）は挙動差のリスクがあり、別 PBI で扱う。
- 検証候補の注: ルート `pytest.ini` を検証候補の identity に含める（`.agents/verification.json` の `root_files`）。

### 8.6 E2E 予算 (REQ-436)

| 項目 | 予算 | 区分 |
|---|---|---|
| E2E 総ケース数（既定の `frontend/playwright.config.ts` での `npx playwright test --list` の件数。レーンBと `prod/` は含まない） | ≤ 40 件 | MUST |
| Gate 3（`backend\.venv\Scripts\python scripts/run_e2e.py`）の wall | 中央値(3回) ≤ 60秒、最大 ≤ 75秒 | MUST |
| レーンBのシナリオ数 | 3〜5 件 | MUST |
| 通常の Gate 3 の実行一覧に含まれるレーンBのテスト | 0 件 | MUST |
| レーンB（専用コマンド）の wall | 実績を記録するだけ（時間の上限・目安は設けない） | 記録のみ |

- 数値は、整理前の計測（総ケース数と Gate 3 の実行時間。記録は `docs/logs/REQ-436/measurement/`）に基づき、REQ-436 の設計レビューで 2026-11-21 にユーザーが確定した（確定記録 `docs/logs/REQ-436/audit/budget-decision.md`。記録は git 管理外のため、数値は本節に残す）。
- Gate 3 の wall は、`scripts/run_e2e.py` の開始から終了まで（Vite dev server の起動と終了を含む）とする。計測は 3 回連続で行い、中央値と最大で判定する。各計測の前後の CPU 負荷（`Win32_Processor.LoadPercentage`）の平均が 60% を超えた計測は無効とし、再計測する。無効な計測を PASS の根拠にしてはならない（MUST NOT）。
- 予算を超過した場合（有効計測で）、検証者は FAIL として報告し設計へ戻す（MUST）。予算を暗黙に緩めてはならない（MUST NOT）。予算の改訂は人間のレビューを経て本節を更新することで行う。
- 総ケース数は、PBI が宣言した追加・削除だけで変動してよい。新しい E2E 検証は §4.1.5 のとおり親 `test()` の `test.step` に追加し、件数を増やさない。上限を超える場合は、検証を Vitest に移すか既存の親に統合するか、予算の改訂を人間のレビューに諮る（MUST）。意図しない増減、想定外の skip・fixme・deselect は FAIL とする（MUST）。
- Gate 3 の実績（計測日・環境・件数・中央値・最大）は §8.7 に記録する。

### 8.7 E2E 実績 (REQ-436)

| 項目 | 実績 | 予算（§8.6） |
|---|---|---|
| E2E 総ケース数（既定設定の `--list`） | 27 件（整理前 371 件） | ≤ 40 件 |
| Gate 3 `scripts/run_e2e.py` の wall（3 回連続） | 中央値 51.07秒、最大 52.33秒（整理前: 中央値 170.3秒、最大 183.0秒） | 中央値 ≤ 60秒、最大 ≤ 75秒 |
| レーンBのシナリオ数 | 4 件 | 3〜5 件 |
| レーンB（専用コマンド）の wall | 53.10秒（記録のみ） | 記録のみ（上限・目安なし） |
| 通常の Gate 3 の実行一覧に含まれるレーンBのテスト | 0 件 | 0 件 |

- 計測日 2026-11-21。環境: Microsoft Windows 11 Home 10.0.26300、CPU 13th Gen Intel(R) Core(TM) i5-13400F、16 論理 / 10 物理コア。有効な各計測の CPU 負荷は 21.5〜29.5%（60% 以下。各計測の前後値の平均で判定）。
- 値の出典は `docs/logs/REQ-436/measurement/ac5-post-reorg-measurement.md`（git 管理外の計測記録）。整理前の値は同ディレクトリの整理前の計測記録（`docs/logs/REQ-436/measurement/ac1-measurement.md`）。
- `prod/` は予算の対象外（§4.1.6）。再編の前後で変更なし（`git diff` 空）および同じ件数（39 件 / 6 ファイル）が収集されることを確認した。
