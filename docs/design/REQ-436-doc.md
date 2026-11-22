# REQ-436 文書設計書: E2E 2レーン再編に伴う正本仕様・コンテキスト・関連PBIの改訂

- **PBI**: [REQ-436](../backlog/pbi/active/REQ-436.md)
- **change_kind**: document（本書の担当範囲。カードは T10〜T15 のみ）。コード・設定・テストの設計は `docs/design/REQ-436.md`・`docs/design/REQ-436-test-plan.md`・`docs/design/REQ-436-e2e-disposition.md` とコード側カード `docs/backlog/task/active/REQ-436-T1.md` 〜 `REQ-436-T9.md`（dev-design 側。T9 は 2026-11-21 ユーザー承認で追加した命名の改名カード）が持つ。全体の参照一覧は §13。
- **レーンB の名称（リビジョン時に統合・確定）**: ディレクトリ `frontend/e2e/system/`、設定 `frontend/playwright.system.config.ts`、ランナー `scripts/run_e2e_system.py`。コード側設計（`docs/design/REQ-436.md` §3・T1・T8）の名称に揃え済み。
- **担当ロール**: doc-architect（設計のみ）。実装は doc-editor、独立検証は doc-reviewer、承認・状態・閉鎖は Coordinator。
- **リビジョン 2（2026-11-21）**: ユーザーが Q1〜Q7 に回答した。決定を承認済みとして反映した（予算 40 件・60 秒・75 秒、serverManager をレーンAに残す、AC-6 の `prod/` 除外、AC-10 の検索範囲、AC-12 の intake 判定の除外、物理検証の縮小を残存リスクとして SPEC に記載、レーンBの5契機）。PBI の AC-6・AC-10・AC-12 は同日に改訂済みで、本書とカードの文言は PBI の本文に合わせた。予算の確定記録: `docs/logs/REQ-436/audit/budget-decision.md`。
- **リビジョン 3（2026-11-21）**: ユーザー承認の反映。(1) PBI AC-3 の改訂（レーンBの遮断は外部AI・画像生成サービスと Manager（:8899）だけ）を §4・§5.1 に反映。(2) 基準コミットを list と prod 収集は `795d7e2`、Gate 3 時間は `f2f3bf0` に分けて明記。(3) prod の `--list` コマンドは `PROD_LABEL=baseline` 付きの同一文言に統一（§9）。(4) SPEC ヘッダーの所有を T12 に一本化（T10 は本体の節だけ）。(5) doc_link_validator は `${GLOBAL_HELPERS}/doc_link_validator.py` に確定（§11.2）。(6) AC-17 と PBI Surface の食い違いを未解決事項 U14 に記録（解決しない。リビジョン 4 で解消）。(7) §10.1 の DAG の実線・破線の凡例を修正。
- **リビジョン 4（2026-11-21）**: ユーザー決定の反映。(1) U14 の解消: PBI の Surface に `docs/backlog/pbi/active/REQ-396.md` と `docs/backlog/pbi/active/REQ-429.md` が追加された（[2026-11-21 ユーザー承認]、PBI L13）。AC-17・T13・T14 は変更しない。(2) SPEC の編集範囲を節で固定: T10 は本体の §4.1 だけ、T11 は §8.6（と §8.6 を参照させるための §8 見出し・§8.1 の2か所）だけ、T12 はヘッダー全体（ステータスを含む）・§4 表と注・§5.1 ツリー・§6・§8.7。T10 はヘッダーに触れず「反映中」等の印も付けない（§10.2）。(3) 予算（40 件・60 秒・75 秒）とレーンBの wall に上限・目安を設けない規定は変更していない。(4) レーンA の親 `test()` の件数・親ごとの step 数は、本書・カード T10〜T15 のどこにも書いていない（architect の最終値の反映先は無い）。
- **リビジョン 5（2026-11-21 ユーザー承認）**: コード側に新カード T9（命名違反 16 件の改名とリポジトリ全体の `verify_test_naming.py --strict` 終了コード 0 の最終確認。`depends_on: [REQ-436-T2, REQ-436-T4]`、所有はテスト 7 ファイル）が追加された。反映: (1) DAG に T9 を追加（T2・T4 → T9、T9 → T12 のハード依存、T9 → V の閉鎖段階の辺）。(2) T12 の `depends_on` と閉鎖段階の前提 CS-1 を T1〜T9 に拡張（T13・T14・T15 は T12 経由で推移的に継承）。(3) カード数は 15 枚（コード側 T1〜T9、文書側 T10〜T15）。文書側カード T10〜T15 のカード数・所有ファイル（SPEC、REQ-396、REQ-429、`.agents/context.md` の4つ）は変わらず、T9 の所有ファイル 7 つ（テストの名前だけを変える）は文書側のどのファイルとも重ならない。
- **ステータス**: 設計案（人間の設計レビュー待ち。承認前に正本仕様・文脈ファイル・既存PBIは一切変更しない）。Q1〜Q7 の決定は承認済みの入力として扱う
- **基準コミット**: list と prod 収集の基準 `795d7e2`（本リビジョン時点の HEAD。件数は `f2f3bf0` と同一であることを確認済み）、Gate 3 時間の基準 `f2f3bf0`（再利用。再計測しない）

---

## 1. 目的・読者・意味の変更

### 1.1 目的
1. `docs/specs/SPEC_TEST_ARCHITECTURE.md` に E2E の責務（2レーン・代表2幅・`test.step` ルール）と予算（MUST）を明記し、「新しい検証をどこに置くか」の判断基準を正本仕様に持たせる（根本原因: 正本仕様の不在）。
2. `.agents/context.md` の Gate 3 記述と SPEC §6 を、実測値と実コマンドに一致させる（AC-13）。
3. REQ-396・REQ-429 の受け入れ基準が REQ-436 の再編後の E2E 構成に対して見直されるよう、見直しの要求と基準構成を両PBIに記録する（AC-17）。
4. REQ-396 の「全 spec に共通 WS 遮断」要求に対し、レーンB を明示的な例外として正本仕様と REQ-396 に残す。

### 1.2 読者
- 開発者・エージェント（dev-design が新しい E2E 検証の置き場所を決める。dev-task が `test.step` に追記する）。
- tester-reviewer / doc-reviewer（予算・コマンド・実績値の一致を確認する）。
- REQ-396 / REQ-429 を後から着手する設計者（再編後の基準構成を読む）。

### 1.3 保持する既存の意味（変更禁止）
- SPEC §1 設計原則、§2 Seam Map（境界A〜J）、§3、§5.2、§5.3、§7、§8.2〜§8.5（Gate 2 予算・FE/BE 実績）。AC-11 の FE 予算（中央値 ≤ 125秒・最大 ≤ 140秒）は一文字も変えない。
- §5.1 の `frontend/e2e/prod/` の説明（圧縮なし静的サーバ・`testIgnore: ['**/prod/**']`）の意味。表現の追記は可、意味の変更は不可。
- REQ-396 / REQ-429 の既存 AC 本文は書き換えない（見直し要求と基準構成を追記するだけ。履歴を失わない）。

---

## 2. 影響範囲（SSoT 影響分析）

`doc_mapper.py docs/specs docs/backlog/pbi/active/REQ-436.md` は「対応文書なし」を返した。リビジョンで同じヘルパーを `docs/specs/SPEC_TEST_ARCHITECTURE.md` と `.agents/context.md` を対象にも実行し、3 件とも「対応文書なし」（exit 0）だった（保存先: `docs/logs/REQ-436/audit/doc-map.txt`）。ヘルパーは `docs/specs` 内の Markdown の frontmatter（`related_paths`・`tags`）との照合だけで判定するため、この結果は「影響なし」の証明ではなく、影響先は PBI の Surface・Related と実読で確定した（下表）。PBI の Surface・Related と実読で次の影響先を確定した。

| # | 文書 | 影響 | 担当カード |
|---|---|---|---|
| 1 | `docs/specs/SPEC_TEST_ARCHITECTURE.md` | §4.1（§4.1.8 残存リスクを含む）新設、§4 表と注記、§5.1 ツリー、§6 Gate 3、§8.1 適用範囲、§8.6/§8.7 新設、ヘッダー（T12 だけが所有） | T10 / T11 / T12 |
| 2 | `docs/backlog/pbi/active/REQ-396.md` | 見直し要求・基準構成・レーンB例外 | T13 |
| 3 | `docs/backlog/pbi/active/REQ-429.md` | 見直し要求・基準構成 | T14 |
| 4 | `.agents/context.md` | Gate 3 見出し・コマンド・実績、レーンB、退避レーン削除、`test.step` 参照 | T15 |
| 5 | `README.md` | **本 PBI の対象外**（2026-11-21 ユーザー決定。PBI Surface 外）。変更しない。どのカードも所有しない | なし |
| 6 | `.agents/verification.json` | Gate 3 コマンドの正。機械設定のため code 側カードの所有。**文書側は読むだけ**（整合確認の対象） | code 側 |
| 7 | `scripts/run_e2e.py` | Gate 3 の実体。code 側所有。文書側は読むだけ | code 側 |
| 8 | `docs/specs/SPEC_COMMON.md` | E2E の記述は L473 の hover 契約参照のみ。変更なし（REQ-436 Related に挙がるが影響なしと確認） | なし |

