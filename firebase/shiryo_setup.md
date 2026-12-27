# 資料庫（名刺・FAX・発注書・取説・参考資料）初期設定手順

対象プロジェクト：**geroyado-database**（資料庫専用。客室状況ボード等の既存ツールとは別プロジェクト）

## 1. 料金プランをBlazeに切り替える
1. Firebaseコンソール → geroyado database → 左下「アップグレード」→ Blaze を選択
2. Google Cloudの「予算とアラート」で月500円程度の予算アラートを設定する
   （無料枠：Storage保存5GB、Firestore読み取り5万回/日。通常の使い方なら0円の見込み）

## 2. Firestore と Storage を作成
1. 「Firestore Database」→「データベースを作成」→ 本番環境モード → ロケーション `asia-northeast1`（東京）
2. 「Storage」→「始める」→ 本番環境モード
   - ロケーションを米国（us-central1 等）にすると保存5GBまで無料枠の対象。東京にすると1GBあたり月3〜4円程度かかるが表示が速い

## 3. ルールを貼り付けて公開
- Firestore →「ルール」に `shiryo_firestore.rules` の内容を貼って「公開」
- Storage →「ルール」に `shiryo_storage.rules` の内容を貼って「公開」
- Storage のルールが Firestore を参照してよいか確認が出たら「許可」

## 4. ログイン方法を有効にする
- Authentication →「ログイン方法」→「メール/パスワード」を有効にする（匿名は有効にしない）

## 5. 管理者（長坂）を登録
1. Authentication →「ユーザー」→「ユーザーを追加」でメールとパスワードを登録
2. 作成されたユーザーの「ユーザーUID」をコピー
3. Firestore →「コレクションを開始」→ コレクションID `shiryo_members`、ドキュメントID に UID を貼る
   - フィールド `role`（文字列）= `admin`
   - フィールド `name`（文字列）= `長坂`

## 6. スタッフを追加するとき
Authentication →「設定」→「ユーザー アクション」の「作成（登録）を許可する」にチェックを入れておく（申請の受付に必要）。

1. 本人が閲覧ページの「初めての方はこちら」から、氏名・メールアドレス・パスワードを入れて申請する
2. 本人が確認メールのリンクを押し、画面に戻って「確認しました」を押す
3. 管理者が登録・管理ページの「利用者」で、権限を選んで承認する
   - 閲覧のみ（`viewer`）：見るだけ
   - 登録・編集も可（`editor`）：登録・編集もできる（削除は不可）
4. 退職者は「利用者」の「利用を停止」を押す

- 申請しただけでは、資料もファイルも一切読めない
- 管理者（`admin`）を増やす・減らすときは、画面からではなく5と同じ手順でFirebaseコンソールから行う
- 却下・停止した人は、本人からは再申請できない。管理者が「利用者」から承認・再開する

## 7. 取り込み用ファイル（.zip）の形式
```
manifest.json
files/…（画像・PDF）
```
```json
{
  "version": 1,
  "items": [
    { "type": "meishi", "company": "株式会社〇〇", "person": "山田太郎", "dept": "営業部",
      "tel": "0576-00-0000", "email": "x@example.com", "date": "2026-12-11",
      "tags": ["設備"], "note": "", "files": ["files/yamada.jpg"] },
    { "type": "fax", "company": "〇〇商店", "subject": "年末年始の配送について",
      "date": "2026-12-10", "text": "（読み取った本文）", "files": ["files/fax_20261210.pdf"] },
    { "type": "hacchu", "company": "〇〇商店", "subject": "客室用タオル", "orderNo": "",
      "date": "2026-12-27", "files": ["files/hacchu_20261227.pdf"] },
    { "type": "torisetsu", "equipment": "業務用食器洗浄機", "maker": "〇〇", "model": "XX-100",
      "location": "本館厨房", "files": ["files/xx100.pdf"] },
    { "type": "sankou", "title": "〇〇会議資料", "company": "〇〇", "meeting": "〇〇会議",
      "date": "2026-12-16", "files": ["files/kaigi.pdf"] }
  ]
}
```
