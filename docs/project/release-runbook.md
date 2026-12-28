# ステージング・本番のデプロイの手順書（指示者が自分のパソコンで行う）

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.1 | 2026-12-28 | Claude（文書担当） | 未承認 | 初版（FND-011。CR-004・ADR-0007・基本設計 §7.6 の手順を、コピーして使えるコマンドにした） |

この手順書は、指示者が **12/30 にステージング**、**12/31 に本番** へ、自分のパソコンのターミナルから手でデプロイするためのものです（FND-011 の受入基準「指示者が手順書どおりに、自分の端末からステージング・本番へデプロイできる」。CR-004）。

## 0. はじめに（必ず読む）

### 0.1 守ること

- **AI（Claude Code・Claude Duet）は、秘密の値にもトークンにも触れません。デプロイもしません**（Q-022 = A、ADR-0007）。この手順はすべて指示者が行います。
- **`wrangler login` は使いません。** パソコンにログインが残り、同じパソコンで動く Claude Code が使えてしまうためです（HNS-005 (1)）。代わりに、Cloudflare の API トークンを、その場だけターミナルに読み込ませ、終わったら消します。
- トークン・秘密の値は、チャット・GitHub・ファイル・シェルの設定（`.zshrc` など）に書きません。置き場所はパスワード管理（指示者のもの）だけです。
- この手順書の `<...>` は、その場で自分の値に置き換える所です。**秘密の値はコマンドに直接書きません**（画面と履歴に残るため）。秘密の値は、wrangler が聞いてくる欄に貼り付けます（画面に出ません）。

### 0.2 この手順書の書き方

- コマンドは、そのままコピーできるコードブロックで書き、上に「何をするか」を 1 行で書きます。
- **中止する** と書いた所で条件に合わなければ、そこで止めて、統括 PM（Claude Duet）に「どの手順で、何が出たか」を伝えてください（秘密の値やトークンは貼らない）。
- 「要確認」は、手順書を書いた時点で確かめられなかった所です（一覧は §6）。

### 0.3 全体の流れ

```
§1 事前の準備（1 回だけ）
   ↓
§2 D1 を作り、ID などをリポジトリに入れる（PR。12/30 の前半）
   ↓
§3 ステージングにデプロイして確かめる（12/30）
   ↓  不具合があれば、PR で直して §3 をやり直す
§4 本番にデプロイして確かめる（12/31。§4.1 のチェックリストを先に）
```

`§5` は、うまくいかなかったときの戻し方です。

## 1. 事前の準備（1 回だけ）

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

1. ブラウザで Cloudflare のダッシュボードにログインし、**アカウント ID** を控える（秘密ではないが、リポジトリには書かない）。
2. workers.dev の **サブドメイン** を確かめる（URL が `https://fisherman-staging.<サブドメイン>.workers.dev` になる）。
3. **API トークン** を作る（ダッシュボードの「My Profile」→「API Tokens」→「Create Token」→ カスタムのトークン。画面の名前は要確認）。
   - 権限: デプロイとマイグレーションに要るものだけ。想定は「Account / Workers Scripts / Edit」と「Account / D1 / Edit」（**正式な名前と、これで足りるかは要確認**。足りないと wrangler が権限のエラーを出すので、そのときは統括 PM に、出たエラーの文だけを伝える）。
   - 対象のアカウント: 自分のアカウントだけ。
   - 有効期限: デプロイのたびに短い期限（例: 1 日）で作る。少なくとも 2027-01-31 までにする（U-07 = 推奨どおり）。
   - 作ったトークンはパスワード管理にだけ保存する。

### 1.3 Google の準備（ログイン）

Google Cloud の OAuth の設定で、次を確かめます（基本設計 §6.5、`docs/project/status.md` の「12/24 の指示者の作業」）。

- 同意画面は「外部」「テスト中」。スコープは既定（openid・email・profile）のまま増やさない（NFR-005）。
- **テストユーザー** に、指示者と釣り仲間 2 名の Gmail（計 3 名）が入っている。
- OAuth クライアント（ウェブ アプリケーション）の **承認済みのリダイレクト URI** に、次の 3 つが入っている（`<サブドメイン>` は §1.2 の 2）。

