---
name: export-web
description: 最新の VRM を Web（three.js + three-vrm）で検証する。glTF 検証、ブラウザでの読み込み・表情・描画のテストを行い、スクリーンショットで結果を示す。承認前や Web ゲームに組み込む前に使う。
---

# Web 検証

前提: `uv run python pipeline/run.py` 済み（`web/public/models/hero.vrm` が最新版にコピーされている）。
初回だけ `cd web && npm install && npx playwright install chromium`。

## 手順
1. glTF/VRM の構造検証:
   ```
   cd web && npm run validate
   ```
   エラー 0 件が合格。`VRMC_*` 拡張の「未対応拡張」警告は無視してよい（three-vrm が読む）。
2. ブラウザテスト（three.js + three-vrm で実際に読み込む）:
   ```
   cd web && npx playwright test
   ```
   - VRM 1.0 として読めること、必須の表情があること、ページエラーがないことを確認する
   - 正面・側面・背面・3/4 と表情のスクリーンショットが `web/test-results/screens/` に出る
3. スクリーンショットを Read で確認し、Blender のレビューシートとの違い（MToon の影・アウトライン・色）を報告する。
   **見た目の最終判断は three.js 上の画面で行う**（Blender のトゥーン設定は glTF に出力されないため）。

## よくある失敗
- 読み込めない → `npm run validate` のエラーを先に直す
- 真っ黒・真っ白 → MToon の影色やライト。three.js 側の設定か VRoid のマテリアル設定かを切り分けて報告
- VRM のファイルに gltfpack / gltf-transform の最適化をかけない（VRM 拡張が消える）
