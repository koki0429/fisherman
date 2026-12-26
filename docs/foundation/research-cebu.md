# セブ島（フィリピン）向け 外部データ・法令の調査

- 確認日: すべて **2026-12-21**（個別に記載がない限り）
- 前提: 運営者は日本在住の個人。運用費 0 円が目標。
- 対応する既存文書: `docs/foundation/tech-stack.md` §4「地図・外部データ」「法令・規約上の設計前提」（日本向け）
- 表記: 「一次」は公式ページ・法令本文、「二次」は法律事務所・報道・まとめサイトなど。法令の解釈は専門家の確認を経ていない。

---

## 1. 天気・海況・潮汐のデータ源

| 候補 | 商用・無料 | 制約・注意 | 出典（一次/二次） |
|---|---|---|---|
| **Open-Meteo 無料 API**（天気・Marine） | **無料 API は非商用に限る**（再確認済み）。広告やサブスクリプションのあるサイト・アプリは商用とされる。寄付（tip jar）は可 | 1 万回/日・5,000 回/時・600 回/分（IP とアプリ単位）。データは CC BY 4.0。Cloudflare Workers なら上限は Cloudflare 利用者単位で数えられる、との記載あり | [1] 一次 |
| Open-Meteo Marine API（潮位） | 上と同じ条件 | 「潮汐を含む海面高（全球平均海面が基準）」を毎時で提供。約 8 km 解像度の全球モデル。「沿岸の精度は限られる」「沿岸航行には不適」と明記 | [2] 一次 |
| **MET Norway API**（Locationforecast） | 規約ページに商用利用の可否の記載は見当たらず（**確認できず**）。データは CC BY 4.0（帰属表示・ライセンスへのリンク・変更の明示が必要） | 全球の任意座標で 9 日先まで。北欧以外は 6 時間ごとの更新。合計 20 リクエスト/秒まで。アプリを特定できる User-Agent が必須。キャッシュ必須（Expires を守る）。緯度経度は小数 4 桁まで。「Yr」の名称・ロゴは使用不可 | [3][4] 一次 |
| **ECMWF オープンデータ** | 2025-10-01 から実時間カタログ全体が CC BY 4.0・情報料なし。商用可（帰属表示が必要） | 生の GRIB ファイル。大量配信には配信費用がかかる場合あり。Workers（CPU 10ms）での加工は無理で、GitHub Actions などで前処理が必要になる（これは推測による設計上の見込み） | [5] 一次 |
| **PAGASA**（フィリピン気象庁） | 予報 API・Web 掲載情報の再利用条件は**確認できず**。気候データは依頼目的により無料または有料で、利用条件書（CADS-07）への署名が必要 | 10 日予報・季節予報の API が存在するとの報告あり（二次）。アクセス条件は確認できず | [6] 一次（気候データ）、[7] 二次（API） |
| **NAMRIA の潮汐表** | 公式の再利用許諾は**確認できず** | 無料アプリ「PH TIDES」で毎時潮位・満干潮の PDF をダウンロード可。年刊「Tide and Current Tables」は販売。セブ港に主要潮位観測所あり。セブの地点がアプリに含まれるかは確認できず。問い合わせ先: oss@namria.gov.ph | [8] 一次、[9] 二次（App Store 掲載文） |
| NOAA CO-OPS（潮汐予測） | — | 米国の観測所が対象で、セブの予測は見つからなかった（**確認できず**） | [10] 一次 |
| 潮汐の調和定数を自前で計算 | — | 米国外の調和定数は商用に使えない条件のものが多い（二次）。フィリピンの調和定数の公開ライセンスは確認できず | [11] 二次 |

### フィリピン政府著作物の扱い（PAGASA・NAMRIA に関係）
- 知的財産法（RA 8293）176.1 条: 政府の著作物に著作権は生じないが、**営利目的で利用するには、作成した機関の事前承認が必要**で、機関は使用料などの条件を付けられる。[12] 二次（法令本文を政府サイトで確認できず、WIPO Lex に収録あり）
- このため、広告などで収益化する場合、PAGASA・NAMRIA のデータを使うには各機関の承認が必要になる可能性がある。収益化しない場合に承認が要るかは確認できず。

### 予報業務の規制
- 日本の気象業務法のような、民間の予報に許可を求める制度がフィリピンにあるかは**確認できず**。PAGASA 近代化法（RA 10692）の要約では民間との連携の規定のみ見つかった。[13] 二次

---

## 2. 地図タイル・ジオコーディング