```text
http://localhost:5173/api/auth/callback/google
https://fisherman-staging.<サブドメイン>.workers.dev/api/auth/callback/google
https://fisherman-production.<サブドメイン>.workers.dev/api/auth/callback/google
```

- **クライアント ID**（公開してよい値。`wrangler.jsonc` に書く）と **クライアント シークレット**（秘密。パスワード管理にだけ置く）を控える。
- ステージングと本番で同じ OAuth クライアントを使う想定（`wrangler.jsonc` の両方の環境に同じ仮の値 `REPLACE_WITH_GOOGLE_CLIENT_ID` がある）。分けるかは要確認。

## 2. D1 を作り、ID などをリポジトリに入れる（12/30 の前半）

`apps/web/wrangler.jsonc` には、仮の値 `REPLACE_WITH_` で始まる所があります。これを本物の値（どれも秘密ではない）に置き換え、**PR を経て main に入れてから** デプロイします（デプロイするのは、main にあって CI に通ったコミットだけ。ADR-0007）。

| 環境の範囲 | 項目 | 今の仮の値 | 置き換える値 |
|---|---|---|---|
| `env.staging.vars` | `BETTER_AUTH_URL` | `https://fisherman-staging.REPLACE_WITH_SUBDOMAIN.workers.dev` | `REPLACE_WITH_SUBDOMAIN` を、§1.2 の 2 のサブドメインに |
| `env.staging.vars` | `GOOGLE_CLIENT_ID` | `REPLACE_WITH_GOOGLE_CLIENT_ID` | §1.3 のクライアント ID |
| `env.staging.d1_databases` | `database_id` | `REPLACE_WITH_STAGING_DATABASE_ID` | 下の 2.1 で作る `fisherman-staging` の ID |
| `env.production.vars` | `BETTER_AUTH_URL` | `https://fisherman-production.REPLACE_WITH_SUBDOMAIN.workers.dev` | 同じサブドメインに |
| `env.production.vars` | `GOOGLE_CLIENT_ID` | `REPLACE_WITH_GOOGLE_CLIENT_ID` | 同じクライアント ID（§1.3 の注） |
| `env.production.d1_databases` | `database_id` | `REPLACE_WITH_PRODUCTION_DATABASE_ID` | 下の 2.1 で作る `fisherman-production` の ID |

最上位の `vars`・`d1_databases`（`fisherman-local` など）はローカル用なので、変えません。

### 2.1 D1 を作る（トークンを使う）

D1 を作るのにも wrangler（`node_modules` の中）とトークンを使うので、§3.1 の手順 1〜4、手順 6（初回）、手順 7 の `pnpm install` だけ（ビルドは不要）、手順 9（`cd apps/web` と `wrangler whoami` まで）を先に行ってから、次を実行します。手順 6 の `REPLACE_WITH_` の確認は、このときは値がまだ仮なので飛ばします。本番の D1 も、ここでまとめて作っておくと、PR が 1 回で済みます（空の D1 を作るだけで、本番の Worker はまだ作られません）。

```sh
# ステージングの D1 を作る（表示される database_id を控える）
pnpm exec wrangler d1 create fisherman-staging
```

```sh
# 本番の D1 を作る（表示される database_id を控える）
pnpm exec wrangler d1 create fisherman-production
```

- 「Would you like Wrangler to add it on your behalf?」（設定ファイルに書き足すか）と聞かれたら、**`n`** と答えます。取り出したフォルダーのファイルを変えないためです（値は PR で入れる）。
- 場所の指定（`--location`）は付けません（設計で決めていない。要確認）。
- 終わったら §3.1 の手順 12 のとおり、トークンを消して端末を閉じます。

### 2.2 値をリポジトリに入れる（PR）

1. 控えた値（サブドメイン・クライアント ID・D1 の ID 2 つ。どれも秘密ではない）を、統括 PM に伝え、PM が `wrangler.jsonc` を直す PR を作ります。
   - ただし、`docs/project/status.md` の「12/24 の指示者の作業」には「クライアント ID とシークレットはチャットや GitHub に貼らない」とあり、基本設計 §6.5 の「クライアント ID は公開してよい」と食い違います。クライアント ID をチャットで伝えてよいか、指示者が自分で `wrangler.jsonc` を直すかは **要確認**（シークレットは、どちらの場合もチャットに貼らない）。
