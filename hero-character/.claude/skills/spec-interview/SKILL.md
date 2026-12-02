---
name: spec-interview
description: キャラクター仕様書（spec/character.toml）の数値を、ユーザーへの質問で決める。新しいキャラを始めるとき、または目標値・予算・許容誤差を見直すときに使う。
---

# 仕様書インタビュー

目的: 「なんとなく可愛く」を、パイプラインが合否を出せる**数値**に変える。
このスキルでは**モデルを作らない**。仕様が承認されたら終わる（ビルドは別セッションで行う）。

## 手順

1. `spec/character.toml` と `docs/feedback-template.md` を読む。`reference/` に三面図があれば Read で見る。
2. AskUserQuestion で 1 回に 1〜4 問ずつ聞く。選択肢には目安と理由を添える。決める項目:
   - 見た目の年齢と身長（`target.height_m`）
   - 頭身（`target.head_count`）: 目安 ちび 2.5〜3 / 子ども 5〜5.5 / 10〜15 歳 5.5〜6.5 / 大人 7〜8
   - 目の高さ（`target.eye_center`, 顎=0 頭頂=1）: アニメ顔は 0.40〜0.50。大きいほど幼く見える
   - 足の長さ（`target.hip_joint`, 股関節÷身長）: 0.47〜0.53。大きいほど脚長
   - 肩幅（`target.shoulder_width_heads`, 左右上腕の付け根間÷頭の高さ）
   - 予算（`[budget]`）: 主人公は三角形 15k〜20k、マテリアル 4〜8、テクスチャ 2048px 以下が目安
   - 許容誤差（`[tolerance]`）
   - 必須の表情（`[expressions].required`）
   - 配色・衣装・性格（数値にならない設計メモは `docs/character-brief.md` に書く）
3. 決まった値を **差分の表**（項目 / 現在値 / 新しい値 / 理由）で示し、承認を得てから `spec/character.toml` を編集する。
4. `docs/character-brief.md` を作る（VRoid Studio で作るときの指示書）: 髪型・目・眉・口・服・色（16 進）・NG 事項。
5. 最後に、次の手順をユーザーに伝える:
   - 三面図（正面・側面・背面、同じ縮尺、A ポーズ）を `reference/` に置く
   - VRoid Studio で土台を作り、**VRM 1.0** で `source/vroid/hero.vrm` に書き出す
   - 書き出せたら新しいセッションで `/build-review`

## 守ること
- 値は推測で埋めない。ユーザーが「おまかせ」と言った項目だけ目安の中央値を提案し、そう明記する。
- 「# 仮」が残っている項目は、承認されたら「# 仮」を消す。
