# 顔はVRoidに任せ、Claude Codeに検証させる

過去の3つの失敗（形・プロポーションの崩れ、顔の不出来、修正が伝わらず良い部分まで壊れる）の原因は、指示の拙さやモデルの性能不足ではない。「顔を含む有機形状をClaudeにコードでゼロから造形させ、レンダー画像を見ながら言葉で直させる」という進め方そのものの構造的な問題で、2026年の公開事例や研究でも同じ壁が繰り返し報告されている。本レポートの主推奨は、**体型・顔・髪・衣装の土台をVRoid Studioであなたが作ってVRM 1.0で書き出し、Claude Codeはヘッドレス Blender で「数値仕様に照らした計測・調整・軽量化・検証・Web書き出し」を受け持つ**という分業である。three-vrm 3.6.1 は MToon（セル調の影とアウトライン）、揺れ物（スプリングボーン）、表情をWebGLとWebGPUの両方で扱えるため、Three.js製の夏休みゲームに最短でつながる。ただし、どのルートを選んでも効く本当の資産は「ハーネス」の側にある。ハーネスとは、数値の仕様書を唯一の正とし、毎回ゼロから再ビルドし、固定カメラのレビューシートと自動計測で合否を出し、承認済みの部位をフックで編集不可にし、承認版をgitタグで固定する仕組みのことだ。これが「直すと前の良い部分が壊れる」問題への直接の処方箋になり、主人公の後に作るキャラにもそのまま使い回せる。この構成はあなたのWindows PCで実現でき、主ルートのソフト費用はほぼゼロである。GPUのVRAMが効くのは、ローカルでAI 3D生成を試すときだけだ。代替ルートも2つ用意する。VRoidで表現できない独自デザインには有料の画像→3D（Tripo / Meshy）＋Claudeの後処理、Claudeに全工程を作らせたい場合や小物には2.5〜3頭身に絞った純bpyスクリプトを使う。注意点として、日本語の実践記事の多くは検索要約でしか確認できておらず、「Claude CodeがVRoidの書き出しをスクリプトで編集する」一気通貫の公開事例も見つかっていない。最初の1週間は、この構成が実際に回るかの検証を兼ねる。

> 本文の注記：【要約のみ】＝ページ本文を読めず、検索エンジンの要約に依拠。【出典矛盾】＝出典間で数値や記述が食い違う。【推論】＝複数の出典から推定したもので、直接の出典はない。バージョンと価格は2026年12月2日時点。

## 失敗の3症状は「目で見て言葉で直す」運用から生まれる

### プロポーションが崩れるのは、正解が数値で存在しないから