2. PR の差分が、上の表の 6 か所だけであることを確かめ、CI が通ったら、指示者が承認してマージします。

## 3. ステージングにデプロイする（12/30）

### 3.1 手順（毎回この順で行う）

**手順 1. GitHub でデプロイするコミットを決める**

GitHub の画面で、main の最新のコミットが PR を経てマージされ、CI（3 つのジョブ）が成功していることを確かめ、そのコミットのハッシュ（40 文字）を控えます。以下では `<今回>` と書きます。

**手順 2. Claude Code を終了する**

Claude Code（ターミナル・デスクトップのアプリ・Remote Control）をすべて終了します。トークンを読み込ませている間、同じパソコンで AI を動かさないためです。

**手順 3. デプロイ用の OS の利用者に切り替える**（§1.1。U-11）

**手順 4. 新しいフォルダーにリポジトリを取り出す**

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

**手順 5. 差分の起点（前回デプロイしたコミット）を読む**

- **初回（その環境にまだデプロイしたことがない）**: 起点はありません。手順 6 の「初回」を行います。12/30 のステージングと 12/31 の本番は、どちらも初回です。
- **2 回目から**: ブラウザで Cloudflare のダッシュボードにログインし（`wrangler login` は使わない）、その環境の Worker（`fisherman-staging`）のデプロイの履歴から、**コミットのハッシュの付いた最新の行** のハッシュを読みます（手順 11 で付けたもの）。以下では `<前回>` と書きます。シークレットの設定でも行が増えることがあるので、ハッシュの付いた行を選びます。ハッシュが表示されないと分かったとき（要確認 C-10）は、手順 14 でパスワード管理のメモに残したハッシュを使います。`docs/release/` の記録と食い違ったら **中止する**。

**手順 6. 差分を確かめる（まだ install もビルドもしない）**

`pnpm install` とビルドは、リポジトリの中のコード（AI も変えられる）を自分のパソコンで動かします。その前に確かめます。

2 回目から:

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

初回（12/30 のステージング、12/31 の本番）:

```sh
# 画面・API のソースと docs 以外の、管理されているファイルを一覧する（install・ビルドで動くファイルを探すため）
git ls-files | grep -v -E '^(apps/web/(src|worker|shared)/.*\.tsx?$|docs/)'
```

- 一覧のうち、install・ビルド・デプロイのときに動く・読まれるファイルの今の中身を、上の「とくに見るもの」と同じ観点で見ます。2026-12-28 時点で該当するのは、`package.json`・`apps/web/package.json`・`pnpm-workspace.yaml`・`pnpm-lock.yaml`・`apps/web/vite.config.ts`・`apps/web/wrangler.jsonc` です（`.npmrc`・`.pnpmfile.cjs` はない）。`vite.config.ts` が読み込むのは `node:fs`・`node:url`・`@cloudflare/vite-plugin`・`@vitejs/plugin-react`・`vite` だけで、ほかに増えていたら中身を見ます。

毎回:

```sh
# .env で始まるファイルがリポジトリにないことを確かめる。何も出なければよい
git ls-files | grep -E '(^|/)\.env'
```

```sh
# 取り出したフォルダーにも .env* と .dev.vars がないことを確かめる。何も出なければよい（.dev.vars があると、ビルドで配布物に写される）
find . -name '.env*' -o -name '.dev.vars' | grep -v node_modules
```

```sh
# wrangler.jsonc に、デプロイのときにコマンドを動かす項目（"build"）がないことを確かめる。何も出なければよい（CI ではまだ検査していない。要確認）
grep -n '"build"' apps/web/wrangler.jsonc
```

```sh
# ステージングの範囲に仮の値 REPLACE_WITH_ が残っていないことを確かめる。何も出なければよい（auth.md §9 の注）
sed -n '/"staging": {/,/^    },/p' apps/web/wrangler.jsonc | grep -n REPLACE_WITH_
```