PBI の Surface には `docs/backlog/pbi/active/REQ-396.md` と `docs/backlog/pbi/active/REQ-429.md`（[2026-11-21 ユーザー承認]。PBI L13。AC-17 が要求する追記の対象で、T13・T14 が所有する）、`frontend/playwright.config.ts`、`frontend/playwright.system.config.ts`（新規）、`scripts/run_e2e_system.py`（新規。2026-11-21 ユーザー承認で追加）が含まれる。これらの設定・スクリプトはコード側カードの所有で、文書側は読むだけである（上表の #6・#7 と同じ扱い）。文書側の所有ファイルは SPEC、REQ-396、REQ-429、`.agents/context.md` の4つだけである。文書側のどのカード（T10〜T15）も `frontend/e2e/fixtures/` 配下のファイル（ハーネス）を所有しない。コード側設計 `docs/design/REQ-436.md` では、ハーネスファイル（`headerMenuHarness.tsx`、`header-menu-harness.html`）は T2 の条件付き所有（変更が必要な場合のみ）である。SPEC §5.1 のツリーに `fixtures/` を書くのは実体の記述であり所有ではない（T12 は読むだけ）。

---

## 3. 設計判断と代替案

| ID | 判断 | 採用 | 代替案と不採用理由 |
|---|---|---|---|
| D1 | SPEC の置き場所 | §4 の下に **§4.1「E2E の2レーン構成と配置規約」** を新設（既存の §5〜§8 の番号と他 PBI からの参照を動かさない） | 新章 §9 を足す: E2E の比率表（§4）と離れ、読み手が二箇所を往復する。§番号の繰り下げ: REQ-394/396 等が §6・§8 を参照しており壊れる |
| D2 | 予算の置き場所 | §8 に **§8.6（E2E 予算）** と **§8.7（E2E 実績）** を新設し、§8.1 の「Gate 3 は対象外」を「Gate 3 は §8.6」に直す | §4.1 に数値を書く: 数値は人間確定値で更新頻度が異なり、§8 に予算が集まる既存構造（§8.2）と不整合になる |
| D3 | レーンB の隔離方式 | **専用ディレクトリ + 専用 Playwright 設定 + 専用ラッパー**（prod と同型）。既定設定は `testIgnore` で除外 | タグ（`@laneb`）+ `--grep-invert`: Gate 3 に混入しても `--list` が数えてしまい、AC-7「実行一覧に 0 件」を構造で保証できない |
| D4 | レーンB の実行契機 | 下記 §4.2 の**広い5契機**（API/DB の変更、Frontend の API/WS クライアント・Vite proxy の変更、Backend の起動構成の変更、E2E 基盤の変更、リリース前。2026-11-21 承認）。該当の判定は設計フェーズで行い、設計書に「レーンB: 要／不要」と書く。**本 PBI の判定は「要」（契機4）**。判定の正は `docs/design/REQ-436.md`（architect が記録）で、本書 §4.2 末尾が参照する | 毎 PBI で実行: Gate 3 を長くし REQ-436 の目的に反する。リリース前のみ: API 契約のずれを開発中に見逃す。定期実行のみ: 実行主体が定まらない |
| D5 | 件数の数え方 | 既定 `playwright.config.ts` の `npx playwright test --list`（レーンB・prod を含まない） | レーンB込み: レーンB の固定枠 3〜5 が予算を食い、上限の意味が曖昧になる |
| D6 | `test.step` の段数 | 親 `test()` 1 件あたり **6 step 以下** を規範に含める。ただし 6 は目安で、E2E 衛生検査は超過を警告（`E2E_STEP_LIMIT_EXCEEDED`）として報告する。超えてよいのは、その機能の SPEC の節に例外として、ユーザーの承認日と理由（その親 `test()` にこれ以上安全に分けられる切り口がなく、ケース数予算を維持するため）を記録した場合に限る。記録済みの例外は Settings Desktop（REQ-365/AC-1）の親（8 step）と Settings Mobile（REQ-365/AC-2 mobile）の親（14 step）の2つ（2026-11-21 ユーザー承認） | 上限なし: 共通ルール（`~/.claude/rules/testing.md`「at most 6 steps per `test()`」）と共通検証（`workflow_validator.py` の `E2E_STEP_LIMIT_EXCEEDED`、MAX_STEPS_PER_TEST = 6）が 6 を上限とする。回帰ケースを 1 つの親に詰め込む再編が警告を量産する（§12 の未解決事項 U3 参照） |
| D7 | `@critical` の扱い | レーンA の全テストに付ける恒久タグ。Gate 3 は `--grep @critical` | 付けない: 通常 Gate 3 とレーンA の一致が構造で保証されない |
| D8 | SPEC を先行確定するか | **先行確定（spec-first）**: T10・T11 は人間承認直後に着手し、実績値・ツリー・コマンド実体の同期（T12 以降）はコード完了後 | 全てコード完了後: SPEC が実装の後追いになり、エンジニアが規則を参照できない |
| D9 | AC-10 の検索範囲 | **承認済み（2026-11-21、architect の Q4）**: 検索範囲は `frontend/`、`scripts/`、`.agents/`、`docs/specs/`、`README.md`（`docs/` の履歴・PBI・設計は対象外。PBI AC-10 と同文）。文書側は、自分が編集する SPEC・context に退避タグの文字列を**書かない**ことで満たす（`README.md` は PBI の検索範囲に含まれるが本 PBI では編集しない。2026-11-21 のユーザー決定） | リポジトリ全体: PBI・計画書・監査記録・設計書・カードに履歴として当該文字列が残るため 0 件にできない |

---

## 4. 共有契約（コード側設計との突き合わせ対象）

文書の本文が依存する値。SC-1・SC-2 のレーンB 名称・`testIgnore` は、リビジョン時（Coordinator の統合）にコード側設計（`docs/design/REQ-436.md` §3、`REQ-436-T1.md`、`REQ-436-T8.md`）の名称へ揃え済みである（名称不一致による停止条件は置かない）。承認後にコード側が名称を再変更した場合だけ、Coordinator が一方へ揃える。予算の数値は 2026-11-21 にユーザーが確定した（総ケース数 40 件以下、Gate 3 の中央値 60 秒以下・最大 75 秒以下。出典 `docs/logs/REQ-436/audit/budget-decision.md`）。実績の数値（件数・秒）は計測記録からカードが転記する。

### 4.1 契約表

| ID | 内容 | 値（コード側設計と整合済み） | 確定責任 | 依存カード |
|---|---|---|---|---|
| SC-1 | レーンB の配置・設定・コマンド | `frontend/e2e/system/`、`frontend/playwright.system.config.ts`、`backend\.venv\Scripts\python scripts/run_e2e_system.py` | コード側設計 | T10, T12, T15 |
| SC-2 | 総ケース数の定義 | 既定 `frontend/playwright.config.ts` の `npx playwright test --list`。`system/` と `prod/` は既定設定の `testIgnore`（`['**/prod/**', '**/system/**']`、コード側 T1）で除外し数えない | コード側設計（`testIgnore` の実装） | T10, T11 |
| SC-3 | タグ | レーンA 全件に `@critical`（恒久）。`scripts/run_e2e.py` が `--grep @critical` を適用。移行用の一時タグは削除済み | コード側 | T10, T12, T15 |
| SC-4 | Gate 3 時間の定義 | `scripts/run_e2e.py` の開始から終了までの wall（Vite 起動・終了を含む）。3 回連続、中央値と最大。CPU 負荷の有効性規則は §8.2 と同じ（前後平均 60% 超は無効） | 計測側（AC-1 計測担当）と整合 | T11, T12, T15 |
| SC-5 | 記録の置き場所 | AC-1 計測: `docs/logs/REQ-436/measurement/`（ファイル名は計測側が決める）。予算の人間確定記録: `docs/logs/REQ-436/audit/budget-decision.md`（作成済み、2026-11-21）。AC-8 対応表: パスはコード側が確定 | Coordinator / コード側 | T11, T12, T13, T14 |
| SC-6 | 最終 E2E 構成の事実 | ファイル一覧・ケース数・レーンB のシナリオ名は、コード完了後に `git ls-files frontend/e2e`・`npx playwright test --list`・レーンB の `--list` から T12 が読み取る | コード完了時の実体 | T12, T13, T14 |
| SC-7 | レーンBの遮断位置（PBI AC-3、2026-11-21 ユーザー承認） | 遮断は外部AI・画像生成サービス（ComfyUI :8188、LM Studio :1234）と Manager（:8899）の直前だけ。これ以外の箇所は遮断しない。Frontend→Backend の HTTP・WebSocket と Backend→DB は実物 | コード側設計（`docs/design/REQ-436.md` L58 と一致を確認済み） | T10 |

