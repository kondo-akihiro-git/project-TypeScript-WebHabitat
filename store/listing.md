# Chrome ウェブストア 掲載情報(v0.5.0)
名前と概要はzip内の `_locales` から自動で入る(名前は全言語 `Page Pets`)。下の「説明」を言語ごとに貼る。審査待ち中は編集できない。

## English (default)

```
Cute bugs walk on your web pages. Watch them and relax.

How to use (that's all):
1. Add Page Pets.
2. Open any web page.
3. Your pet starts to walk!

What you can do
• Watch your pet walk on words, pictures and lines
• Click it, and it moves
• Right-click the page to give it food
• Sometimes it falls down, and gets up again
• Choose a caterpillar, a snail or a ladybug

It is kind to your work
• It does not stop your typing, videos or forms
• It rests when you are not looking at the tab
• No ads. Your page data is never collected.

Free: all 3 pets.
Paid (480 yen, you pay only one time): 5 colors, 3 sizes, more moves like hide and peek, and special moves on news, shopping and Google Forms pages.
```

## 日本語

```
かわいい虫がウェブページの上を歩きます。ながめて癒やされましょう。

使い方はこれだけ：
1. Page Pets を追加する
2. ウェブページを開く
3. ペットが歩き始めます！

できること
• 文字・画像・線の上を歩くペットをながめる
• クリックすると反応する
• ページを右クリックして、えさをあげる
• ときどき落ちて、また起き上がる
• いもむし・かたつむり・てんとうむしから選べる

じゃまをしません
• 入力・動画・フォームの操作を妨げません
• 見ていないタブでは休みます
• 広告なし。ページの内容は集めません

無料：3種類のペット
有料（480円・1回だけ）：色5色・大きさ3段階、かくれる・のぞくなどの動き、ニュース・ショッピング・Googleフォーム向けの動き
```

## 한국어

```
귀여운 벌레가 웹페이지 위를 걸어요. 보면서 힐링하세요.

사용법은 이것뿐:
1. Page Pets 추가
2. 웹페이지 열기
3. 펫이 걷기 시작해요!

할 수 있는 것
• 글자, 그림, 선 위를 걷는 펫 구경하기
• 클릭하면 반응해요
• 페이지를 우클릭해서 먹이 주기
• 가끔 떨어졌다가 다시 일어나요
• 애벌레, 달팽이, 무당벌레 중 선택

방해하지 않아요
• 입력, 동영상, 양식 사용을 막지 않아요
• 보지 않는 탭에서는 쉬어요
• 광고 없음. 페이지 내용은 수집하지 않아요

무료: 펫 3종
유료 (480엔, 한 번만 결제): 색상 5가지, 크기 3단계, 숨기·엿보기 등의 동작, 뉴스·쇼핑·Google 설문지 전용 동작
```

## 简体中文

```
可爱的小虫在网页上爬行。看着它，放松一下。

用法只有这些：
1. 添加 Page Pets
2. 打开任意网页
3. 宠物开始散步！

你可以
• 看宠物在文字、图片和线条上爬行
• 点它，它会有反应
• 右键点击网页喂食
• 它有时会掉下来，再爬起来
• 选择毛毛虫、蜗牛或瓢虫

不打扰你
• 不妨碍输入、视频和表单
• 不看的标签页里它会休息
• 无广告。不收集网页内容

免费：3种宠物
付费（480日元，只付一次）：5种颜色、3种大小、躲藏和偷看等动作，以及新闻、购物和 Google 表单页面的专属动作
```

## Español

```
Bichos lindos caminan por tus páginas web. Míralos y relájate.

Cómo usarlo (solo esto):
1. Añade Page Pets.
2. Abre cualquier página web.
3. ¡Tu mascota empieza a caminar!

Qué puedes hacer
• Mirar cómo camina sobre palabras, fotos y líneas
• Hacer clic y se mueve
• Clic derecho en la página para darle comida
• A veces se cae y se levanta otra vez
• Elegir una oruga, un caracol o una mariquita

No te molesta
• No impide escribir, ver videos ni usar formularios
• Descansa cuando no miras la pestaña
• Sin anuncios. No recopila el contenido de tus páginas

Gratis: las 3 mascotas.
De pago (480 yenes, un solo pago): 5 colores, 3 tamaños, más movimientos como esconderse y asomarse, y movimientos especiales en noticias, compras y Google Forms.
```

### プライバシー(データ利用の申告)
- 収集するデータ: なし(ページの文字・入力・閲覧履歴を収集・送信しません)
- 通信先: ライセンス確認APIのみ(ライセンスキーのハッシュと端末ごとのランダムID)
- 権限の理由: storage=設定保存 / activeTab・scripting=押したタブで生き物を表示 / optional host permissions=スイッチをオンにしたとき、すべてのサイトで生き物を表示 / contextMenus=えさの右クリックメニュー / alarms=ライセンスの定期確認

## 素材
- スクリーンショット 1280x800 (言語別・5枚): `store/images/{en,ja,ko,zh_CN,es}/shot1.png` 〜 `shot5.png`
- 小プロモ 440x280 と マーキー 1400x560 (全言語共通・英語): `store/images/en/promo-440x280.png`, `marquee-1400x560.png`
- アイコン 128x128: `extension/icons/128.png`
- 撮影: `node scripts/build.mjs && node scripts/store-shots.mjs`