| 項目 | 内容 | 出典 |
|---|---|---|
| OpenFreeMap 規約 | 商用可。閲覧数・リクエスト数の上限なし。帰属表示（OpenMapTiles・OpenStreetMap）はライセンス上必須（MapLibre が自動表示）。SLA なし（有償の OpenFreeMap Custom なら SLA あり）。寄付とスポンサーで運営され、継続の保証はない | [14] 一次 |
| OpenFreeMap の対象範囲 | OSM 全球データを元にしているが、ページに「全世界を対象とする」という明記はない | [14] 一次 |
| Nominatim 規約 | 日本向けと同じ: アプリ全体で最大 1 リクエスト/秒、入力補完は禁止、キャッシュ推奨、アプリを特定できる User-Agent または Referer が必須、ODbL の帰属表示。予告なく変更・停止される可能性あり | [15] 一次 |
| セブの OSM データの充実度 | OSM Wiki ではセブ市の道路はほぼ描画済み、バランガイ（最小行政区）は描画済みだが境界は未整備とされる。2018 年にメトロセブの道路の位置検証が完了。農村部や POI（店舗・施設などの地点）の未整備が多いとの記述あり。**最新の定量的な充実度は確認できず**（情報の多くは 2018〜2020 年） | [16][17][18] 一次（OSM Wiki・メーリングリスト。内容はコミュニティによる記述） |
| 釣り場の地名 | 海岸・漁港・岩場など、釣り場レベルの地名がどこまで登録されているかは確認できず | — |

---

## 3. フィリピンの法令

### 3.1 Data Privacy Act of 2012（RA 10173）
- **域外適用（6 条）**: フィリピン国外での行為にも適用される。条件として、(a) フィリピン国民または居住者の個人情報に関すること、(b) 事業体がフィリピンとつながりを持ち、フィリピン国内で個人情報を処理していること（つながりの例: フィリピンで結ばれた契約、フィリピンに支店・子会社があることなど）、(c) その他のつながりがあること（例: フィリピンで事業を行っている、個人情報がフィリピン国内の事業体によって収集・保有された）が挙げられている。[19] 一次相当（最高裁 E-Library の条文の転載）
  - 3 つの条件をすべて満たす必要があるのか、どれか 1 つでよいのか、また日本の個人がフィリピンの利用者向けに Web サービスを運営する場合に (b)(c) の「つながり」に当たるかは、**確認できず**（専門家の確認が必要）。
- **NPC への登録（NPC Circular 2022-04、2023-01-11 施行）**: 二次情報によると、登録が必須になるのは、フィリピンでデータ処理システム（DPS）を運用する管理者・処理者のうち、次のどちらかに当たる場合（ほかにも条件がある可能性あり）。
  - 従業員 250 人以上
  - **1,000 人以上のセンシティブ個人情報**（健康・宗教・政府発行 ID 番号など）を処理する
  - 法人格のない海外の事業体も、フィリピンで DPS を運用していれば対象になる。必須の登録に当たらない場合は「登録免除の宣誓供述書」の提出が求められる。[20][21][22] 二次
  - 一次情報（Circular 本文 PDF）は 403 で取得できず、**全条件は確認できず**。一部の二次情報は「顧客 1,000 人以上」としており、食い違いがある。
- 釣果アプリが通常扱う情報（メールアドレス・表示名・投稿位置）は、センシティブ個人情報には当たらない可能性が高い（推測。確認できず）。

### 3.2 漁業規制（RA 8550 を RA 10654 で改正した漁業法）
- **市町村の水域（municipal waters）**: 海岸線から 15 km まで（沖合の島を含む）。原則として商業漁業は禁止。一部の地方自治体（LGU）が 10.1〜15 km の範囲を商業漁業に開放した例もあり、争いがある。[23][24] 二次
- **海洋保護区での漁業禁止（101 条）**: 漁業省（DA）または LGU が指定した海洋保護区・漁業保護区・避難区・魚類サンクチュアリでの漁業は違法。行政罰: 漁獲物・漁具の没収と、漁獲物の価値の 2 倍または定額（市町村漁業で 2 万ペソ）のうち高い方の罰金。刑事罰: 2〜6 年の拘禁など。[25] 一次（lawphil 掲載の法令本文）
- **免許**: 漁業省または LGU の免許・許可なしの漁業は違法（86 条(a)）。市町村水域での漁業の免許料は LGU が決める（6 条）。[25] 一次
- **遊漁（レクリエーション・スポーツ目的の釣り）の扱い**: 改正法の抜粋に遊漁の定義は見当たらず、旅行者の竿釣りに許可が要るかは**確認できず**。LGU の条例ごとに異なる可能性がある。
- 監督機関: BFAR（水産資源局）。LGU と FARMC（漁業・水産資源管理協議会）が市町村水域を管理する。[25] 一次