- 何か出たら **中止する**（§2 の PR がまだ main に入っていない、など）。本番のときは `"staging"` を `"production"` に替えます。この範囲の取り方は、今の字下げ（環境の閉じ括弧が空白 4 つと `},`）が前提です。

**手順 7. 依存パッケージを入れ、ステージング用にビルドする（まだトークンを入れない）**

```sh
# lockfile のとおりに依存パッケージを入れる（lockfile と食い違えば失敗する）
pnpm install --frozen-lockfile
```

```sh
# ステージングの設定でビルドする（CLOUDFLARE_ENV はこの 1 行だけに効く。export しない）
CLOUDFLARE_ENV=staging pnpm build
```

**手順 8. 生成されたデプロイ用の設定を確かめる**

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

**手順 9. トークンをこの端末にだけ読み込ませる**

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

**手順 10. D1 を書き出してから、マイグレーションを当てる**（HNS-032）

書き出したファイルには個人情報が入るので、**リポジトリと Claude Code の作業ディレクトリの外** に保存します（例: `~/fisherman-backups/`）。デプロイ用の OS の利用者のフォルダーなら、AI からは読めません。

```sh
# 書き出しの置き場所を作る（リポジトリの外）
mkdir -p ~/fisherman-backups
```

```sh
# ステージングの D1 の全体（スキーマとデータ）を書き出す。--remote を忘れるとローカルの D1 が対象になる
pnpm exec wrangler d1 export fisherman-staging --env staging --remote --output ~/fisherman-backups/staging-$(date -u +%Y%m%dT%H%M%SZ).sql
```

- 初回の D1 は空です。空のときの書き出しの動き（空のファイルになるか、エラーになるか）は要確認。エラーになったときに初回だけ飛ばしてよいかは、統括 PM を通じて PM の判断を受けてください。

```sh
# マイグレーションの直前の時刻（UTC）を表示して控える（§5.2 で D1 を戻すときに使う）
date -u +%Y-%m-%dT%H:%M:%SZ
```

```sh
# まだ当てていないマイグレーションを一覧する（初回は 0000_init・0001_auth・0002_features の 3 つ）
pnpm exec wrangler d1 migrations list fisherman-staging --env staging --remote
```

```sh
# マイグレーションを当てる（確認を聞かれたら、一覧が上と同じであることを見てから進める）
pnpm exec wrangler d1 migrations apply fisherman-staging --env staging --remote
```

初回だけ、D1 の Time Travel（過去の時点に戻す機能）の情報を表示し、基本設計 §7.3 の「無料プランは 7 日」と矛盾しないことを確かめます（C-01 の ②。結果を統括 PM に伝える）。

```sh
# D1 の Time Travel の情報を表示する
pnpm exec wrangler d1 time-travel info fisherman-staging --env staging
```

**手順 11. デプロイする（今回のコミットのハッシュを付ける）**

```sh
# ビルド済みの設定でステージングにデプロイし、コミットのハッシュをメッセージとして付ける（--env は手順 7 の環境と違えば wrangler が止める）
pnpm exec wrangler deploy --env staging --message "<今回>"
```

- `--message` は、入っている wrangler 4.176.2 にあることを確かめた。ダッシュボードの履歴に表示されるかは要確認（C-10）。
- 表示された URL が `https://fisherman-staging.<サブドメイン>.workers.dev` であることを確かめます。

**手順 11-2. シークレットを入れる（初回と、値を変えるとき）**

Worker が要るシークレットは、次の 4 つです（`apps/web/worker/env.d.ts`、基本設計 §6.5）。Turnstile の `TURNSTILE_SECRET_KEY` は、FR-041 を初回リリースの後に回したため（CR-005）、今は要りません。

| 名前 | 中身 | 値の置き場所 |
|---|---|---|
| `BETTER_AUTH_SECRET` | ログインの状態の署名の鍵（32 文字以上の、乱雑な文字） | 下のコマンドでその場で作る（どこにも残さない） |
| `GOOGLE_CLIENT_SECRET` | Google の OAuth のクライアント シークレット | パスワード管理（§1.3） |
| `ALLOWED_EMAILS` | ログインを許すメールアドレス（3 名。コンマ区切り） | 指示者の手元 |
| `ADMIN_EMAILS` | 運営者のメールアドレス（コンマ区切り。運営者は `ALLOWED_EMAILS` にも入れる。auth.md の `isAdmin`） | 指示者の手元 |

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

