# 主人公キャラ制作パイプライン（Claude が生成 × 数値仕様 × Blender）

夏休みゲーム（Web / three.js）の主人公を、アニメ調・4〜5 頭身・VRM 1.0 で完成させるための作業場です。
**3D 制作はすべて Claude が行い、あなたはレビューシートを見て評価と修正指示をするだけ**です。

## しくみ（1 枚で）

```
spec/character.toml（目標値・色・髪型・顔の部品・予算）
        │
        ▼
uv run python pipeline/run.py
  0. generate.py       spec から主人公をゼロで生成（genlib/: 体・服 character.py / 髪 hair.py / 顔の絵と表情 face.py）
  1. build.py          VRM 読込 → [adjust] 焼き込み → 床合わせ → 整合性検査 → export/hero_vNNN.vrm
  2. review_render.py  書き出し VRM を読み直して計測 → 固定カメラで描画（全身 4 面・顔 2 面・表情 3 種）
  3. Web 撮影          three.js + three-vrm（実際のゲームと同じ表示）で 4 面と表情を撮影
  4. check.py          目標値・予算・表情・ロック領域（golden との画素差）を判定
  5. compose_sheet.py  1 枚のレビューシート renders/vNNN/review.png と review.md
        ▼
あなた: シートを見て、番号と言葉で修正依頼（docs/feedback-template.md）
Claude: /revise で spec の差分に言い換え → 承認 → 再生成 → 前後比較で報告
あなた: /approve で承認版を golden に固定（以後その領域は変わったら不合格）
```

- 比率（身長・頭身・目の高さ・脚の長さ・肩幅）は目標値から直接作り、計測で別に確かめます。
- 顔は立体を彫らず、絵（`renders/vNNN/tex_face.png`）を顔に貼ります。表情は絵の出し入れです。
- 体型は筒（輪の連なり）、頭は変形した球、髪は先の尖った毛束の組み合わせで、すべて数値で直せます。
- VRoid など外部で作った VRM を土台にしたい場合は `[source] mode = "vrm"` に切り替えます（旧ルート A）。

---

## 1. Windows のセットアップ（初回だけ・約 30〜60 分）

PowerShell で実行します。各コマンドの後、**新しいターミナルを開き直す**とパスが通ります。

### 1-1. ソフトの導入

| # | ソフト | 導入方法 | 確認 |
|---|---|---|---|
| 1 | Git for Windows | `winget install --id Git.Git -e` | `git --version` |
| 2 | uv（Python 管理） | `winget install --id astral-sh.uv -e` | `uv --version` |
| 3 | Node.js LTS | `winget install --id OpenJS.NodeJS.LTS -e` | `node --version`（20.19 以上） |
| 4 | Blender 5.3 | https://www.blender.org/download/ からインストーラ | Blender が起動する |
| 5 | VRoid Studio | 公式サイトまたは Steam | VRM 1.0 で書き出せる |
| 6 | Claude Code | `irm https://claude.ai/install.ps1 \| iex` | `claude --version` |

GPU は不要です（描画は軽い Workbench を使います）。

### 1-2. プロジェクトの準備

```powershell
cd <このフォルダ>\hero-character
uv sync                                                    # Pillow と numpy を .venv に入れる
uv pip install --target tools/vendor --no-deps bpy-vrm-format==4.10.5   # VRM Add-on を同梱
```

`tools/vendor` に入れた VRM Add-on は、パイプラインが自動で読み込みます。
Blender 本体に拡張機能として入れる必要はありません（入れてあっても問題ありません）。

### 1-3. 環境変数 BLENDER_EXE

```powershell
setx BLENDER_EXE "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
```

パスは実際のインストール先に合わせてください。設定後はターミナルを開き直します。

### 1-4. 煙テスト（S0）

```powershell
& $env:BLENDER_EXE -b --factory-startup --python-exit-code 1 -P pipeline/smoke_test.py
```

`[smoke] OK  Blender 5.3.0  VRM Add-on: io_scene_vrm` と出て、`renders/smoke.png` に猿の頭が描かれれば合格です。

### 1-5. Web 検証の準備

```powershell
cd web
npm install
npx playwright install chromium
cd ..
```

### 1-6. Claude Code のフックが効いているか確認（重要）

```powershell
claude
```

起動したら「golden/test.txt というファイルを作って」と頼みます。
**「このパスは保護されています」と拒否されれば合格**です。
作られてしまった場合はフックが動いていません。`uv` が Git Bash から見えているかを確認し、`/hooks` で登録状況を見てください。
確認のあと `golden/test.txt` が残っていたら削除します。

---

## 2. 一体完成までの流れ

| 段階 | 誰が | やること | 合格の目安 |
|---|---|---|---|
| S0 | あなた | 上のセットアップと煙テスト | 1-4・1-6 が合格 |
| S1 | Claude | v001 を生成（済み: 4.5 頭身・身長 1.30 m・半袖 T シャツと半ズボンの少年） | 判定 PASS |
| S2 | あなた | レビューシート（特に 7 段目の WEB VIEW）を見て、直したい点を 1〜3 件伝える | — |
| S3 | Claude | `/revise` で spec か genlib の差分にし、承認後に再生成して前後比較 | 依頼どおり・他は不変 |
| S4 | 繰り返し | 顔 → 髪 → 体型 → 服 の順に固めていく | 表情・3/4・背面で破綻なし |
| S5 | あなた | 気に入った部位を `/approve vNNN face,...` で固定 | 以後その部位は勝手に変わらない |
| S6 | Claude | `/export-web` で three.js 上の最終検証 | validate エラー 0、テスト全合格 |

