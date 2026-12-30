<h1 align="center"><img src="../public/logo.svg" width="36" alt=""> &nbsp;Lino CAD</h1>

<p align="center"><a href="../README.md" lang="zh">简体中文</a> &ensp;·&ensp; <a href="README.zh-Hant.md" lang="zh-Hant">繁體中文</a> &ensp;·&ensp; <a href="README.en.md" lang="en">English</a> &ensp;·&ensp; <strong>日本語</strong></p>

<p align="center">
  <strong>文章から間取りを作成。画像や PDF から壁、ドア、窓をトレースすることもできます。</strong><br>
  平面図と 3D モデルを見比べながら編集し、寸法入りの DXF に書き出せます。登録不要で、AI の利用は任意です。
</p>

<p align="center">
  <a href="https://cad.quizwink.com/?lang=ja"><img src="../.github/readme/open-ja.svg" width="164" alt="サイトを開く"></a> &nbsp;
  <a href="https://cad.quizwink.com/?lang=ja#studio"><img src="../.github/readme/studio-ja.svg" width="164" alt="作業画面へ"></a>
</p>

<p align="center">
  <a href="#skill"><strong>Skill を導入</strong></a>
  &ensp;·&ensp; <a href="https://github.com/taorobotics/lino-cad/archive/refs/heads/main.zip">ソースを入手</a>
  &ensp;·&ensp; <a href="../.github/readme/home-ja.png">日本語版のホーム画面</a>
  &ensp;·&ensp; <a href="../docs/v3/CASES.md">DXF の作例 3 件</a>
  &ensp;·&ensp; <a href="../LICENSE">MIT</a>
</p>

<p align="center">
  <a href="https://cad.quizwink.com/?lang=ja"><img src="../.github/readme/house-build.gif" width="900" alt="Lino CAD で平面図から住宅の 3D モデルが組み上がるアニメーション"></a>
</p>

## 目次