### 3.3 セブの海洋保護区（MPA）・サンクチュアリ
- 一覧は**確認できず**（州全体の統合リストや公開 GIS データは見つからなかった）。報道などで確認できた例:
  - オスロブ: スミロン島はフィリピン最初の MPA で、サンクチュアリは禁漁。ガウィ、ボンボン、ポブラシオン、ハグダン、マイニットにも MPA あり。[26] 二次
  - ラプラプ市: 11 か所の MPA を指定。[27] 二次
  - セブ市: SRP（South Road Properties）沿いに「Cebu City Protected Reef」を設定。[28] 二次
  - バンタヤン諸島: 10 か所の新 MPA で禁漁。マラパスクア近くにサメ・エイのサンクチュアリ。[29] 二次
  - タニョン海峡（セブ島西側）: 国内最大の保護区（5,182 km²）。商業漁業は禁止。区域分け（コアゾーンなど）を計画中。[30] 二次
  - モアルボアル: 漁業区域を指定し、網と一本釣り（hook and line）のみ許可、との記述。[26] 二次
  - オランゴ: 確認できず。
- 結論: 日本の漁業権と同様に、全域をまとめた機械可読のデータは見つからなかった。注意書きの表示と通報機能で対応する案が、引き続き妥当と考えられる（判断は PM・指示者）。

### 3.4 投稿型サービスに関する規制
- サイバー犯罪防止法（RA 10175）の 4 条(c)(4)（オンライン名誉毀損）: 最高裁（Disini 事件、G.R. No. 203335、2014 年）は、投稿の**元の作成者**についてのみ合憲と判断。名誉毀損についての幇助・教唆規定（5 条）は適用されないとされた。[31][32] 二次（判決本文での確認はしていない）
- プラットフォーム運営者の責任や届出・登録を定めた法令は**確認できず**。

---

## 4. 日本の法令が引き続き関係するか

- **電気通信事業法**: 総務省の考え方（2021 年 2 月）は、外国の法人・個人が日本国内の利用者に役務を提供する場合を対象としており、日本語での提供や円建ての決済が「日本向け」と判断する材料に挙げられている。[33] 一次（PDF は暗号化されていて本文を直接読めず、内容は検索結果の要約による）
  - **日本在住の個人が日本から運営する場合**は、利用者がフィリピンにいても、国内での事業として従来どおりの判断（他人の通信を媒介するか、例: DM）になると考えられるが、海外の利用者だけに提供する場合の扱いを明記した資料は**確認できず**。日本語 UI を提供すれば日本の利用者も対象になる。
- **個人情報保護法**: 日本の個人情報取扱事業者（個人を含む）が取り扱う個人情報には適用される。本人の国籍・居住地で適用対象外になるとする記述は見つからなかったが、それを明示した Q&A も**確認できず**。
  - 外国にある第三者への提供（委託を含む）は、原則として本人の同意などが必要（法 28 条）。[34] 一次
  - Cloudflare など海外事業者への保存の委託がこれに当たるかは、tech-stack 側の既存の論点と同じ。

---

## 5. 想定利用者の言語

- 2020 年国勢調査（全国）: 家庭で主に話す言語は、タガログ語 1,052 万世帯、ビサヤ語（Bisaya/Binisaya）421 万世帯、セブアノ語 172 万世帯など。[35] 二次（PSA の発表 PDF は 403 で取得できず）。セブでは「セブアノ語」を「Bisaya」と呼ぶことが多く、国勢調査で表記が分かれる理由と考えられる（二次）。セブ州だけの内訳は**確認できず**。
- 英語: 国勢調査での英語の比率は確認できず。
- 観光客（中部ビサヤ地方、2025 年）: 日本は外国人訪問者で第 2 位（33 万 7,812 人、前年比 +50.45%）。第 1 位は韓国、第 3 位は米国。[36][37] 二次（報道。DOT の発表を引用）
- セブ州（2026 年 1〜8 月）: 韓国 6 万 518 人、米国 2 万 2,866 人、日本 2 万 2,223 人。[38] 二次
- 示唆: 英語・セブアノ語・日本語に加えて、**韓国語**の需要もあり得る（推測）。

---