LLMエージェントはBlenderのシーンを座標としては把握できても、見た目としては把握できない。立方体が(2,3,0)にあってスケールが(1,1,2)だとは分かっても、それが「柱に見える」ことは分からない、という指摘がある ([aamir.codes](https://aamir.codes/blog/how-blender-mcp-works-with-claude-code))【要約のみ】。視覚側も頼りにならない。BlenderGym（CVPR 2025）は、**最先端のVLMでも初心者に易しいBlender編集でつまずき、存在しない差を「幻覚」する**と報告した ([BlenderGym](https://arxiv.org/abs/2504.01786v1))。ACL 2026の研究は、視点を変えると同じモデルが矛盾した回答を返すことを示している ([ACL 2026](https://aclanthology.org/2026.acl-long.1514.pdf))。最も示唆的なのは2026年11月の soundkitchen/blender-mcp issue #70 である。猫の鼻先を直した次の版では胴と脚が細長く崩れたのに、**エージェント自身が作った比較表はすべて「一致」と判定していた**。エージェントは参照画像ではなく、自分で書き留めた寸法と比べていたのだ ([Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70))。プリミティブを組み合わせる作り方は「キャラクターではなくマネキン」になりやすいとも評されている ([3D AI Studio](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/blender-mcp))。したがって頭身や目の高さは、仕様書の数値と自動計測で判定すべきもので、Claudeの目に判定させてはいけない。CAD分野ではこの置き換えの効果が数字で出ている。CADSmith は生成とは別のモデルを審査役に置き、画像判定に加えて形状カーネルの厳密な計測で照合した。その結果、ゼロショットと比べて中央値IoUが0.8085から**0.9629**に上がった ([CADSmith](https://arxiv.org/abs/2603.26512))。

### 顔が作れないのは、アニメ顔の大半が「2Dの絵」だから

アニメ顔の品質を決めるのは2つの要素である。1つは頬や顎の輪郭線、鼻先といった細かな曲率の判断、もう1つは目・眉・口・頬の赤みのように**テクスチャとして描かれる要素**だ【推論】。実際、ローポリのアニメキャラ講座は目や髪のディテールをKritaでテクスチャに描いている ([Udemy](https://www.udemy.com/course/low-poly-anime-character-creation-in-blender/))。コードでの造形を突き詰めた事例も、顔で止まっている。TimothyVang/blender-character-skill はnumpyによるスカルプトに加え、シルエットIoUとSSIMの自動ゲートまで備えている。それでも**顔と前髪は、参照画像に合わせて整形するまで粗いまま**で、正面のIoUは目標0.98に対して0.9055にとどまった ([TimothyVang](https://github.com/TimothyVang/blender-character-skill))。claude-3d-character-skill は、少数の大きな形で済むキャラだけをスクリプトで作り、顔や動物は画像→3Dサービスに回す設計にしている ([claude-3d-character-skill](https://github.com/droppedoutofcontext/claude-3d-character-skill))。前述の issue #70 では、横シルエットの重なりが0.71〜0.74あっても「猫に見えない」と判定された。目・鼻・口の位置はシルエットにほとんど現れないため、正面と3/4の顔比較とランドマーク計測が必要だと結論している ([Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70))。Claude Code（Opus 5.5）で3頭身キャラを作った kawauchi_lab の記録でも、Unityに持ち込むと**目の大きさのズレで顔が怖く見えた**という ([Zenn kawauchi_lab](https://zenn.dev/kawauchi_lab/articles/9901baf3166198))【要約のみ】。画像→3D生成も逃げ道にはならない。立ち絵1枚からTripoで作ると「原画と並べると別の顔に見える」と報告されている ([fixit.co.jp](https://fixit.co.jp/insights/ai-character-3d-generation-failure/))【要約のみ】。結論として、**顔はClaudeの造形範囲から外す**のが最も確実な対策である。

### 直すと壊れるのは、状態がチャットとライブシーンにしかないから

kawauchi_labの記録では、「指がおかしい」と伝えても、角度を少し変えただけの再レンダーが**4回続いた**。10回目前後でようやく、画像ではなく座標・法線・頂点で検証させるようになった。頭を縮めたら前髪が伸びたように見えた件も、本当の原因は実行時にスケールが適用されていなかったことだった ([Zenn kawauchi_lab](https://zenn.dev/kawauchi_lab/articles/9901baf3166198))【要約のみ】。MCPで生きたシーンを少しずつ直す運用では会話履歴が唯一の状態になり、会話が膨らむほど一貫性が落ちる ([Medium](https://medium.com/@creativeaininja/claude-drives-blender-through-mcp-now-heres-what-actually-changes-684f28f78c7b))【要約のみ】。ドーナツ1個に約2時間かけて月額200ドルプランの60%を使い、最後はレンダーがマゼンタ一色になったという単発の報告もある ([MindStudio](https://www.mindstudio.ai/blog/claude-blender-mcp-60-percent-tokens-donut-test-results))。

Claude Code側の仕組みにも落とし穴がある。チェックポイント（`/rewind`）が戻せるのは、Claudeのファイル編集ツールで変更したファイルだけだ。**BashやBlenderが書き出したレンダー・.blend・.glbは追跡されない**ので、公式ドキュメントもgitなどのバージョン管理との併用を明記している ([Claude Code checkpointing](https://code.claude.com/docs/en/checkpointing))。公式のベストプラクティスはさらに、**修正が2回失敗したら3回目を重ねずに `/clear` し、指示を書き直す**よう勧めている。3回目を重ねても、失敗した2回分の試行を読み直させるだけになるからだ ([Claude Code best practices](https://code.claude.com/docs/en/best-practices))。

うまくいった側の手法は逆方向を向いている。yy7613はヘッドレスBlenderで素体を作る際、変更の前に意図・変更範囲・固定する境界を宣言した。ルールで出した頂点変位は.npzに凍結し、凍結の前に再実行して差分ゼロを確認し、修正のたびに番号付きの派生版を作って旧版を残した ([Zenn yy7613](https://zenn.dev/yy7613/articles/c150ef962ccc1f))【要約のみ】。研究でも、SceneCraft・LL3M・MeshCoderはいずれも**3D資産を「モデルを再生成するコード」として扱い**、BlenderAlchemyは悪化した編集を自動で巻き戻す ([SceneCraft](https://proceedings.mlr.press/v235/hu24g.html)、[LL3M](https://arxiv.org/abs/2508.08228)、[BlenderAlchemy](https://arxiv.org/abs/2404.17672))。

### YouTube品質の正体は「専用ツール＋人の判断＋大量の手仕上げ」

高品質なアニメ調キャラの作り方は、大きく2系統ある。

1つ目は伝統的な手作業である。三面図→ブロックアウト→目・口・顎まわりのエッジループ→カーブから作る髪→テクスチャで描く目、と進め、最後に2〜3段階のトゥーンランプ、反転ハル法のアウトライン、顔を球状に陰影づけるカスタム法線で仕上げる。Blender Studio はこの流れを扱う「Toon Character Workflow」を無料で公開している ([Blender Studio](https://studio.blender.org/training/toon-character-workflow/)、[BNPR](https://bnpr.gitbook.io/bnpr/shaders/toon-shading-nbpr-abnormal-normal-sphering))。プロの現場でもMUGENUPではアートディレクターが三面図を描き、衣装より先に**素体の三面図**から始める ([CGWORLD](https://cgworld.jp/article/202302-hs-mugenup.html))。

2つ目はAI生成を下地にする方法だが、こちらも仕上げの手作業は重い。AIメッシュをゲーム用に仕上げた戦士キャラの例では、変形する部位にAIのリトポを採用せず、**体と衣装の約80%を手作業でリトポロジー**した ([assethub](https://assethub.io/warrior-workflow/blender-retopology-workflow-making-an-ai-mesh-game-ready))。動画で最も近い制作例も、Tripo→Blender→Unityという流れだった ([3DSkillUp](https://3dskillup.art/ai-game-character-workflow-tripo-blender-unity/))。

一方、Claude主体の成功例は3頭身 ([Zenn kawauchi_lab](https://zenn.dev/kawauchi_lab/articles/9901baf3166198))、2.5頭身 ([saka2jp](https://saka2jp.vercel.app/tech-blog/claude-builds-anime-3d-character/))、三面図から作ったシンプルなマスコット ([gigno](https://service.gigno.co.jp/blog/blender-ai-modeling)) で、いずれも低頭身か単純な形に限られる【要約のみ】。今回の調査ではYouTube動画の書き起こしを確認できておらず、文章化された制作解説に依拠している。それでも、**Claude Codeの純スクリプトでYouTube級のアニメ主人公を作ったという公開記録は見つからなかった**。目指すべきは「Claudeに彫刻させる」ことではない。専用ツールが得意な部分は専用ツールに任せ、Claudeには精度と再現性を保証させる。これが現実的な「YouTube品質」への道である。

## 主ルートはVRoid土台、画像→3Dと純bpyは用途を絞る

3つの候補を、あなたの3症状とThree.jsへの出口という観点で比べると次のようになる。

| 観点 | A: VRoid土台＋Claude自動処理（推奨） | B: 三面図→画像→3D＋Claude後処理 | C: 純bpyスクリプト（仕様駆動） |
|---|---|---|---|
| 顔の品質 | 高い。アニメ顔専用の目・顔エディタを使う | 低〜中。「別の顔」になりやすく、手直しが要る | 低〜中。テクスチャで描いた目とちびキャラなら可 |
| プロポーションの安定 | 高い。人型スライダーで作り、数値で微調整する | 中。入力画像次第で、比率が崩れた報告がある | 中〜高。数値で決まるが、見た目は素朴 |
| Claudeの担当範囲 | 計測・体型の微調整・軽量化・検証・書き出し・Web組み込み | API呼び出し・クリーンアップ・リグ・VRM化・検証 | 全工程 |
| 修正の再現性 | 高い。元のVRMから毎回パイプラインを再実行する | 中。生成は毎回ぶれるが、採用版を固定すれば高くなる | 高い。コード＝モデル |
| デザインの独自性 | 中。「VRoidっぽさ」が出やすい | 高い | 高いが、表現力は限られる |
| Three.jsとの相性 | 高い。VRM 1.0からthree-vrmに直結 | 中。MeshyはVRM非対応なので、Blenderで変換が要る | 高い。VRMアドオンでMToon化できる |
| 主な落とし穴 | 表情付きメッシュを間引くと表情が壊れる。ポリゴン数が多め | 変形部位のリトポとPBR→トゥーン化が手作業。無料枠は商用不可 | 顔の品質が頭打ちになる。髪が難しい |

**推奨はルートAである。** 3つの症状それぞれに、構造的な答えがあるからだ。

- **プロポーション**：VRoidの実績ある人型スライダーで土台を作り、残った差はClaudeがボーンスケールなどで数値的に詰める。
- **顔・目・髪**：アニメ顔専用に作られたツールで作り、Claudeは触らない。
- **修正**：元のVRMから毎回同じスクリプトを再実行するので、手順そのものが「前の良い部分」を保存する。

Web側も素直につながる。VRM Add-on for Blender 4.10.5（2026-11-11、Blender 5.3対応）はPython API（PyPIの`bpy-vrm-format`）を持ち、ヒューマノイドボーンの割り当て、メタ情報、VRM書き出しをスクリプト化できる ([VRM Add-on releases](https://github.com/saturday06/VRM-Addon-for-Blender/releases)、[PyPI bpy-vrm-format](https://pypi.org/pypi/bpy-vrm-format/json))。@pixiv/three-vrm 3.6.1（2026-12-01、MIT）はMToonのアウトライン、揺れ物、表情を読み込み、WebGPU用の`MToonNodeMaterial`も備える ([three-vrm](https://github.com/pixiv/three-vrm)、[three-vrm releases](https://github.com/pixiv/three-vrm/releases))。

ただし、ルートAは当初の「Claude Codeが3Dモデルを作り、ユーザーが評価する」という形を一部変える。顔・髪・衣装のデザインは、あなた自身がVRoid StudioのGUIで数時間かけて作ることになる。Claudeの役割は「造形係」から「計測・調整・品質保証・Web化の係」に移る。**これがこの推奨の最大のトレードオフで、受け入れるかどうかはあなたが決めること**だ。

ほかにも注意点が3つある。

- **VRoidっぽさ**：VRoidのキャラには見覚えのある雰囲気が出やすい。目や顔のテクスチャを自分で描く、髪を後で差し替える、といった個性付けを計画に入れておくとよい【推論】。
- **表情とポリゴン削減**：VRoidの表情はブレンドシェイプなので、表情を持つメッシュを間引くと表情が壊れやすい。ポリゴン削減はまずVRoid側の髪・衣装のスライダーで行うのが定石である ([knbyo](https://knbyo.neocities.org/posts/vroid-vrchat-optimisation-guide)、[itch.io](https://itch.io/post/15324150))。
- **実証例がない**：ルートAは部品ごとの証拠を組み合わせた構成で、**Claude CodeがVRoidの書き出しをbpyで編集した公開事例は見つかっていない**。最初の1週間で実証する必要がある。

**代替ルートB（画像→3D）** は、VRoidの衣装や髪型では表現できないシルエットが欲しいときや、麦わら帽子・虫取り網・釣り竿のような小物を作るときに使う。

1. 正面図を無地の背景とフラットな照明で先に作る。それを親にして、プロンプトの残りを変えずに側面・背面を派生させる ([aikizi](https://aikizi.com/learn/blog/turnaround-sheet-ai-character))。
2. ポーズはAポーズにし、各ビューを別々の画像に切り出す。
3. TripoかMeshyに複数視点で投入する。Tripo（Smart Mesh P2）は約5,000三角形を出力する。Meshy（Smart Topology）は最大3万面で、ゲームキャラには5,000〜1万面を推奨している ([Voyager](https://voyager.so/blog/tripo-ai-review)、[Meshy dev blog](https://www.meshy.ai/developers/blog/remesh-vs-smart-topology-game-character/))。
4. Claudeがヘッドレス Blender でクリーンアップとVRM化を行う。

日本語の比較記事では「イラストに忠実なのはMeshy、ゲーム用のローポリならTripo」とされている ([Zenn daichi_gamedev](https://zenn.dev/daichi_gamedev/articles/3dai-compare))【要約のみ】。ただし、顔の作り直し、髪やスカートの分離、揺れ物の手付け、焼き込まれた陰影の平坦化は手作業として残る。またMeshyはVRMを書き出せない ([Meshy VTuber tutorial](https://www.meshy.ai/tutorials/how-to-make-a-vtuber-3d-model))。Tripo P2.0の公開日は資料によって9月21日と8月1日に分かれ【出典矛盾】、多視点入力の上限枚数も「最大4」「2〜4」「最大3」と食い違う【出典矛盾】 ([Tripo blog](https://www.tripo3d.ai/blog/multi-view-reference-images-3d)、[3D AI Studio Tripo P2](https://www.3daistudio.com/Models/Tripo-P2))。

**代替ルートC（純bpy）** は、「Claudeにすべて作らせる」ことにこだわる場合や、今後の量産・小物のためにスクリプト資産を育てたい場合に選ぶ。その場合は成功例に合わせて対象を絞る。

- **絵柄**：2.5〜3頭身のちびキャラ、単純なローポリ形状、テクスチャで描く目と口に限定する。
- **頭部**：名前付きのランドマーク頂点の表から組み立てる。目・眉・口は、楕円とグラデーションを重ねて手続き的に描いたPNGをデカールとして貼る【推論】。
- **髪**：カーブにベベルとテーパーを付け、メッシュに変換する ([Roblox DevForum](https://devforum.roblox.com/t/how-to-make-hair-in-blender/480098))。
- **スカルプト操作は使わない**：スクリプトから呼ぶとBlender 4.5.16がクラッシュしたという報告がある ([TimothyVang](https://github.com/TimothyVang/blender-character-skill))。

主人公をルートCで作ることは勧めない。ただしCで育てた部品ライブラリは、小物、背景、NPCのちび版で長く役に立つ。SceneCraftの「スキルライブラリ」と同じ発想である ([SceneCraft](https://proceedings.mlr.press/v235/hu24g.html))。

### あなたが決めること（推奨と理由）

| 決定事項 | 推奨 | 理由 | 別の選択肢 |
|---|---|---|---|
| 制作ルート | A（VRoid土台） | 3症状すべてに構造的な対策があり、費用もほぼゼロ | 独自デザイン重視ならB、Claudeに全部作らせるならC（2.5〜3頭身） |
| 頭身・年齢感 | 5.5〜6.5頭身（10〜15歳の見た目）から選ぶ【推論】 | アニメの大人は7〜8頭身、ちびは2〜3頭身 ([Wikipedia](https://en.wikipedia.org/wiki/Chibi_(style)))。身長160cmで約7.5頭身、140cmで約6.5頭身とする比較素材もある ([CLIP STUDIO ASSETS](https://assets.clip-studio.com/en-us/detail?id=1687537)) | Cを選ぶなら2.5〜3頭身 |
| 納品形式 | VRM 1.0 | VRM 0.xはthree-vrmで180度回転させる必要がある。VRM対応の最適化ツールは1.0専用 ([rotateVRM0](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/src/VRMUtils/rotateVRM0.ts)、[vrm-transform](https://github.com/mrxz/vrm-transform)) | 揺れ物も表情も不要なら素のGLB |
| レンダラ | WebGLRenderer＋MToonMaterial | 互換性が最も広い。three-vrmはどちらのレンダラにも対応している | ゲームがWebGPU前提ならWebGPURenderer＋MToonNodeMaterial（three r174以上。古い資料はr167以上としている【出典矛盾】） |
| MCP | 最初は使わず、ヘッドレス実行だけにする | 再現性・差分・git管理を優先する | 観察用に公式のBlender Lab MCP。ルートBならMCP for Blender（generate_3d） |
| ポリゴン予算 | 目標15k三角形以下、上限20k【推論】 | VRChatのモバイル評価の区切りが7.5k／10k／15k／20k ([VRChat wiki](https://wiki.vrchat.com/wiki/Avatar_Performance_Ranking)) | PC専用でアップが多いなら〜30k |

## Windows環境は「ヘッドレスBlenderが本線、MCPは覗き窓」で組む

### VRAMを確かめ、ローカルAI生成の可否だけを分岐させる

VRAMは、Windows標準の一般的な手順で次のように確認できる。

- タスクマネージャー（Ctrl+Shift+Esc）→「パフォーマンス」→「GPU」で、「専用GPUメモリ」の値を見る。
- NVIDIA製のGPUなら、PowerShellで `nvidia-smi` を実行すると総メモリが表示される。
- `dxdiag` の「ディスプレイ」タブにある「ディスプレイメモリ（VRAM）」でも確認できる。

主ルートAと、ホスト型APIを使うルートBは、ローカルでAI生成を行わないので、VRAMで成否が分かれることはない。VRAMが効くのは、ローカルで画像→3Dを試す場合だけである。ただし、VRoid StudioとBlenderの必要スペックは今回確認していない。両方が快適に動くかどうかは、実機で起動して判断してほしい。

| VRAM | ルートA／ホスト型のB | ローカルでの画像→3D（任意・無料） |
|---|---|---|
| 不明・内蔵GPU・8GB未満 | 実施できる。レビュー用の描画はWorkbenchが無難【推論】 | 勧めない。ホスト型APIを使う |
| 8GB | 実施できる | Hunyuan3D 2mini／2GPの形状生成のみ。2GPは`--profile 4`なら6GB以上で動く ([Hunyuan3D-2GP](https://github.com/deepbeepmeep/Hunyuan3D-2GP)) |
| 12GB | 実施できる | Hunyuan3D 2.0の形状＋テクスチャ。ComfyUI公式は12GBとするが、ほかのガイドは約16GBとする【出典矛盾】 ([ComfyUI docs](https://docs.comfy.org/tutorials/3d/hunyuan3D-2)、[vi3w.in](https://vi3w.in/guides/meshy-alternative-local)) |
| 16GB | 実施できる | TRELLIS.2を低解像度（512³）で動かせる可能性がある（出典の信頼性は低い） |
| 24GB以上 | 実施できる | TRELLIS.2の既定設定（公式はLinux前提で、Windowsでの動作は未検証）。Hunyuan3D 2.1は段階ごとに実行する（同時に動かすと29GB必要） ([sonusahani](https://sonusahani.com/blogs/trellis-2)、[triposr.org](https://triposr.org/blog/hunyuan3d-vs-trellis)) |

主人公1体だけなら、Tripo APIの1体あたり約0.3〜0.7ドルのほうが、ローカル環境を整える手間より安くつく【推論】 ([Tripo API pricing](https://developers.tripo3d.ai/en/pricing))。

### インストールと確認のチェックリスト

| # | 項目 | 推奨（2026-12-02時点） | 合格条件 |
|---|---|---|---|
| 1 | Git for Windows | 最新版 | `git --version` が通る。Claude CodeのBashツールはGit Bashを使う。見つからない場合はsettings.jsonに `CLAUDE_CODE_GIT_BASH_PATH` を設定する ([setup](https://code.claude.com/docs/en/setup)) |
| 2 | Claude Code | PowerShellで `irm https://claude.ai/install.ps1 \| iex`。WinGet版は自動更新されない | `claude --version` が通る。Windows 10 1809以降で動き、管理者権限は不要 ([setup](https://code.claude.com/docs/en/setup)) |
| 3 | uv | `winget install --id=astral-sh.uv -e`（`pip install uv` は使わない） | 新しいターミナルで `uv --version` が通る ([MCP for Blender README](https://github.com/ahujasid/blender-mcp)) |
| 4 | Blender | 5.3（2026-11-10リリース）。保守的に行くなら4.5 LTSか5.2系 | `blender -b --factory-startup --python-exit-code 1 -P smoke.py` がPNGを書き出し、終了コード0で終わる ([Phoronix](https://phoronix.com/news/Blender-5.3-Released)、[Blender manual](https://docs.blender.org/manual/en/4.5/advanced/command_line/arguments.html)) |
| 5 | VRM Add-on for Blender | 4.10.5（Blender 2.93〜5.3に対応） | サンプルVRMのimport→exportがヘッドレスで`{'FINISHED'}`を返す。拡張機能として入れた場合に`addon_enable`へ渡すモジュール名（`io_scene_vrm`か`bl_ext.…`か）は未検証 ([README](https://github.com/saturday06/VRM-Addon-for-Blender)) |
| 6 | VRoid Studio | v2.14.0（2026-06-29）【要約のみ】 | VRM 1.0で書き出せる ([MoguraVR](https://www.moguravr.com/?p=378634)) |
| 7 | Node.js（LTS）とWebツール一式 | three@0.186.x（three-vrm 3.6.1の検証対象。0.187.0も可）、@pixiv/three-vrm@3.6.1、@gltf-transform/cli@4.5.1、gltf-validator@2.0.0-dev.3.10、@playwright/test@1.65.2 | Viteのテストページでサンプルが表示される ([three npm](https://registry.npmjs.org/three)、[three-vrm npm](https://registry.npmjs.org/@pixiv/three-vrm)、[Playwright npm](https://registry.npmjs.org/@playwright/test)) |
| 8 | 任意：Python 3.13＋`bpy==5.3.0`＋`bpy-vrm-format` | Blender本体なしで自動化するための構成。Pythonは3.13ちょうどが必要 | `uv venv --python 3.13` の中でimportできる ([PyPI bpy](https://pypi.org/project/bpy/)) |
| 9 | 任意：MCP | 次の節を参照 | `claude mcp list` でConnectedと表示され、`/mcp` でも確認できる ([MCP docs](https://code.claude.com/docs/en/mcp)) |
| 10 | 任意：Git LFS | .vroid／.vrm／.blendの管理用 | 大きなバイナリをLFSで追跡できる |

Blenderの実行ファイルのパス（例：`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`）は環境変数 `BLENDER_EXE` に入れておき、スクリプトからはこの変数で呼ぶ。もう1つ実務上の落とし穴がある。`--factory-startup` を付けるとユーザー設定が無視されるので、**インストール済みのVRMアドオンも読み込まれない可能性が高い**。build.pyの冒頭で `bpy.ops.preferences.addon_enable(...)` を呼ぶこと。これはVRMアドオンの公式サンプルと同じ書き方である ([MartinRapcan](https://github.com/MartinRapcan/blender-claude-skill)、[PyPI bpy-vrm-format](https://pypi.org/pypi/bpy-vrm-format/json))【推論】。

### MCPは「覗き窓」、正本はスクリプト

本線は、Claude Codeのシェルから `"%BLENDER_EXE%" -b --factory-startup --python-exit-code 1 -P pipeline/build.py -- 引数` を実行する方式である。MartinRapcan/blender-claude-skill はこの形を前提に作られたスキルだ。4方向のコンタクトシートを作る `render_views()` と、真っ黒・白飛び・空・見切れの画像を自動で弾く `verify_render()` を持つ ([MartinRapcan](https://github.com/MartinRapcan/blender-claude-skill))。この方式には次の利点がある。

- 実行のたびに「スクリプト＋パラメータ→成果物」が決まる純粋関数になる。
- ソケットを開かない。
- Claudeが自分のファイル編集ツールで.py／.yamlを書き換えるので、チェックポイントとgitの差分にすべて残る。

欠点は、毎回Blenderの起動を待つことと、スカルプトブラシが使えないことである ([scenario-labs](https://github.com/scenario-labs/skills/blob/main/skills/dcc/blender/README.md))。

MCPは、ライブ画面を観察したいときに足す。選択肢は2つある。

**公式 Blender Lab MCP**
- Blender 5.1以降が必要。Anthropicが2026年4月28日に出したBlenderコネクタの裏側で動いている ([9to5Mac](https://9to5mac.com/2026/04/28/anthropic-releases-9-new-claude-connectors-for-creative-tools-including-blender-and-adobe/))。
- Pythonの実行、ヘッドレスPythonの実行、エリア単位またはウィンドウ全体のスクリーンショット、**同梱のPython APIリファレンスとマニュアルの全文検索**を持つ。全文検索はBlender 5.x系でのAPIの思い違いを減らせる ([StraySpark](https://www.strayspark.studio/blog/official-blender-mcp-server-comparison-2026))【要約のみ】。
- 実験扱いで、モデルが書いたコードはガードなしで実行される。
- 既定ポートは資料によって9876と9886に分かれる【出典矛盾】。必要なBlenderも「4.2以降」「5.1以降」と割れる【出典矛盾】が、5.3を入れればどちらも満たす。
- Claude Codeでは `.mcp.json` を手で書く必要があったという報告がある ([Classmethod](https://dev.classmethod.jp/articles/claude-blender-connector-desktop-and-code/))【要約のみ】。

**コミュニティ版 MCP for Blender（旧 ahujasid/blender-mcp）**
- パッケージは`mcp-for-blender` 2.4.1（2026-12-01）。2.4.0以降はGPL-3.0になった。
- ツールは12個。コード実行、多角度の `look`、Tripo・Hunyuan3D・Rodin・Meshyを呼ぶ `generate_3d` などを含む。
- 登録は `claude mcp add blender uvx mcp-for-blender`。
- Windows特有の障害と対処：
  - `spawn uvx ENOENT` → uvxをフルパスで書くか、`cmd /c` で包む。
  - Smart App Controlによる起動ブロック（OSエラー4551）→ `py -m pip install mcp-for-blender` で入れる。
  - テレメトリを止めたいとき → `DISABLE_TELEMETRY=true` を設定する。
- 出典：([MCP for Blender README](https://github.com/ahujasid/blender-mcp)、[PyPI](https://pypi.org/project/mcp-for-blender/))

どちらも**認証なしのlocalhostソケット**で任意のPythonを実行するので、外部に公開せず、実行前に作業を保存しておく。両方のアドオンを同じポートで同時に有効にしないこと。起動のたびにmainブランチから自動上書きされ、それを止められない6xvl版は、サプライチェーン上の危険があるので避ける ([6xvl](https://github.com/6xvl/blender-mcp))。WSLは勧めない。BlenderのGUIとソケットはWindows側にあり、境界をまたぐ手間が増えるだけだからだ【推論】。

### プロジェクトフォルダ構成

```
hero-character/
├─ CLAUDE.md                  … 200行未満。手順と禁止事項
├─ .mcp.json                  … MCPを使う場合のみ
├─ .claude/
│  ├─ settings.json           … フックと権限
│  ├─ rules/export.md         … paths: で書き出し系ファイルを触る時だけ読む規則
│  ├─ skills/
│  │  ├─ spec-interview/SKILL.md
│  │  ├─ build-review/SKILL.md
│  │  ├─ revise/SKILL.md
│  │  ├─ export-web/SKILL.md
│  │  └─ approve/SKILL.md     … disable-model-invocation: true（人だけが起動）
│  └─ agents/art-reviewer.md  … tools: Read, Grep, Glob（編集不可の審査役）
├─ spec/
│  ├─ character.yaml          … 唯一の正（頭身・ランドマーク・配色・予算・許容誤差）
│  └─ locked.yaml             … 承認済みの部位と承認版
├─ reference/                 … 三面図（正面・側面・背面を別PNG、同サイズ・同縮尺）
├─ source/vroid/              … .vroid と書き出した .vrm（読み取り専用）
├─ pipeline/
│  ├─ build.py                … VRM読込→調整→軽量化→書き出し（毎回ゼロから）
│  ├─ measure.py              … ランドマーク・三角形数・ボーン・材質の計測
│  ├─ review_sheet.py         … 固定カメラ→1枚のPNG＋metrics.json
│  ├─ check.py                … 仕様・予算・golden差分の合否判定（不合格は終了コード1）
│  └─ params/adjust_v###.json … 凍結した調整値
├─ parts/                     … ルートCや小物用の部品スクリプト（parts/locked/ は編集禁止）
├─ renders/v###/              … review.png, diff.png, metrics.json
├─ golden/                    … 承認済みレンダー（比較の基準）
├─ export/                    … hero_v###.vrm
└─ web/                       … Vite＋three＋three-vrmのビューアとPlaywrightテスト
```

今のクラウドセッションでも、この雛形（CLAUDE.md、スキル、フック、パイプラインのスクリプト、仕様書の書式）を作ってgitにpushしておける。Windows側ではそれをcloneして本番作業を始めればよい。

### CLAUDE.md・スキル・フック・サブエージェントの設計

Claude Codeの公式文書は、指示を2種類に分けている。CLAUDE.mdやスキルは「従う保証のない」指示で、フックやdenyルールは「毎回必ず適用される」指示だ。そのうえで、**CLAUDE.mdで何度強調しても守られない行はフックにすべき**だと述べている ([Claude Code best practices](https://code.claude.com/docs/en/best-practices))。CLAUDE.mdは200行未満に保つ。長いほど遵守率が下がる ([memory docs](https://code.claude.com/docs/en/memory))。「顔に触らない」「承認版を壊さない」はフックで強制し、手順はスキルに、判断の基準は仕様書に置く。この役割分担が肝心である。

```markdown
# 主人公キャラ制作（ルートA：VRoid土台）

## 唯一の正
- 形・比率・色・予算は spec/character.yaml だけが正。値を変えるときは必ず spec を先に編集する
- source/vroid/ と golden/ は読み取り専用（フックで保護）。顔・髪の変更は人がVRoidで行う

## コマンド
- ビルド: "%BLENDER_EXE%" -b --factory-startup --python-exit-code 1 -P pipeline/build.py -- --version vNNN
- 検査:   uv run python pipeline/check.py vNNN   （計測・予算・golden差分。不合格なら終了コード1）
- Web:    cd web && npx playwright test
- build.py 冒頭で VRM アドオンを有効化する（--factory-startup ではユーザー設定が読まれない）

## 作業ルール
- 1回の修正は指示された部位だけ。着手前に「spec差分」と「変えないもの」を書き、承認を待つ
- 変更後は必ずゼロから再ビルド→検査→レビューシート作成→Readで確認してから報告する
- 「一致した」と言うときは、計測値とレビューシートのパスを必ず添える
- 同じ修正が2回失敗したら止まって報告し、新しいセッションでのやり直しを提案する
- 書き出し前: 変形を適用 / 1単位=1m / 足裏 y=0 / 表情を持つメッシュは間引かない / VRMにgltfpackを使わない

## 2回以上直されたこと（随時追記）
-
```

| 種類 | 名前 | 中身 | 根拠 |
|---|---|---|---|
| スキル | `/spec-interview` | 仕様が書けるまであなたに質問し、spec/character.yamlに書き出す。作るのは新しいセッションで行う | 「仕様が書けるまでインタビューして、と頼む」手法 ([best practices](https://code.claude.com/docs/en/best-practices)) |
| スキル | `/build-review` | ヘッドレスでビルド→計測→レビューシート作成→Readで確認 | 4方向シートと自動の描画検査 ([MartinRapcan](https://github.com/MartinRapcan/blender-claude-skill)) |
| スキル | `/revise` | 指示をspecの差分に言い換える→承認を待つ→ビルド→検査→前後比較→証拠（実行したコマンド・出力・画像）を示す。2回失敗したら止まる | 「症状と、直った状態を先に言う」「証拠を求める」 ([best practices](https://code.claude.com/docs/en/best-practices)) |
| スキル | `/export-web` | VRM書き出し→gltf-validator→Playwright | 第4章のWeb検証 |
| スキル | `/approve` | `disable-model-invocation: true` にして、あなたが打ったときだけ動く。gitタグ、golden更新、locked.yaml更新 | ([skills docs](https://code.claude.com/docs/en/skills)) |
| フック | PreToolUse（Edit・Write） | 対象パスが`source/vroid/`、`golden/`、`parts/locked/`、またはlocked.yamlに載った部位ならexit 2で拒否する | 保護パスへの編集をexit 2で止める例 ([best practices](https://code.claude.com/docs/en/best-practices)) |
| フック | PostToolUse（Bashのビルドコマンド） | 最新のレビューシートのパスと計測サマリを`additionalContext`で注入する（1万字まで。画像そのものは注入できない） | ([hooks docs](https://code.claude.com/docs/en/hooks)) |
| フック | Stop | `check.py`が不合格、または計測が仕様より古ければ、exit 2で作業に戻す（8回連続で戻すと解除される） | ([best practices](https://code.claude.com/docs/en/best-practices)) |
| サブエージェント | `art-reviewer` | 編集履歴を見せず、レビューシート・参照画像・仕様・計測値だけで、MUST／SHOULDの指摘を数値付きで返させる。仕様にない指摘はさせない | 読み取り専用ツールの審査役 ([best practices](https://code.claude.com/docs/en/best-practices))、作成役と審査役の分離 ([claude-3d-character-skill](https://github.com/droppedoutofcontext/claude-3d-character-skill)) |

フックは「migrationsフォルダへの編集を止めるフックを書いて」と頼めば作れる、と公式文書に書かれている ([best practices](https://code.claude.com/docs/en/best-practices))。Windowsでは注意が要る。Git Bashがないとシェル形式のフックはPowerShellで動き、Bash向けに書いたフックは失敗しうる。`"shell": "powershell"`も指定できる。exec形式は`.cmd`／`.bat`のシムを起動できない ([hooks docs](https://code.claude.com/docs/en/hooks))。そこで、フックの中身はPythonで書いて`uv run python`で呼ぶのが安全だろう。ただし、Windowsでの動作は今回検証していない【推論】。既存のBlender用スキル（MartinRapcan、EL4CTEOなど）は参考になるが、アニメキャラ専用のものはない。MartinRapcan版はUnixコマンド前提で、Windows向けの注記もない ([MartinRapcan](https://github.com/MartinRapcan/blender-claude-skill))。

## 仕様書からWeb用VRMまで10段階、各段に合格ゲートを置く

### 手順と完了の定義

| 段階 | 担当 | 主な作業 | 合格ゲート（完了の定義） |
|---|---|---|---|
| S0 煙テスト | Claude＋あなた | 前章の導入、立方体を描くsmoke.py、サンプルVRMの読み書き、three-vrmのサンプル表示 | 3つのコマンドがすべて終了コード0で終わる。ClaudeがPNGを読んで内容を説明できる |
| S1 キャラ仕様書 | 質問はClaude、決定はあなた | `/spec-interview`で、年齢感・身長・頭身・目の高さ・配色・衣装・表情リスト・予算・許容誤差を数値にする | spec/character.yamlの全項目に数値と許容誤差がある。あなたが承認し、Claudeがそれを自分の言葉で言い換えられる |
| S2 三面図 | あなた（AI画像も使ってよい） | 素体を先に、衣装は後に描く。正面を親にして側面・背面を派生させる。Aポーズ・無地の背景・フラットな照明で、頭身グリッドを入れる | 3枚が同じサイズ・同じ縮尺で、頭頂・顎・股・膝・足裏の線が全ビューでそろう |
| S3 VRoidで土台を作る | あなた | 体型スライダーを三面図に合わせる。顔・目・眉・口・髪・夏服を作り、髪と衣装の滑らかさを下げてからVRM 1.0で書き出す | `source/vroid/hero_v001.vrm`がある。VRoid上の正面と3/4で顔を承認したら、顔はここで凍結する |
| S4 取り込みと初回計測 | Claude | build.pyでVRMを読み込む。measure.pyで身長・頭身・目の高さ・三角形数・材質数・ボーン数を測る。レビューシートv001を作る | 1つのコマンドでreview_v001.pngとmetrics.jsonが出る。仕様との差が表で示される |
| S5 体型の数値調整 | Claude | ボーンスケールなどで頭身・脚の長さ・肩幅を詰める。値はparams/adjust_v###.jsonに凍結する | 全ランドマークが許容誤差に収まる。同じparamsで再実行すると差分ゼロ。表情プレビュー（まばたき・あいうえお）が壊れていない |
| S6 軽量化 | Claude（髪と衣装の削減はあなたがVRoid側で） | 服の下に隠れた体の面を消し、マテリアルを統合し、変形を適用し、1単位＝1mにそろえる | 三角形数が予算内、マテリアル2〜4個、テクスチャは2048px以下の2のべき乗。表情を持つメッシュは間引いていない |
| S7 見た目・揺れ物・表情 | Claude、判定はあなた | MToonの影色・toony・アウトライン幅を設定する。Tポーズと試験ポーズ3種で、揺れ物の挙動を確かめる | ゲームでの距離から見たThree.js画面で、影とアウトラインが正しい。ポーズで髪や腕が破綻しない（ツインテールのウェイトで腕が伸びた例がある） ([saka2jp](https://saka2jp.vercel.app/tech-blog/claude-builds-anime-3d-character/))【要約のみ】 |
| S8 書き出しとWeb検証 | Claude | VRM 1.0で書き出す→gltf-validator→Playwrightのテスト→待機・歩行クリップの再生 | 下の「Web用完成の定義」をすべて満たす |
| S9 承認と固定 | あなた、続いてClaude | `/approve`でgitタグを付け、goldenとlocked.yamlを更新する | タグから同じVRMを再生成できる |

仕様書は、たとえば次のような形にする。顔の比率は頭部を基準にした相対値で書いておくと、胴を直しても目が動かない【推論】。初期値の目安は描画の定石から取る。アニメの目は頭の中心線上かやや下に置き、鼻は目と顎のほぼ中間に置く ([Tuts+](https://design.tutsplus.com/tutorials/how-to-draw-anime-heads-and-faces--cms-31884))。

```yaml
# spec/character.yaml（例。数値はS1で決める）
id: hero
look_age: 12
height_m: 1.45            # 例
head_count: 5.5           # 頭身（決定事項）
landmarks:                # 顔は「顎=0, 頭頂=1」の頭部基準
  eye_center_y: 0.47      # アニメの目は頭の中心線上か、やや下
  nose_y: mid(eye, chin)  # 目と顎の中間
  crotch_ratio: 0.48      # 全身=1 としたときの足裏からの高さ【推論】
palette: {hair: "#3a2a1e", skin: "#f6d7c3", shirt: "#ffffff", shorts: "#2f5d8a"}
budget: {tris_max: 15000, materials_max: 4, texture_max_px: 2048, file_mb_max: 5}
expressions: [neutral, happy, angry, sad, surprised, blink, aa, ih, ou, ee, oh]  # VRM 1.0のプリセット名は要確認
tolerance: {head_count: 0.1, eye_center_y: 0.01, crotch_ratio: 0.01}
```

**Web用完成の定義**は8項目からなる。

1. **検証を通る**：VRM 1.0ファイルがgltf-validatorでエラー0件。`UNSUPPORTED_EXTENSION`を無視してよいのは`VRMC_*`拡張だけ ([gltf-validator](https://registry.npmjs.org/gltf-validator))。必須ヒューマノイドボーン15本と表情リストがそろっている ([VRM humanoid spec](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md))。
2. **寸法と向き**：1単位＝1mで、身長が範囲内、足裏がy=0にある。`rotateVRM0`なしで+Zを向く。
3. **予算**：三角形数・マテリアル数・テクスチャが予算内で、ファイルは3〜5MB以下【推論】。
4. **見た目**：MToonの影とアウトラインが、両方のレンダラで、ゲーム時の距離から見て正しい。
5. **揺れ物**：30fpsでも60fpsでも安定する。
6. **アニメーション**：必要なクリップがその場再生で動く。
7. **承認**：ターンテーブルのスクリーンショットをあなたが承認している。
8. **再現性**：元データと書き出しスクリプトがバージョン管理されている。

この流れの中で、**VRMにgltfpackを使うのは厳禁**だ。gltfpackは未知の拡張を捨てるので、MToon・揺れ物・表情の情報が消える ([gltfpack README](https://registry.npmjs.org/gltfpack))。圧縮するなら、VRM 1.0専用のvrm-transformを使う。最適化の後には、`extensionsUsed`に`VRMC_vrm`・`VRMC_springBone`・`VRMC_materials_mtoon`が残っていることを必ず確かめる ([vrm-transform](https://github.com/mrxz/vrm-transform))。

アニメーションはVRMファイルの中に入れない。VRM 1.0はglTFのアニメーションを使わないと定めている ([VRM 1.0 spec](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/README.md))。待機・歩行・走り・ジャンプ・泳ぎ・釣りの投げといったクリップは別に用意する。方法は2つある。1つは.vrmaファイルにして`@pixiv/three-vrm-animation`で読む方法 ([three-vrm-animation example](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm-animation/examples/dnd.html))。もう1つは、MixamoのFBXを公式例の`loadMixamoAnimation`で実行時にリターゲットする方法である ([loadMixamoAnimation.js](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/humanoidAnimation/loadMixamoAnimation.js))。

Blender側で組んだトゥーン用のノード（Shader-to-RGBやSolidifyによるアウトライン）はglTFには出力されない。glTFエクスポーターが書き出すのはPBRとunlitだけだからだ ([glTF-Blender-IO docs](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst))。だから**見た目の最終判定は、必ずThree.js上の画面で行う**。

### レビューシートは1枚・固定カメラ・数値付き

| 区画 | 内容 | 目的 |
|---|---|---|
| 全身4面 | 正射影の正面・側面・背面と、3/4の透視。カメラも距離もピクセルサイズも毎回同じ | 毎回同じ条件で比べる |
| 頭身グリッド | 足裏から頭の高さごとに引いた横線（1〜N）と中心線。三面図を同じ縮尺で半透明に重ねる | 頭身とランドマークを目で照合する |
| 顔のアップ | 正面と3/4。目の高さ・鼻・口のガイド線を入れる | シルエットに出ない顔の差を見る ([Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70)) |
| 番号マーカー | 部位に①〜⑨を打つ | 「③を直して」と指せるようにする。番号付きのマークはモデルの位置特定を助ける ([Set-of-Mark](https://arxiv.org/abs/2310.11441)) |
| 計測値パネル | 実測値・目標値・合否を並べる（頭身、目の高さ、肩幅、脚の比率、左右対称の誤差、三角形数） | 比率をめぐる議論を数値で決着させる |
| 前回比較 | 前回の承認版と今回の版、および差分画像（変わった画素を着色） | 意図しない変化を見つける |

画像サイズは2048×1024〜2560×1280が適切だ。Opus 5.5を含む新しい世代のモデルは、長辺2,576px・4,784視覚トークンまでを縮小せずに受け取れる。この範囲なら約2.7k〜4.2kトークンに収まり、細部が潰れない ([Claude vision docs](https://platform.claude.com/docs/en/build-with-claude/vision))。1回のリクエストで20枚を超える画像を渡すと、1枚あたりの制限が厳しくなる。評価は新しいセッションかサブエージェントに回すとよい。

### 修正指示は「番号・視点・量・変えないもの」で書く

| 伝わらない言い方 | 伝わる言い方 |
|---|---|
| 顔が変 | ②目（正面）：目の中心が頭の高さの46%で、仕様は50%。4ポイント上げる。①輪郭と③口は変えない |
| もっと可愛く | 目の幅を頭の幅の0.20から0.23に広げる。顔はロック済みなので、VRoid側で私が直す |
| 足が短い | 正面・側面：股の高さを全身の0.46から0.50に上げる。上半身の長さは変えない |
| 前の感じに戻して | ⑤後ろ髪だけを承認版v012に戻す。それ以外はv014のまま |

```
【修正依頼 R03】
対象: ③前髪 ／ 視点: 正面・3/4
現状: 前髪の先が眉より下まで垂れ、目にかかる
目標: 先端を眉の上端の高さまで上げる
量:   約0.05頭身（目の縦幅の1/4程度）
変えないもの: ①顔全体 ②目 ⑤後ろ髪（ロック済み）
参考: renders/v012/review_redline.png（赤線で描き込み）
```

Claude側には次の手順を`/revise`スキルで強制する。

1. 指示を「`hair.bangs_tip_y: 0.62 → 0.67`、変えないもの：face, eyes, back_hair」のような**spec差分に言い換えて、承認を待つ**。
2. 承認されたら、spec（またはparams）だけを編集する。
3. ゼロから再ビルドし、`check.py`を通す。
4. 前後比較のシートを作り、使ったコマンド・出力・画像のパスを報告する。

公式文書は、修正にかかる手戻りを減らすコツを「対象を名指しし、症状を述べ、直った状態を先に言う」ことだとしている ([best practices](https://code.claude.com/docs/en/best-practices))。

一方で、「スクショを貼って『見比べて直して』と言うだけで強力だった」という日本語の報告もある ([gigno](https://service.gigno.co.jp/blog/blender-ai-modeling))【要約のみ】。kawauchi_labの失敗例と矛盾するように見えるが、どちらも当てはまると考えてよい。スクショでの比較は、欠けた部品や大きなはみ出しといった粗い差には効く。比率や顔の位置関係には数値が要る【推論】。

1回のラウンドで扱う修正は1〜3件に絞り、残りは次に回す。視覚的な反復は2〜3ラウンドが普通だとされる ([Claude Academy](https://academy.claude.com/courses/ai-native-sdlc-playbook/give-claude-a-feedback-loop))【要約のみ】。形の審査に5ラウンド ([claude-3d-character-skill](https://github.com/droppedoutofcontext/claude-3d-character-skill))、ぬいぐるみに9ラウンド ([AI in Plain English](https://ai.plainenglish.io/i-missed-the-claude-plushie-drop-so-i-told-claude-to-make-itself-8496e9f5f2e5)) かかった例もある。各段階で3〜5ラウンドは見込んでおくべきだ。審査役は「問題を探せ」と言われると必ず何かを見つける。仕様の範囲で審査させること ([best practices](https://code.claude.com/docs/en/best-practices))。

### 承認部位のロックと版管理

ロックは3層で効かせる。

1. **元データの保護**：`source/vroid/`、`golden/`、`parts/locked/`への書き込みを、PreToolUseフックで物理的に拒否する。
2. **値の凍結**：承認した調整値は`params/adjust_v###.json`に凍結する。顔の値は頭部基準の相対値で書く。こうすると、胴の修正が目の位置に波及しない。
3. **回帰検査**：`check.py`で、承認済み部位（特に顔のアップ区画）のレンダーをgoldenと画素比較する。今回の修正対象でない部位が閾値を超えて変わっていたら不合格にする。これは「出力をフィクスチャと突き合わせるスクリプト」をClaudeに渡せ、という公式の勧めを3Dに置き換えたものだ ([best practices](https://code.claude.com/docs/en/best-practices))。

承認の順番は、素体→顔→髪→衣装とする。MUGENUPと同じく、凍結した土台の上に次の層を重ねていく ([CGWORLD](https://cgworld.jp/article/202302-hs-mugenup.html))。

版管理では、承認のたびにspecとpipelineをgitにコミットし、`v012-face-approved`のようなタグを付ける。レビューシートは`renders/v012/`に、.vrmと.vroidはGit LFSか日付付きのフォルダに保存し、.blendはスクリプトから再生成する。チェックポイントはBashで作られたファイルを戻せないので、**本当の巻き戻し手段はgitタグからの再ビルド**である ([checkpointing](https://code.claude.com/docs/en/checkpointing))。

セッションは段階ごと、または修正のまとまりごとに分け、間に`/clear`を挟む。数日にわたる作業は`/rename`と`claude --resume`で再開する。別案を試すときは`/branch`で分岐させる ([checkpointing](https://code.claude.com/docs/en/checkpointing))。重要なゲートでは、作成とは別系統のモデルを審査役に置くことも選択肢になる ([claude-3d-character-skill](https://github.com/droppedoutofcontext/claude-3d-character-skill)、[CADSmith](https://arxiv.org/abs/2603.26512))。

## 今のPCで実現でき、落とし穴は費用より規約にある

### 環境との突き合わせ

| 要件 | あなたの環境 | 判定 | 補足 |
|---|---|---|---|
| Blender＋Claude Codeの実行 | 自分のWindows PC | ○ | Claude CodeはWindows 10 1809以降でネイティブに動く ([setup](https://code.claude.com/docs/en/setup)) |
| VRoid Studio | Windows PC | ○ | VRM 1.0で書き出せる ([VRoid notice v1.20.2](https://vroid.com/en/studio/notice/62qSFvhlfsQMgFY7xzqeIH)) |
| GPU（VRAM不明） | 不明 | 主ルートは○、ローカル生成は△ | 前章の表で分岐する |
| ヘッドレスでの描画 | Windows＋GPU | △ | Blender 5.3はWindowsでVulkanが既定になった ([Phoronix](https://phoronix.com/news/Blender-5.3-Released))。EEVEEをバックグラウンドで描画できるかは未検証なので、Workbenchが無難【推論】 |
| フック | Windows | △ | PowerShellとGit Bashで挙動が違う。Windowsでの動作は未検証 |
| Three.jsへの出口 | Webゲーム | ○ | VRM 1.0＋three-vrm 3.6.1＋three r186／r187 |
| アニメ調の表現 | セル調＋アウトライン | ○ | MToonで実現する。three-vrmはMToonのアウトラインをWebGLでもWebGPUでも生成する ([MToonMaterialLoaderPlugin](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm-materials-mtoon/src/MToonMaterialLoaderPlugin.ts)) |
| 今のクラウドセッション | Linux・GPUなし・Blenderなし・download.blender.org遮断・PyPIは利用可・あなたのPCと未接続 | 本番は×、設計の保管は○ | 雛形をgitに置き、Windowsでcloneする。PyPIにはLinux用の`bpy`ホイールがあるので構文レベルの試験はできる可能性があるが、未検証 ([PyPI bpy](https://pypi.org/project/bpy/)) |

### 費用

主ルートAのソフトウェア費用はほぼゼロである。Blender、VRM Add-on（MIT／GPL-3.0）、three-vrm（MIT）、glTF関連のツール群はオープンソースで、VRoid Studioも無料で入手できる。ただしiPad版には広告と、広告を消すサブスクリプションが加わった ([MoguraVR](https://www.moguravr.com/?p=378634))【要約のみ】。

最大の変動費はClaudeの利用量だ。プランごとの料金は今回調べていない。ただ、MCPでライブシーンと長く往復すると、トークンを大量に消費しうる ([MindStudio](https://www.mindstudio.ai/blog/claude-blender-mcp-60-percent-tokens-donut-test-results))。ヘッドレス実行と`/clear`の運用は、品質だけでなく費用の対策にもなる。

ルートBを使う場合の費用は次のとおり。

- **Tripo API**：画像→3Dが1回0.20〜0.30ドル、リトポが0.40ドル ([Tripo API pricing](https://developers.tripo3d.ai/en/pricing))。
- **Meshy**：無料枠は月100クレジットで、出力はCC BY 4.0。Proは月20ドル ([Meshy pricing](https://www.meshy.ai/pricing))。
- **Rodin**：月15〜120ドルと、出典ごとに金額が大きく違う【出典矛盾】 ([costbench](https://costbench.com/software/ai-3d-generation/rodin-hyper3d/))。
- **Tripo（MCP経由）**：MCP for Blenderから呼ぶにはPremiumの契約が要る ([MCP for Blender Premium](https://www.mcp-for-blender.com/docs/premium))。

### ライセンスの注意点

| 対象 | 条件 | 対応 |
|---|---|---|
| VRoid Studioのプリセット | 特別な条項がない限り、個人も法人も商用利用・販売ができる【要約のみ】。利用規約の第5条と第11条は未読 | リリース前に規約本文を読む ([VRoid guidelines](https://vroid.com/en/studio/guidelines)) |
| BOOTHのVRoid素材 | 商品ごとに規約が違う。例：商用・改変・ゲームへの組み込みは可だが、再配布は不可 | 購入時の規約を保存しておく ([BOOTH例](https://booth.pm/ja/items/8067126)) |
| VRoid Hubのモデル | モデルごとに利用条件がある | 他人のモデルを土台にしない ([Zenn t_ponta](https://zenn.dev/t_ponta/articles/f131defa22ce1f)) |
| Tripo | 無料枠の出力は公開・非商用で、有料なら商用可。規約ページに別サービス名「Holymolly」の文言が残っている | ゲームに使うなら有料にし、規約は直接読む ([assetforgeindex](https://assetforgeindex.com/guides/tripo-commercial-use)、[Tripo terms](https://www.tripo3d.ai/terms)) |
| Meshy | 無料はCC BY 4.0（クレジット表記で商用可）、有料なら表記不要 | 無料で作ったものはクレジットを入れる ([Meshy pricing](https://www.meshy.ai/pricing)) |
| Rodin | 商用利用できる範囲が出典で食い違う【出典矛盾】 | 有料クレジットで生成したものだけを使う ([note tango_lab](https://note.com/tango_lab/n/n6be27498579e?hl=en)) |
| Hunyuan3D 2.1 | 許諾地域からEU・英国・韓国を除外している。別ライセンスが必要になる月間利用者数の閾値は100万か1億かで食い違う【出典矛盾】 | 海外に配信するなら法務に確認する ([LICENSE](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE)) |
| TRELLIS.2 | 本体はMITだが、依存するnvdiffrastとnvdiffrecには独自のライセンスがある | 依存ライブラリの規約を確認する ([triposr.org](https://triposr.org/blog/trellis-2-vs-trellis)) |
| MB-Lab（CharMorph経由） | AGPLが生成したモデルにまで及ぶ可能性がある | 使わない ([MB-Lab docs](https://mb-lab-docs.readthedocs.io/en/latest/license.html)) |
| Mixamo | 個人・商用・ゲームでロイヤリティフリー。ただしFAQの最終更新は2021年 | 使ってよい ([assetforgeindex Mixamo](https://assetforgeindex.com/tools/mixamo)) |
| MCP for Blender 2.4.0以降 | GPL-3.0（2.3.4まではMIT） | 影響するのはツールの再配布で、生成した資産には及ばない【推論】 ([GitHub](https://github.com/ahujasid/blender-mcp)) |

## 最初の1週間でやること

| 日 | やること | 完了の条件 |
|---|---|---|
| 1日目 | VRAMを確認する。チェックリストの1〜7を導入する。リポジトリを作る（雛形は今のクラウドセッションで作ってpushしておける）。煙テストを行う | S0のゲートを通る |
| 2日目 | Claudeと`/spec-interview`を行い、ルート・頭身・予算・レンダラを決める | specを承認し、「あなたが決めること」の表が埋まる |
| 3日目 | 三面図を描く（素体→夏服の順）。AIで描くなら正面を先に作り、側面と背面を派生させる | S2のゲートを通る |
| 4日目 | VRoidで体型・顔・髪・衣装を作り、VRM 1.0のv001を書き出す | 顔を承認し、凍結する |
| 5日目 | Claudeがbuild・measure・review_sheet・checkと、CLAUDE.md・フック・art-reviewerを作る | 1つのコマンドでレビューシートと計測値が出る。VRoidの書き出しをヘッドレスで編集・再書き出しできることを実証する（ルートAの最大の未検証点） |
| 6日目 | Webビューア、Playwright、gltf-validatorを用意する | S8の自動テストが最後まで走る（合否はまだ問わない） |
| 7日目 | 修正ループを2周回す（1周に1〜3件）。承認してv1タグを付ける。振り返りで「2回直したこと」をCLAUDE.mdに追記する。余裕があれば、Tripoで小物を1点（数十セント）試す | v1のタグから同じVRMを再生成できる |

5日目に、VRMアドオンをヘッドレスで動かせない、あるいは書き出しで表情が壊れて直せない、という結果になったら、その時点でルートBかCへの切り替えを検討する。ハーネス（仕様書、レビューシート、ロック、版管理）は、ルートを変えてもそのまま使える。

## 結論

今回の調査で見えた核心は、問題が「AIに3Dが作れない」ことではなかった、という点だ。本当の問題は「会話の外に正解と記録がない」ことにある。仕様書の数値、自動計測、承認済みのgolden、gitタグという「会話の外の正解」が用意されると、Claude Codeの強みである疲れない再実行・数値の精度・手順の厳守が、ようやく品質に結びつく。その結果、Claudeの役割は造形係から「ビルド技術者兼品質保証係」に変わる。あなたの役割も、言葉で感想を言う批評家から、番号と数値で書かれた差分を承認する決裁者に変わる。この2つの変化がそろって初めて、修正は前の良い部分を壊さずに積み上がっていく。

「今後に活かす」という観点では、極めるべき対象はプロンプトの巧拙ではない。生成手段を差し替えられるハーネスと、そこに蓄積される知見——CLAUDE.mdの「2回直したこと」、凍結されたparams、部品ライブラリ——である。画像→3D生成の顔の品質は、Meshy 7の「形状を参照画像に合わせる」改良のように毎年上がっている ([All3DP](https://all3dp.com/4/meshy-7-wants-to-put-an-end-to-five-legged-unicorns/))。いずれVRoidの段を生成AIに置き換える日が来ても、レビューシート・ロック・Web検証のゲートはそのまま残る。主人公1体を通してこの土台を固めることが、2体目以降を速く、確実にする一番の近道になる。