### 4.2 レーンB の実行契機（SPEC §4.1.3 に載せる内容と根拠）

次のいずれかに該当する PBI は、通常の Gate 3 に加えてレーンB を実行し、結果を検証記録に残す。**広い5契機をユーザーが承認した（2026-11-21、architect の Q7）。** 文書側の T10 §4.1.3 とこの節は同じ5契機である。

1. API / DB の変更（API 契約: OpenAPI スキーマ、ルーターの入出力、WebSocket メッセージ種別。DB: モデル・スキーマ・マイグレーション）。
2. Frontend の API/WS クライアント（`api/client.ts`、`systemWsService` 等）または Vite proxy の変更。
3. Backend の起動構成の変更。
4. E2E 基盤の変更（レーンB 自体、`scripts/run_e2e*.py`、Playwright 設定）。
5. リリース前（リリース用のタグ付け・ブランチ統合の前）。

**根拠**: レーンB が検出するのは Frontend・Backend・DB の間の契約のずれで、UI の変更だけの PBI では起きにくい。毎回実行すると一時DB とバックエンドの起動で Gate 3 が長くなり、REQ-436 の目的に反する。一方、契約変更を Gate 2 のモック（境界F・G）だけで通すと、双方が同じ誤りを持つ限り検出できない。

**本 PBI へのレーンB 要否の適用（判定の記録）**: REQ-436 は契機4（E2E 基盤の変更: レーンB 自体の新設、`scripts/run_e2e*.py`・Playwright 設定の変更）に該当する。したがって、閉鎖時の検証でレーンB は **要（REQUIRED）** である。判定は architect の `docs/design/REQ-436.md` に記録される（architect が並行して追記中。Coordinator は統合時に、その記載が存在し本節と一致することを確認する）。本書は判定を独自に下さず、その記録を参照する。SPEC 本文には PBI 固有の判定を書かない（SPEC §4.1.3 は一般規範だけ。T10 §3.4）。

### 4.3 レーンA の対象列挙（SPEC §4.1.2 に載せる内容）

jsdom で検証できない物理挙動のみ: ① `position: sticky` の追従と実スクロール、② オーバーレイの重なり・ヒットテスト、③ dnd-kit の物理ドラッグ&ドロップ、④ 実タッチ操作・スワイプの座標移動、⑤ 実ポインター移動によるホバー継続（`[REQ-346/AC-2] A4 hover continuity` 相当。ブリッジとモニターの水平位置の差 1px 以下）、⑥ 横溢れ防止（`document.body`・コンテナのはみ出し）、⑦ 実ブラウザの計算スタイル・寸法（タップ領域 44×44px など）、⑧ ブレークポイントによる Desktop/Mobile の構造差とボトムシート。

例外（2026-11-21 承認、architect の Q2）: `serverManager.spec.ts`（Manager UI ↔ 専用サンドボックスの疎通）はレーンAに残す。物理挙動ではないが、Manager の HTML/JS が `frontend/src` 外で Vitest の対象にできないため。この spec もユーザーの :8000 のバックエンドと実DB に依存しない。SPEC §4.1.2 に明示的な例外として記載する（T10）。他の HTML ハーネス・サンドボックスの許可先は REQ-396 の隔離規定で定める。

---

## 5. SPEC_TEST_ARCHITECTURE.md 改訂計画

最終文言は各カード（T10〜T12）が持つ。本節は「どこを・何に」変えるかの設計で、カード本文と矛盾した場合は本節の契約を優先してカードを直す。

| 節 | 現状（行は設計時点） | 改訂後の意味 | カード |
|---|---|---|---|
| ヘッダー L3-L9 | v2.3・REQ-394 完了同期 | v2.4（正式確定）。ステータス「正式確定 (REQ-436 完了同期)」、最終更新、関連 PBI に REQ-436 を追記。ヘッダー全体は T12 が一度だけ確定する（T10・T11 は編集しない。T12 の完了までヘッダーは 2.3 のまま） | T12 |
| §4 表 L55・注 L59 | E2E「Desktop/Mobile両対応」「~1.2秒 (2 tests)」。注は E2E の実績を REQ-356 時点と記す | E2E 行をレーンA・代表2幅・実測値に。注から E2E を外す（実績は §8.7） | T12 |
| **§4.1（新設）** | なし | 判断表、レーンA（serverManager の明示的な例外を含む）、レーンB（広い5契機）、代表2幅（`prod/` は対象外）、`test.step` ルール、prod の維持、WS 遮断の例外、**§4.1.8 既知の残存リスク（物理検証の縮小）** | T10 |
| §5.1 ツリー L83-L85 | `stickyHeader.spec.ts` 1 件のみ（実際は 11 spec） | 完了時点の実ファイル構成に同期（レーンB・prod・fixtures を含む）（持ち越し 4） | T12 |
| §6 表 L128・※1 L130・局所実行 L137-L138 | Gate 3「~1.2秒 (Headless 2 workers)」 | レーンAのみ・実測値（中央値・最大・件数・計測日）。※にレーンB の専用コマンドと契機。局所実行の記述を実装に合わせる | T12 |
| §8.1 L235 | 「Gate 3 … は対象外」 | 「Gate 1・局所実行は対象外。Gate 3（E2E）は §8.6」 | T11 |
| **§8.6（新設）** | なし | E2E 予算（MUST）。**数値は人間確定値** | T11 |
| **§8.7（新設）** | なし | E2E 実績（AC-5 の計測。計測日・環境・記録の出典） | T12 |
| §8.2〜§8.5 | Gate 2 予算・実績 | **変更しない**（AC-11） | 全カードで保持確認 |

### 5.1 §4.1 の規範の骨子（MUST の一覧）
- E2E はレーンA・レーンBの2つだけ（MUST）。論理検証（`transform` 文字列一致・閾値・モーダル内状態分岐・リクエスト組み立て）は E2E に置かない（MUST NOT）。
- レーンA: 物理挙動のみ、通信境界はモック応答、実バックエンド・実DB に依存しない、通常 Gate 3 が実行するのはこのレーンだけ、全件 `@critical`（MUST）。
- レーンB: 実ブラウザ↔実バックエンド↔一時DB、外部AI・画像生成サービスと Manager（:8899）の直前**だけ**遮断（PBI AC-3。これ以外は遮断しない）、3〜5 シナリオに固定、Gate 3 に含めない、専用コマンド、実行契機は §4.2 の5契機。:8000 のユーザープロセスと本番DBを使わない（MUST NOT）。
- 代表ビューポートは `1280x800` と `375x667` のみ。幅条件による `test.skip` は禁止（MUST NOT）。対象は `frontend/e2e/` 直下（とレーンB）で、`frontend/e2e/prod/` は本番バンドル用の別設定のため対象外（承認済み、PBI AC-6 と同文）。
- 既知の残存リスク（承認済み、architect の Q6）: 中間幅（640〜1279px）、低い高さ（280/360/450px）、折り返しヘッダー（700x900）の物理検証が E2E から外れる。配置計算は Vitest に残り、ブレークポイント境界付近の CSS の退行は E2E で検出できなくなる。SPEC §4.1.8 に記載する（T10）。
- 新しい E2E 検証は、機能ごとの既存の親 `test()` に `test.step` として追加する（MUST）。回帰ケース（`RT-*`）を新しい独立 `test()` にしない（MUST NOT）。独立した `test()` の新設は、親が存在しない新機能の最初の1件、または親に入れられない契約差（幅・fixture）がある場合だけで、理由を設計書とテスト配置計画に書く。
- `prod/` はレーンA・B のどちらでもなく、予算にも数えない。本規定では変更せず、spec 一覧・テスト名・`playwright.prod.config.ts` による収集設定・件数を維持する（持ち越し 3 / AC-16）。
- レーンB は REQ-396 の共通 WS 遮断の唯一の明示的例外（持ち越し 1）。ただし Gate 3 には含まれず、レーンA が遮断を省く根拠にならない（MUST NOT）。