```sh
# 許可アドレスを入れる（聞かれたら、3 名のアドレスをコンマ区切りで貼り付けて Enter）
pnpm exec wrangler secret put ALLOWED_EMAILS --env staging
```

```sh
# 運営者のアドレスを入れる（聞かれたら、運営者のアドレスを貼り付けて Enter）
pnpm exec wrangler secret put ADMIN_EMAILS --env staging
```

```sh
# 入っているシークレットの名前だけを一覧する（値は出ない）。4 つの名前が出ればよい
pnpm exec wrangler secret list --env staging
```

- 許可アドレスを変えるとき（メンバーの追加・削除）も、手順 1〜9・12 のあとで、`ALLOWED_EMAILS` を入れ直します。

**手順 12. トークンを消し、端末を閉じる**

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

**手順 13. 画面で確かめる**（§3.2）

**手順 14. 記録する**

- ダッシュボードの `fisherman-staging` のデプロイの履歴に、`<今回>` の付いた行があることを確かめます（次のデプロイの手順 5 の起点）。表示されないときは、`<今回>` をパスワード管理のメモ（AI が読めない場所）に残します（C-10）。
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

- ダッシュボードの `fisherman-staging` の Worker の「Metrics」（指標）で、CPU 時間（中央値・P99 など）を見る。Workers Logs（「Logs」／「Observability」）で、リクエストごとの CPU 時間も見られる想定。**画面と項目の名前は要確認**。
- 上の 2〜7 を一通り行ったあとに見て、次の API の CPU 時間を統括 PM に伝える（PM が記録する。auth.md §9 の注、features.md の CPU 時間の行）。
  - ログインの開始（`POST /api/auth/sign-in/social`）と戻り（`GET /api/auth/callback/google`）
  - ログインの確認と D1 を含む API（タイムライン・`/api/health/db` など）
  - 釣り場の一覧（`GET /api/spots`。いちばん重い見込みの 1 つ）と、釣り場の情報の保存
- 10ms に近い・超えるもの、CPU の超過のエラー（1102 など）が出たら、統括 PM に伝える。

## 4. 本番にデプロイする（12/31）

### 4.1 公開前のチェックリスト（本番の手順の前に、すべて確かめる）

- [ ] `docs/release/release-<版>.md` があり、**指示者のリリースの承認日** が書いてある（書いていなければ本番にデプロイしない。`phase-release`）。版の名前は要確認。
- [ ] ステージングで §3.2 をすべて確かめ、問題がない（または指示者が持ち越しを認めた）。
- [ ] 本番に出すコミットは、**ステージングで確かめたのと同じコミット**（違うときは、先にそのコミットをステージングに出して §3.2 をやり直す）。
- [ ] 結合テストが終わり、指示者が結果を承認した（`docs/test/it-*.md`。12/30）。未解決の Critical・Major の不具合がない。
- [ ] 利用規約・プライバシーポリシーの文面を指示者が確認済み（F10）。地図の出典が出る（§3.2 の 4）。天気は MVP に入れていないので、気象データの出典の表示は対象外。
- [ ] `wrangler.jsonc` の本番の範囲に `REPLACE_WITH_` がない（§2 の PR がマージ済み）。
- [ ] Google のリダイレクト URI に本番の URL（§1.3 の 3 つ目）があり、テストユーザーが 3 名。
- [ ] ステージングで CPU 時間を見て、統括 PM に伝えた（§3.2）。
- [ ] 無料枠の使用量の監視（FND-013。1 日 1 回の自動実行）: 2026-12-28 時点でまだ作っていない（`scripts/usage-monitor/` がない）。`phase-release` は動いていることを出口条件にしているので、公開前に作るか後に回すかは **要確認**（PM・指示者の判断）。
- [ ] 本番用の API トークンの期限が切れていない（U-07）。

### 4.2 本番の手順（§3.1 との違いだけ）

§3.1 の手順 1〜14 を、次の違いのとおりに行います。**ステージングのフォルダーは使わず、新しく取り出します**（ビルドの結果がステージングの設定のため）。

