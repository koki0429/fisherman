# ステージング・本番のデプロイの手順書（指示者が自分のパソコンで行う）

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.1 | 2026-12-28 | Claude（文書担当） | 未承認 | 初版（FND-011。CR-004・ADR-0007・基本設計 §7.6 の手順を、コピーして使えるコマンドにした） |
| 0.2 | 2026-12-28 | Claude（文書担当） | 未承認 | レビューの指摘を反映（版の ID を付けた戻し方、§2.1 のフォルダー名、`d1 export` の署名付き URL の扱い、`--update-config=false` ほか）。答えが出た要確認を反映（§6.1） |
| 0.3 | 2026-12-28 | Claude（文書担当） | 未承認 | 再確認の指摘を反映（デプロイの履歴の確認と版の ID の控えを、毎回行う手順 11-3 に分けた。シークレットだけを入れ直したときのメモの更新、§5.1 の rollback でシークレットの変更を聞かれたときの中止） |
| 0.4 | 2026-12-28 | Claude（文書担当） | 未承認 | 使用量の監視（FND-013）を初回リリースの後に回したこと（CR-006）を §4.1 と §6 に反映 |
| 0.5 | 2026-12-28 | Claude（文書担当） | 未承認 | レビューの指摘を反映（自動の監視ができるまでの使用量の見方を §4.3 に足し、§4.1・§6 からそこを指すようにした） |
| 0.6 | 2026-12-29 | Claude（PM） | 未承認 | §1.2 の API トークンの権限の書き方を、Cloudflare の画面と公式ページに合わせた（指示者の質問を受けて） |
| 0.7 | 2026-12-29 | Claude（PM） | 未承認 | やりたいこと別の早見表（§0.3）と、手順ごとの「毎回・初回だけ・2 回目から」の印を足した。メンバーの追加・削除・運営者の変更を §7 にまとめ、許可アドレスと運営者は文字を確かめてから入れる形にした（初回の手順 11-2 も）。指示者の依頼とレビューの指摘を受けて |
| 0.8 | 2026-12-29 | Claude（文書担当） | 未承認 | §0.1 に「パスワード管理」とは何かを足した（指示者の質問を受けて）。§3.2 の「CPU 時間の見方」を、Observability の Query Builder を使う形に直した（Metrics に CPU 時間が出なかったため）。§6 の要確認を、2026-12-29 のステージングの結果で更新した（C-F02・CPU 時間の画面を §6.1 へ、§4.1 の版の名前は v0.1.0 を提案、§1.2 の権限はステージングの初回デプロイが成功）。冒頭と §3.1 手順 5 の日程を、本番の公開日が未定（指示者が決める。利用規約・プライバシーポリシーの制定日の件。`docs/release/release-v0.1.0.md` の既知のリスク）と分かる書き方にした。§4.1 の結合テストの記録の場所と版の名前を書いた。レビューの指摘を反映: §4.2 の表に手順 1 の行を足した（本番の `<今回>` は main の最新ではなく、ステージングで確かめたコミットのハッシュ）。§4.2 の本番のフォルダー名の例と手順 5 の書き方を、日付に依存しない形にした。§3.2 の CPU 時間の見方に、outcome が `exceededCpu` の件数を見る手順を足した。§4.1 の CPU 時間の項目に、指示者が持ち越しを認めた場合を足した。§6 に outcome の項目の名前の要確認を足し、§6.1 の C-F02 に Console の報告待ちを書いた |
| 0.9 | 2026-12-30 | Claude（文書担当） | 未承認 | 本番の公開日が 2026-12-30 に決まったので、冒頭と §3.1 の初回の説明の日付を直した（CR-007）。§4.1 に、Console・支払い情報の報告とタグの確かめを足した |
| 1.0 | 2027-01-01 | Claude（PM） | 未承認 | 本番の初回（2027-01-01）で起きたことを反映: 本番の許可アドレスと運営者の登録を、§4.2 の「手順 11-2 の続き」として見出しとコマンドを付けた（表の下の 1 行だけで、見落としやすかった）。§4.2 の手順 4 に、ステージングのフォルダーで打たないための確かめを足した。§4.1 のタグは、指示者が自分の端末から GitHub の非公開用アドレスで付ける形にした（PM の環境からは送れず、個人のアドレスでは GitHub に断られたため）。タグはどのフォルダーで付けてもよいことと、確かめのコマンドの `<版>` も書いた。「手順 11-2 の続き」に `secret list` の注意を足した。冒頭と手順 5 の本番の日付を、実際の 2027-01-01 にした |

この手順書は、指示者が自分のパソコンのターミナルから、ステージング・本番へ手でデプロイし、ログインできる人を変えるためのものです。最初の公開は、ステージングが 2026-12-29 です。本番は 2027-01-01 です（予定は 2026-12-30、当初は 12/31。CR-007。本番はリリースの承認のあと）（FND-011 の受入基準「指示者が手順書どおりに、自分の端末からステージング・本番へデプロイできる」。CR-004）。

## 0. はじめに（必ず読む）

### 0.1 守ること

- **AI（Claude Code・Claude Duet）は、秘密の値にもトークンにも触れません。デプロイもしません**（Q-022 = A、ADR-0007）。この手順はすべて指示者が行います。
- **`wrangler login` は使いません。** パソコンにログインが残り、同じパソコンで動く Claude Code が使えてしまうためです（HNS-005 (1)）。代わりに、Cloudflare の API トークンを、その場だけターミナルに読み込ませ、終わったら消します。
- トークン・秘密の値は、チャット・GitHub・ファイル・シェルの設定（`.zshrc` など）に書きません。置き場所はパスワード管理（指示者のもの）だけです。
- **「パスワード管理」** とは、指示者が使っているパスワード管理アプリのことです（例: 1Password、Bitwarden、Mac に最初から入っている「パスワード」アプリ）。この手順書では、次のものを置く場所として使います。
  - Cloudflare の API トークン（§1.2 の 3）
  - Google のクライアント シークレット（§1.3）
  - メモ: Cloudflare のアカウント ID（§1.2 の 1）、許可アドレスの一覧と運営者のアドレス（§7.1）、環境ごとのデプロイの記録（コミットのハッシュと版の ID。手順 11-3）
  - これらを、メモ帳・テキストファイル・チャットには置きません。
- この手順書の `<...>` は、その場で自分の値に置き換える所です。**秘密の値はコマンドに直接書きません**（画面と履歴に残るため）。秘密の値は、wrangler が聞いてくる欄に貼り付けます（画面に出ません）。許可アドレスと運営者のアドレスだけは、入れる前に文字を確かめるため、その場だけ端末に読み込ませてから wrangler に渡します（§7.3 の手順 4。履歴には残りません）。

### 0.2 この手順書の書き方

- コマンドは、そのままコピーできるコードブロックで書き、上に「何をするか」を 1 行で書きます。
- **中止する** と書いた所で条件に合わなければ、そこで止めて、統括 PM（Claude Duet）に「どの手順で、何が出たか」を伝えてください（秘密の値やトークンは貼らない）。
- **`wrangler d1 export` の出力は、どこにも貼りません。** 書き出しのとき、D1 の全体（個人情報を含む）を 1 時間ダウンロードできる **署名付きの URL** が画面に出ることがあります。この URL を知っている人は誰でもデータを取れるので、チャット（統括 PM を含む）・GitHub・メモに貼らず、人にも見せません。書き出しで何か問題が出たときは、エラーの種類（URL を含まない 1 行）だけを伝えます。
- 「要確認」は、手順書を書いた時点で確かめられなかった所です（一覧は §6）。

### 0.3 やりたいこと別の早見表（まずここを見る）

| やりたいこと | 読む所 | 読まなくてよい所 |
|---|---|---|
| **初めて公開する**（その環境に 1 回目のデプロイ） | §1 → §2 → §3（印が【毎回】【初回だけ】【初回と、値を変えるときだけ】の手順。許可アドレスと運営者は、手順 11-2 から指す §7.3 の手順 4・§7.4 で入れる）→ §4 | 印が【2 回目から】の手順 |
| **新しい版をデプロイする**（コードを直したあと。2 回目から） | §1.2 の 3（API トークンの期限が切れていれば作り直す）→ §3（印が【毎回】【2 回目から】の手順。シークレットを変えるときは【初回と、値を変えるときだけ】も）→ §4 | §1・§2（§1.2 の 3 を除く）、印が【初回だけ】の手順 |
| **ログインできる人（メールアドレス）を追加する・外す** | §1.2 の 3（API トークンの期限が切れていれば作り直す）→ §7 | §1〜§4（§1.2 の 3 と、§7 から指された所を除く） |
| **運営者を変える** | §1.2 の 3（同上）→ §7（手順 4 の代わりに §7.4） | §1〜§4（§1.2 の 3 と、§7 から指された所を除く） |
| **シークレット（クライアント シークレットなど）を入れ直す** | §5.3 | |
| **デプロイのあとに不具合が出た・戻したい** | §5.1（プログラム）・§5.2（データ） | |
| **手順の途中で止めた** | §5.4 | |

§1・§3 の見出しには、次の印を付けています（§3 の手順の一覧は、§3.1 の最初にあります）。

- **【毎回】**: どのデプロイでも行う
- **【初回だけ】**: その環境に初めてデプロイするときだけ行う
- **【2 回目から】**: その環境にデプロイしたことがあるときだけ行う
- **【初回と、値を変えるときだけ】**: 初回と、シークレットの値を変えるときだけ行う
- **【初回と、期限が切れたとき】**: 初回と、API トークンの期限が切れた（または削除した）ときに行う（§1.2 の 3）

初めて公開するときの流れ（1 回だけ）:

```
§1 事前の準備
   ↓
§2 D1 を作り、ID などをリポジトリに入れる（PR）
   ↓
§3 ステージングにデプロイして確かめる
   ↓  不具合があれば、PR で直して §3 をやり直す
§4 本番にデプロイして確かめる（§4.1 のチェックリストを先に）
```

## 1. 事前の準備【初回だけ（1.2 の 3 を除く）】

### 1.1 パソコンの準備

| もの | 版・内容 | 確かめ方 |
|---|---|---|
| OS の利用者 | AI（Claude Code）が使う利用者とは **別の OS の利用者** を作り、そこでデプロイする（U-11 = 推奨どおり。デプロイ用の利用者には Claude Code を入れない）。手間が大きければ、同じ利用者で Claude Code を終了してから行う | ― |
| Node.js | 22 系で、22.22.2 以上（`package.json` の `engines` が `>=22.22.2`、`.nvmrc` が `22`） | `node -v` |
| pnpm | 10.28.0（`package.json` の `packageManager`） | `pnpm -v` |
| git | 何でもよい | `git --version` |