### 5.2 §8.6 の骨子
- 表: 総ケース数 ≤ **40 件**、Gate 3 wall 中央値 ≤ **60 秒**・最大 ≤ **75 秒**（MUST。2026-11-21 ユーザー確定）。レーンB シナリオ 3〜5（MUST）。通常 Gate 3 の実行一覧にレーンB が 0 件（MUST）。
- レーンB の wall: 上限・目安は設けず、実績の記録だけを行う（2026-11-21 ユーザー決定。時間による FAIL 判定をしない。SPEC §8.6・§8.7 に秒数の目安を書かない）。
- 規則: 3 回連続・中央値と最大で判定・§8.2 の CPU 有効性規則を準用・超過は FAIL で設計へ戻す・予算を暗黙に緩めない・改訂は人間レビュー経由・件数の増減は PBI が宣言した分だけ（§8.2 と同じ書式）。
- 確定値の出典: `docs/logs/REQ-436/audit/budget-decision.md`（決定者はユーザー、2026-11-21。git 管理外のため、数値は SPEC 本文に残す）。根拠は AC-1 の計測（`docs/logs/REQ-436/measurement/ac1-measurement.md`: 371 件、Gate 3 中央値 170.3 秒・最大 183.0 秒）。計画書の初期案（35〜50 ケース以下）は参考で、SPEC には書かない。

---

## 6. REQ-396 への文書改訂（T13）

### 6.1 持ち越し 1: 共通 WS 遮断の例外
- 衝突: REQ-396 Requirement 1（L44）と AC-2（L56）は「アプリを読み込む全 spec」へ共通遮断を要求する。レーンB は WebSocket 通知の実反映を検証するため、`/api/ws` を実バックエンドへ接続させる必要がある。
- 解決: SPEC §4.1.7 に、レーンB（`frontend/e2e/system/`）を唯一の明示的例外として記載する。REQ-396 には「適用対象はレーンA。AC-1・AC-2 の対象 spec にレーンB は含めない」と追記する。

### 6.2 持ち越し 2: 置換される基準（REQ-396 の AC 対応）
| REQ-396 | 内容（要旨） | REQ-436 による影響 | 区分 |
|---|---|---|---|
| AC-3（L57） | ローカル BE 稼働中に `run_e2e.py` が「全 spec の全ケース」を実行し失敗 0 | Gate 3 はレーンAのみを実行する。対象集合が変わる | **置換**（REQ-436 の AC-5 と AC-15 の稼働中側） |
| AC-4（L58・必須） | BE 停止中に同上。:8000 停止はユーザーに依頼、確認できなければ pending | 同上。pending 規則は REQ-436 の AC-15 が同じ形で引き継ぐ | **置換**（REQ-436 の AC-15 の停止中側）。pending 規則は維持 |
| AC-5（L59） | 既存ケースのアサーション・件数が不変 | REQ-436 が件数・構成を変える（PBI Requirement 5 でユーザーが不適用を判断済み） | **置換**（基準を REQ-436 完了時のケース集合へ。起点は REQ-436 の AC-8 対応表） |
| AC-1 / AC-2 | 全 spec への共通遮断・静的照合 | 対象がレーンAの spec に絞られる。レーンB は例外 | 対象限定 |
| AC-6 / AC-7 / AC-8 | 退行注入・警告・正常時無警告 | 対象がレーンA。基準ケース ID が変わる | 対象限定＋基準変更 |
| AC-9 / AC-10 | SPEC §6 の隔離 MUST・「実サービス/実DBへの依存を許す例外にならない」 | REQ-436 の §4.1 が Gate 3＝レーンAのみ・レーンBは Gate 3 外と先に規定する。AC-10 は「Gate 3 に対する例外がない」と読む必要がある | 文言見直し |
| AC-11 / AC-12 | 文書レビュー・変更範囲限定 | 基準の SPEC が「REQ-394 完了同期後」から「REQ-436 完了同期後」へ変わる | 基準変更 |

### 6.3 追記位置
`docs/backlog/pbi/active/REQ-396.md` の「統合レビュー記録（2026-10-26）」（L106）の直後・「旧要求の履歴」（L108）の直前に、新しい見出しを1つ挿入する（履歴は現行の指示ではないため、その前に置く）。既存の AC 本文・frontmatter・Status は変更しない。

---

## 7. REQ-429 への文書改訂（T14）

| REQ-429 | 内容（要旨） | REQ-436 による影響 | 区分 |
|---|---|---|---|
| AC-1 | 失敗箇所 `headerHoverCard.spec.ts` 113 行付近の調査 | 統合により行位置・親 `test()` が変わる | 参照更新 |
| AC-2（L38） | 全件 10 回連続。全幅（640x800・768x1024・1024x768・1280x800 等） | 幅が代表2幅になり、Gate 3 はレーンAのみ | **置換**（当該テストが実行される代表幅、Gate 3 10 回連続） |
| AC-3 | 当該 spec 単独 `--repeat-each=10`（全幅・全テスト） | 同上 | **置換** |
| AC-4 | 実ポインター・カードが開いたまま・ブリッジ差 1px 以下・許容値を緩めない | REQ-436 の AC-14 が同じ強さで維持を要求 | **維持**（基準として継承） |
| AC-5 | 製品側を壊して失敗することの確認 | 変更なし | 維持 |
| AC-6（L42） | 件数基準（REQ-427 検証時の 314 passed / 30 skipped）を減らさない・4幅を維持 | REQ-436 では適用しない（PBI Requirement 5）。基準が失効する | **置換**（REQ-436 完了時の構成を基準に） |
| AC-7 | 製品側原因なら製品を修正 | 変更なし | 維持 |

追記位置: `docs/backlog/pbi/active/REQ-429.md` の末尾（`- **Design doc**` の行の後）に新しい見出しを追加する。既存本文・frontmatter は変更しない。

### 7.1 REQ-436 の計測失敗の記録（T14 が事実として追記する）
- 事実（出典 `docs/logs/REQ-436/measurement/ac1-measurement.md` §2.1。git 管理外）: REQ-436 の整理着手前の Gate 3 計測（3回連続、2026-11-21）の 3 回目で、`frontend/e2e/headerHoverCard.spec.ts` の L162 のテスト `[REQ-346/AC-2] A4 hover continuity ... @1024x768` が、L179 の `expect(Math.abs(bridge.x - m.x)).toBeLessThanOrEqual(1)` で失敗した。受け取った値は 13.21875 px、許容値は 1 px。1 回目・2 回目は全件成功（各 341 passed, 30 skipped）、3 回目は 1 failed, 340 passed, 30 skipped。
- REQ-429 の既存記録（@1280x800、113 行付近、6.6px）とは幅・行位置・値が異なるが、検査は同じ。REQ-436 PBI の Inferred points が、再発時は REQ-429 の記録に事実を追記するよう定めている。
- 書き方: 事実の記録とする。原因の推定、弁明（負荷のせい等）、許容値の緩和を示唆する表現を書かない。「記録は原因を特定していない」と明記する。T14 のカード本文（§3.2）に固定の文面を持たせる。
- 備考: 「L162」はテスト（`test()`）の開始行で、失敗した検査は L179 である。両方を書く。

---

## 8. `.agents/context.md` 改訂計画（T15）

| 現状（行） | 改訂後 |
|---|---|
| L28 見出し「Gate 3 … (実ブラウザ描画・スクロール / ~1.2秒)」 | 「(レーンA: 実ブラウザの物理挙動 / 実績 中央値 X秒・最大 Y秒、N ケース、計測日。予算は SPEC §8.6)」。X・Y・N・計測日は AC-5 の記録から転記 |
| L29-L30 コマンド | `scripts/run_e2e.py`（`@critical`＝レーンAのみを実行）。`verification.json` の Gate 3 `command_argv` と一致させる。直接実行の注意書きは維持 |
| （新規）レーンB | 専用コマンド（SC-1）、Gate 3 に含めない、実行契機は SPEC §4.1.3 |
| （新規）退避レーン削除 | 移行用の一時タグは削除済みで、退避レーン用の実行経路はない（REQ-436/AC-10）。※当該タグの文字列そのものは書かない |
| （新規）prod | `frontend/e2e/prod/` は本番バンドル専用で Gate 3・レーンA/B の外 |
| L35 テスト配置 | 実ブラウザE2E を `frontend/e2e/`（レーンA）と `frontend/e2e/system/`（レーンB）に分け、新しい検証は親 `test()` の `test.step` に追加する旨と SPEC §4.1 への参照 |

`README.md` は PBI の Surface 外で、2026-11-21 にユーザーが対象外と決定した。T15 は README を編集しない（README L99-L100 の陳腐な「~1.2秒」は本 PBI では直さない）。

---

## 9. prod の維持・検証計画（持ち越し 3 / AC-16）