| 手順 | ステージング | 本番 |
|---|---|---|
| 4 | `~/fisherman-deploy-20261230-staging` | 例: `~/fisherman-deploy-20261231-production` |
| 5 | 起点は `fisherman-staging` の履歴 | 起点は `fisherman-production` の履歴（12/31 は初回）。あわせて、ステージングに出したハッシュと同じであることを `git diff --stat <ステージングに出したハッシュ> <今回>` で確かめる（何も出なければ同じ） |
| 6 | `"staging"` の範囲の `REPLACE_WITH_` | `"production"` の範囲の `REPLACE_WITH_` |
| 7 | `CLOUDFLARE_ENV=staging pnpm build` | `CLOUDFLARE_ENV=production pnpm build` |
| 8 | `fisherman-staging` | `"targetEnvironment":"production"`、`"name":"fisherman-production"`、`"database_name":"fisherman-production"`、URL は `https://fisherman-production.<サブドメイン>.workers.dev` |
| 10 | `fisherman-staging --env staging` | `fisherman-production --env production`（書き出しのファイル名も `production-...`） |
| 11 | `--env staging` | `--env production` |
| 11-2 | `--env staging` | `--env production`。`BETTER_AUTH_SECRET` はステージングとは別の値にする（同じコマンドでその場で作れば別になる） |
| 14 | `fisherman-staging` の履歴 | `fisherman-production` の履歴 |

本番の手順 10・11・11-2 のコマンド（コピー用）:

```sh
# 本番の D1 を書き出す（リポジトリの外へ）
pnpm exec wrangler d1 export fisherman-production --env production --remote --output ~/fisherman-backups/production-$(date -u +%Y%m%dT%H%M%SZ).sql
```

```sh
# マイグレーションの直前の時刻（UTC）を表示して控える
date -u +%Y-%m-%dT%H:%M:%SZ
```

```sh
# 本番の、まだ当てていないマイグレーションを一覧する
pnpm exec wrangler d1 migrations list fisherman-production --env production --remote
```

```sh
# 本番にマイグレーションを当てる
pnpm exec wrangler d1 migrations apply fisherman-production --env production --remote
```

```sh
# 本番にデプロイし、コミットのハッシュを付ける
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

```sh
# 本番の許可アドレスを入れる（聞かれたら貼り付ける）
pnpm exec wrangler secret put ALLOWED_EMAILS --env production
```

```sh
# 本番の運営者のアドレスを入れる（聞かれたら貼り付ける）
pnpm exec wrangler secret put ADMIN_EMAILS --env production
```

```sh
# 本番のシークレットの名前だけを一覧する（4 つ出ればよい）
pnpm exec wrangler secret list --env production
```

### 4.3 本番のあとの確かめ

- §3.2 を、`<URL>` を `https://fisherman-production.<サブドメイン>.workers.dev` にして行います。ただし、本番に試しの投稿を残したくないときは、5〜7 の投稿・通報は 1 件だけにして、運営者が非表示にします（消す手順はまだない）。
- 結果と証拠（画面の写し・コマンドの結果。個人情報は消す）を統括 PM に伝え、PM が `docs/release/release-<版>.md` のスモークテストの結果に書きます。
- 釣り仲間 2 名に URL を伝えるのは、ここまで問題がなかったあとです。

## 5. うまくいかなかったときの戻し方

どれも、§3.1 の手順 2〜4・9・12 と同じ安全の手順（Claude Code を終了し、確かめたフォルダーで、その場だけトークンを読み込ませる）で行います。手順 4 で確かめたフォルダーが残っていれば、それを使ってよい（install とビルドは済んでいる）。`<環境>` は `staging` か `production` です。

### 5.1 Worker（プログラム）だけを前の版に戻す

```sh
# 直前の安定した版に戻す（理由のメッセージを聞かれたら、短く書く。確認を聞かれたら、戻す先の版を見てから進める）
pnpm exec wrangler rollback --env <環境>
```