デプロイ用の利用者に切り替えたあと、版を確かめます。

```sh
# Node・pnpm・git の版を表示する（Node は v22.22.2 以上、pnpm は 10.28.0 ならよい）
node -v && pnpm -v && git --version
```

pnpm がないときは、Node に付いている corepack で `package.json` の版を使えるようにします（入れ方は指示者のパソコンに合わせてよい。要確認）。

```sh
# corepack を有効にする（以後、リポジトリの中で pnpm 10.28.0 が使われる）
corepack enable
```

### 1.2 Cloudflare の準備

1. ブラウザで Cloudflare のダッシュボードにログインし、**アカウント ID** を、パスワード管理のメモに控える（秘密ではないが、リポジトリには書かない。デプロイと §7 のたびに貼り付ける）。
2. workers.dev の **サブドメイン** を確かめる（URL が `https://fisherman-staging.<サブドメイン>.workers.dev` になる）。
3. **API トークン** を作る【初回と、期限が切れたとき】（ダッシュボードの「My Profile」→「API Tokens」→「Create Token」→ テンプレートではなく「Start from scratch」（カスタムのトークン）を選ぶ）。
   - 権限: デプロイとマイグレーションに要るものだけ。「Start with an Account policy」（アカウントの権限から始める）を選び、次の 2 つを足す。
     - **Workers Scripts** を **Edit**（Read は選ばなくてよい）
     - **D1** を **Edit**
   - 「Account」は画面の項目の名前ではなく、権限の種類（アカウント・ゾーン・ユーザー）のうちアカウントの権限、という意味。公式ページでは「Edit」を「Write」と書くことがあるが、同じもの。
   - 根拠（2026-12-29 に PM が確認）: 公式の [Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/workers/) では、Workers Scripts Edit は Editor の役割に当たり、Editor は Worker の中身や設定を読むこともできる。公式テンプレート「Edit Cloudflare Workers」も、Workers Scripts には Write だけを入れている（[API token templates](https://developers.cloudflare.com/fundamentals/api/reference/template/)）。
   - 注意: 同じ公式ページは、**まだない Worker を初めてデプロイする**（`fisherman-staging`・`fisherman-production` の最初のデプロイ）には、Editor より上の Admin の役割が要る、としている。公式ページでは Workers Scripts Edit は Editor に当たり、Editor は Worker を作れないとされているので、Edit だけでは作れない可能性がある（旧来の権限でどう扱われるかは、公式ページから言い切れない）。最初のデプロイで権限のエラーが出たら、統括 PM に、出たエラーの文だけを伝える。
   - ほかの所でも、足りないと wrangler が権限のエラーを出す。そのときも、出たエラーの文だけを伝える。
   - 対象のアカウント: 自分のアカウントだけ。
   - 有効期限: デプロイのたびに短い期限（例: 1 日）で作る。**長くても 2027-01-31 まで** にする（U-07 = 推奨どおり）。
   - 作ったトークンはパスワード管理にだけ保存する。

### 1.3 Google の準備（ログイン）

Google Cloud の OAuth の設定で、次を確かめます（基本設計 §6.5、`docs/project/status.md` の「12/24 の指示者の作業」）。

- 同意画面は「外部」「テスト中」。スコープは既定（openid・email・profile）のまま増やさない（NFR-005）。
- **テストユーザー** に、指示者と釣り仲間の Gmail（初回は計 3 名。§7 で増減したときはその人数）が入っている。
- OAuth クライアント（ウェブ アプリケーション）の **承認済みのリダイレクト URI** に、次の 3 つが入っている（`<サブドメイン>` は §1.2 の 2）。

```text
http://localhost:5173/api/auth/callback/google
https://fisherman-staging.<サブドメイン>.workers.dev/api/auth/callback/google
https://fisherman-production.<サブドメイン>.workers.dev/api/auth/callback/google
```

- **クライアント ID**（公開してよい値。`wrangler.jsonc` に書く。基本設計 §6.5）と **クライアント シークレット**（秘密。パスワード管理にだけ置く）を控える。秘密情報はクライアント シークレットだけです。
- OAuth クライアントは、ステージングと本番で **分けません**。1 つのクライアントに、上のリダイレクト URI を 3 つとも登録します（基本設計 §6.5）。`wrangler.jsonc` の両方の環境に、同じクライアント ID を入れます。

## 2. D1 を作り、ID などをリポジトリに入れる【初回だけ】

`apps/web/wrangler.jsonc` には、仮の値 `REPLACE_WITH_` で始まる所があります。これを本物の値（どれも秘密ではない）に置き換え、**PR を経て main に入れてから** デプロイします（デプロイするのは、main にあって CI に通ったコミットだけ。ADR-0007）。

| 環境の範囲 | 項目 | 今の仮の値 | 置き換える値 |
|---|---|---|---|
| `env.staging.vars` | `BETTER_AUTH_URL` | `https://fisherman-staging.REPLACE_WITH_SUBDOMAIN.workers.dev` | `REPLACE_WITH_SUBDOMAIN` を、§1.2 の 2 のサブドメインに |
| `env.staging.vars` | `GOOGLE_CLIENT_ID` | `REPLACE_WITH_GOOGLE_CLIENT_ID` | §1.3 のクライアント ID |
| `env.staging.d1_databases` | `database_id` | `REPLACE_WITH_STAGING_DATABASE_ID` | 下の 2.1 で作る `fisherman-staging` の ID |
| `env.production.vars` | `BETTER_AUTH_URL` | `https://fisherman-production.REPLACE_WITH_SUBDOMAIN.workers.dev` | 同じサブドメインに |
| `env.production.vars` | `GOOGLE_CLIENT_ID` | `REPLACE_WITH_GOOGLE_CLIENT_ID` | 同じクライアント ID（クライアントは分けない。§1.3） |
| `env.production.d1_databases` | `database_id` | `REPLACE_WITH_PRODUCTION_DATABASE_ID` | 下の 2.1 で作る `fisherman-production` の ID |

最上位の `vars`・`d1_databases`（`fisherman-local` など）はローカル用なので、変えません。

### 2.1 D1 を作る（トークンを使う）

D1 を作るのにも wrangler（`node_modules` の中）とトークンを使うので、§3.1 の手順 1〜4、手順 6（初回）、手順 7 の `pnpm install` だけ（ビルドは不要）、手順 9（`cd apps/web` と `wrangler whoami` まで）を先に行ってから、次を実行します。手順 6 の `REPLACE_WITH_` の確認は、このときは値がまだ仮なので飛ばします。本番の D1 も、ここでまとめて作っておくと、PR が 1 回で済みます（空の D1 を作るだけで、本番の Worker はまだ作られません）。

- **手順 4 のフォルダー名は、§3 と別の名前にします**（例: `~/fisherman-deploy-20261230-d1`）。同じ日に §3 で `~/fisherman-deploy-20261230-staging` へ取り出すとき、同じ名前のフォルダーがあると `git clone` が失敗するためです。手順 4 の 2 つのコマンドの、フォルダー名の所を替えて実行します。

```sh
# d1 create の使い方を表示する（ネットワークは使わない）。OPTIONS に --update-config があることを確かめる
pnpm exec wrangler d1 create --help
```

```sh
# ステージングの D1 を作る（表示される database_id を控える。設定ファイルは書き換えない）
pnpm exec wrangler d1 create fisherman-staging --update-config=false
```

```sh
# 本番の D1 を作る（表示される database_id を控える。設定ファイルは書き換えない）
pnpm exec wrangler d1 create fisherman-production --update-config=false
```

- `--update-config=false` は、取り出したフォルダーの `wrangler.jsonc` を wrangler に書き換えさせないためです（値は PR で入れる）。付けないと「Would you like Wrangler to add it on your behalf?」と聞かれ、Enter だけを押すと書き換えられます。`--help` に `--update-config` がないときは **中止する**（入っている wrangler が想定の 4.176.2 と違う）。
- 場所の指定（`--location`）は付けません（Cloudflare に任せる）。
- 終わったら §3.1 の手順 12 のとおり、トークンを消して端末を閉じます。このフォルダーは、§3 では使いません。

### 2.2 値をリポジトリに入れる（PR）

1. 控えた値（サブドメイン・クライアント ID・D1 の ID 2 つ。どれも秘密ではない）を、統括 PM に伝え、PM が `wrangler.jsonc` を直す PR を作ります。
   - クライアント ID は公開してよい値なので、チャットで伝えてかまいません（基本設計 §6.5。`wrangler.jsonc` に書いて公開リポジトリに入る）。**クライアント シークレットは、チャットにも GitHub にも貼りません。**
2. PR の差分が、上の表の 6 か所だけであることを確かめ、CI が通ったら、指示者が承認してマージします。

## 3. ステージングにデプロイする（初回・2 回目から）

### 3.1 手順（この順で行う）

| 手順 | 内容 | 初回 | 2 回目から |
|---|---|---|---|
| 1〜4 | コミットを決め、Claude Code を終了し、新しいフォルダーに取り出す | 行う | 行う |
| 5 | 前回デプロイしたコミットを読む | 飛ばす | 行う |
| 6 | 差分・ファイルを確かめる | 「初回だけ」と「毎回」の部分 | 「2 回目から」と「毎回」の部分 |
| 7〜8 | install・ビルドし、設定を確かめる | 行う | 行う |
| 9 | トークンを読み込ませる | 行う（最後の履歴の確かめは飛ばす） | 行う |
| 10 | D1 を書き出し、マイグレーションを当てる | 未適用が 3 つともあれば書き出しを飛ばしてよい。Time Travel の確かめを行う | 行う（Time Travel の確かめは飛ばす） |
| 11 | デプロイする | 行う | 行う |
| 11-2 | シークレットを入れる | 行う | 値を変えるときだけ |
| 11-3〜14 | 版の ID を控えてメモに書き、トークンを消し、画面で確かめ、PM に伝える | 行う | 行う |

**手順 1. GitHub でデプロイするコミットを決める【毎回】**

GitHub の画面で、main の最新のコミットが PR を経てマージされ、CI（3 つのジョブ）が成功していることを確かめ、そのコミットのハッシュ（40 文字）を控えます。以下では `<今回>` と書きます。

**手順 2. Claude Code を終了する【毎回】**

Claude Code（ターミナル・デスクトップのアプリ・Remote Control）をすべて終了します。トークンを読み込ませている間、同じパソコンで AI を動かさないためです。

**手順 3. デプロイ用の OS の利用者に切り替える【毎回】**（§1.1。U-11）

**手順 4. 新しいフォルダーにリポジトリを取り出す【毎回】**

AI の作業ディレクトリの `node_modules` やビルドの結果は使いません。毎回、新しいフォルダーに取り出します。

```sh
# リポジトリを新しいフォルダーに取り出す（フォルダー名は毎回変える。例: 日付と環境）
git clone https://github.com/koki0429/fisherman.git ~/fisherman-deploy-20261230-staging
```

```sh
# 取り出したフォルダーに移り、デプロイするコミットに切り替える
cd ~/fisherman-deploy-20261230-staging && git checkout <今回>
```

```sh
# いま切り替わっているコミットのハッシュを表示する（手順 1 で控えたものと同じならよい）
git rev-parse HEAD
```

**手順 5. 差分の起点（前回デプロイしたコミット）を読む【2 回目から】**

- **初回（その環境にまだデプロイしたことがない）**: 起点がないので、この手順を飛ばし、手順 6 の「初回だけ」を行います。最初のステージング（2026-12-29）と、本番の最初（v0.1.0。2027-01-01）は、どちらも初回です。
- **2 回目から**: パスワード管理のメモの、その環境の最新の行（前回の手順 11-3 で書いたもの）から、前回デプロイしたコミットのハッシュを読みます。以下では `<前回>` と書きます。`docs/release/` の記録と食い違ったら **中止する**。このハッシュが本当に今動いているものかは、トークンを読み込ませたあと（手順 9 の最後）に、`wrangler deployments list` の Message 欄で確かめます（wrangler は install のあとでないと動かないため）。

**手順 6. 差分を確かめる（まだ install もビルドもしない）【毎回。中身は初回と 2 回目からで違う】**

`pnpm install` とビルドは、リポジトリの中のコード（AI も変えられる）を自分のパソコンで動かします。その前に確かめます。

**2 回目から:**

```sh
# 前回のコミットが今回のコミットの祖先か（履歴が書き換えられていないか）を確かめる。OK と出ればよい。NG なら中止する
git merge-base --is-ancestor <前回> <今回> && echo OK || echo NG
```

```sh
# main に PR を経ない直接のコミットがないことを確かめる。何も出なければよい。出たら中止する
git log --first-parent --no-merges --oneline <前回>..<今回>
```

```sh
# 前回からのマージ（PR）を一覧する。それぞれに、指示者の承認の原文と日時の記録があることを確かめる（HNS-010）
git log --first-parent --merges --oneline <前回>..<今回>
```

```sh
# 前回からの、すべての変更ファイルを一覧する。どれも上の PR で説明がつくことを確かめる
git diff --stat <前回> <今回>
```

- 一覧のうち、`apps/web/src/`・`apps/web/worker/`・`apps/web/shared/` の `.ts`・`.tsx` と `docs/` **以外** の変更は、すべて中身を見ます。

```sh
# 1 つのファイルの中身の差分を見る（<ファイル> を一覧のパスに替える）
git diff <前回> <今回> -- <ファイル>
```

- とくに見るもの: すべての `package.json`（`scripts` の `preinstall`・`install`・`postinstall`・`prepare`・`build`）、`pnpm-lock.yaml`（`wrangler` と `@cloudflare/vite-plugin` の版の行、新しく増えたパッケージ、取得元）、`pnpm-workspace.yaml`（`onlyBuiltDependencies` の増減）、`.npmrc`・`.pnpmfile.cjs`（今はない。増えていたら中身を見る）、`apps/web/vite.config.ts` と、それが `import` するファイル、vite のプラグインの増減、`apps/web/wrangler.jsonc`。
- **中止する例**: 説明のつかない変更がある／`package.json` の `scripts` に知らないコマンドが増えた／`pnpm-lock.yaml` の `wrangler` の版が PR の説明なしに変わった／知らない取得元（`https://registry.npmjs.org` 以外）がある。

**初回だけ:**

```sh
# 画面・API のソースと docs 以外の、管理されているファイルを一覧する（install・ビルドで動くファイルを探すため）
git ls-files | grep -v -E '^(apps/web/(src|worker|shared)/.*\.tsx?$|docs/)'
```

- 一覧のうち、install・ビルド・デプロイのときに動く・読まれるファイルの今の中身を、上の「とくに見るもの」と同じ観点で見ます。2026-12-28 時点で該当するのは、`package.json`・`apps/web/package.json`・`pnpm-workspace.yaml`・`pnpm-lock.yaml`・`apps/web/vite.config.ts`・`apps/web/wrangler.jsonc` です（`.npmrc`・`.pnpmfile.cjs` はない）。`vite.config.ts` が読み込むのは `node:fs`・`node:url`・`@cloudflare/vite-plugin`・`@vitejs/plugin-react`・`vite` だけで、ほかに増えていたら中身を見ます。

**毎回:**

```sh
# .env で始まるファイルがリポジトリにないことを確かめる。何も出なければよい
git ls-files | grep -E '(^|/)\.env'
```

```sh
# 取り出したフォルダーに .env* と .dev.vars* がないことを確かめる（.dev.vars があると、ビルドで配布物に写される）
find . \( -name '.env*' -o -name '.dev.vars*' \) -not -path '*/node_modules/*'
```

- 出てよいのは `./apps/web/.dev.vars.example`（ダミーの値の見本。リポジトリにある）の 1 行だけです。ほかに出たら **中止する**。

```sh
# wrangler.jsonc に、デプロイのときにコマンドを動かす項目（"build"）がないことを確かめる。何も出なければよい（CI ではまだ検査していない。要確認）
grep -n '"build"' apps/web/wrangler.jsonc
```

```sh
# ステージングの範囲に仮の値 REPLACE_WITH_ が残っていないことを確かめる。何も出なければよい（auth.md §9 の注）
sed -n '/"staging": {/,/^    },/p' apps/web/wrangler.jsonc | grep -n REPLACE_WITH_
```

- 何か出たら **中止する**（§2 の PR がまだ main に入っていない、など）。本番のときは `"staging"` を `"production"` に替えます。この範囲の取り方は、今の字下げ（環境の閉じ括弧が空白 4 つと `},`）が前提です。

**手順 7. 依存パッケージを入れ、ステージング用にビルドする（まだトークンを入れない）【毎回】**

```sh
# lockfile のとおりに依存パッケージを入れる（lockfile と食い違えば失敗する）
pnpm install --frozen-lockfile
```

```sh
# ステージングの設定でビルドする（CLOUDFLARE_ENV はこの 1 行だけに効く。export しない）
CLOUDFLARE_ENV=staging pnpm build
```

**手順 8. 生成されたデプロイ用の設定を確かめる【毎回】**

ビルドで、`apps/web/.wrangler/deploy/config.json`（行き先を書いたファイル）と、`apps/web/dist/fisherman/wrangler.json`（デプロイで使われる設定）ができます（2026-12-28 に、ローカルのビルドで場所を確かめた。C-08）。

```sh
# 行き先のファイルを表示する。{"configPath":"../../dist/fisherman/wrangler.json","auxiliaryWorkers":[]} と出ればよい
cat apps/web/.wrangler/deploy/config.json
```

```sh
# デプロイで使われる設定から、環境・Worker の名前・D1・URL・クライアント ID を表示する
grep -o -E '"(targetEnvironment|name|database_name|database_id|BETTER_AUTH_URL|GOOGLE_CLIENT_ID)":"[^"]*"' apps/web/dist/fisherman/wrangler.json
```

ステージングなら、次のようになっていればよい（`<...>` は §2 で入れた値）。

```text
"targetEnvironment":"staging"
"name":"fisherman-staging"
"BETTER_AUTH_URL":"https://fisherman-staging.<サブドメイン>.workers.dev"
"GOOGLE_CLIENT_ID":"<クライアント ID>"
"database_name":"fisherman-staging"
"database_id":"<fisherman-staging の ID>"
```

```sh
# 仮の値と "build" の項目がないことを確かめる。どちらも 0 と出ればよい
grep -c REPLACE_WITH_ apps/web/dist/fisherman/wrangler.json; grep -c '"build"' apps/web/dist/fisherman/wrangler.json
```

- **中止する例**: `name` が `fisherman-production` や `fisherman` になっている／`database_id` が §2 の ID と違う／`REPLACE_WITH_` や `"build"` が 1 以上。

**手順 9. トークンをこの端末にだけ読み込ませる【毎回。最後の履歴の確かめは 2 回目から】**

トークンは、パスワード管理にある期限内のものを使います。期限が切れていれば（または使ったあとに削除していれば）、先に §1.2 の 3 で作り直します。

```sh
# アカウント ID を読み込ませる（秘密ではない。貼り付けて Enter）
printf 'アカウント ID: '; read CLOUDFLARE_ACCOUNT_ID; export CLOUDFLARE_ACCOUNT_ID
```

```sh
# API トークンを、画面にも履歴にも残さずに読み込ませる（パスワード管理から貼り付けて Enter。貼っても何も表示されない）
printf 'API トークン: '; read -s CLOUDFLARE_API_TOKEN; echo; export CLOUDFLARE_API_TOKEN
```

```sh
# トークンが入ったことだけを確かめる（値は表示しない）。「入った」と出ればよい
[ -n "$CLOUDFLARE_API_TOKEN" ] && echo 入った || echo 空
```

以後の wrangler のコマンドは、`apps/web` で実行します。

```sh
# wrangler の設定ファイルがあるフォルダーに移る
cd apps/web
```

```sh
# 自分のアカウントにつながることを確かめる
pnpm exec wrangler whoami
```

成功すると、次のように出ます（入っている wrangler 4.176.2 の中身で確かめた形。絵文字や細かい文は変わることがある）。

- 1 行目: `You are logged in with an User API Token, ...` か `... Account API Token, ...`（API トークンでつながったこと。メールアドレスが読めないという文が付くことがあるが、デプロイには関係しない）。
- **アカウントの表**: 「Account Name」と「Account ID」の列があり、ID が §1.2 で控えたアカウント ID と同じ 1 行だけ。
- **トークンの権限**: `To see token permissions visit https://dash.cloudflare.com/...` の行（API トークンのときは、権限の一覧の代わりに、ダッシュボードのトークンの画面の場所が出る）。
- エラー（`Authentication error` など）が出た、表のアカウント ID が違う、表に 2 行以上ある、のどれかなら **中止する**。

2 回目から（その環境にデプロイしたことがあるとき）は、今動いているのが `<前回>` であることを確かめます。

```sh
# その環境のデプロイの履歴（最新の 10 件。古い順で、いちばん下が最新）を表示する
pnpm exec wrangler deployments list --env staging
```

- 各行の `Source` を見ます。`Secret Change` はシークレットの設定、`Rollback` は戻した行で、それ以外（`Upload` など）がデプロイの行です。**いちばん下の行の `Version(s)` の版の ID が、パスワード管理のメモの、その環境の最新の行の版の ID と同じ** で、デプロイの行のうち **いちばん新しい行の `Message` 欄**（その行の `Version(s)` の下の `Message` でもよい）が `<前回>` と同じならよい。§7 でシークレットを何度も入れ直して、デプロイの行が一覧（最新の 10 件）から消えているときは、版の ID が同じならよい。違う、またはいちばん下の行が `Rollback` のときは **中止する**。

**手順 10. D1 を書き出してから、マイグレーションを当てる【毎回。Time Travel の確かめは初回だけ】**（HNS-032）

書き出したファイルには個人情報が入るので、**リポジトリと Claude Code の作業ディレクトリの外** に保存します（例: `~/fisherman-backups/`）。デプロイ用の OS の利用者のフォルダーなら、AI からは読めません。

```sh
# 書き出しの置き場所を作る（リポジトリの外）
mkdir -p ~/fisherman-backups
```

```sh
# まだ当てていないマイグレーションを一覧する（初回は 0000_init・0001_auth・0002_features の 3 つ）
pnpm exec wrangler d1 migrations list fisherman-staging --env staging --remote
```

- **3 つとも未適用と出たとき**（初回の、まだ何も入っていない D1）は、次の書き出しを飛ばしてよい。それ以外のときは、必ず書き出します。

```sh
# ステージングの D1 の全体（スキーマとデータ）を書き出す。--remote を忘れるとローカルの D1 が対象になる
pnpm exec wrangler d1 export fisherman-staging --env staging --remote --output ~/fisherman-backups/staging-$(date -u +%Y%m%dT%H%M%SZ).sql
```

- **この出力は貼らない・人に見せない・チャットに送らない**（§0.2）。書き出しの途中で、D1 の全体を 1 時間ダウンロードできる署名付きの URL が画面に出ることがあるためです。終わったら、`clear` で画面を消してから次に進みます。
- 書き出したファイルが `~/fisherman-backups/` にあり、空でないことは、`ls -l ~/fisherman-backups/` の大きさで確かめます（中身は開いて人に見せない）。

```sh
# マイグレーションの直前の時刻（UTC）を表示して控える（§5.2 で D1 を戻すときに使う）
date -u +%Y-%m-%dT%H:%M:%SZ
```

```sh
# マイグレーションを当てる（確認を聞かれたら、一覧が上と同じであることを見てから進める）
pnpm exec wrangler d1 migrations apply fisherman-staging --env staging --remote
```

- 初回は、ここから手順 11-2 でシークレットを入れ終わるまでの間、`/api` が 500 を返すのは **正常** です（Worker が要る秘密の値がまだないため）。この間に画面で確かめず、§3.2 はシークレットを入れたあとに行います。

初回だけ、D1 の Time Travel（過去の時点に戻す機能）の情報を表示し、基本設計 §7.3 の「無料プランは 7 日」と矛盾しないことを確かめます（C-01 の ②。結果を統括 PM に伝える）。

```sh
# D1 の Time Travel の情報を表示する
pnpm exec wrangler d1 time-travel info fisherman-staging --env staging
```

**手順 11. デプロイする（今回のコミットのハッシュを付ける）【毎回】**

```sh
# ビルド済みの設定でステージングにデプロイし、コミットのハッシュをメッセージとして付ける（--env は手順 7 の環境と違えば wrangler が止める）
pnpm exec wrangler deploy --env staging --message "<今回>"
```

- `--message` で付けたハッシュは、`wrangler deployments list` の `Message` 欄で確かめます（手順 11-3。C-10）。
- 表示された URL が `https://fisherman-staging.<サブドメイン>.workers.dev` であることを確かめます。

**手順 11-2. シークレットを入れる【初回と、値を変えるときだけ】**

Worker が要るシークレットは、次の 4 つです（`apps/web/worker/env.d.ts`、基本設計 §6.5）。Turnstile の `TURNSTILE_SECRET_KEY` は、FR-041 を初回リリースの後に回したため（CR-005）、今は要りません。

| 名前 | 中身 | 値の置き場所 |
|---|---|---|
| `BETTER_AUTH_SECRET` | ログインの状態の署名の鍵（32 文字以上の、乱雑な文字） | 下のコマンドでその場で作る（どこにも残さない） |
| `GOOGLE_CLIENT_SECRET` | Google の OAuth のクライアント シークレット | パスワード管理（§1.3） |
| `ALLOWED_EMAILS` | ログインを許すメールアドレス（全員分。コンマ区切り） | パスワード管理のメモ（§7.1） |
| `ADMIN_EMAILS` | 運営者のメールアドレス（コンマ区切り。運営者は `ALLOWED_EMAILS` にも入れる。auth.md の `isAdmin`） | パスワード管理のメモ（§7.1） |

- アドレスの書き方は、`.dev.vars.example` と同じ形（例: `member@example.com,admin@example.com`。実際のアドレスはこの手順書にも、チャットにも書かない）。
- **`--env staging` を必ず付けます。** 付けないと、ローカル用の名前（`fisherman`）の Worker が対象になります。
- 値は、wrangler が「Enter a secret value:」と聞いてくる欄に貼り付けます（画面に出ない）。
- `BETTER_AUTH_SECRET` だけは、`openssl` で作った値をパイプ（`|`）で渡します。パイプで渡すと wrangler は画面で聞かずに、渡された値を読みます（入れた wrangler 4.176.2 の中身で確かめた）。うまくいかないときは、ほかの 3 つと同じく聞かれる形で入れます（そのときの値の作り方は統括 PM に相談する）。
- Worker がまだないときにシークレットを入れると、wrangler が新しい Worker を作るかを聞いてきます。手順 11 のデプロイのあとに入れれば聞かれません。

```sh
# BETTER_AUTH_SECRET を、乱雑な値をその場で作って直接入れる（値は画面にも履歴にも出ない）
openssl rand -base64 32 | pnpm exec wrangler secret put BETTER_AUTH_SECRET --env staging
```

```sh
# GOOGLE_CLIENT_SECRET を入れる（聞かれたら、パスワード管理から貼り付けて Enter）
pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET --env staging
```

**許可アドレス（`ALLOWED_EMAILS`）と運営者（`ADMIN_EMAILS`）は、§7.3 の手順 4 と §7.4 のコマンドで、文字を確かめてから入れます**（`<環境>` を `staging` にする）。聞かれた欄に貼る形にはしません（全角の文字などが混ざっても、その場で気づけないため）。このときは、§7.3 の手順 4 の最後の `secret list` は飛ばし、運営者を入れたあとで下の `secret list` を行います。

```sh
# 入っているシークレットの名前だけを一覧する（値は出ない）。4 つの名前が出ればよい
pnpm exec wrangler secret list --env staging
```

- 2 回目からで、シークレットを変えないときは、この手順 11-2 を飛ばして手順 11-3 に進みます。
- **メンバーの追加・削除（許可アドレスの変更）・運営者の変更は、§7 の手順で行います**（§3 は行わない）。
- **それ以外でシークレットだけを入れ直すとき**（§5.3 の入れ直しなど）は、手順 1〜9 を行ってから（手順 10・11 は行わない。`<今回>` は今動いているコミット＝`<前回>` と同じ）、該当するシークレットだけを上のコマンドで入れ直し、手順 11-3・12・14 を行います。入れ直すと `Secret Change` の版が増えるので、**手順 11-3 で版の ID を控え直し、メモの最新の行の版の ID を新しいものに書き換えます**（行は足さない。書き換えないと、§5.1 で戻すときにメモと合わず中止になる）。

**手順 11-3. デプロイの履歴を確かめ、版の ID を控えてメモに書く【毎回】**

シークレットを入れたかどうかにかかわらず、毎回行います。今回のハッシュと、戻すときに使う版の ID を確かめます。

```sh
# デプロイの履歴（古い順で、いちばん下が最新）を表示する
pnpm exec wrangler deployments list --env staging
```

- デプロイの行（`Source` が `Secret Change`・`Rollback` でない行）のうち、いちばん新しい行の `Message` 欄（手順 9 と同じく、その行の `Version(s)` の下の `Message` でもよい。`--message` は版の注記としても付くため）に `<今回>` が出ていればよい。出ていなければ **中止する**（`--message` が効いていない）。
- シークレットだけを入れ直したとき（デプロイしていないとき）は、この `Message` の確かめは、デプロイの行が一覧に残っているときだけ行います。代わりに、**メモを書き換える前に**、いちばん下の行が `Secret Change` で、その版の ID がメモの最新の行の版の ID と違う（新しい）ことを確かめます。
- `wrangler secret put` を 1 回するたびに、`Source` が `Secret Change` の行（同じコードで、シークレットだけを変えた新しい版）が 1 つ増えます。初回はデプロイの行の下に 4 つ増えるのが正常です。シークレットを入れなかったときは、デプロイの行がいちばん下です。
- **いちばん下の行の `Version(s)` の版の ID**（`(100%)` のあとの英数字。秘密ではない）を控えます。これが「今回のコードと、すべてのシークレットがそろった版」で、次のデプロイで問題が出たときに §5.1 で戻す先になります。
- **控えたら、すぐにパスワード管理のメモに書きます**（手順 12・13 の前に。画面で不具合に気づいて §5.1 で戻すとき、メモの 1 つ前の行を使うため）。
  - **デプロイしたとき**: `<今回>`・版の ID・環境の名前・日時を、**新しい行として** 足します。前の行は消しません。
  - **シークレットだけを入れ直したとき**（手順 11-2 の最後の「それ以外でシークレットだけを入れ直すとき」・§5.3）: 行は足さず、その環境の **最新の行の版の ID だけ** を新しいものに書き換えます（§7 では、§7.3 の手順 8 で同じように書き換えます）。

**手順 12. トークンを消し、端末を閉じる【毎回】**

```sh
# トークンとアカウント ID を、この端末から消す
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
```

```sh
# 端末を閉じる
exit
```

- 手順 3 で切り替えた利用者からログアウトします。
- デプロイのたびに短い期限のトークンを作った場合は、ダッシュボードでそのトークンを削除します（U-07）。

**手順 13. 画面で確かめる【毎回】**（§3.2）

**手順 14. 記録する【毎回】**

- 手順 11-3 で、パスワード管理のメモ（AI が読めない場所）に書けていることを確かめます。メモの最新の行の `<今回>` は次のデプロイの手順 5 の起点に、1 つ前の行は §5.1 の戻す先に使います。
- 日時・コミットのハッシュ・環境・結果を統括 PM に伝え、PM が `docs/release/` に記録します（参考の記録で、起点には使わない）。

### 3.2 デプロイのあとの確かめ（ステージング）

ここからはトークンを使いません（ふだんの利用者に戻ってよい）。`<URL>` は `https://fisherman-staging.<サブドメイン>.workers.dev` です。

```sh
# 画面の HTTP ヘッダーに CSP などが付いていることを確かめる（5 つの行が出ればよい。features.md §4.7.3）
curl -sI <URL>/ | grep -i -E '^(content-security-policy|strict-transport-security|x-content-type-options|referrer-policy|permissions-policy):'
```

```sh
# ログインしていないと API が 401 になることを確かめる（401 と出ればよい）
curl -s -o /dev/null -w '%{http_code}\n' <URL>/api/health
```

ブラウザ（パソコンとスマホ）で、次を確かめます。結果は統括 PM に伝えます（結合テストの記録は `phase-integration-test` で PM が作る）。

| # | 確かめること | よい結果 |
|---|---|---|
| 1 | ログインしないで `/terms`・`/privacy` を開く（`/login` の「利用規約」「プライバシーポリシー」のリンクからも） | 本文と制定日が出る（FR-042） |
| 2 | `/login` から、許可アドレスの Google アカウントでログインする | 初回は `/welcome` で規約に同意し、表示名を入れると、タイムライン（`/`）が出る（FR-001） |
| 3 | ログインしたまま `<URL>/api/health/db` を開く | `{"status":"ok", ...}` が出る（D1 につながっている） |
| 4 | 地図（`/map`）を開く | セブ島の地図が出る。右下に出典（「© OpenMapTiles」「OpenStreetMap」などの本物の文字）が畳まれずに出る。拡大・縮小・移動ができる（FR-014） |
| 5 | 地図で場所を選んで釣り場を登録する（`/spots/new`） | 地図にピンが出て、情報が「未確認」と出る（FR-020） |
| 6 | 釣果を投稿する（`/catches/new`） | すぐタイムラインに出る（FR-010） |
| 7 | 通報する。運営者のアカウントで `/admin/reports` を開き、非表示にする | 通報が一覧に出る。非表示にした投稿が、運営者でないメンバーの画面に出ない（FR-032） |
| 8 | ログアウトする | `/login` に戻る |
| 9 | （できれば）許可アドレスにない Google アカウントでログインする | `/not-invited` に移り、何も見られない（FR-002）。テストユーザーにない人は Google の画面で止まる |

**CSP のエラーと、OpenFreeMap の読み込み先**（C-F02）

1. パソコンの Chrome で地図の画面を開き、開発者ツール（Mac は `Option + Command + I`、Windows は `F12`）を開く。
2. 「Console」に、`Content-Security-Policy` や `Refused to` で始まる赤いエラーが **1 つもない** ことを確かめる。あれば、その文を（個人情報を消して）統括 PM に伝える。
3. 「Network」を開いて画面を読み直し、自分の URL 以外の読み込み先が **`tiles.openfreemap.org` だけ** であることを確かめる（ほかのホストがあれば、ホストの名前を統括 PM に伝える。CSP に足す PR が要る）。

**CPU 時間の見方**（FND-008。無料プランは 1 リクエストあたり 10ms まで）

- Worker の「Metrics」（指標）には、CPU 時間は出ません（2026-12-29 に指示者が確かめた）。Observability の **Query Builder** で見ます（出典: [Query Builder](https://developers.cloudflare.com/workers/observability/query-builder/)。2026-12-29 PM 確認）。`wrangler.jsonc` に `"observability": { "enabled": true }` があるので、リクエストごとの記録が残ります（記録が残るのは 7 日まで）。
  1. ダッシュボードの「Workers & Pages」で、`fisherman-staging` の Worker を開く。
  2. 左の「Observability」を開く（公式ページでは、その中の「Overview」のタブに Query Builder がある）。
  3. 「Visualization」（集計のしかた）に、`Median (P50)`・`P99`・`Max` を選び、数値の項目に `$workers.cpuTimeMs` を選ぶ。
  4. 「Group By」に `$workers.event.request.path` を選ぶ（API ごとに分けて出る）。
  5. 時間の範囲を、確かめを行った時間に合わせる（最大 7 日）。
  6. 「Run」を押す（項目を変えると、自動で実行し直されることもある）。
- 上の 2〜7 を一通り行ったあとに見て、次の API の CPU 時間を、1 つのリクエストの値ではなく、API ごとの P50・P99・Max で統括 PM に伝える（PM が記録する。auth.md §9 の注、features.md の CPU 時間の行）。
  - ログインの開始（`POST /api/auth/sign-in/social`）と戻り（`GET /api/auth/callback/google`）
  - ログインの確認と D1 を含む API（タイムライン・`/api/health/db` など）
  - 釣り場の一覧（`GET /api/spots`。いちばん重い見込みの 1 つ）と、釣り場の情報の保存
- CPU の超過のエラーが出たかを、件数で見る（要件 NFR-001 の受入基準は「CPU 超過エラー（1102 など）が出ない」）。公式の [Limits](https://developers.cloudflare.com/workers/platform/limits/) には、CPU 時間の上限を超えたリクエストは、記録の上で invocation の outcome が `exceededCpu` になり、ダッシュボードの「Metrics」の「Errors by outcome」に `Exceeded CPU limit` と出る、とある（2026-12-29 PM 確認）。
  1. 上の Query Builder で、「Visualization」に `Count`（件数）を選ぶ。
  2. 絞り込み（Filter）に、outcome の項目が `exceededCpu` に等しい、という条件を足す。**項目の名前（例: `$workers.outcome`）は画面で確かめる**（このページでは未確認。§6）。
  3. 「Group By」に `$workers.event.request.path` を選び、時間の範囲を合わせて「Run」を押す。0 件ならよい。
  - 「Metrics」の「Errors by outcome」に `Exceeded CPU limit` があるかも見る。
- 10ms に近い・超えるもの、CPU の超過のエラー（1102・`exceededCpu`）の件数が 1 件以上あれば、API と時刻を統括 PM に伝える。

## 4. 本番にデプロイする（初回・2 回目から）

### 4.1 公開前のチェックリスト（本番の手順の前に、すべて確かめる）

- [ ] `docs/release/release-<版>.md` があり、**指示者のリリースの承認日** が書いてある（書いていなければ本番にデプロイしない。`phase-release`）。版の名前は `v0.1.0`（2026-12-30 に指示者が承認）。
- [ ] ステージングで §3.2 をすべて確かめ、問題がない（または指示者が持ち越しを認めた）。
- [ ] 本番に出すコミットは、**ステージングで確かめたのと同じコミット**（違うときは、先にそのコミットをステージングに出して §3.2 をやり直す）。
- [ ] 結合テストが終わり、指示者が結果を承認した（`docs/test/it-spec.md`・`docs/test/it-report.md`）。未解決の Critical・Major の不具合がない。
- [ ] 利用規約・プライバシーポリシーの文面を指示者が確認済み（F10）。地図の出典が出る（§3.2 の 4）。天気は MVP に入れていないので、気象データの出典の表示は対象外。
- [ ] `wrangler.jsonc` の本番の範囲に `REPLACE_WITH_` がない（§2 の PR がマージ済み）。
- [ ] Google のリダイレクト URI に本番の URL（§1.3 の 3 つ目）があり、テストユーザーがメンバー全員（§7 で増減したときはその人数）。
- [ ] ステージングで CPU 時間を見て、統括 PM に伝えた（§3.2）（または、指示者が持ち越しを認めた。`release-v0.1.0.md` の持ち越し）。
- [ ] 無料枠の使用量の監視（FND-013。1 日 1 回の自動実行）は、**CR-006 で初回リリースの後に回した**（2026-12-28 指示者が決定。`change-log.md`）。この初回リリースでは、`phase-release` の出口条件の「使用量の監視が動作していること」を外す。代わりに、本番のデプロイの後と、公開中は数日おきに、§4.3 の「使用量の見方」でダッシュボードの使用量を見る（案）。
- [ ] 本番用の API トークンの期限が切れていない（U-07）。
- [ ] ステージングの地図の画面の Console に CSP のエラー（`Refused to` など）がないことと、Cloudflare に支払い情報が登録されていないことを、統括 PM に伝えた（v0.1.0 の結合テストの IT-026・IT-027。`release-v0.1.0.md` の持ち越しの 9・4）。
- [ ] リリースのタグ（v0.1.0 なら `v0.1.0`）が、本番に出すコミットに付いている。**指示者が、本番のデプロイの前に、自分の端末で付ける**（PM の環境からはタグを GitHub に送れない。2027-01-01 に分かった）。リポジトリを取り出したフォルダーなら、どれで打ってもよい（例: ステージングのフォルダー。タグは GitHub の側に付くので、ビルドには関係しない）。付けた人の名前に個人のアドレスが入ると、GitHub のメールアドレスの保護で断られるので、GitHub の非公開用アドレスを指定する:

  ```sh
  # 注釈付きのタグを、GitHub の非公開用アドレスで付けて送る（<版> と <今回> を替える）
  git -c user.name=koki0429 -c user.email=70275399+koki0429@users.noreply.github.com tag -a <版> <今回> -m "<版>"
  git push origin <版>
  ```

  断られたら、`git tag -d <版>` で消してから付け直す。確かめ方: `git ls-remote --tags origin '<版>*'`（v0.1.0 なら `'v0.1.0*'`）を実行し（引用符はそのまま付ける）、`refs/tags/<版>^{}` の行の左のハッシュが、本番に出すコミット（§4.2 手順 1 の `<今回>`）と同じならよい。`^{}` の付かない行はタグそのもののハッシュなので、比べない。`^{}` の行がなければ、PM に伝える。

### 4.2 本番の手順（§3.1 との違いだけ）

§3.1 の手順 1〜14 を、次の違いのとおりに行います。**ステージングのフォルダーは使わず、新しく取り出します**（ビルドの結果がステージングの設定のため）。

| 手順 | ステージング | 本番 |
|---|---|---|
| 1 | main の最新のコミットが PR を経てマージされ、CI が成功していることを確かめ、ハッシュを `<今回>` として控える | `<今回>` は main の最新ではなく、**ステージングで確かめたコミットのハッシュ**（v0.1.0 は `8b83088f899676b67a33bcfd6756c64d2222c283`。`release-v0.1.0.md` の対象コミット）。GitHub では、そのコミットの CI（3 つのジョブ）が成功していることだけを確かめる（main がその後に進んでいてもよい） |
| 4 | `~/fisherman-deploy-20261230-staging` | 例: `~/fisherman-deploy-<日付>-production`。**ステージングのフォルダーは使わない**（使うとビルドがステージング用のままで、手順 11 で wrangler が止める）。手順 7 の前に `pwd` で、フォルダーの名前が production のものであることを確かめる。**初回も 2 回目からも**、取り出したあとに、ステージングに出したハッシュと同じであることを `git diff --stat <ステージングに出したハッシュ> <今回>` で確かめる（手順 1 で同じハッシュを `<今回>` にしたので、何も出なければよい。何か出たら、手順 1 の控え間違いなので中止する） |
| 5 | 起点はメモの `fisherman-staging` の行 | 起点はメモの `fisherman-production` の行（本番の初回（v0.1.0）は飛ばす） |
| 6 | `"staging"` の範囲の `REPLACE_WITH_` | `"production"` の範囲の `REPLACE_WITH_` |
| 7 | `CLOUDFLARE_ENV=staging pnpm build` | `CLOUDFLARE_ENV=production pnpm build` |
| 8 | `fisherman-staging` | `"targetEnvironment":"production"`、`"name":"fisherman-production"`、`"database_name":"fisherman-production"`、URL は `https://fisherman-production.<サブドメイン>.workers.dev` |
| 9 | `deployments list --env staging`（2 回目から） | `deployments list --env production`（2 回目から） |
| 10 | `fisherman-staging --env staging` | `fisherman-production --env production`（書き出しのファイル名も `production-...`。初回で 3 つとも未適用なら書き出しを飛ばしてよい。出力は貼らない。Time Travel の確かめはステージングで済んでいるので、本番では飛ばしてよい） |
| 11 | `--env staging` | `--env production` |
| 11-2 | `--env staging` | `--env production`。`BETTER_AUTH_SECRET` はステージングとは別の値にする（同じコマンドでその場で作れば別になる）。**許可アドレスと運営者も入れる**（下の「手順 11-2 の続き」。忘れると誰もログインできない） |
| 11-3 | `deployments list --env staging`（毎回）。版の ID を控え、すぐにメモに `fisherman-staging` の新しい行を足す | `deployments list --env production`（毎回。シークレットを入れないときも行う）。版の ID を控え、すぐにメモに `fisherman-production` の新しい行（`<今回>`・版の ID・日時）を足す |
| 14 | メモに `fisherman-staging` の行が書けていることを確かめる（行は足さない） | メモに `fisherman-production` の行が書けていることを確かめる（行は足さない） |

本番の手順 9（2 回目から）・10・11・11-2・11-3 のコマンド（コピー用）:

```sh
# 本番のデプロイの履歴を表示する（2 回目から。いちばん下の行の版の ID がメモの最新の行と同じで、デプロイの行のいちばん新しい Message が <前回> ならよい）
pnpm exec wrangler deployments list --env production
```

```sh
# 本番の、まだ当てていないマイグレーションを一覧する（3 つとも未適用なら、次の書き出しを飛ばしてよい）
pnpm exec wrangler d1 migrations list fisherman-production --env production --remote
```

```sh
# 本番の D1 を書き出す（リポジトリの外へ。出力は貼らない・人に見せない。終わったら clear）
pnpm exec wrangler d1 export fisherman-production --env production --remote --output ~/fisherman-backups/production-$(date -u +%Y%m%dT%H%M%SZ).sql
```

```sh
# マイグレーションの直前の時刻（UTC）を表示して控える
date -u +%Y-%m-%dT%H:%M:%SZ
```

```sh
# 本番にマイグレーションを当てる
pnpm exec wrangler d1 migrations apply fisherman-production --env production --remote
```

```sh
# 本番にデプロイし、コミットのハッシュを付ける（<今回> は手順 1 の本番の行のとおり、ステージングで確かめたハッシュ）
pnpm exec wrangler deploy --env production --message "<今回>"
```

```sh
# 本番の BETTER_AUTH_SECRET を、その場で作った値で入れる
openssl rand -base64 32 | pnpm exec wrangler secret put BETTER_AUTH_SECRET --env production
```

```sh
# 本番の GOOGLE_CLIENT_SECRET を入れる（聞かれたら貼り付ける）
pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET --env production
```

**手順 11-2 の続き. 本番の許可アドレスと運営者を入れる【本番の初回だけ】**

入れないと、本番では誰もログインできません（「招待されていません」になる）。手順 11-2 のあと、同じ端末で `apps/web` にいるまま、§7.3 の手順 4 と §7.4 のコマンドを、`<環境>` を `production` にして上から 1 つずつ行います（文字の確かめも行う。画面に出たアドレスはチャットに貼らない）。§7.3 の手順 4 の最後の `secret list` は飛ばし（その時点では 3 つしか出ない）、運営者を入れたあとで、下の `secret list` を行います（4 つ出ればよい）。入れるところのコマンドだけを書くと、次のとおりです。

```sh
# 確かめた許可アドレス（全員分）を、本番に入れて端末から消す（§7.3 の手順 4 の確かめのあと）
printf %s "$ALLOWED" | pnpm exec wrangler secret put ALLOWED_EMAILS --env production; unset ALLOWED
```

```sh
# 確かめた運営者のアドレスを、本番に入れて端末から消す（§7.4 の確かめのあと）
printf %s "$ADMIN" | pnpm exec wrangler secret put ADMIN_EMAILS --env production; unset ADMIN
```

2 回目からのデプロイでは行いません（値は残っている。メンバーを変えるときは §7）。

```sh
# 本番のシークレットの名前だけを一覧する（4 つ出ればよい）
pnpm exec wrangler secret list --env production
```

```sh
# 手順 11-3（毎回）: 本番のデプロイの履歴を表示する（デプロイの行の Message が <今回>。いちばん下の行の版の ID を控え、すぐにメモに新しい行を足す。シークレットだけを入れ直したときは、行を足さず版の ID を書き換える）
pnpm exec wrangler deployments list --env production
```

### 4.3 本番のあとの確かめ

- §3.2 を、`<URL>` を `https://fisherman-production.<サブドメイン>.workers.dev` にして行います。ただし、本番に試しの投稿を残したくないときは、5〜7 の投稿・通報は 1 件だけにして、運営者が非表示にします（消す手順はまだない）。
- 結果と証拠（画面の写し・コマンドの結果。個人情報は消す）を統括 PM に伝え、PM が `docs/release/release-<版>.md` のスモークテストの結果に書きます。
- 釣り仲間 2 名に URL を伝えるのは、ここまで問題がなかったあとです。

**使用量の見方**（CR-006。自動の監視（FND-013）ができるまでの代わり。案）

- いつ: 本番のデプロイの後に 1 回。そのあと公開中は数日おきに。
- 指示者が Cloudflare のダッシュボードで、`fisherman-production` の Worker の「Metrics」（指標）と、本番の D1 の「Metrics」を開き、次の値を見る。**画面と項目の名前は要確認**（本番のデプロイの後に確かめる。§3.2 の CPU 時間の見方は Observability の Query Builder で確かめ済みだが、ここの使用量の値の画面は未確認）。
  - Workers のリクエスト数（1 日あたり。無料枠は 10 万）
  - D1 の読み取り行数・書き込み行数（1 日あたり。書き込みの無料枠は 10 万行。読み取りの無料枠は 500 万行。`tech-stack.md` §3、2026-12-20 時点）
  - D1 の容量（無料枠は 1 DB あたり 500MB）
- 上限の 70% に近いものがあれば、項目と値を統括 PM に伝える（ADR-0008 のしきい値と同じ）。近いものがなくても、見た日と値を伝えると記録に残せる。

## 5. うまくいかなかったときの戻し方

どれも、§3.1 の手順 2〜4・9・12 と同じ安全の手順（Claude Code を終了し、確かめたフォルダーで、その場だけトークンを読み込ませる）で行います。手順 4 で確かめたフォルダーが残っていれば、それを使ってよい（install とビルドは済んでいる）。`<環境>` は `staging` か `production` です。

### 5.1 Worker（プログラム）だけを前の版に戻す

**版の ID を付けずに `wrangler rollback` だけを実行しません。** `wrangler secret put` のたびに `Secret Change` の版が増えるため、ID なしで戻すと「直前の版」＝ **同じコードのまま、シークレットが 1 つ足りない版** に戻ることがあるためです。戻す先の版の ID を先に確かめます。

```sh
# デプロイの履歴（古い順で、いちばん下が最新）を表示して、戻す先の版の ID を探す
pnpm exec wrangler deployments list --env <環境>
```

- その環境への初回のデプロイで不具合が出たときは、戻す先がありません。戻さずに統括 PM に伝えます。
- 戻す先は **前回のデプロイ** です。`Message` 欄が `<前回>`（パスワード管理のメモの、その環境の 1 つ前の行のハッシュ。手順 11-3 でメモに書く前に戻すときは、最新の行）のデプロイの行を探し、そこから、`Message` 欄が `<今回>` のデプロイの行の **直前** までのうち、いちばん下（新しい）の行の `Version(s)` の版の ID を使います（前回のデプロイのあとにシークレットを入れていれば、その `Secret Change` の行。メモのその行の版の ID と同じになるはず）。
- メモの版の ID と違う、`<今回>` のデプロイの行の直前の行が一覧（最新の 10 件）にない、のどちらかなら **中止する**（統括 PM に伝える）。`<前回>` のデプロイの行が一覧から消えていても（§7 でシークレットを何度も入れ直したとき）、`<今回>` の行の直前の行の版の ID がメモと同じなら、その ID を使ってよい。メモの版の ID は、前回の手順 11-3 で控えたもの（シークレットだけを入れ直したときは、そのときに書き換えたもの）です。

```sh
# 確かめた版に戻す（理由のメッセージを聞かれたら、短く書く。確認を聞かれたら、戻す先の版の ID が上と同じかを見てから進める）
pnpm exec wrangler rollback <版の ID> --env <環境>
```

- 「The following secrets have changed since version ... was deployed. Please confirm you wish to continue with the rollback」と、変わったシークレットの名前とともに聞かれたら、`n` を入力して **中止する**（統括 PM に、出た文と名前だけを伝える。値は貼らない）。戻す先の版のあとにシークレットが変わっていて、戻すとシークレットが古い値になるか、戻す先がメモと合っていないためです。
- これは D1 のデータもマイグレーションも戻しません（wrangler も警告を出す）。マイグレーションを当てたあとの版から、当てる前の版に戻すと、プログラムと D1 の形が合わなくなることがあります。そのときは統括 PM に伝え、5.2 と合わせて判断します。
- 戻したあと、§3.2 の確かめを行い、ダッシュボードの履歴で、どの版が動いているかを確かめます。
- 戻したら、統括 PM に伝えます。メモの書き方（戻した版をどう記録するか）は、次のデプロイの前に PM と決めます（決めないと、次のデプロイの手順 9 と §7.3 の手順 3 が「いちばん下の行が `Rollback`」で中止になります）。

### 5.2 D1 のデータを過去の時点に戻す（Time Travel）

- 無料プランでは、**過去 7 日以内** の時点にだけ戻せます（基本設計 §7.3）。**戻した時点より後の書き込みは、すべて消えます。** 戻す前に、手順 10 と同じコマンドで、今の D1 を書き出しておきます（出力は貼らない。§0.2）。
- 戻す時刻は、手順 10 で控えた「マイグレーションの直前の時刻」などを使います。

```sh
# D1 を、指定した時刻（UTC。例の形: 2026-12-30T08:00:00Z）の状態に戻す（確認を聞かれたら、データベースの名前と時刻を見てから進める）
pnpm exec wrangler d1 time-travel restore fisherman-<環境> --env <環境> --timestamp=<戻す時刻>
```

- 7 日より前に戻したいときは、手順 10 で書き出したファイルしかありません。そのファイルから戻すときは、次の **案** で行います（まだ試していない。行う前に統括 PM を通じて PM・指示者が判断する）。
  1. 新しい空の D1 を作る（§2.1 と同じく `--update-config=false` を付ける。名前は例: `fisherman-<環境>-restore-<日付>`）。
  2. 書き出したファイルを、新しい D1 に流し込む（下のコマンド）。
  3. `wrangler.jsonc` のその環境の `database_id` を新しい D1 の ID に替える PR を作り、マージしてから、§3.1 の手順でデプロイし直す（今の D1 は消さずに残す）。

```sh
# 書き出したファイルを、新しい D1 に流し込む（案。<新しい D1 の名前> と <書き出したファイル> を替える。--remote を忘れるとローカルの D1 が対象になる）
pnpm exec wrangler d1 execute <新しい D1 の名前> --remote --file <書き出したファイル>
```

### 5.3 シークレットの値を間違えたとき

- 許可アドレス・運営者のときは、§7 で入れ直します。
- それ以外は、手順 11-2 の該当するコマンドで、正しい値を入れ直します（入れ直すと、新しい値ですぐに動く）。版が増えるので、手順 11-2 の「シークレットだけを入れ直すとき」のとおり、手順 11-3 で版の ID を控え直し、メモの最新の行の版の ID を書き換えます。

### 5.4 手順の途中で中止したとき

- 手順 12（トークンを消して端末を閉じる）だけは必ず行います。
- §7 の途中で止めたとき（§3 の手順 11-2 から §7.3 の手順 4・§7.4 を使っていたときは、次の項）は、`unset ALLOWED ADMIN` をしてから、§7.3 の手順 6（フォルダーを消す）と手順 7（トークンを消す）を行います。`secret put` まで終わっていたときは、その前に §7.3 の手順 5（版の ID を控える）と手順 8（メモを書き換える）も行います。
- §3 の手順 11 のデプロイが終わったあと、手順 11-3 でメモに書く前に止めたとき（手順 11-3 で中止したときを除く。手順 11-2 の途中、初回に §7.3 の手順 4・§7.4 を使っているときも含む）や、§5.3 の途中で止めたときは、`unset ALLOWED ADMIN` をしてから、手順 11-3（版の ID を控えてメモに書く）と手順 12 を行います。シークレットがそろっていない版を控えたときは、その旨を統括 PM に伝えます。残りを入れたら、手順 11-3 で版の ID を書き換えます。
- どの手順で、何が出たかを統括 PM に伝えます（トークン・秘密の値・メールアドレスは貼らない）。

## 6. 要確認の一覧（2026-12-29 時点）

| 所 | 内容 | 扱い |
|---|---|---|
| §1.1 | pnpm の入れ方（corepack を想定） | 指示者のパソコンに合わせる |
| §1.2 | 権限で足りるか（Workers Scripts の Edit・D1 の Edit。特に、まだない Worker の最初のデプロイ） | 2026-12-29 に PM が公式ページ（Create API token、API token templates、Workers roles and permissions）で権限の名前と画面の選び方を確かめ、§1.2 を直した。最初のデプロイに Admin が要ることは公式ページにあるが、旧来の Workers Scripts Edit で作れるかは言い切れないので、ステージングで確かめる。**2026-12-29**: ステージングの初回デプロイ（まだない Worker `fisherman-staging` が作られる）は成功した（13:55（Asia/Manila）、指示者の報告）。本番の Worker も初回のデプロイで作られるので、本番でも権限のエラーが出ないかを見る |
| §3.1 手順 6 | `wrangler.jsonc` に `"build"` がないことの CI の検査（基本設計 §7.6 の 8 では「CI でも検査する」） | 2026-12-28 時点の `ci.yml` にはない。人の目で確かめる |
| §3.1 手順 8（C-08） | 生成される設定の場所 | 2026-12-28 にローカルで `CLOUDFLARE_ENV=staging pnpm build` を行い、`apps/web/.wrangler/deploy/config.json` が `../../dist/fisherman/wrangler.json` を指すこと、`targetEnvironment` が `staging`、`name` が `fisherman-staging`、`"build"` がないことを確かめた（設計の「`dist/` の中の `wrangler.json`」は `dist/fisherman/wrangler.json`）。本物のデプロイでも同じかは、ステージングの最初のデプロイ（2026-12-29）で手順 8 を行って確かめる |
| §4.1 | リリース記録の版の名前 | `v0.1.0`。2026-12-30 08:22 に指示者が承認（`docs/release/release-v0.1.0.md`） |
| §4.3 | ダッシュボードで使用量を見る画面と項目の名前（CR-006 の代わりの見方） | 本番のデプロイの後に確かめる |
| §3.2 | Query Builder で outcome（`exceededCpu`）を絞り込む項目の名前 | 公式の Limits のページに outcome `exceededCpu` の記述はあるが、Query Builder の項目の名前は確かめていない。次に Query Builder を開いたときに画面で確かめる |
| §7.3 手順 4・§7.4 | 許可アドレスの確かめのコマンドを、macOS（zsh と BSD の grep・tr）で試していない（2026-12-29 に Linux の bash・GNU grep で、正常・空白・全角の文字・連続したコンマ・@ の抜けの例を試した） | 初めて使うときに、指示者の端末で、正しい一覧のとき 0・0・人数と出ることを確かめる。2026-12-29 15:12（Asia/Manila）に、指示者がステージングで §7 を行ってログインに成功したが、手順 4 のコマンドが出した数字は報告されていないので、要確認のまま |

### 6.1 答えが出たもの（0.2・0.4・0.8 で反映）

| 所 | 内容 | 答え |
|---|---|---|
| §1.3 | ステージングと本番で OAuth クライアントを分けるか | 分けない。1 つのクライアントにリダイレクト URI を 3 つ（基本設計 §6.5） |
| §2.2 | クライアント ID をチャットで伝えてよいか | 伝えてよい（公開してよい値。基本設計 §6.5）。秘密情報はクライアント シークレットだけ。`status.md` の食い違いも直した |
| §2.1 | D1 の場所の指定（`--location`） | 付けない |
| §3.1 手順 10 | 空の D1 を書き出したときの動き | 初回で `d1 migrations list` が 3 つとも未適用なら、書き出しを飛ばしてよい |
| §3.1 手順 5・9・11-3・14（C-10） | デプロイのハッシュをどこで確かめるか | `wrangler deployments list` の `Message` 欄。シークレットの設定のたびに `Secret Change` の行が増える（レビューの指摘。`Message`・`Secret Change` の表示があることは、入っている wrangler 4.176.2 の中身で確かめた） |
| §5.2 | 書き出したファイルから D1 を戻す手順 | 新しい D1 に `d1 execute --remote --file` で流し込む案（まだ試していない） |
| §3.2（C-F02） | OpenFreeMap が読みに行くホストが `tiles.openfreemap.org` だけか | だけだった。2026-12-29 にステージングで、指示者が地図の画面の Network の記録（HAR）を出した: 20 件の通信のうち、自分の URL が 8 件、`tiles.openfreemap.org` が 12 件（styles・fonts・sprites・planet、すべて 200）。ほかのホストはない（`docs/test/it-report.md` の IT-026。0.8 で反映）。ただし、Console に CSP のエラーがないかの報告はまだない（IT-026 は保留） |
| §3.2 | CPU 時間を見る画面と項目の名前 | Worker の「Metrics」には出ない（2026-12-29 指示者が確認）。Observability の Query Builder で、`$workers.cpuTimeMs` を `$workers.event.request.path` ごとに見る（公式の [Query Builder](https://developers.cloudflare.com/workers/observability/query-builder/)、2026-12-29 PM 確認。0.8 で §3.2 を直した） |
| §4.1 | 使用量の監視（FND-013）を公開前に作るか | 作らない。初回リリースの後に回す（CR-006。2026-12-28 21:42（Asia/Manila）、指示者が Claude Duet のタスクのスレッドで「後に回す」と回答。0.4 で反映）。後に作る期限は決めていない |

## 7. メンバーを追加する・外す（許可アドレスの変更）

ログインできる人を変えるときは、**この §7 だけを上から順に行えば終わります**（§3・§4 のビルド・マイグレーション・デプロイは要りません）。コードは今動いているもののままで、許可アドレスのシークレットだけを入れ替えます。

- その環境にまだ一度もデプロイしていないとき（初回）は、§7 ではなく、§3.1（本番は §4.2）の手順 11-2 で入れます。

### 7.1 先に知っておくこと

- **許可アドレスは「足す」のではなく「全体を入れ替える」ものです。** `wrangler secret put` は、前の値を新しい値で丸ごと置き換えます。毎回、**全員分のアドレスをコンマ区切りで** 入れます（例の形: `member@example.com,admin@example.com`。実際のアドレスはこの手順書にもチャットにも書きません）。
- 全員分の一覧は、パスワード管理のメモに 1 行で置いておきます（例: 「fisherman の許可アドレス（全員分）」と「fisherman の運営者」の 2 行）。メンバーを変えるときは、まずこの行を直し、その行をそのまま貼り付けます。
- アドレスは、その人が **Google にログインするときのアドレスそのもの** にします（Gmail なら `@gmail.com` まで。ドットの位置もそのとおりに書く）。大文字・小文字の違いと前後の空白は、アプリが同じとみなします。**全角の文字や似た記号（全角の `＠`・`．`・`，` など）が 1 文字でも混ざると、ログインできません**（画面には「招待されていません」と出ます）。このため、§7.3 の手順 4 で、入れる前に文字を確かめます。空白も念のため入れません。
- 運営者（`ADMIN_EMAILS`）は、許可アドレスにも入っている必要があります。運営者は 1 人以上にします（通報を見て非表示にする人がいなくなるため）。
  - **運営者の役割だけを外す**（メンバーのままにする）: `ADMIN_EMAILS` だけを入れ直します（§7.4）。
  - **運営者をメンバーから外す**: 許可アドレスと `ADMIN_EMAILS` の両方から外します。`ADMIN_EMAILS` に残したままだと、あとで許可アドレスに戻したときに、運営者にも戻ってしまうためです。
- 外した人は、ログインしたままでも、次の操作でログインの画面に戻されます（アプリが操作のたびに、許可アドレスを確かめるため）。その人の投稿は消えず、ほかのメンバーに見え続けます（見せたくないときは、運営者が非表示にする）。
- ステージングと本番は、別々に入れます。**ステージングで入れて、ログインを確かめてから、本番に入れます。**

### 7.2 Google の準備（追加するときだけ）

Google Cloud のコンソールの OAuth の同意画面の設定（§1.3 で開いた画面）で、追加する人のアドレスを **テストユーザー** に足します。同意画面が「テスト中」の間は、テストユーザーにない人は、許可アドレスに入れても Google の画面で止まります。

外すときは、§7.3 が終わってから、テストユーザーからも消してかまいません（消さなくても、許可アドレスにいなければログインできません）。

### 7.3 手順（ステージング → 本番の順に、環境ごとに 1 回ずつ行う）

以下の `<環境>` は `staging` か `production` です。最初は `staging` で行い、手順 9 でログインを確かめてから、`production` で同じことを行います。

**手順 1. Claude Code を終了し、デプロイ用の OS の利用者に切り替える**（§3.1 の手順 2・3 と同じ）

**手順 2. 今動いているコミットを、決まった名前のフォルダーに取り出す**

パスワード管理のメモから、その環境（`fisherman-staging` か `fisherman-production`）の最新の行の、コミットのハッシュと版の ID を読みます。以下では `<動いているコミット>`・`<メモの版の ID>` と書きます。このコミットは、デプロイのときに §3.1 の手順 6 で確かめ済みなので、ここでは差分の確かめをしません。

```sh
# リポジトリを、環境ごとに決まった名前のフォルダーに取り出す
git clone https://github.com/koki0429/fisherman.git ~/fisherman-members-<環境>
```

- 「already exists」と出て失敗したら、前回のフォルダーが残っています。手順 6 のコマンドで消してから、やり直します。

```sh
# 取り出したフォルダーに移り、今動いているコミットに切り替える
cd ~/fisherman-members-<環境> && git checkout <動いているコミット>
```

```sh
# いま切り替わっているコミットのハッシュを表示する（メモのハッシュと同じならよい。違えば中止する）
git rev-parse HEAD
```

```sh
# lockfile のとおりに依存パッケージを入れる（wrangler を使うため。ビルドはしない）
pnpm install --frozen-lockfile
```

**手順 3. トークンを読み込ませ、つながりと今の版を確かめる**

トークンは、パスワード管理にある期限内のものを使います。期限が切れていれば（または使ったあとに削除していれば）、先に §1.2 の 3 で作り直します。

```sh
# アカウント ID を読み込ませる（秘密ではない。貼り付けて Enter）
printf 'アカウント ID: '; read CLOUDFLARE_ACCOUNT_ID; export CLOUDFLARE_ACCOUNT_ID
```

```sh
# API トークンを、画面にも履歴にも残さずに読み込ませる（パスワード管理から貼り付けて Enter。貼っても何も表示されない）
printf 'API トークン: '; read -s CLOUDFLARE_API_TOKEN; echo; export CLOUDFLARE_API_TOKEN
```

```sh
# トークンが入ったことだけを確かめる（値は表示しない）。「入った」と出ればよい
[ -n "$CLOUDFLARE_API_TOKEN" ] && echo 入った || echo 空
```

```sh
# wrangler の設定ファイルがあるフォルダーに移り、自分のアカウントにつながることを確かめる
cd apps/web && pnpm exec wrangler whoami
```

```sh
# その環境のデプロイの履歴（最新の 10 件。古い順で、いちばん下が最新）を表示する
pnpm exec wrangler deployments list --env <環境>
```

- `whoami` の見方は §3.1 の手順 9 と同じです。
- **いちばん下の行の `Version(s)` の版の ID が `<メモの版の ID>` と同じなら** よい。デプロイの行（`Source` が `Secret Change`・`Rollback` でない行）が一覧に残っていれば、そのいちばん新しい行の `Message` が `<動いているコミット>` であることも見ます（§7 を何度も行うと、`Secret Change` の行に押し出されて、一覧から消えることがあります）。
- **中止する例**: `whoami` や `deployments list` がエラーになる／アカウント ID が違う／いちばん下の行の版の ID がメモと違う／いちばん下の行が `Rollback`。

**手順 4. 許可アドレスを、確かめてから入れる**

ここは、上から 1 つずつ実行します。**英数字の入力（半角）にしてから** 行います。画面に出たアドレスは、チャットに貼りません。

```sh
# 全員分のアドレスを、この端末にだけ一時的に読み込ませる（パスワード管理の 1 行を貼り付けて Enter）
printf '許可アドレス（全員分）: '; read -r ALLOWED
```

```sh
# アドレスに使えない文字（全角の文字・空白など）があれば 1、なければ 0 と出る。0 ならよい
printf '%s\n' "$ALLOWED" | LC_ALL=C grep -c '[^A-Za-z0-9@._+,-]'
```

```sh
# アドレスの形になっていないもの（コンマの打ち間違いや @ の抜けなど）の数を表示する。0 ならよい
printf '%s\n' "$ALLOWED" | tr ',' '\n' | LC_ALL=C grep -Evc '^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'
```

```sh
# 入っている人数を表示する。メンバーの人数と同じならよい（0 なら中止する）
printf '%s\n' "$ALLOWED" | tr ',' '\n' | grep -c .
```

- どれかが違えば、次のコマンドに進まず、`unset ALLOWED` をしてから、パスワード管理の 1 行を直して、この手順 4 の最初からやり直します。
- 3 つともよければ、次で入れます。

```sh
# 確かめた値を、そのままその環境の許可アドレスとして入れ、端末から消す
printf %s "$ALLOWED" | pnpm exec wrangler secret put ALLOWED_EMAILS --env <環境>; unset ALLOWED
```

- エラーで終わったときは、値は端末から消えています。wrangler が案内する別のコマンドやダッシュボードには進まず、出た文（アドレスを除く）を統括 PM に伝えます。

```sh
# 入っているシークレットの名前だけを一覧する（値は出ない）。4 つの名前が出ればよい
pnpm exec wrangler secret list --env <環境>
```

**手順 5. 新しい版の ID を控える**

```sh
# デプロイの履歴を表示する（いちばん下に Secret Change の行が 1 つ増えていればよい）
pnpm exec wrangler deployments list --env <環境>
```

- いちばん下の行の `Source` が `Secret Change` で、その版の ID が `<メモの版の ID>` と違う（新しい）ならよい。
- **いちばん下の行の `Version(s)` の版の ID**（`(100%)` のあとの英数字。秘密ではない）を控えます。

**手順 6. フォルダーを消す**（まだデプロイ用の利用者のまま行う）

```sh
# ホームに移り、消すフォルダーの名前を表示する（~/fisherman-members-<環境> が 1 つ出ればよい）
cd ~ && ls -d ~/fisherman-members-<環境>
```

```sh
# この手順で取り出したフォルダーを消す
rm -rf ~/fisherman-members-<環境>
```

**手順 7. トークンを消し、端末を閉じる**（§3.1 の手順 12 と同じ）

```sh
# トークンとアカウント ID を、この端末から消す
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
```

```sh
# 端末を閉じる
exit
```

- デプロイ用の OS の利用者からログアウトします。
- このために短い期限のトークンを作った場合は、ダッシュボードでそのトークンを削除します（U-07）。

**手順 8. 記録する**

- パスワード管理のメモの、その環境の最新の行の **版の ID だけを、手順 5 で控えたものに書き換えます**（行は足しません。コミットのハッシュは変わりません）。書き換えないと、次に §7 や §5.1 を行うときにメモと合わず、中止になります。
- 統括 PM には「どの環境で、何人にしたか、新しい版の ID」だけを伝えます（アドレスは伝えない）。

**手順 9. ログインを確かめる**

- 追加した人（または自分）に、その環境の URL を開いてログインしてもらいます。初めての人は、`/welcome` で規約に同意し、表示名を入れると、タイムラインが出ればよい（§3.2 の 2 と同じ）。
- 「招待されていません」の画面になったら、アドレス欄の `?error=` のあとの文字を統括 PM に伝えます（アドレスは伝えない）。
- ステージングで確かめられたら、`<環境>` を `production` にして、手順 1 から行います。

### 7.4 運営者（ADMIN_EMAILS）を変えるとき

§7.3 の手順 4 の代わりに、次を行います（ほかの手順は同じ）。運営者と許可アドレスを両方変えるときは、§7.3 の手順 4 のあとに続けて行います。

```sh
# 運営者のアドレスを、この端末にだけ一時的に読み込ませる（パスワード管理の運営者の行を貼り付けて Enter）
printf '運営者のアドレス: '; read -r ADMIN
```

```sh
# アドレスに使えない文字があれば 1、なければ 0 と出る。0 ならよい
printf '%s\n' "$ADMIN" | LC_ALL=C grep -c '[^A-Za-z0-9@._+,-]'
```

```sh
# アドレスの形になっていないものの数を表示する。0 ならよい
printf '%s\n' "$ADMIN" | tr ',' '\n' | LC_ALL=C grep -Evc '^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'
```

```sh
# 入っている人数を表示する。運営者の人数と同じならよい（0 なら中止する）
printf '%s\n' "$ADMIN" | tr ',' '\n' | grep -c .
```

- 運営者のアドレスが、パスワード管理の許可アドレス（全員分）の行にも入っていることを、目で確かめます。
- どれかが違えば、`unset ADMIN` をして、パスワード管理の行を直してからやり直します。

```sh
# 確かめた値を、そのままその環境の運営者として入れ、端末から消す
printf %s "$ADMIN" | pnpm exec wrangler secret put ADMIN_EMAILS --env <環境>; unset ADMIN
```

- 手順 5 では、`Secret Change` の行が、入れたシークレットの数だけ増えます（いちばん下の行の版の ID を控えます）。