- 方針: `frontend/e2e/prod/` と `frontend/playwright.prod.config.ts` は「変更しない・整理前と同じ結果であることを確認する」対象（PBI Requirement 3＝`docs/backlog/pbi/active/REQ-436.md` L36、AC-16＝同 L60）。
- **解消済み（architect の Q3、2026-11-21）**: AC-6 と `prod/` の衝突。PBI の AC-6（同 L50）が「対象は `frontend/e2e/` 直下。`frontend/e2e/prod/` は本番バンドル用の別設定のため対象外。`prod/` は AC-16 で不変」と明記した。SPEC §4.1.4・§4.1.6 は同じ意味で書く。
- **解消済み（U13、2026-11-21 ユーザー承認）**: PBI の Surface（同 L13）は `frontend/e2e/`（`prod/` は確認のみ（変更しない）の対象。[2026-11-21 ユーザー承認]） と書く（原文のまま引用）。ユーザーの決定により、`prod/` は**確認のみ（変更しない）の対象**で確定した。これは Requirement 3（L36: `prod/` の収集方法と検証内容を変えない）および AC-16（L60: spec・テスト名・収集設定が変わらない）と一致し、以前の「`prod/` を含む」という表現が持っていた「変更対象」とも読める曖昧さは無くなった。文書カード T10〜T15 は `prod/` 配下のファイルを一切所有せず、編集しない（`frontend/e2e/prod/` と `frontend/playwright.prod.config.ts` は読み取りと `git diff` による不変確認だけの対象）。
- 設計時点の基準（読み取りのみ。テスト実行はしていない）:
  - spec 6 本: `buildGuard.spec.ts` `failure.spec.ts` `generate.spec.ts` `initialJsCompare.spec.ts` `initialJsTransfer.spec.ts` `routes.spec.ts`（`support/` は補助）。
  - `cd frontend; $env:PROD_LABEL='baseline'; npx playwright test -c playwright.prod.config.ts --list` の結果は **39 tests in 6 files**。注: `PROD_LABEL` を指定しないと `initialJsTransfer.spec.ts:11` が例外を投げ、0 件と表示される（収集条件の注意として検証者に伝える）。
  - 基準コミット `795d7e2`（本リビジョン時点の HEAD）。`git diff --quiet f2f3bf0 795d7e2 -- frontend/e2e frontend/playwright.config.ts frontend/playwright.prod.config.ts` は差分なし（exit 0）で、件数（既定設定 371 tests in 11 files、prod 39 tests in 6 files）は `f2f3bf0` と同一。作業ツリーの `frontend/e2e/prod/` と `playwright.prod.config.ts` に未コミット差分は無い（`git status --short` で確認済み）。
- 文書側の確認（カード T10/T12 の検査項目）:
  1. `git diff --exit-code 795d7e2 -- frontend/e2e/prod frontend/playwright.prod.config.ts` が差分なし（spec 一覧・テスト名・収集設定が不変であることの構造的な裏づけ）。
  1b. 収集の確認（読み取り。テストは実行しない）: `cd frontend; $env:PROD_LABEL='baseline'; npx playwright test -c playwright.prod.config.ts --list` が `Total: 39 tests in 6 files`。prod の `--list` は、T10・T12・本書のどこでも `PROD_LABEL=baseline` を付けたこの同一文言で書く（付けないと 0 件になる。U12）。
  2. SPEC §4.1 と §5.1 の prod 記述が上記方針（予算外・不変・件数維持）と一致する。
  3. 件数 39 のままでの PASS 実行（本番 build と `PROD_DIST_DIR` が必要）は tester（コード側検証）の責務。文書は実行を主張しない。

---

## 10. Task Card 構成と依存（DAG）

### 10.1 分割の根拠
- SPEC は1ファイルで、節ごとに内容の性質（規範 / 人間確定値 / 実績同期）と着手可能時期が異なる。同一ファイルの同時所有を避けるため T10→T11→T12 を直列にする。
- T13・T14・T15 は所有ファイルが別で、互いに独立にレビューできる。T12 の確定後に並列にできる。
- コード側カード T1〜T9 は T12 の**ハード依存**である（2026-11-21 決定）。T12 の `depends_on` が T11 と T1〜T9 を持ち、T13・T14・T15 は `depends_on: [REQ-436-T12]` のみを宣言して、コード側の完了を T12 経由で推移的に継承する。
- 上記のカード依存とは別に、**閉鎖段階の前提（CS）**がある。AC-5 の Gate 3 計測記録、AC-15・AC-14 の結果、およびそれらから得る SPEC §8.7・§6・context の実績値は、コード側カード T1〜T9 の完了後に走る最終検証フェーズ（dev-verify）が出す記録で、カードではない。CS が揃うまで該当カードは着手できない（blocked）。CS は `depends_on` に書かず、各カードの入口条件に書く（§10.1 末尾の表）。
- 統合しない理由: T10 と T11 を1枚にすると、人間確定値の待ちが規範文の着手を止める。T13 と T14 を1枚にすると、PBI ごとの見直し基準が混ざり、独立にレビューできない。
- 並列効果の見込み: T13・T14・T15 の3並列（効果の定量見積りは `unknown`）。再作業リスク: T12 が実測値・ファイル構成に依存するため、コード側の変更が遅れると T12〜T15 が待つ。

| ID | change_kind | 所有ファイル | 内容 | 対応 AC | depends_on | 外部条件 |
|---|---|---|---|---|---|---|
| T9（参考。コード側カード。本書の文書カードではない） | code | frontend の 5 テストファイル（`Modal.test.tsx`、`SystemStatusBadge.test.tsx`、`GenerateParallelPreview.test.tsx`、`MobileImageSheet.test.tsx`、`useGeneratePageState.test.tsx`）と backend の 2 テストファイル（`test_comfy_proxy.py`、`test_migrations.py`）。詳細は `REQ-436-T9.md` | 命名違反 16 件の改名（テストの名前だけ）と `verify_test_naming.py --strict` 終了コード 0 の最終確認 | AC-12（コード側） | T2、T4 | 文書側のファイルとの重なりなし。T12 のハード依存。T9 → V は閉鎖段階の辺（V はカードではない） |
| T10 | document | `docs/specs/SPEC_TEST_ARCHITECTURE.md`（本体の §4.1 だけ。ヘッダーは編集しない） | 2レーン・代表2幅・`test.step`・prod・WS 例外・serverManager 例外・5契機・残存リスク（§4.1.8） | AC-3、AC-6（文書側。`prod/` 除外）、AC-16（文言）、AC-7（コマンド文言） | なし | 人間の設計承認、SC-1〜SC-3 の確定 |
| T11 | document | 同上（§8.1・§8.6） | E2E 予算（MUST）。数値は確定値 | AC-2、AC-1（記録参照）、AC-11（保持） | T10 | 人間確定値は**確定済み**（`docs/logs/REQ-436/audit/budget-decision.md`、2026-11-21。40 件・60 秒・75 秒） |
| T12 | document | 同上（§4 表・§5.1・§6・§8.7・ヘッダー全体の確定） | 実績・ツリー・コマンドの同期 | AC-13（SPEC 側）、AC-1、AC-5（記録参照）、持ち越し 4 | T11、T1、T2、T3、T4、T5、T6、T7、T8、T9（カード依存） | **閉鎖段階の前提 CS-1**: dev-verify の AC-4・AC-5 の記録（`docs/logs/REQ-436/measurement/`）が存在するまで blocked。カード依存ではない（Coordinator が記録のパスを伝える） |
| T13 | document | `docs/backlog/pbi/active/REQ-396.md` | 見直し要求・基準構成・レーンB 例外 | AC-17 | T12（T1〜T9 は T12 経由で推移的に継承） | **閉鎖段階の前提 CS-2**: dev-verify の AC-15 の結果（PASS か pending と理由）。完了日・基準コミット・AC-8 対応表のパスと合わせて Coordinator が伝える。カード依存ではない |
| T14 | document | `docs/backlog/pbi/active/REQ-429.md` | 見直し要求・基準構成 | AC-17 | T12（T1〜T9 は T12 経由で推移的に継承） | **閉鎖段階の前提 CS-3**: コード側の検証フェーズ（dev-verify）の AC-14 の確認結果。完了日・基準コミット・対応表のパス・再発有無と合わせて Coordinator が伝える。カード依存ではない |
| T15 | document | `.agents/context.md` | Gate 3 記述・レーンB・退避レーン削除 | AC-13（context 側）、AC-10（文書側） | T12（T1〜T9 は T12 経由で推移的に継承） | 固有の CS なし。値は SPEC（T12 が CS-1 を満たして確定）から転記する（`verification.json` の最終形は T1〜T9 の完了で満たされる） |