1. [Lino CAD Skill で間取りを描く](#skill)
2. [はじめに · 書斎のドアを動かす](#start)
3. [作業画面の操作例](#demos)
   1. [B タイプ · AI でソファを回転する](#demo-ai)
   2. [C タイプ · マウスでベッドを移動する](#demo-drag)
4. [スポンサー](#sponsor)
5. [画像や PDF をトレースして 3D で開く](#trace)
6. [トレースした間取りで家具を動かす](#furniture)
7. [寸法を使って別の間取りを作る](#dimensions)
8. [書き出しと対応範囲](#export)
9. [自分の API を接続する](#api)
10. [導入とローカル起動](#deploy)
    1. [Docker](#deploy-docker)
    2. [Windows](#deploy-windows)
    3. [macOS と Linux](#deploy-unix)
    4. [静的サイトのビルド](#deploy-static)
11. [テストと配布用ファイルの作成](#testing)
12. [WeChat でつながる](#contact)
13. [開発を応援する](#support)

<a name="skill"></a>

## Lino CAD Skill で間取りを描く

平屋の長方形の間取りを文章から作図できます。リンクを開き、スキルをインストールし、Python 3.10 以降を実行できる AI アシスタントが必要です。作図用の API キーは不要です。

**01　スキルをインストール**

```text
以下のリンクから lino-cad Skill を、この AI アシスタントに対応した方法でインストールしてください。必要な依存パッケージは専用の環境にインストールし、動作を確認してください。同名のスキルがある場合は上書きせず、先に知らせてください。
https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad
```

**02　スキルを試す**

```text
Lino CAD Skill を使って、間口 12 m、奥行き 9 m で、寝室 3 室、リビング 1 室、浴室 2 室の間取りを描いてください。
```

### プラットフォーム別の手動インストール

自動でインストールできない場合は [Skill ZIP](https://cad.quizwink.com/downloads/lino-cad-skill.zip) をダウンロードし、利用するツールの手順を開いてください。展開時は `SKILL.md` を含む `lino-cad/` フォルダを丸ごと残します。

アシスタントが使用する Python 仮想環境でスキルのフォルダに移動し、`python -m pip install -r requirements.txt` を実行します。新しいチャットで 2 番目のプロンプトを試してください。

<details>
<summary><strong>Codex</strong></summary>

`lino-cad/` を `~/.agents/skills/` にコピーし、Codex CLI または IDE 拡張機能で `$lino-cad` に続けて間取りの要望を入力します。 [公式ガイド](https://developers.openai.com/codex/skills/)

</details>

<details>
<summary><strong>ChatGPT</strong></summary>

ワークスペースでアップロードが許可されている場合は、Skills で Add、Upload from your computer の順に選び、案内に従ってパッケージをアップロードします。実行には Python と必要なパッケージが使える環境が必要です。 [公式ガイド](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)

</details>

<details>
<summary><strong>Claude Code</strong></summary>

`lino-cad/` を `~/.claude/skills/` にコピーし、`/lino-cad` に続けて間取りの要望を入力します。 [公式ガイド](https://code.claude.com/docs/en/skills)

</details>

<details>
<summary><strong>Cursor</strong></summary>

プロジェクトの `.cursor/skills/` に `lino-cad/` をコピーし、そのプロジェクトの Agent チャットで作図のプロンプトを送信します。 [公式ガイド](https://cursor.com/docs/context/skills)

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

ワークスペース直下の `.agents/skills/` に `lino-cad/` をコピーし、同じワークスペースで `/lino-cad` に続けて間取りの要望を入力します。 [公式ガイド](https://antigravity.google/docs/skills/)

</details>

<details>
<summary><strong>Tencent WorkBuddy</strong></summary>

「技能」で「添加技能」を選び、「上传技能」から手元のスキルパッケージを読み込みます。「已安装」で `lino-cad` が有効になっていることを確認します。 [公式ガイド](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Skills-Market)

</details>

### 図面の確認と編集

**図面を確認する**　オフラインで開ける HTML プレビューでは、模型を回転して確認できます。レイヤー別の DXF（寸法オブジェクト付き）、SVG と PNG の平面図、Markdown の設計メモも出力されます。

**図面を修正する**　この Skill が生成したプロジェクトの JSON を再度読み込むと、ドアの位置や幅、部屋名を変更できます。画像や PDF から壁線をトレースするには、[Web 版の作業画面](#trace)をお使いください。

[公式サイトの使い方](https://cad.quizwink.com/?lang=ja#skill)　·　[ソースを見る](https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad)　·　[Skill の ZIP を入手](https://cad.quizwink.com/downloads/lino-cad-skill.zip)　·　[3D で見る](https://cad.quizwink.com/downloads/lino-cad-preview.html)

<a name="start"></a>

## まずは書斎のドアを動かしてみる

[作業画面を開き](https://cad.quizwink.com/?lang=ja#studio)、新しい図面で「ルール」を選びます。次の一文を貼り付けると、間口 12 m、奥行き 8 m の住戸に、寝室 2 室、リビング、書斎を配置します。

```text
画一套开间 12 米、进深 8 米的两室一厅，带书房。
```

平面図と 3D モデルが表示されたら、次の指示を送ります。書斎のドアを右へ 200 mm 移動する指示です。

```text
书房门向右移 200 毫米
```

<kbd>1</kbd>、<kbd>2</kbd>、<kbd>3</kbd> で「元図」「重ねる」「変更後」を切り替えます。開口部の左右に残る壁の長さを確認して、「変更を適用」を押してください。CAD ソフトで作業を続ける場合は DXF、Lino CAD で再編集する場合はプロジェクトの JSON を保存します。

**作図は無料です。** 寸法指定の作図、ルールによる編集、無料トレース、3D プレビュー、部分修正、書き出しに登録や API キーは不要です。AI を使う場合はご自身の API キーを設定してください。モデルの利用料は各サービスから請求されます。自分で運用する場合はサーバーや通信の費用がかかります。

**対応言語。** 画面と組み込みの作例は、簡体字中国語、繁体字中国語、英語、日本語に対応しています。ルールモードの自由入力は主に簡体字中国語に対応するため、上の例文はそのまま貼り付けて使えるよう中国語で掲載しています。表示言語を切り替えてもプロジェクト内の名称は元のままで、CAD の注記は中国語です。

[GitHub Pages 版](https://cad.quizwink.com/?lang=ja)では、ブラウザ内のワーカーで Pyodide を使って Python の作図エンジンを動かし、PDF.js で指定ページを読み込みます。作図、トレース、書き出しを初めて使う際は、必要な部品のダウンロードに少し時間がかかります。ルール処理と無料トレースはお使いの端末内で完結します。データは現在のブラウザに保存されるため、端末を変える前に JSON を書き出してください。

<a name="demos"></a>

## 作業画面の操作例

原図はどちらも深圳市の住宅当局が公開した[九樾広場の販売資料](https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf#page=11)に掲載されています。B タイプは 11 ページ、C タイプは 12 ページです。家具は Lino CAD が追加した配置例です。

<a name="demo-ai"></a>

### B タイプ · AI でソファを回転する

以前に DeepSeek Flash で試した結果を再現したものです。ソファ F10 を時計回りに 90° 回転するよう指示し、平面図と 3D モデルで向きを確認してから「変更を適用」を押します。

<p align="center"><img src="../.github/readme/studio-ai-ja.gif" width="960" alt="九樾広場 B タイプでソファ F10 を時計回りに 90° 回転し、プレビューを確認して変更を適用する様子"></p>

<a name="demo-drag"></a>

### C タイプ · マウスでベッドを移動する

マウスでベッド F01 をドラッグすると、平面図と 3D モデルがリアルタイムで連動します。マウスボタンを離して新しい位置を確認し、「変更を適用」を押します。AI は不要です。

<p align="center"><img src="../.github/readme/studio-drag-ja.gif" width="960" alt="九樾広場 C タイプでベッド F01 をドラッグすると、平面図と 3D モデルの両方で位置が変わる様子"></p>

<a name="sponsor"></a>

## スポンサー

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="https://linoroute.com/"><img src="../public/linoroute/linoroute-gateway.svg" width="520" alt="LinoRoute · API ゲートウェイ"></a>
      <h3><a href="https://linoroute.com/">API ゲートウェイ</a></h3>
      1 つのキーで DeepSeek、GPT、Claude などを利用できます。<br>
      <sub>Lino CAD に直接接続できます。従量課金で、月額契約は不要です。</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="https://shop.linoroute.com/"><img src="../public/linoroute/linoroute-membership.svg" width="520" alt="LinoRoute · AI サブスクの購入代行"></a>
      <h3><a href="https://shop.linoroute.com/">AI サブスクの購入代行</a></h3>
      ChatGPT、Claude、Gemini の公式サイトやアプリ向けに、新規契約と更新を代行します。<br>
      <sub>API 利用料は別途必要です。現在、中国本土では購入・利用できません。</sub>
    </td>
  </tr>
  <tr>
    <td align="center"><a href="https://linoroute.com/"><img src="../.github/readme/api-ja.svg" width="132" alt="接続方法を見る"></a></td>
    <td align="center"><a href="https://shop.linoroute.com/"><img src="../.github/readme/plans-ja.svg" width="132" alt="プランを見る"></a></td>
  </tr>
</table>

<p align="center"><sub>どちらの LinoRoute サービスも Lino CAD の作者が運営しています。無料の作図機能は購入せずに利用できます。</sub></p>

<a name="trace"></a>

## 画像や PDF をトレースして 3D で開く

1. 作業画面の「参考図」から PDF、PNG、JPEG、WebP のいずれかを選びます。上限は 24 MiB です。[深圳市の住宅当局が公開した九樾広場の販売資料](https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf#page=11)なら、11 ページの B タイプと 12 ページの C タイプで試せます。
2. 自動で示された範囲を確認します。住戸の外形を残し、説明文や寸法線を外します。「図面で 2 点を選択」を押し、下部にある全幅の寸法線の両端を指定します。**B は 9400 mm、C は 9200 mm** と入力します。選択枠の幅をそのまま使うと、張り出しや余白を含めた縮尺になります。
3. 「無料トレース」では、壁の輪郭、平行線、扉、90° の開閉弧を検出し、元の位置でベクター化します。「AI トレース」には画像入力対応のモデルが必要です。候補に番号を付けた選択範囲の JPEG と線の特徴量を指定のモデルに送り、レイヤーを分類します。候補がなければモデルは呼び出しません。API の利用料が発生する場合があります。
4. 並べて拡大するか、「重ねる」で比較します。分類が違う場合は「レイヤーを修正」で移動先のレイヤーを選び、ベクター図の輪郭をクリックしてください。操作は取り消せます。開閉弧のレイヤーは変更できません。SVG には表示中のレイヤー、DXF と図形データの JSON にはすべてのレイヤーが入ります。トレース直後の DXF は縮尺設定前なら 1 単位が 1 ピクセル、設定後は 1 mm です。
5. 縮尺を設定し、「3D ワークスペースを開く」を押します。輪郭に沿って床を作り、壁、窓枠、扉が順番に立ち上がります。空きがある場所には家具を配置します。ドアを選んで移動してみましょう。たとえば水平な壁に余裕があれば `D01 向左移动 300 毫米` で D01 を左に 300 mm 動かせます。両方のビューで確認してから変更を適用すると、開口幅の寸法、DXF、プロジェクト JSON に反映されます。
6. 縮尺設定済みの図形データがあれば「マイ図面」から JSON を読み込めます。変更したドアや家具の位置も残すには、作業画面でプロジェクトの JSON を保存してください。

**トレースの確認点。** 壁が水平・垂直に描かれた、鮮明な 1 住戸分の平面図が適しています。選択範囲は長辺 1,400 ピクセルに変換されます。細い線や圧縮ノイズ、解像度の低さは精度に影響します。扉は直線と 90° の円弧の組み合わせで検出するため、引き戸や半開きのドアは輪郭だけが残ることがあります。空調用ルーバー、手すり、間仕切りもご確認ください。

レイヤーの集計値は輪郭のまとまりと検出した扉の数です。実際の窓数や壁の構造上の役割までは判定できません。3D は室内を見やすくするため、壁を途中の高さで切って表示します。開き戸は連続する水平・垂直の壁に沿って移動でき、開口幅も変更できます。図形の干渉チェックだけでは、壁の撤去や変更が可能かどうかは判断できません。

<a name="furniture"></a>

## トレースした間取りで家具を動かす

壁、窓、ドアの位置と空きスペースをもとに家具の配置を提案します。2D と 3D は同じ位置・寸法を使います。3D ツールバーの「家具の表示」か、2D の「レイヤー → 家具の配置例」で両方の表示を切り替えられます。アニメーションを再生すると、家具が配置される様子も確認できます。追加の AI 呼び出しはありません。旧版のプロジェクトを初めて開く際も家具リストが作成されます。

- どちらのビューでも家具をドラッグでき、移動中は両方のプレビューが連動します。位置は 10 mm 刻みで、指やマウスボタンを離すと配置を確認します。<kbd>Esc</kbd> で中止できます。3D の空白をドラッグすると視点が回転し、<kbd>Shift</kbd> を押しながらドラッグすると平行移動します。
- 家具を選択して左回転、右回転、180° 回転を選べます。`把沙发顺时针旋转 90 度` はソファを時計回りに 90° 回転、`把选中的床向下移动 300 毫米` は選択したベッドを下に 300 mm 移動する指示です。ベッドが複数あれば先に選択するか、F で始まる番号を指定します。視点を動かしても図面の右と下が正方向です。`换个方向` は時計回りの 90° 回転になります。
- オレンジ色の破線が元の位置です。「変更を適用」で確定し、「破棄」で元に戻します。取り消し、やり直し、過去の版の確認も可能です。ドラッグや回転ボタンの操作でモデルは呼び出されません。
- 一度に動かせるのは 1 点で、移動範囲は元の部屋の中です。壁や窓、他の家具、ドアの開閉範囲に重なる移動はできません。その場で回せない場合は近くの空き位置を探し、移動量をプレビューに表示します。ラグは装飾用で、食卓と椅子は一組で動きます。

家具、収納、水回り設備は配置例です。空きスペースのまま残る場所や、用途の推定が誤っている部屋もあります。実際の通路幅、開閉スペース、配管・配線は現場で確認してください。プロジェクト JSON には家具の位置と向きを保存します。トレース図の DXF には原図の設備線が残り、提案した家具は入りません。

<a name="dimensions"></a>

## 寸法を使って別の間取りを作る

寸法と部屋数から長方形の間取りを作り直し、別の部屋割りを試せます。元の外形を残すには[図面のトレース](#trace)を使います。

1. 「参考図」で「九樾広場 C タイプ」を選びます。9200 × 8600 mm、寝室 3 室、浴室 1 室を確認し、「無料で作成」を押します。
2. 3D ビューに壁、窓枠、家具、扉が順番に現れます。ドラッグで回転、ホイールで拡大縮小、<kbd>Shift</kbd> とドラッグで平行移動できます。左下から一時停止、完成状態の表示、再生を選べます。3D には WebGL 2 が必要です。対応していない場合は 2D で作業できます。
3. 主寝室のドア D02 を選ぶか、`主卧门向右移动 300 毫米` を送ります。重ね合わせでは元の位置をオレンジ色の破線、変更箇所を緑で表示します。変更を適用すると R1 として保存されます。取り消しは <kbd>Ctrl+Z</kbd>、やり直しは <kbd>Ctrl+Shift+Z</kbd> です。
4. 「書き出し」で CAD 図面やプロジェクトを保存します。再編集するときは「マイ図面」からプロジェクト JSON を読み込みます。

![寝室 3 室の間取りと 3D モデル。画面は簡体字中国語版](../docs/v3/jiuyue.png)

<a name="export"></a>

## 書き出しと対応範囲

- **寸法指定の作図**は、間口 6.5～24 m、奥行き 5.6～18 m の平屋の長方形プランに対応します。寝室 1～3 室、浴室 1～2 室、キッチン、リビングダイニングに加え、書斎を 1 室追加できます。組み合わせによっては広い間口が必要です。面積は図形から求めた概算です。
- **参考用 DXF** は 4 MiB までのテキスト形式を読み込めます。モデル空間から壁、連続寸法、部屋名を読み取り、確認後に寸法から間取りを再構成します。元の DXF をモデルには送りません。公開資料の参考寸法は手入力した値です。DWG は未対応です。利用する権利のある図面をお使いください。
- **部分編集**では、寸法から作成した図面の水平な壁に沿ってドアを動かし、開口幅や部屋名を変更できます。3D モデルは現在の図面から生成され、壁の高さや家具は目安です。3D ファイルや動画の書き出しには対応していません。
- **プロジェクト JSON** は端末間の移行にも使えます。図面、会話、適用した版はブラウザに保存されます。サイトデータを消去する前にバックアップしてください。読み込み時は現状の図形から新しい R0 を作成します。過去の会話や取り消し履歴は復元されません。
- **CAD 図面**は 2D の DXF R2010 形式で、作業画面からの出力はモデル空間の単位が mm です。寸法指定の図面は 6 レイヤーと CAD の `DIMENSION` 要素を保持します。トレース図ではレイヤー別の輪郭、開閉弧、開口幅の寸法要素を保持します。中国語の注記には Microsoft YaHei を指定しています。必要に応じてフォントを置き換えてください。施工や申請に使う前に、現地の状況を確認し、専門家のチェックを受けてください。

<a name="api"></a>

## 自分の API を接続する

**おすすめは [LinoRoute](https://linoroute.com/)** です。1 つのキーで複数社の対応モデルを切り替えられます。Lino CAD の作者が運営する従量課金制のサービスです。他のサービスも自由に選べます。

ホーム画面または作業画面右上から API 設定を開きます。サービスを選び、そのサービスで発行した専用キーを入力してください。表示されたモデル ID がアカウントで利用できるか確認します。

| サービス | 初期モデル ID |
| --- | --- |
| **[LinoRoute](https://linoroute.com/)** · **おすすめ** | `deepseek-v4.1-flash` |
| [DeepSeek](https://platform.deepseek.com/api_keys) | `deepseek-flash` |
| [OpenAI](https://platform.openai.com/api-keys) | `gpt-4.1-mini` |
| [Gemini](https://aistudio.google.com/apikey) | `gemini-3.1-flash-lite` |
| [DashScope](https://bailian.console.aliyun.com/) · 北京 | `qwen-plus` |
| [SiliconFlow](https://cloud.siliconflow.cn/account/ak) · 中国向け | `deepseek-ai/DeepSeek-V4-Flash` |
| [OpenRouter](https://openrouter.ai/settings/keys) | `openai/gpt-4.1-mini` |
| カスタム · OpenAI 互換 | 手動で入力 |

![Lino CAD の API 設定で、おすすめの LinoRoute、その他 6 つのサービス、カスタム接続を選べる画面](../docs/v3/settings-ja.png)

「接続テスト」は `GET /models` でモデル一覧の取得だけを確認します。この API がない場合でも、モデル ID がわかれば直接入力して試せます。チャットには `POST /chat/completions` を使い、指示に従って JSON を返せるモデルが必要です。「AI トレース」には画像入力への対応も必要です。実際に利用できるかどうかは API の互換性、モデルの利用権限、残高によって変わります。

**カスタム**では OpenAI Chat Completions 互換のサービスを指定できます。`https://api.example.com/v1` のように、ドメイン名を使った HTTPS のベース URL を入力します。`/chat/completions`、`/models`、キー、クエリパラメーターは含めないでください。

- **GitHub Pages 版**では利用者が直接 URL を入力できます。ブラウザから接続するため、サービス側でこのサイトからのクロスオリジンリクエスト（CORS）を許可する必要があります。
- **セルフホスト版と Docker 版**は自分のバックエンドを経由するため、サービス側の CORS 対応は不要です。「カスタム」を有効にするには、管理者がプロジェクト直下の `.env` に `LINO_CUSTOM_BASE_URL` を設定し、バックエンドを再起動するかコンテナを再作成してください。カスタム接続先はこの URL に限られます。
- キーは信頼できるサイトでのみ入力してください。サービスの切り替え、カスタム URL の変更、ページの再読み込みでキーは消去されます。設定から手動でも消去できます。キーはページのメモリ内だけに保持され、プロジェクト、ブラウザの保存領域、データベースには記録されません。
- 寸法から作図する場合、モデルには現在の指示、直近のメッセージ最大 4 件、選択対象と必要な図面情報を送信します。トレース後のチャットでは、現在の指示、選択対象、図面の幅と奥行き、ドアと編集可能な家具の必要項目だけを送ります。元画像や会話履歴は含めません。ルールモードは外部モデルを呼び出しません。
- 既定の `LINO_PUBLIC=1` では利用者ごとのキーを使います。自分専用の PC で、ループバックアドレスだけで待ち受ける場合に限り `LINO_PUBLIC=0` を設定できます。この場合は `DEEPSEEK_API_KEY`、`.env` の同名設定、`~/.deepseek/secrets/secrets.json` の `entries.deepseek` の順に確認します。個人モードを外部に公開しないでください。
- Docker は公開モードで動きます。`VITE_*` 変数、ビルド設定、ソースコード、アクセスログ、画面録画にキーを残さないでください。

<a name="deploy"></a>

## 導入とローカル起動

<a name="deploy-docker"></a>

### Docker

BuildKit と Compose v2 に対応した Docker を用意し、プロジェクトのルートで実行します。

```sh
docker compose up -d --build
```

[ローカル版を開く](http://127.0.0.1:8765/?lang=ja)。停止には `docker compose down` を使います。既定のポートはループバックだけに公開されます。外部向けには HTTPS と `LINO_ALLOWED_HOSTS` を設定してください。ローカル版と Docker 版ではプレビュー、ページ変更、トレースのたびに、画像または PDF 全体が自分のサーバーへ送られます。[リバースプロキシの設定例（中国語）](../docs/v3/DEPLOY.md)も参照してください。

<a name="deploy-windows"></a>

### Windows

uv または Windows の `py` ランチャー付き Python 3.12 を用意します。`dist` 同梱の配布版なら、解凍後に **start.cmd** をダブルクリックします。ウィンドウは閉じずに[ローカル版](http://127.0.0.1:8765/?lang=ja)を開きます。初回は Python の依存パッケージをダウンロードします。ソースから起動する場合は Node.js 22.12 以上と npm も必要です。

PowerShell でプロジェクトのルートから起動することもできます。既存の `dist` を使うには `-SkipBuild`、ポートの変更には `-Port 8766` を付けます。停止は <kbd>Ctrl+C</kbd> です。

```powershell
.\scripts\start.ps1
```

<a name="deploy-unix"></a>

### macOS と Linux

Python 3.12、Node.js 22.12 以上、npm を使います。

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/package_source.py --source
npm ci
npm run build
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8765
```

フロントエンドは React、TypeScript、Vite、Three.js、バックエンドは FastAPI、Pydantic、ezdxf を使っています。開発時にはポート 8765 でバックエンドを起動したまま、別の端末で `npm run dev` を実行します。

<a name="deploy-static"></a>

### 静的サイトのビルド

Node.js 24 と Python 3.12 を用意し、`python` コマンドがこのバージョンを指すことを確認してください。初回ビルドで必要な部品をダウンロードして検証します。FastAPI のインストールや API キーは不要です。

```sh
npm ci
npm run build:pages
python -m http.server 8080 --bind 127.0.0.1 --directory dist-pages
```

[ローカルでプレビュー](http://127.0.0.1:8080/?lang=ja)したら、WebAssembly 対応の静的ホスティングに `dist-pages` ディレクトリ全体を配置します。GitHub Pages では **Settings → Pages** から GitHub Actions を選択します。`main` へのプッシュで[公開ワークフロー](../.github/workflows/pages.yml)がビルドとデプロイを実行します。

<a name="testing"></a>

## テストと配布用ファイルの作成

`backend/geometry.py`、`backend/drawing_primitives.py` またはライセンスを変更したら、`python scripts/package_source.py --sync-skill` で Skill に反映してください。ビルド時にファイルの一致を確認し、Skill 単体の ZIP とサンプル間取りの 3D プレビューを作成します。

Windows でローカルサーバーを起動し、uv と Chrome を用意します。テストにはローカルの作図処理と模擬応答を使います。`browser_trace.py` には利用許可のある九樾広場の資料が必要です。プロジェクトのルートに `jiuyue.pdf` として置くか、下のパスを変更してください。

```powershell
uv pip install --python .venv\Scripts\python.exe pytest playwright
.\.venv\Scripts\python.exe -m pytest -q tests
.\.venv\Scripts\python.exe tests\browser_smoke.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_scene.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_access.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_trace.py --channel chrome --pdf .\jiuyue.pdf --output .runtime\trace
.\.venv\Scripts\python.exe scripts\package_source.py
```

配布スクリプトは一覧に従ってソース一式、ビルド済みフロントエンドを含む配布版、テスト用図面集を作成します。ファイルを追加したら一覧も更新してください。`.env`、仮想環境、モデルの重み、利用者のプロジェクト、第三者の原図は配布物に含めません。

<a name="contact"></a>

## WeChat でつながる

公式アカウントで作図のコツや最新情報をお届けします。友だち追加にはメインのアカウントを、追加できないときは予備のアカウントをお使いください。

<table>
  <tr>
    <th align="center" width="256">公式</th>
    <th align="center" width="256">メイン</th>
    <th align="center" width="256">予備</th>
  </tr>
  <tr>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat-official.png"><img src="../public/qrcodes/wechat-official.png" width="172" alt="WeChat 公式アカウントをフォロー"></a></td>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat.jpg"><img src="../public/qrcodes/wechat.jpg" width="214" alt="メインの WeChat アカウントを友だちに追加"></a></td>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat-backup.jpg"><img src="../public/qrcodes/wechat-backup.jpg" width="214" alt="予備の WeChat アカウントを友だちに追加"></a></td>
  </tr>
</table>

<a name="support"></a>

## 開発を応援する

以下の 2 つは投げ銭専用です。ご支援は任意です。

<table>
  <tr>
    <th align="center" width="384">WeChat Pay で投げ銭</th>
    <th align="center" width="384">Alipay で投げ銭</th>
  </tr>
  <tr>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat-pay.png"><img src="../public/qrcodes/wechat-pay.png" width="286" alt="WeChat Pay で投げ銭"></a></td>
    <td align="center" valign="middle"><a href="../public/qrcodes/alipay.jpg"><img src="../public/qrcodes/alipay.jpg" width="262" alt="Alipay で投げ銭"></a></td>
  </tr>
</table>

---

<p align="center">
  <a href="https://cad.quizwink.com/?lang=ja#studio"><strong>作業画面へ</strong></a> &ensp;·&ensp;
  <a href="../LICENSE">MIT</a> &ensp;·&ensp;
  <a href="../public/THIRD_PARTY_NOTICES.txt">フロントエンドの第三者ライセンス</a>
</p>