## 出典（確認日はすべて 2026-12-21）
1. Open-Meteo 利用規約: https://open-meteo.com/en/terms
2. Open-Meteo Marine API: https://open-meteo.com/en/docs/marine-weather-api
3. MET Norway 利用規約: https://api.met.no/doc/TermsOfService
4. MET Norway Locationforecast: https://api.met.no/weatherapi/locationforecast/2.0/documentation
5. ECMWF の完全オープンデータ化: https://www.ecmwf.int/node/29328 ／ 帰属表示: https://confluence.ecmwf.int/spaces/DAC/pages/576396026/How+can+I+attribute+and+cite+ECMWF+data
6. PAGASA CADS-07 気候データ利用条件: https://pubfiles.pagasa.dost.gov.ph/pagasaweb/files/climate/CADS-07-Rev-2-Terms-and-Conditions-of-Use-for-Climatological-Data-1.pdf
7. PAGASA API のレビュー（CGIAR）: https://cgspace.cgiar.org/items/61d406ce-0819-4a61-ae13-e0e2d1ac315a
8. NAMRIA PH TIDES: https://namria.gov.ph/PhTides.aspx
9. PH TIDES（App Store）: https://apps.apple.com/ph/app/id6446090277
10. NOAA Tide Predictions: https://tidesandcurrents.noaa.gov/noaatidepredictionshelp.html
11. 米国外の調和定数のライセンス（二次）: https://photoephemeris.com/en/help/general/do-you-provide-high-and-low-tide-forecasts ／ https://sources.debian.org/src/libtcd/2.2.2-2.1/libtcd.html
12. RA 8293 176 条: https://www.wipo.int/wipolex/en/legislation/details/3445 ／ https://ndvlaw.com/does-copyright-subsist-in-works-of-the-government/
13. RA 10692 要約: https://jur.ph/law/summary/the-pagasa-modernization-act-of-2015
14. OpenFreeMap: https://openfreemap.org/
15. Nominatim 利用ポリシー: https://operations.osmfoundation.org/policies/nominatim/
16. OSM Wiki Cebu City: https://wiki.openstreetmap.org/wiki/Cebu_City
17. talk-ph（メトロセブ道路検証）: https://lists.openstreetmap.org/pipermail/talk-ph/2018-September/006305.html
18. OSM Wiki Philippines/Mapping status: https://wiki.openstreetmap.org/wiki/Philippines/Mapping_status
19. RA 10173 6 条: https://lawplayer.com/ph/article/ra-10173/s0006 （公式: https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/50253 ）
20. NPC Circular 2022-04（本文。取得できず）: https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf
21. Legal500（二次）: https://www.legal500.com/intelligence/philippines/privacy/all-things-registration-national-privacy-commission-issues-new-rules-on-registration-of-data-processing-systems
22. Baker McKenzie（二次）: https://insightplus.bakermckenzie.com/bm/data-technology/philippines-new-npc-circular-on-registration-of-data-protection-officers-and-data-processing-systems-takes-effect_1
23. Oceana 市町村水域の解説: https://ph.oceana.org/wp-content/uploads/sites/16/2025/02/2025.02.13_IUU_LAYOUT_PRIMERonMUNICIPALWATERS_AtinAngKinse_PRESSQUALITY.pdf
24. BusinessWorld（10.1〜15 km の開放）: https://www.bworldonline.com/?p=172974
25. RA 10654 本文: https://lawphil.net/statutes/repacts/ra2015/ra_10654_2015.html
26. VERA Files（スミロン・オスロブ・モアルボアル）: https://verafiles.org/articles/marine-conservation-breeds-life-a-dive-into-sumilons-decades-of-protection
27. VERA Files（ラプラプ市）: https://verafiles.org/articles/stewards-of-the-sea-fisherfolk-divers-protect-lapu-lapu-citys-marine-sanctuaries
28. SunStar（セブ市）: https://www.sunstar.com.ph/cebu/new-reef-sanctuary-declared-in-cebu-city
29. Greenpeace Philippines（バンタヤン・マラパスクア）: https://www.greenpeace.org/philippines/?p=1157
30. Oceana（タニョン海峡）: https://ph.oceana.org/press-releases/protected-area-superintendent-tanon-strait-limits-commercial-fishing/
31. Disini 事件 判決要約: https://jur.ph/jurisprudence/summary/disini-jr-v-secretary-of-justice
32. Columbia Global Freedom of Expression: https://globalfreedomofexpression.columbia.edu/?p=8773
33. 総務省 外国法人等への電気通信事業法の適用: https://www.soumu.go.jp/main_content/000733072.pdf
34. 個人情報保護委員会 FAQ 12-1: https://www.ppc.go.jp/all_faq_index/faq1-q12-1 ／ 域外適用 FAQ 11-3: https://www.ppc.go.jp/all_faq_index/faq1-q11-3
35. PSA 言語統計（一次、取得できず）: https://psa.gov.ph/system/files/phcd/02%20-Press%20Release%20on%20Language_Dialect%20Generally%20Spoken%20at%20Home_030323_PMMJ_CRD.pdf ／ https://www.psa.gov.ph/statistics/population-and-housing/node/1684041577
36. Tribune（中部ビサヤ 2025）: https://tribune.net.ph/2026/04/14/central-visayas-posts-69-m-visitors-despite-disasters
37. Manila Bulletin（同）: https://mb.com.ph/2026/04/14/central-visayas-logs-69-m-tourist-arrivals
38. Philstar（セブ州 2026 年 1〜8 月）: https://www.philstar.com/bansa/2026/10/13/2562718/cebu-gears-tourist-influx