文書カードは T10〜T15 のみ。コード側カードは `docs/backlog/task/active/REQ-436-T1.md` 〜 `REQ-436-T9.md`（dev-design 所有。T9 は 2026-11-21 ユーザー承認で追加した命名の改名カードで、`depends_on` は T2・T4。所有はテスト 7 ファイルで、文書側の所有ファイルと重ならない）で、本書の所有外。外部条件の対応づけ（Coordinator が確認する）: 「コード側設計の承認」= `docs/design/REQ-436.md` の承認。コード側カード T1〜T9（レーンA 整理は T1〜T7、レーンB は T8、命名の最終確認は T9）の完了は外部条件ではなく **`depends_on` によるハード依存**で、T12 が直接、T13・T14・T15 が T12 経由で持つ。

**閉鎖段階の前提（CS-1〜CS-3）**: 次は最終検証フェーズ（dev-verify。T1〜T9 の完了後に実行）の出力で、カードではなく、`depends_on` にも書かない。該当カードは CS が揃うまで blocked とし、Coordinator が記録のパスを入口条件として渡す。

| ID | 内容（出力元） | 満たす証跡 | 待つカード |
|---|---|---|---|
| CS-1 | AC-4（`--list` 件数）・AC-5（正式な Gate 3 の 3 回連続の計測。中央値・最大・各回の秒数・計測日・環境・CPU 負荷）の記録。AC-13 の値（SPEC §8.7・§6・`.agents/context.md`）はこの記録から得る | `docs/logs/REQ-436/measurement/` 配下の記録（ファイル名は Coordinator が伝える） | T12（T15 は T12 経由） |
| CS-2 | AC-15（バックエンド稼働中と停止中の Gate 3 の結果。PASS か pending と理由） | dev-verify の AC-15 の記録 | T13 |
| CS-3 | AC-14（ホバー継続の検証の統合後の位置と許容値の確認） | dev-verify（コード側検証）の AC-14 の確認記録 | T14 |

依存を満たす証跡: カード依存は各コード側カードの完了と、T12 が読む `git ls-files frontend/e2e`・`--list`（SC-6）。閉鎖段階の前提は上表の記録の実在。これは `docs/design/REQ-436.md` の DAG（`T1 & T2 & T3 & T4 & T5 & T6 & T7 & T8 & T9 --> V`（T2 → T9、T4 → T9 を含む）、`V --> D[doc-architect T10〜: AC-13 実績値の反映]`）と同じ順序である（AC-13 の値は dev-verify の計測後に反映する）。

```mermaid
flowchart TD
    H[予算値の確定 AC-2: 確定済み 2026-11-21]
    CD[コード側設計の承認: SC-1〜SC-3 確定]
    C1[コード側カード T1〜T8 の完了: レーンA 整理 T1〜T7、レーンB T8]
    C9[コード側カード T9 の完了: 命名の改名と --strict 終了コード 0 の確認。depends_on は T2・T4]
    V[dev-verify 最終検証: AC-4/5/14/15 の記録 CS-1〜CS-3]
    T10[T10 SPEC 4.1 新設]
    T11[T11 SPEC 8.6 予算 MUST]
    T12[T12 SPEC 4/5.1/6/8.7 同期]
    T13[T13 REQ-396 見直し]
    T14[T14 REQ-429 見直し]
    T15[T15 context.md]
    CD -.-> T10
    T10 --> T11
    H -.-> T11
    T11 --> T12
    C1 -->|T2・T4| C9
    C1 --> T12
    C9 --> T12
    C1 -.-> V
    C9 -.-> V
    V ==>|CS-1 AC-5 記録| T12
    V ==>|CS-2 AC-15 結果| T13
    V ==>|CS-3 AC-14 結果| T14
    T12 --> T13
    T12 --> T14
    T12 --> T15
```

DAG の深さは T10→T11→T12→T13 の4で、調整リスクの警告水準。依存は実在する（同一ファイルの直列・コード側の完了・実績の参照）ため、深さを下げるために外さない。凡例: 細い実線（`-->`）はカードの `depends_on` だけ（T10 → T11、T11 → T12、C1 → T12・C9 → T12 がコード側カード T1〜T9 とのハード依存（C1 は T1〜T8、C9 は T9）、C1 → C9 は T9 の `depends_on`（T2・T4。辺の注記）、T12 → T13・T14・T15。T13・T14・T15 はコード側の完了を T12 経由で推移的に継承する）。太線（`==>`）は**閉鎖段階の前提**で、dev-verify の記録が存在するまで該当カードが blocked になることを示す。これはカード依存ではなく `depends_on` に書かない（T12 の `depends_on` は T11・T1〜T9 だけ）。破線（`-.->`）は `depends_on` ではない関係で、4 本ある。H → T11 は確定済みの値の参照（既に満たされていて待ちを生じない）。CD → T10 は T10 の外部条件（設計承認。T10 の `depends_on` は空）。C1 → V・C9 → V は検証フェーズがコード側（T1〜T9）の完了後に走る実行順序（V はカードではない。T9 → V の閉鎖段階の辺）。DAG の深さ（文書カード）は T10→T11→T12→T13 の4のままで、コード側に T2→T9→T12→T13 の4（C1→C9→T12→T13）が加わるが、T9 の依存は実在するため外さない。

### 10.2 完了の追跡規則（SPEC を早く完了扱いにしない）
- 各 AC は、該当カードの実装完了と doc-reviewer の独立検証 PASS が揃うまで「文書側 未達」とする。設計書・カードが存在すること、AC 候補文面があることは達成ではない。
- PBI の AC チェックボックスは Coordinator が、コード側 AC（AC-4・5・7・15・16 の実行確認など）の結果と合わせて更新する。文書 PASS だけではコード側 AC を閉じない。
- T12・T13・T14 は、それぞれ CS-1・CS-2・CS-3 の記録が実在しない間は「blocked（未着手）」とする。記録の欠け・不一致は推測で補わず Coordinator へ返す。AC-13 の値の一致は CS-1 の記録と照合して初めて確認できる。
- SPEC の編集範囲は節で分け、同一ファイルを同時に所有しない: T10 = 本体の §4.1 だけ、T11 = §8.6（と参照整合のための §8 見出し・§8.1 の2か所）だけ、T12 = ヘッダー全体（ステータスを含む）・§4 表と注・§5.1 ツリー・§6・§8.7。
- SPEC のヘッダー（バージョン・最終更新・ステータス・関連 PBI）は T12 だけが所有し、T12 の完了で初めて 2.4「正式確定（REQ-436 完了同期）」にする。T10・T11 はヘッダーを編集せず、「反映中」などの仮の印も付けない（T10 がヘッダーを開始することはない）。トレードオフ: T10 完了から T12 完了までの間、SPEC 本体は §4.1・§8.6 を持つがヘッダーは 2.3 のままになり、「反映中」の印が SPEC に残らない。この間の状態はカードの status と Coordinator の記録で追う。T11 の §8.6 が確定値（40 件・60 秒・75 秒）と一致しない場合、または記号・空欄が残る場合は T11 を完了としない。

---

## 11. 文書 AC の対応と検証計画

### 11.1 文書側が担う AC
| AC | 文書側の責務 | カード | 備考 |
|---|---|---|---|
| AC-2 | E2E 総ケース数・Gate 3 時間（中央値・最大）の数値を MUST として SPEC に記載 | T11 | 確定値: 40 件以下、中央値 60 秒以下、最大 75 秒以下（2026-11-21。`budget-decision.md`）。計測（AC-1）と実行確認（AC-4・5）はコード/検証側 |
| AC-6（文書側） | SPEC §4.1.4 が代表2幅と `test.skip` 禁止を規定し、`prod/` を対象外と明記（PBI AC-6 と同文） | T10 | 幅の使用・skip 0 件の確認はコード側 |
| AC-3 | レーンA（対象列挙）・レーンB（専用コマンドと契機）・代表2幅・`test.step` ルール | T10 | 主要 |
| AC-13 | `.agents/context.md` と SPEC §6 の Gate 3 コマンド・実績値を AC-5 の計測と一致 | T12, T15 | 実測値は AC-5 後 |
| AC-17 | REQ-396・REQ-429 に見直し要求と基準構成を追記 | T13, T14 | 主要 |
| AC-16（文書側） | prod の維持を SPEC に明記。カードの検査に不変条件 | T10, T12 | 実行 PASS はコード側 |
| AC-10（文書側） | 文書側が編集する運用文書（SPEC・context）に退避タグを書かない（PBI の承認済み検索範囲は `frontend/`、`scripts/`、`.agents/`、`docs/specs/`、`README.md`。`docs/` の履歴・PBI・設計は対象外。README は本 PBI で編集しない）。context に退避レーンが無い旨 | T10, T12, T15 | 削除自体はコード側 |
| AC-7（文書側） | レーンB の専用コマンドを SPEC に記載 | T10, T12 | 全件 PASS はコード側 |
| AC-1（文書側） | 計測記録の出典・条件を SPEC §8.7 に残す | T12 | 計測はコード/計測側 |
| AC-11（保持） | §8.2 の FE 予算を変えない | T11 他 | 保持確認のみ |
| AC-12 | 文書の UTF-8（BOM なし）・LF（各カードの形式検査）。承認済み（2026-11-21、architect の Q5）: `workflow_validator.py audit-evidence REQ-436 --require-gate intake-wish` の判定は対象外とし、intake 記録は walkthrough への転記と audit-evidence の形式チェックだけを確認する（PBI AC-12 と同文）。文書カードは intake 記録に関与しない | T10〜T15（形式検査のみ） | `verify_test_naming.py --strict` は文書変更で収集が変わらないことの確認 |

