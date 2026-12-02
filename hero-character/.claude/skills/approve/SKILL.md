---
name: approve
description: ユーザーが承認した版を golden に固定し、変えてはいけない領域をロックし、git にコミットしてタグを付ける。
disable-model-invocation: true
argument-hint: "[vNNN] [ロックする領域: face,body_front,body_side,body_back]"
---

# 承認と固定

引数: $ARGUMENTS

1. 対象の版（省略時は `renders/LATEST.json` の版）の `check.json` を読み、判定を確認する。
   FAIL なら理由を示し、それでも承認するか AskUserQuestion で確認する（承認なら `--force`）。
2. ロックする領域が引数にない場合は AskUserQuestion で選んでもらう（複数選択）:
   - face（顔アップ正面・3/4。頭の大きさの変更には影響されない）
   - body_front / body_side / body_back（全身。体型を変えると必ず変化する）
   順番の目安: 素体 → 顔 → 髪 → 衣装 の順に承認・ロックしていく。
3. 実行:
   ```
   uv run python pipeline/approve.py vNNN --lock face,body_front --git
   ```
4. 結果（golden に固定した版、ロックした領域、付けたタグ）を報告する。
   リモートへの push はユーザーに頼まれたときだけ行う。