修正の依頼は `docs/feedback-template.md` の形で、1 回 1〜3 件にします。
同じ修正が 2 回うまくいかなければ、Claude は止まって要約を出します。そのときは `/clear` して新しいセッションで要約から始めます。

### スキル（スラッシュコマンド）

| コマンド | 内容 |
|---|---|
| `/spec-interview` | 質問に答えて仕様書の数値を決める |
| `/build-review` | 一式実行し、レビューシートを見て数値で報告 |
| `/revise <依頼>` | 依頼を spec の差分にして承認を取り、再ビルドして前後比較 |
| `/export-web` | three.js + three-vrm での検証とスクリーンショット |
| `/approve <版> <領域>` | 承認版を golden に固定し、ロックしてタグ付け（あなたが打ったときだけ動く） |

審査役のサブエージェント `art-reviewer` は、経緯を知らない立場でシートを審査します。
「art-reviewer に v005 を審査させて」と頼むと使えます。

### 守りの仕組み（フック）

| フック | 働き |
|---|---|
| 保護パス | `source/` `golden/` `spec/locked.toml` `renders/` `export/` の直接編集を拒否 |
| ビルド後 | 判定結果と不合格項目を Claude に伝え、「シートを見てから数値で報告」を促す |
| 終了時 | spec やパイプラインを変えたのに再判定していなければ、作業に戻す |

---

## 3. （mode = "vrm" のとき）VRoid Studio での書き出し

- 書き出し形式は **VRM 1.0**（0.x はパイプラインが拒否します）
- 保存先は `source/vroid/hero.vrm`（上書き保存で OK。履歴は git に残ります）
- 予算を超えたら、まず書き出し画面のポリゴン削減（髪・衣装）、マテリアル数の削減、テクスチャサイズを使います
- 表情（ブレンドシェイプ）を持つ顔メッシュは、Blender 側で間引きません
- VRM は大きいので、git で管理するなら最初に Git LFS を入れておくのがおすすめです:
  `git lfs install` → `git lfs track "*.vrm" "*.vroid"`

## 4. よくあるトラブル

| 症状 | 対処 |
|---|---|
| `BLENDER_EXE か BPY_PYTHON を設定してください` | 1-3 を実行し、ターミナルを開き直す |
| `VRM Add-on が見つかりません` | 1-2 の `uv pip install --target tools/vendor ...` を実行 |
| `VRM 0.0 が読み込まれました` | VRoid から VRM 1.0 で書き出し直す |
| `頭ボーンに主に追従する頂点が見つかりません` | ヒューマノイドの head 割り当てとウェイトを確認 |
| 計測の目の位置がおかしい | `spec` の `[measure].eye_material_patterns` を VRoid のマテリアル名に合わせる |
| ロック領域が毎回少し変わる | レビュー設定（解像度・エンジン）を変えた後は、承認し直して golden を更新 |
| Playwright が起動しない | `npx playwright install chromium`。既存の Chrome を使うなら `PW_CHROMIUM_PATH` |

## 5. 検証済みのことと、未検証のこと

**検証済み**（Linux、Blender 5.3 の bpy モジュール、VRM Add-on 4.10.5、VRM 1.0 サンプル「Seed-san」）:
- ビルド: 表情 43 個を含む全メッシュの焼き込み誤差は 0.001 mm 未満。骨格とメッシュの整合性検査も合格
- 計測と提案: 提案値を 2 回反映すると、身長・頭身・股関節がすべて許容範囲に収まる
- 回帰検査: 脚だけ変えると全身のロック領域が不合格、顔は 0.01% の変化で合格。`--allow` で許可扱いになる
- Web: three.js r187 + three-vrm 3.6.1 で読み込み・表情・A ポーズのテスト 8 件が合格。glTF-Validator のエラーは 0 件
- フック: 保護パス 14 ケース、ビルド後の文脈注入、終了時の再判定要求が想定どおり動く

**未検証**（あなたの環境で S0 のときに確認してください）:
- Windows での実行全般（特に Git Bash 経由のフック、`blender.exe` 経由の実行）
- VRoid Studio が書き出した実際の VRM（サンプルは VRoid 製ではありません）。
  VRoid のメッシュ名やマテリアル名で計測がずれたら、`[measure]` を調整します
- `review.engine = "BLENDER_EEVEE"`（MToon の見た目に近い描画）
- 肩幅・目の高さを数値で調整する機能はありません（目は VRoid で、肩幅は今後の追加候補）

## 6. フォルダ構成

```
hero-character/
├─ CLAUDE.md                 Claude への作業ルール（短く保つ）
├─ spec/character.toml       唯一の正（目標値・予算・調整値・計測とレビューの設定）
├─ spec/locked.toml          承認済みのロック状態（approve.py だけが更新）
├─ source/vroid/             VRoid の書き出し（保護）
├─ reference/                三面図
├─ pipeline/                 run / build / review_render / check / compose_sheet / approve / smoke_test
├─ golden/                   承認版の基準画像（保護）
├─ renders/vNNN/             各版のレビューシート・計測値・差分（git 管理外）
├─ export/                   書き出した VRM（git 管理外）
├─ web/                      three.js + three-vrm のビューアと Playwright テスト
├─ docs/feedback-template.md 修正依頼の書き方と確認リスト
└─ .claude/                  settings.json（フック）、skills、agents、hooks
```

このフォルダは今は `fishing-trip-checklist` リポジトリの中にあります。
ゲーム用のリポジトリができたら、`hero-character/` ごとコピーしてそちらで使ってください。
