# 主人公キャラ制作（Claude がゼロから生成 × 数値仕様 × レビューシート）

夏休みゲーム（Web / three.js）の主人公を、アニメ調・4〜5 頭身・VRM 1.0 で完成させるプロジェクト。
本人は 3D 制作をしない（本人「私は作れません」）。Claude が作り、本人が見て評価・指示する。

## 役割分担（最重要）
- **ユーザー**: デザインの決定、レビューシートを見ての評価と修正指示、見た目の最終判断、承認
- **Claude**: 造形のすべて（`pipeline/generate.py` と `pipeline/genlib/` で体・頭・顔の絵・髪・服を生成）、
  仕様書の数値化、ビルド、計測、Web 検証、報告
- 見た目の好みは推測で決めない。複数案があるときは画像を見せて選んでもらう

## 唯一の正
- 形・比率・色・予算・許容誤差は `spec/character.toml` だけが正。値を変えるときは必ず spec を先に編集する
- 寸法の既定値と形の作り方は `pipeline/genlib/`（character.py / hair.py / face.py）。spec で上書きできる値は spec で直す
- モデルは毎回 spec からゼロで生成する（Blender のシーンや書き出した VRM を手で直さない）
- 保護パス（フックで編集禁止）: `source/` `golden/` `spec/locked.toml` `renders/` `export/` `parts/locked/`

## コマンド
- 一式実行: `uv run python pipeline/run.py`（生成→ビルド→計測・描画→Web 撮影→判定→レビューシート。不合格は終了コード 1）
- ロック領域の変更を了承済み: `uv run python pipeline/run.py --allow body_front`
- 判定だけやり直す: `uv run python pipeline/check.py vNNN`
- 煙テスト: `"$BLENDER_EXE" -b --factory-startup --python-exit-code 1 -P pipeline/smoke_test.py`
- Web 検証: `cd web && npm run validate && npx playwright test`
- 承認（ユーザーが /approve を打ったときだけ）: `uv run python pipeline/approve.py vNNN --lock face --git`

## 作業ルール
- 修正は必ず `/revise` の手順: 依頼を spec の差分に言い換える → 「変えないもの」と一緒に示す → 承認後に編集
- 1 回の修正は指示された項目だけ。ついでの改善をしない
- 変更後は必ず再ビルド→ `renders/vNNN/review.png` を Read で確認→数値付きで報告
- 「一致した」「良くなった」と言うときは、check.json の実測値・目標値・差を必ず添える
- 比率（頭身・目の高さ・脚の長さ）は画像の目測で判断しない。計測値で判断する
- 同じ修正が 2 回失敗したら止まって要約し、`/clear` して新しいセッションでやり直すよう提案する
- 見た目の好みの判断はユーザーに委ねる

## 技術メモ
- spec は TOML（Blender 同梱 Python の標準ライブラリで読めるため）
- `[adjust]` はポーズ→全シェイプキーに焼き込み→レストポーズ確定→床合わせ。最後に骨格とメッシュの整合性を検査する
- 顔アップは頭の高さで正規化して撮るので、頭の大きさだけ変えても face のロックは崩れない
- VRM に gltfpack / gltf-transform をかけない（VRMC_* 拡張が消える）
- 最終的な見た目は three.js（three-vrm の MToon）。レビューシート 7 段目（WEB VIEW）が実物。Blender の描画（Workbench）は計測用で、顔の板の四角がうっすら見えるのは描画の都合
- 顔は「頭に貼った板（デカール）＋アトラス画像」。表情はシェイプキーで板を出す／隠す／動かす（genlib/face.py の EXPRESSIONS）
- 顔の肌は影を弱めた材質（Skin）、顔の絵は影色にも同じ画像を使う（影の中で線が白く飛ぶのを防ぐ）

## 繰り返し直されたこと（2 回以上指摘されたら 1 行で追記）
-