- これは D1 のデータもマイグレーションも戻しません（wrangler も警告を出す）。マイグレーションを当てたあとの版から、当てる前の版に戻すと、プログラムと D1 の形が合わなくなることがあります。そのときは統括 PM に伝え、5.2 と合わせて判断します。
- 戻したあと、§3.2 の確かめを行い、ダッシュボードの履歴で、どの版が動いているかを確かめます。

### 5.2 D1 のデータを過去の時点に戻す（Time Travel）

- 無料プランでは、**過去 7 日以内** の時点にだけ戻せます（基本設計 §7.3）。**戻した時点より後の書き込みは、すべて消えます。** 戻す前に、手順 10 と同じコマンドで、今の D1 を書き出しておきます。
- 戻す時刻は、手順 10 で控えた「マイグレーションの直前の時刻」などを使います。

```sh
# D1 を、指定した時刻（UTC。例の形: 2026-12-30T08:00:00Z）の状態に戻す（確認を聞かれたら、データベースの名前と時刻を見てから進める）
pnpm exec wrangler d1 time-travel restore fisherman-<環境> --env <環境> --timestamp=<戻す時刻>
```

- 7 日より前に戻したいときは、手順 10 で書き出したファイルしかありません。そのファイルから戻す手順は、まだ決めていません（要確認）。

### 5.3 シークレットの値を間違えたとき

- 手順 11-2 の該当するコマンドで、正しい値を入れ直します（入れ直すと、新しい値ですぐに動く）。

### 5.4 手順の途中で中止したとき

- 手順 12（トークンを消して端末を閉じる）だけは必ず行います。
- どの手順で、何が出たかを統括 PM に伝えます（トークン・秘密の値・メールアドレスは貼らない）。

## 6. 要確認の一覧（2026-12-28 時点）

| 所 | 内容 | 扱い |
|---|---|---|
| §1.1 | pnpm の入れ方（corepack を想定） | 指示者のパソコンに合わせる |
| §1.2 | API トークンの画面の名前と、権限の正式な名前（Workers Scripts の編集・D1 の編集で足りるか） | ADR-0007 で「手順書を書くときに公式ページで確かめる」としたが、この手順書の作成の環境はネットワークにつながらず確かめていない。PM が公式ページで確かめて直す |
| §1.3 | ステージングと本番で OAuth クライアントを分けるか | 今は同じクライアントの想定 |
| §2.1 | D1 の場所の指定（`--location`） | 設計で決めていない。付けない |
| §2.2 | クライアント ID をチャットで伝えてよいか（`status.md` と基本設計 §6.5 の食い違い） | 統括 PM が指示者に確かめる |
| §3.1 手順 6 | `wrangler.jsonc` に `"build"` がないことの CI の検査（基本設計 §7.6 の 8 では「CI でも検査する」） | 2026-12-28 時点の `ci.yml` にはない。人の目で確かめる |
| §3.1 手順 10 | 空の D1 を書き出したときの動き | 初回に分かる。エラーなら PM が判断する |
| §3.1 手順 5・11・14（C-10） | `--message` のハッシュが、ダッシュボードの履歴に出るか。シークレットの設定で履歴の行が増えるか | `--message` が wrangler 4.176.2 にあることは、入れた wrangler の中身で確かめた。表示はステージングで確かめる |
| §3.1 手順 8（C-08） | 生成される設定の場所 | 2026-12-28 にローカルで `CLOUDFLARE_ENV=staging pnpm build` を行い、`apps/web/.wrangler/deploy/config.json` が `../../dist/fisherman/wrangler.json` を指すこと、`targetEnvironment` が `staging`、`name` が `fisherman-staging`、`"build"` がないことを確かめた（設計の「`dist/` の中の `wrangler.json`」は `dist/fisherman/wrangler.json`）。本物のデプロイでも同じかは、12/30 に確かめる |
| §3.2（C-F02） | OpenFreeMap が読みに行くホストが `tiles.openfreemap.org` だけか | ステージングのブラウザで確かめる |
| §3.2 | CPU 時間を見る画面と項目の名前 | ステージングで確かめる |
| §4.1 | リリース記録の版の名前。使用量の監視（FND-013）を公開前に作るか | PM・指示者が決める |
| §5.2 | 書き出したファイルから D1 を戻す手順 | まだ決めていない |