### 11.1.1 文書側 AC の根拠カードの一覧（実在するカード ID）
- AC-2: T11。AC-3: T10。AC-13: T12（SPEC 側）・T15（context 側）。AC-17: T13（REQ-396）・T14（REQ-429）。
- 上の 4 AC は文書側の責務のみ。実行・計測を伴う AC-1・4・5・7・15・16 の実行確認は、architect の設計 `docs/design/REQ-436.md`（D5・§11.3）・`docs/design/REQ-436-test-plan.md` とコード側カードが持つ。

### 11.2 検証の観点（doc-verify 用）
1. **意味の整合**: §4.1 の規範と §8.6 の数値・§6 の表現が同じ事実を言うか（レーンB が Gate 3 に無い、予算の数え方が SC-2 どおり、等）。
2. **矛盾（三者）**: SPEC §6 ⇔ `.agents/context.md` ⇔ `.agents/verification.json`。Gate 3 コマンド（`scripts/run_e2e.py`）、「レーンAのみ」、実績値（中央値・最大）、レーンB 専用コマンドの有無が一致する。`verification.json` は読むだけ。
3. **参照の有効性**: 追記した `§番号`、`docs/logs/REQ-436/...`、コマンドのパス、`scripts/run_e2e_system.py`（SC-1 の実在）が実在する。
4. **AC-シナリオ**: 下表。

| AC | 正常系 | 失敗・境界系 | 保持系 |
|---|---|---|---|
| AC-3 | 4 点（レーンA・B・2幅・`test.step`）が §4.1 で読み取れる | レーンB の契機が曖昧（「必要に応じて」）、コマンド未記載は FAIL。レーンA に実バックエンド依存を許す文言があれば FAIL | §1・§2 境界A〜Jと矛盾しない |
| AC-2 | 3 つの数値（40 件以下、中央値 60 秒以下、最大 75 秒以下）が MUST として §8.6 にある | 記号（N・X・Y）・空欄・確定値以外（初期案の 35〜50 など）の残存は FAIL | §8.2 の FE 予算が不変 |
| AC-13 | context と §6 の値が AC-5 の記録と一致 | 「~1.2秒」が運用文書に残る、中央値のみで最大が無いは FAIL | §6 の Gate 1・2 の行が不変 |
| AC-17 | 両 PBI に見直し要求と基準構成 | 基準構成に未記入の値（`{…}`）が残る、置換される AC が未特定は FAIL | 既存 AC 本文・frontmatter 不変 |
| AC-16 | SPEC に prod の維持記述、prod 差分なし | 文書が prod の変更を許す表現は FAIL | `testIgnore` の説明の意味を保持 |
| AC-3（Q6・Q7 反映） | §4.1.8 に残存リスク（中間幅・低い高さ・折り返しヘッダー）、§4.1.3 に5契機 | 残存リスクの欠落、5契機の欠落（Backend 起動構成など）は FAIL | §4.1.4 は `prod/` を対象外と明記 |
| AC-17（REQ-429） | 計測失敗の記録（@1024x768、L162/L179、13.21875 px、許容値 1 px）が事実として書かれている | 原因の推定・弁明・許容値の緩和を示唆する語、数値の不一致は FAIL | 既存 AC・frontmatter 不変 |

5. **エージェントの実試行**: 命令的な振る舞いの文書（§4.1 の配置判断）が実際に使えるかを、1 回の試行で確認する。入力は §4.1 だけ、課題は「新しい検証 3 件（transform 文字列、実スクロール追従、WS 通知反映）を置く層・レーンを答える」。期待: Vitest / レーンA / レーンB。
6. **自動検査**: `python scripts/verify_test_naming.py --strict`（AC-12。文書変更では収集変化なし）、`${GLOBAL_HELPERS}/doc_link_validator.py`（`C:/Users/audih/.claude/skills/agent-tooling-maintenance/helpers/` に実在。読み取り専用の検査。引数は受け付けない: `--help` を渡しても引数は処理されず、リポジトリルートで検査が走る（ソースは `sys.argv` を読まない。2026-11-21 に確認）。検査対象は `docs/`・`.agents/`・ルート直下の Markdown の `file:///` リンクだけで、相対の Markdown リンクは検査しない。リポジトリには本 PBI と無関係な既存の `[FAIL]` が 90 件あり終了コードは 1 になるため、判定は REQ-436 の対象文書（SPEC・context・REQ-396・REQ-429・設計書・カード）に関する `[FAIL]` が 0 件であることで行う（確認時点では 0 件））、`git diff --check`、UTF-8（BOM なし）・LF の確認。

### 11.3 禁止事項の確認（全カード共通）
- 所有外ファイル（`.agents/verification.json`、`scripts/`、`frontend/`、`backend/`、他カードのファイル）を編集しない。
- 状態遷移・commit・archive は行わない。
- 検索で `@legacy-e2e` に相当する文字列を運用文書へ書かない（D9）。

---

## 12. 未解決事項（Coordinator・人間レビューへ）

