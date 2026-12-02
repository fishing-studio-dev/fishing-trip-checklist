# 主人公キャラ制作（ルート A: VRoid 土台 × Claude Code）

夏休みゲーム（Web / three.js）の主人公を、アニメ調・VRM 1.0 で完成させるプロジェクト。

## 役割分担（最重要）
- **ユーザー**: デザインの決定、VRoid Studio での造形（顔・目・眉・口・髪・衣装・色）、見た目の最終判断、承認
- **Claude**: 仕様書の数値化、ビルド、計測、体型の数値調整（`[adjust]`）、予算の確認、Web 検証、報告
- Claude は**顔・髪・衣装の形を作らない／直さない**。必要なら VRoid での具体的な操作を提案する

## 唯一の正
- 形・比率・予算・許容誤差は `spec/character.toml` だけが正。値を変えるときは必ず spec を先に編集する
- モデルは毎回 `source/vroid/hero.vrm` からゼロで再ビルドする（Blender のシーンを手で直さない）
- 保護パス（フックで編集禁止）: `source/` `golden/` `spec/locked.toml` `renders/` `export/` `parts/locked/`

## コマンド
- 一式実行: `uv run python pipeline/run.py`（ビルド→計測・描画→判定→レビューシート。不合格は終了コード 1）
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
- Blender のトゥーン設定は glTF に出ない。最終的な見た目は three.js（three-vrm の MToon）で確認する
- VRoid の表情はシェイプキー。表情を持つメッシュをデシメートしない（ポリゴン削減は VRoid の書き出し設定で）

## 繰り返し直されたこと（2 回以上指摘されたら 1 行で追記）
-