| ID | 内容 | 根拠 | 提案 |
|---|---|---|---|
| U1（解消済み、= architect Q4） | **AC-10 の検索範囲**。2026-11-21 にユーザーが承認し、PBI の AC-10 に「運用資産（`frontend/`、`scripts/`、`.agents/`、`docs/specs/`、`README.md`。`docs/` の履歴・PBI・設計は対象外）」と記載された。 | `docs/backlog/pbi/active/REQ-436.md` AC-10 | 対応不要。文書側は自分が編集する運用文書（SPEC・context）に退避タグを書かない（D9）。T15 の検索コマンドは README を除く範囲（`frontend scripts .agents docs/specs`）とした（README は 2026-11-21 に本 PBI の対象外と決定）。PBI の検索範囲そのものの最終判定は検証側が PBI 本文で行う |
| U2（解消済み） | **レーンB 配置・コマンド（SC-1）の名称**。`frontend/e2e/system/`・`frontend/playwright.system.config.ts`・`scripts/run_e2e_system.py` で確定（コード側 T1・T8 と一致）。prod は使わない。レーンBの実行契機（Q7）も 2026-11-21 に広い5契機で確定した（§4.2） | REQ-436 L36, L66、`docs/design/REQ-436.md` §3.1 | 対応不要 |
| U3 | **`test.step` の段数上限と予算の整合**。共通ヘルパー `workflow_validator.py` は 1 親 `test()` あたり 6 step 超を `E2E_STEP_LIMIT_EXCEEDED` で警告する（`MAX_STEPS_PER_TEST = 6`、同ファイル L16）。現状は `headerMenuOverlay` 187 件・`settingsResponsive` 78 件（計測側 `playwright-list.txt`）で、回帰の統合先が 6 step に収まらないと親 `test()` が増える | `docs/logs/REQ-436/measurement/playwright-list.txt` の集計 | 予算（40 件以下、2026-11-21 確定）に対し、ケース数の下限が「検証数 ÷ 6」で決まる点が残る。整理が 40 件に収まるかは AC-4 の `--list` でコード側が確認する（文書側は実績を §8.7 に転記するだけ）。上限を 6 より大きくするのは共通 Skill（リポジトリ外）の変更で本 PBI の範囲外 |
| U4 | **`test.step` 失敗時の診断粒度**。step が失敗すると同じ親の後続 step は実行されない。再編で RT-* が1ケースの失敗に連鎖する | Playwright の標準動作 | SPEC に「step タイトルに `[REQ-xxx/AC-n]` を付ける。独立して失敗させたい検証は `expect.soft` を使うか別の親 `test()` にする」と記載（T10 に含めた） |
| U5（解消済み） | **README L99 の同じ陳腐値**（PBI Surface 外） | `README.md` L99 | 2026-11-21 にユーザーが README を本 PBI の対象外と決定。T15 から削除した。README の陳腐値は残る（別 PBI の判断） |
| U6 | **REQ-396 に別の SPEC §6 追記要求（AC-9〜AC-12）が存在**。REQ-436 が先に §4.1・§6 を改訂するため、REQ-396 の後続文書カードは REQ-436 後の SPEC を基準に差分を取り直す必要がある | `REQ-396.md` L95-L104 | T13 の追記に明記済み |
| U7 | **REQ-396 の frontmatter は `ready` のまま** AC の見直しが必要になる | `REQ-396.md` L3 | 状態の扱い（見直し待ちとして扱うか）は Coordinator 判断。文書カードは状態を変えない |
| U8（解消済み、= architect Q2） | `serverManager.spec.ts` は、2026-11-21 の承認によりレーンAに明示的な例外として残す（Manager UI ↔ 専用サンドボックス。:8000 と実DB に依存しない）。`settingsResponsive.spec.ts` と HTML ハーネス spec の分類は AC-8 対応表（コード側）で決める | `REQ-396.md` L31-L33 | SPEC §4.1.2 に serverManager の例外を記載（T10）。その他の許可先は REQ-396 の隔離規定で定める（先取りしない） |
| U10（解消済み、= architect Q3） | **AC-6 と AC-16 の衝突**。2026-11-21 にユーザーが承認し、PBI の AC-6 に「対象は `frontend/e2e/` 直下。`frontend/e2e/prod/` は本番バンドル用の別設定のため対象外。`prod/` は AC-16 で不変」と記載された（`frontend/e2e/prod/generate.spec.ts` L203・L213 の 1000x800・700x800 は残る） | PBI の AC-6 | 対応不要（AC-6 の衝突の解消。Surface 欄の文言も U13 で 2026-11-21 のユーザー承認により解消済み）。SPEC §4.1.4・§4.1.6 に同じ意味で記載（T10） |
| U11 | **`docs/logs/` は git 管理外**（`.gitignore` L154 `logs/`）。SPEC §8.6・§8.7 が計測記録・確定記録を参照するが、記録は版管理されない（§8.5 の既存の注と同じ先例） | `.gitignore` L154 | SPEC は「git 管理外の計測記録」と明記する（T12 に含めた）。確定値は SPEC 本文に数値として残すため、記録が消えても予算は失われない |
| U12 | **`prod/` の件数確認の収集条件**。`playwright.prod.config.ts` の `--list` は環境変数 `PROD_LABEL` が無いと例外で 0 件になる（`initialJsTransfer.spec.ts` L11）。そのため文書側の `--list` は必ず `PROD_LABEL=baseline` を付ける（§9 の同一文言）。PASS の実行には本番 build（`PROD_DIST_DIR`）も必要 | 本書 §9 | tester（コード側検証）への申し送り。文書カードは `git diff` による不変確認だけを行う |
| U9 | **Gate 3 時間の定義（SC-4）**を計測担当（AC-1）と揃える必要がある | PBI AC-1 L45 | 同一の定義で記録されていることを T11 の入口で確認する |
| U13（解消済み、2026-11-21 ユーザー承認） | **PBI Surface の `frontend/e2e/` と、`prod/` 不変の要求（Requirement 3・AC-16）の関係**。従来の Surface は「（`prod/` を含む）」と書き、Requirement 3・AC-16（`prod/` を変えない）と読み方が割れていた。2026-11-21 にユーザーが決定し、PBI の Surface は次の文言になった（原文のまま）: `frontend/e2e/`（`prod/` は確認のみ（変更しない）の対象。[2026-11-21 ユーザー承認]）。したがって `prod/` は確認のみ（変更しない）の対象で、Requirement 3・AC-16 と矛盾しない | `docs/backlog/pbi/active/REQ-436.md` L13・L36・L60 | 対応不要。文書カード T10〜T15 は `prod/` 配下のファイルを所有せず編集しない。`prod/` の確認は §9 の `git diff --exit-code 795d7e2 -- frontend/e2e/prod frontend/playwright.prod.config.ts`（差分なし）で行う。なお `docs/design/REQ-436.md` L12 の「`prod/` を含むが変更しない」は architect 側（所有は architect）の記載で、本書は変更しない。PBI の Surface の文言が正である |
| U14（解消済み、2026-11-21 ユーザー承認。= O2） | **PBI AC-17 と PBI Surface の食い違い**（解消前の状態: AC-17（`docs/backlog/pbi/active/REQ-436.md` L61）は REQ-396.md・REQ-429.md への追記を要求したが、Surface に両ファイルが無かった）。2026-11-21 にユーザーが選択肢 (a) を承認し、PBI の Surface（同 L13）に `docs/backlog/pbi/active/REQ-396.md` と `docs/backlog/pbi/active/REQ-429.md` が `[2026-11-21 ユーザー承認]` の印つきで追加された。T13・T14 が両ファイルを所有して編集しても Surface 内である | `docs/backlog/pbi/active/REQ-436.md` L13・L61 | 対応不要。AC-17・T13・T14 は変更しない（T13・T14 の保留は解除。着手条件は §10.1 の依存と CS-2・CS-3 だけ）。もう一方の選択肢（Surface を変えず T13・T14 を設計から外す）は採らなかった |

---

### 12.1 architect の Q 番号との対応（`docs/design/REQ-436.md` §11.3。2026-11-21 のユーザー回答による決定を反映）

| architect Q | 内容 | 本書での扱い |
|---|---|---|
| Q1 | 予算値の確定（AC-2） | **承認済み（2026-11-21）**: 総ケース数 40 件以下、Gate 3 中央値 60 秒以下・最大 75 秒以下。確定記録 `docs/logs/REQ-436/audit/budget-decision.md`。T11 の入口条件は満たされ、SPEC §8.6 の MUST 文に数値を書く |
| Q2 | `serverManager.spec.ts` の位置づけ | **承認済み**: レーンAに残す（明示的な例外）。T10 §4.1.2 |
| Q3 | AC-6 と `prod/` | **承認済み**: `prod/` は規則の対象外。PBI の AC-6 に反映済み。T10 §4.1.4・§4.1.6 |
| Q4 | AC-10 の検索範囲 | **承認済み**: `frontend/`、`scripts/`、`.agents/`、`docs/specs/`、`README.md`。PBI の AC-10 に反映済み。T15 の検索コマンドは README を除く（README は 2026-11-21 に対象外と決定）。PBI の検索範囲そのものの判定は検証側 |
| Q5 | AC-12 の intake 監査記録 | **承認済み**: `--require-gate intake-wish` の判定は対象外。intake 記録は walkthrough への転記と audit-evidence の形式チェックのみ。PBI の AC-12 に反映済み。文書カードは関与しない（§11.1 AC-12 行） |
| Q6 | 物理検証の縮小 | **承認済み**: 既知の残存リスクとして SPEC に記載する。T10 §4.1.8（中間幅・低い高さ・折り返しヘッダー） |
| Q7 | レーンB の実行契機 | **承認済み**: 広い5契機（API/DB、Frontend の API/WS クライアント・Vite proxy、Backend 起動構成、E2E 基盤、リリース前）。T10 §4.1.3、本書 §4.2 |

## 13. 参照一覧

- 要求: `docs/backlog/pbi/active/REQ-436.md`、`docs/logs/REQ-436/source-plan.md`
- intake: `docs/logs/REQ-436/audit/intake-wish.md`、`docs/logs/REQ-436/audit/intake-wish-3-supplementary.raw.md`
- 計測（コード/計測側が作成）: `docs/logs/REQ-436/measurement/`
- 対象文書: `docs/specs/SPEC_TEST_ARCHITECTURE.md`、`.agents/context.md`、`docs/backlog/pbi/active/REQ-396.md`、`docs/backlog/pbi/active/REQ-429.md`
- 読み取り専用の参照: `.agents/verification.json`、`scripts/run_e2e.py`、`frontend/playwright.config.ts`、`frontend/playwright.prod.config.ts`、`scripts/verify_test_naming.py`
- SSoT 影響出力: `docs/logs/REQ-436/audit/doc-map.txt`
- 文書側 Task Card（T10〜T15 のみ）: `docs/backlog/task/active/REQ-436-T10.md`、`REQ-436-T11.md`、`REQ-436-T12.md`、`REQ-436-T13.md`、`REQ-436-T14.md`、`REQ-436-T15.md`
- コード側設計（別 architect。設計全体の一部として本書と同一の監査対象）: `docs/design/REQ-436.md`、`docs/design/REQ-436-test-plan.md`、`docs/design/REQ-436-e2e-disposition.md`
- コード側 Task Card: `docs/backlog/task/active/REQ-436-T1.md` 〜 `REQ-436-T9.md`
- 本書: `docs/design/REQ-436-doc.md`
- 監査記録: `docs/logs/REQ-436/audit/doc-design-change-set.txt`（doc-design 監査の対象一覧）、`docs/logs/REQ-436/audit/dev-design-change-set.txt`
