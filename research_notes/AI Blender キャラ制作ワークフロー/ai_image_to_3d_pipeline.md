# AI pipeline for anime/toon game characters: concept image → three-view sheet → image-to-3D → cleanup/retopology → auto-rig (as of 2 Dec 2026)

> Method note for the report writer: in this session the page-fetch tool was blocked for every external host (zenn.dev, voyager.so, triposr.org, kenerateai.com, t-arashiyama.com all failed DNS at the session's network allowlist). Every finding below therefore comes from **web-search result summaries**, which quote the pages they cite, not from reading the pages in full. Most sources are vendor blogs, aggregators or review sites. Vendor-primary sources are marked (official). Treat exact prices and dates as "verify on the vendor page before relying on them". Version and date labels are given wherever a source supplied one.

## Q1. 2D concept & turnaround: which image tools make consistent front/side/back anime sheets, and how to keep them consistent?

### Takeaway
Gemini's "Nano Banana" family is the image tool most often recommended for turnaround sheets in 2026 prompt guides. The main consistency rule is to make one front view on a plain background with flat lighting, then derive the other angles from it, keeping the rest of the prompt unchanged. Image-to-3D services now take 2–5 separate view images, which helps the back of the model. In practice, though, Japanese testers report that faces and back hair still drift from the original illustration.

### Cited Findings
- Prompt guides recommend naming each view explicitly ("front view", "side view", "back view") and using the word "turnaround" to get orthographic, industry-standard sheets — [Nano Banana Character Sheet Prompt Library](https://nanobananapro.photo/prompts/character-sheet); [nanobanana.pro](https://nanobanana.pro/character-sheet-prompt)
- Orthographic front/side/back views are "the backbone for modeling and rigging". Suggested prompt wording: "clean line art and proper anatomical proportions. Turnaround suitable for 3D modeling reference" — [nanoprompts.org three-view](https://nanoprompts.org/use-cases/character-creative-transformation/three-view-generation); [designhero.tv](https://blog.designhero.tv/character-sheet/)
- Consistency method: "Make the front view first, on a plain seamless background with flat, boring light. This is the master and every other angle is generated from it." Keep the rest of the prompt identical. "What breaks a turnaround is never the angle; it is the lighting quietly changing underneath it." — [aikizi.com](https://aikizi.com/learn/blog/turnaround-sheet-ai-character)
- A Japanese prompt collection exists for building character sheets from a single image with Nano Banana Pro, aimed at AI manga/video — [note: AIスタジオワンルーム](https://note.com/ai_manga2077/n/n304f6e260f0c?hl=en)
- Model naming is inconsistent across sources. One calls the model "Nano Banana (Gemini 3.1 Flash Image)", while others list "Nano Banana 2" and "Nano Banana Pro" as separate models. Check which model ID the API call actually uses — search summary of [nanobanana.pro](https://nanobanana.pro/character-sheet-prompt), [tharindumanujaya.com](https://tharindumanujaya.com/nano-banana-pro-prompts-for-character-design/)
- Multi-view input to the 3D stage:
  - Meshy's multi-view combines "up to 4 photos". Meshy also has Pose control (A-Pose / T-Pose) — [Meshy image-to-3D (official)](https://www.meshy.ai/features/image-to-3d)
  - Tripo's input count conflicts across sources: "up to 4 fixed angles" on a Tripo page; H3.1 takes "two to four ordered views"; Tripo Studio accepts up to 3 — [Tripo blog (official)](https://www.tripo3d.ai/blog/multi-view-reference-images-3d); [3daistudio](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/what-is-the-best-way-to-use-multiple-images-to-create-3d-model)
  - Rodin takes up to 4 or up to 5 images (sources conflict) — [kenerateai](https://kenerateai.com/blogs/tripo-vs-meshy-vs-rodin); [aiimageto3d](https://aiimageto3d.net/blog/meshy-vs-tripo-vs-rodin-vs-aiimageto3d)
  - Recommended view order also conflicts: front/left/back/right vs front/back/left/right — same sources
- "A single front photo forces any model to invent the back." — [rundiffusion](https://learn.rundiffusion.com/ai-3d-model-generators/)
- Japanese failure reports:
  - Tripo plus Blender from one standing illustration: the result had the character's features but "原画と並べると別の顔に見える" (looks like a different face next to the original); 立ち絵1枚 → 横と後ろは崩れやすい (sides and back break easily). The author recommends that a person check cropped sheet views for arms or hair bleeding in from the neighboring view — [fixit.co.jp](https://fixit.co.jp/insights/ai-character-3d-generation-failure/)
  - ChatGPT-drawn illustration → AI 3D, 4 attempts for US$2.4: front-only input gave white streaks and color blotches in the back hair (「後ろ姿の情報がないので、AIが想像で埋めている」, "with no back view, the AI fills it in by guessing") and unnatural diagonal lines under the eyes — [note: AI副業検証中](https://note.com/ai_fukugyo_tips/n/nfd36d6c993e4)

### Inferences
- For anime characters the turnaround should be: plain white or gray background, flat or even lighting, flat cel colors with no cast shadows, A-pose (Meshy's pose control and the rigging guides favor A/T-pose; see Q5), with each view exported as a **separate cropped image** in the order the target 3D service expects.
- Baked-in shading or rim light in the concept would be read as albedo texture by the 3D generators. Flat colors are also the easiest base for MToon toon shading later (Q4).
- The user's Claude Code can script this stage via the Gemini/OpenAI image APIs, but output consistency still needs human review.

### Gaps
- No 2025–2026 source was found within the call budget that directly compares GPT image models (gpt-image-1 / 1.5), Midjourney (V7), SDXL/Flux + ControlNet/OpenPose, or NovelAI for anime turnaround consistency. Background knowledge, not verified this session: local SDXL/Illustrious/Flux with ControlNet OpenPose plus IP-Adapter/reference is the common local route for anime sheets. NovelAI's terms allow commercial use of its outputs. Confirm both before citing.
- No source tested which sheet style (lineart vs flat-color vs rendered) gives the best image-to-3D results for anime faces.

## Q2. Image-to-3D generators: latest versions, anime quality, topology, texture, rigging, pricing, API, license, Blender integration

### Takeaway
As of December 2026 the hosted leaders are **Tripo** (H3.1 for detail, Smart Mesh P2 for game low-poly, Mar–Sep 2026), **Meshy** (6 / 7 / 7.1, with 7.5 rolling out), and **Hyper3D Rodin** (Gen-2 / Gen-2.5). All have APIs, paid-tier commercial rights, multi-view input and, for Tripo and Meshy, auto-rigging. The open-weight options are **TRELLIS.2** (MIT, Dec 2025) and **Hunyuan3D 2.1** (last open Tencent release; the license excludes the EU, UK and South Korea). Hunyuan3D 2.5, 3.0 and 3.1 are hosted only. No source ran a controlled anime-character benchmark. Japanese hands-on comparisons lean toward Tripo for shape, back and side fidelity plus game-ready low-poly, and Meshy for texture and illustration fidelity.

### Cited Findings

**Tripo (VAST)**
- Version timeline:
  - Tripo 3.0 beta: 20 Aug 2025 ("new geometry and texture engine") — [supavoxel](https://supavoxel.com/models/tripo)
  - March 2026: the lineup split into **H3.1** (high-detail, dense meshes) and **Smart Mesh P1.0** (clean quad topology for games, "engine-ready assets in as little as two seconds") — [3dart.it](https://www.3dart.it/en/tripo-hunyuan3d-tutorial-04-tripo-quad-topology/); [press release 2026-03-30](https://experts-tech.net/press-release/2026-03-30/31145/tripo-ai-introduces-h3-1-advancing-high-fidelity-ai-3d-generation-for-production)
  - A timeline gives the H3.1/P1.0 announcement as 9 Mar 2026 — [cinevva timeline](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026)
  - Smart Mesh **P2.0** launched 21 Sep 2026 per two sources; a Voyager review cites a 1 Aug 2026 snapshot (conflict) — [3daistudio Tripo P2](https://www.3daistudio.com/Models/Tripo-P2); [kenerateai](https://kenerateai.com/model/tripo-ai); [Voyager](https://voyager.so/blog/tripo-ai-review)
  - A new "H" model for 3D printing was shown at Formnext 2026 (no detail) — search summary
- Polycounts:
  - P2 output is "about 5,000 triangles with PBR maps, clean on simple shapes, weak on small parts"
  - In one test, H3.1 files were about 1.41M–1.47M triangles vs P2's about 4,400–5,500
  - "Smart low-poly" is paid-only, on top of the retopology tools
  - Sources: [Voyager](https://voyager.so/blog/tripo-ai-review); [threejsresources Meshy vs Tripo (Nov 2026)](https://threejsresources.com/compare/meshy-vs-tripo)
- API pricing (official dev page, per task):
  - Image-to-3D: $0.20 without texture, $0.30 with standard texture
  - Text-to-3D: $0.10 / $0.20
  - Texture HD: $0.20
  - Retopology (v3.0 Quad): $0.40
  - Third-party note: 1 credit = $0.01
  - Sources: [Tripo API pricing (official)](https://developers.tripo3d.ai/en/pricing); [3daistudio Tripo API doc](https://www.3daistudio.com/Platform/API/Documentation/3d-generation/tripo)
- Strengths: auto-rigging for characters; fast (about 10 s vs Meshy's about 30 s) — [blenderai.org Tripo vs Meshy](https://blenderai.org/compare/tripo-vs-meshy). Automatic part segmentation and automatic retopology make it fastest at "putting it into a pipeline" — search summary of [no-lang.com](https://no-lang.com/learn/ai-3d-model-guide) / [trend-3d.com](https://trend-3d.com/trend/2030/)
- Anime-character quality, Japanese tests:
  - Zenn comparison: "アニメ風の女の子は、イラストに忠実なのはMeshy、ゲームで使うローポリならTripo AI" (for an anime-style girl, Meshy is more faithful to the illustration; Tripo is better if you want game low-poly) — [Zenn daichi_gamedev](https://zenn.dev/daichi_gamedev/articles/3dai-compare)
  - Another test rated Tripo highest for shape reproduction, natural back and side, and least correction burden, with Meshy stronger on surface texture — [cg-kenkyujo](https://cg-kenkyujo.com/seisei-ai-3dcg/) / [trend-3d.com](https://trend-3d.com/trend/2030/) (search summary; exact attribution between these two pages not verifiable)
- License:
  - Free (Basic) plan models are public and **non-commercial**. Tripo's pricing page labels free use "Non-Commercial Use" and the help page says "Not granted"; paid plans give private models and commercial rights — [note: tango_lab terms comparison of Meshy/Tripo/Rodin](https://note.com/tango_lab/n/n6be27498579e?hl=en); [assetforgeindex Tripo commercial use](https://assetforgeindex.com/guides/tripo-commercial-use)
  - The published Terms page contains text referring to "Holymolly", which suggests stale or copied text, so read it directly — [Tripo terms (official)](https://www.tripo3d.ai/terms)
- Blender: an official add-on, described as MIT-licensed from VAST AI Research. It needs Blender ≥ 4.1 (Windows/Mac), connects to Tripo Studio in Chrome/Edge/Opera, and can run generation inside Blender with an API key — [blenderai.org Tripo plugin](https://blenderai.org/models/tripo)

**Meshy**
- Version timeline:
  - Meshy 6: GA about 18 Jan 2026, after an Oct 2025 preview — [sandbase](https://www.sandbase.ai/model/meshy/meshy-v6); [kenerateai](https://kenerateai.com/model/meshy-ai)
  - Meshy 7: GA 10 Aug 2026 per All3DP (12 Aug per the cinevva timeline). Its main claim is "geometry alignment" to the reference image. Downloads require Pro or higher — [All3DP](https://all3dp.com/4/meshy-7-wants-to-put-an-end-to-five-legged-unicorns/)
  - Meshy 7.1: 18 Sep 2026 — [supavoxel Meshy](https://supavoxel.com/models/meshy)
  - Meshy 7.5: "rolling out", optimized models with "roughly 50 times fewer polygons" (company claim, date unconfirmed) — [renderu](https://renderu.com/en/news/post/28973)
- Topology:
  - Meshy 6 lets you choose quad or triangle output, with a controllable polygon budget — [fal.ai Meshy 6 API](https://fal.ai/models/fal-ai/meshy/v6/image-to-3d/api); [3daistudio Meshy 6](https://www.3daistudio.com/Models/Meshy-6)
  - A default Meshy 7.1 character came out at **892,138 polygons**, too heavy to rig. "Smart Topology" builds a clean triangle mesh at a user-specified count up to **30,000 faces**, and Meshy's tutorial targets **5,000–10,000** for a game character — [Meshy dev blog: Remesh vs Smart Topology (official)](https://www.meshy.ai/developers/blog/remesh-vs-smart-topology-game-character/)
  - Characters "will probably still have to be retopologized by hand" — [renderu](https://renderu.com/en/news/post/28973). Meshy "struggles with animation-ready topology" — [fuser.studio](https://fuser.studio/models/meshy)
- Rigging and animation: an optional humanoid auto-rig, with basic walk/run in the API — [fal.ai](https://fal.ai/models/fal-ai/meshy/v6/image-to-3d/api). Meshy advertises 500+ / 600+ motion presets, which it says work on "stylized" characters — [Meshy animation (official)](https://www.meshy.ai/features/ai-animation-generator); [Meshy auto-rig guide (official)](https://www.meshy.ai/tutorials/character-auto-rigging-workflow)
- Pricing and license:
  - Free: 100 credits/month, up to 10 assets, **CC BY 4.0** (commercial use allowed with attribution). Downloads reportedly limited to untextured Meshy 6 Lite — [Meshy pricing (official)](https://www.meshy.ai/pricing); [Meshy docs pricing (official)](https://docs.meshy.ai/en/webapp/pricing); [3daistudio Is Meshy free](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/is-meshy-ai-free)
  - Paid: Pro $20/mo, Premium $40, Ultra $100, plus Studio/Enterprise. Paid plans give full commercial use, user owns output, no attribution — same sources plus [stacksheriff](https://stacksheriff.com/ai-tools/meshy-ai-pricing/)
  - A Black Friday promotion ran 23 Nov – 2 Dec 2026 — [Meshy pricing](https://www.meshy.ai/pricing)
- Blender: an official plugin, v0.6.0 as of May 2026, supporting Blender 4.2.6 / 5.0.1 / 5.1.0. Possibly Pro-only (sources conflict) — [geturna](https://geturna.com/en/guides/meshy-ai-blender); [stacksheriff](https://stacksheriff.com/ai-tools/meshy-ai-blender-workflow/)
- Meshy does **not** export VRM. Blendshapes, bone mapping and MToon must be set up in Blender or Unity — [Meshy VTuber tutorial (official)](https://www.meshy.ai/tutorials/how-to-make-a-vtuber-3d-model)

**Hyper3D Rodin (Deemos)**
- Gen-2 outputs native quad meshes at 18K or 50K face density — [makerstack](https://makerstack.co/reviews/hyper3d-rodin-review/); [progressiverobot, 28 Oct 2026](https://www.progressiverobot.com/2026/10/28/hyper3d-ai-rodin-3d-model-generator/) ("one image in, a quad-mesh 3D model out, in about four seconds")
- **Gen-2.5**: 26 May 2026, hosted/closed, raw output above 10M polygons — [cinevva timeline](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026). Listed at 20–35 credits — [3daistudio State of AI 3D 2026](https://www.3daistudio.com/state-of-ai-3d-generation-2026)
- Pricing conflicts across aggregators:
  - Business: $120/mo ($96 annual, about 416 models); costbench says $60
  - Creator: $15–$30/mo
  - Pay-per-download credits: about $1.50 each
  - Sources: [costbench](https://costbench.com/software/ai-3d-generation/rodin-hyper3d/); [dupple](https://dupple.com/reviews/rodin-ai); [3dtoolwiki](https://3dtoolwiki.com/tools/rodin)
- Commercial rights conflict too: "every tier" vs "Pro and Business" vs "free-trial or promotional outputs may be restricted". Safest reading: use paid credits — same sources plus [note: tango_lab](https://note.com/tango_lab/n/n6be27498579e?hl=en)
- A rigging-support variant (Rodin v2 with rigging) is listed on a third-party portal — [jaiportal](https://www.jaiportal.com/model/hyper3d-rodin-v2)

**Tencent Hunyuan3D**
- Open vs hosted:
  - **2.1 (13 Jun 2025) is the last open-weights release.** 2.5, PolyGen, 3.0 (16 Sep 2025) and 3.1 are hosted only — search summary of [triposr.org versions](https://triposr.org/blog/hunyuan3d-versions); [cinevva](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026)
  - 3.1 is noted for "watertight technical meshes" — [3daistudio State of AI 3D](https://www.3daistudio.com/state-of-ai-3d-generation-2026); [supavoxel Hunyuan3D 3.1](https://supavoxel.com/models/hunyuan3d)
- 2.1 VRAM (official README): "10 GB VRAM for shape generation, 21GB for texture generation and 29GB for shape and texture generation in total" — [bestfreewebresources](https://www.bestfreewebresources.com/hunyuan3d-2-1-comfyui-guide); [triposr.org](https://triposr.org/blog/hunyuan3d-vs-trellis)
- License (Tencent Hunyuan Community License):
  - "Territory" is worldwide *excluding the European Union, the United Kingdom and South Korea*, and use outside it is unlicensed — [LICENSE on GitHub (official)](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE); [HF LICENSE (official)](https://huggingface.co/tencent/Hunyuan3D-2.1/blob/main/LICENSE)
  - MAU threshold for a separate license: most sources say >1M monthly active users; one fork says >100M (conflict, check the LICENSE) — [respawnstack](https://respawnstack.com/tools/hunyuan3d); [mac-rocm fork](https://github.com/VladimirTalyzin/hunyuan3d-2.1-mac-rocm)
- Official ComfyUI support covers Hunyuan3D 2.0/2.1 workflows — [ComfyUI docs (official)](https://docs.comfy.org/tutorials/3d/hunyuan3D-2)

**Microsoft TRELLIS.2**
- Released 16 Dec 2025; code and the TRELLIS.2-4B checkpoint are **MIT**. Two NVIDIA rendering dependencies, nvdiffrast and nvdiffrec, have "their own license terms" — [triposr.org TRELLIS.2 vs TRELLIS](https://triposr.org/blog/trellis-2-vs-trellis); [image3d.io](https://image3d.io/compare/hunyuan3d-2-1-vs-trellis-2-2026/); [freeapihub](https://freeapihub.com/ai-models/trellis-2)
- Outputs full PBR materials importable to Blender/Unity — [kocpc](https://en.kocpc.com.tw/archives/16053)
- Described as "the best open model you can download and run" — [cinevva](https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026)
- Said to be better for thin or open structures. Hunyuan3D is said to give "faithful detail, figurines" (marketing-level, unverified) — [supavoxel compare](https://supavoxel.com/compare/hunyuan3d-vs-trellis-2); [trellis2.app](https://trellis2.app/blog/trellis-2-vs-hunyuan-3d)

**Others**
- ByteDance **Seed3D 2.0**: April 2026 (arXiv 22 Apr, live on Volcano Engine the next day; one page says 1 Apr) — [aiwiki](https://aiwiki.ai/wiki/seed3d_2); [seed3dai](https://www.seed3dai.com/seed3d-2)
- **Hitem3D** now appears as "Hi3D v3.0"; a tool page lists Hitem3D 2.1. Dates unconfirmed — search summary of [3daistudio](https://www.3daistudio.com/blog/hitem3d-vs-meshy-vs-tripo-comparison)
- No source specifically tested anime or cel-shaded characters across these tools in a controlled way — search summaries (Meshy, TRELLIS/Hunyuan searches)

### Inferences
- For a Three.js protagonist, **Tripo Smart Mesh P2** (about 5k tris, PBR) and **Meshy Smart Topology** (5–30k faces) are the closest to "web-ready out of the box". H3.1, Meshy 7/7.1 defaults, Rodin Gen-2.5 and TRELLIS.2 give high-poly sculpt-like outputs that need retopology or baking.
- For a Japanese indie studio, **Hunyuan3D 2.1's territory clause** probably allows use in Japan. But if the game ships to EU or UK players, it is unclear whether using outputs "outside the Territory" covers distribution there. Flag this for legal review. TRELLIS.2 (MIT) is the cleaner open option, apart from checking the nvdiffrast/nvdiffrec licenses.
- Background knowledge, not verified this session: the nvdiffrast license has historically been NVIDIA's non-commercial source-code license. This would affect running the software commercially rather than ownership of outputs. Verify it.
- Commercial safety ranking for an indie game: paid Meshy (owned, no attribution) ≈ paid Tripo (private, commercial) ≈ paid Rodin > Meshy free (CC BY, commercial with credit) > TRELLIS.2 local (MIT) > Hunyuan 2.1 local (territory and MAU caveats) > Tripo free (non-commercial, do not use).

### Gaps
- Stability **SPAR3D** / Stable Fast 3D: not researched within the call budget; no 2026 status found.
- Official Rodin pricing page and terms could not be opened. Aggregators conflict on both price and commercial rights.
- Hunyuan3D 3.x hosted API pricing on Tencent Cloud international, and Hunyuan3D Studio features (auto-rig, part split), not found.
- No independent side-by-side test of anime faces, hair cards or strands, or skirts across Tripo H3.1/P2, Meshy 7.x, Rodin Gen-2.5, TRELLIS.2 or Hunyuan 2.1. The Zenn and cg-kenkyujo comparisons may predate the 2026 versions; their exact dates were not visible.

## Q3. Integration with Blender / Claude Code (APIs, MCP, add-ons)

### Takeaway
The main path is **blender-mcp by ahujasid**, now repackaged as "MCP for Blender" (`mcp-for-blender`). Its `generate_3d` tool calls Tripo, Meshy, Hunyuan3D or Hyper3D Rodin and imports the result in one call, either with your own API keys (Rodin, Hunyuan3D, Meshy) or through a paid Premium tier. Tripo is available only through Premium. Tripo and Meshy also have official Blender add-ons, and all hosted tools have REST APIs that Claude Code can call directly from scripts.

### Cited Findings
- MCP for Blender's `generate_3d` creates a textured model from a text prompt or image and imports it into Blender in one call. It supports Tripo, Hunyuan3D, Hyper3D Rodin and (per PyPI) Meshy — [mcp-for-blender docs: generate_3d](https://www.mcp-for-blender.com/docs/tools/generate-3d); [PyPI mcp-for-blender](https://pypi.org/project/mcp-for-blender/); [integrations overview](https://www.mcp-for-blender.com/docs/concepts/integrations-overview)
- Provider order:
  - Premium generators are tried first: Meshy → Tripo → Hunyuan3D → Rodin
  - Bring-your-own-key generators next: Hunyuan3D → Rodin → Meshy
  - Rodin and Hunyuan3D need your own keys (Hunyuan3D needs a Tencent account SecretId/SecretKey). Tripo needs a Premium license key. Tripo, Rodin and high-quality generation need the Pro/Studio/Max tier
  - With Rodin, only the first image is used
  - Sources: [mcp-for-blender Premium](https://www.mcp-for-blender.com/docs/premium); [premium page](https://www.mcp-for-blender.com/premium); [GitHub README](https://github.com/ahujasid/mcp-for-blender/blob/main/README.md)
- Older blender-mcp forks list only Hyper3D Rodin, plus Poly Haven and Sketchfab asset search — [standardgalactic fork](https://github.com/standardgalactic/blender-mcp); [glama](https://glama.ai/mcp/servers/ahujasid/blender-mcp)
- The README warns that assets download on Blender's main thread, so the UI freezes until done — search summary of [README](https://github.com/ahujasid/mcp-for-blender/blob/main/README.md)
- Official add-ons:
  - Tripo: MIT, Blender ≥ 4.1 — [blenderai.org](https://blenderai.org/models/tripo)
  - Meshy: v0.6.0, Blender 4.2.6 / 5.0.1 / 5.1.0 — [geturna](https://geturna.com/en/guides/meshy-ai-blender)
  - A 2026 list of "Blender AI add-ons that work in Blender 5.3" exists — [dev.to](https://dev.to/indiebots/blender-ai-add-ons-that-work-in-blender-53-2026-279h)
- APIs: Tripo — [developers.tripo3d.ai (official)](https://developers.tripo3d.ai/en); Meshy 6 via fal.ai — [fal.ai](https://fal.ai/models/fal-ai/meshy/v6/image-to-3d/api)
- A Japanese GitHub project, **lida-retopo-bake-Skills**, targets AI-generated 3D characters. It does non-destructive quad retopology, structures eyes, mouth, hands and joints, makes per-part UVs and batch-bakes in Cycles, ships as a Blender add-on plus CLI, and bundles "Skills" (likely agent skills). Its docs warn it can misdetect bang (前髪) shadows — [GitHub Lida-V/lida-retopo-bake-Skills](https://github.com/Lida-V/lida-retopo-bake-Skills)
- Lead not read: a Japanese blog post titled "Claudeが作った3DキャラをVTuberにする — 作り込み、リップシンク、顔トラッキング、AI生成モデルとの比較" ("Turning a Claude-made 3D character into a VTuber: detailing, lip sync, face tracking, and comparison with AI-generated models") directly compares a Claude-scripted character with AI-generated ones — [saka2jp tech blog](https://saka2jp.vercel.app/tech-blog/claude-vtuber-anime-3d/)

### Inferences
- A repeatable Claude Code flow:
  1. Call the image API to make a turnaround.
  2. Crop the views with Python.
  3. Call the Tripo or Meshy REST API (multi-view, low-poly or smart topology, optional auto-rig).
  4. Download the GLB.
  5. Run Blender headless (`blender -b -P script.py`) for cleanup, decimation, MToon/VRM setup and glTF export.
  - blender-mcp is convenient for interactive sessions, but direct API calls plus headless Blender scripts are easier to version and repeat.

### Gaps
- Official Hunyuan3D, Rodin and TRELLIS Blender add-ons were not confirmed.
- No official Tripo or Meshy MCP servers were confirmed in this session.

## Q4. Running locally on Windows: VRAM for Hunyuan3D / TRELLIS.2, ComfyUI, feasibility on 8/12/16/24 GB

### Takeaway
Local generation is feasible on 8–12 GB only with **Hunyuan3D 2.0 / 2mini (via ComfyUI or the Hunyuan3D-2GP fork)**, and texturing at 12 GB is borderline. **TRELLIS.2** officially wants 24 GB on Linux. **Hunyuan3D 2.1** with texture needs about 29 GB unless the stages run sequentially. For an unknown-GPU Windows PC, hosted APIs are the practical default and local generation is the free or experimental path.

### Cited Findings
- **Hunyuan3D 2.0 / 2mini in ComfyUI (official docs)**: "Hunyuan3D-2mini model requires only 5GB VRAM, the standard version needs 6GB VRAM for shape generation, and the complete process (shape + texture) requires only 12GB VRAM" — [ComfyUI docs (official)](https://docs.comfy.org/tutorials/3d/hunyuan3D-2). Other guides say about 16 GB with texture (conflict) — [vi3w.in](https://vi3w.in/guides/meshy-alternative-local); [trify3d](https://trify3d.com/blog/how-to-use-hunyuan-3d-comfyui)
- **Hunyuan3D-2GP** ("GPU Poor" fork): the default profile assumes 9 GB VRAM; `--profile 4` runs at ≥ 6 GB. It supports 2mv (multi-view) and 2mini. Windows needs Visual Studio 2022+. MMGP offloading allows shape generation on 4–6 GB — [GitHub deepbeepmeep/Hunyuan3D-2GP](https://github.com/deepbeepmeep/Hunyuan3D-2GP); [Tencent issue #12](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/issues/12); [codersera Windows guide](https://codersera.com/blog/set-up-hunyuan3d-2-on-windows-a-step-by-step-guide/)
- ComfyUI texture output usually comes from the Kijai **ComfyUI-Hunyuan3DWrapper** node pack — search summary of [trify3d](https://trify3d.com/blog/how-to-use-hunyuan-3d-comfyui)
- **Hunyuan3D 2.1**: 10 GB shape / 21 GB texture / 29 GB total (README). The CUDA fork notes 24 GB is enough for its "Normal" preset — [bestfreewebresources](https://www.bestfreewebresources.com/hunyuan3d-2-1-comfyui-guide); [mac-rocm fork](https://github.com/VladimirTalyzin/hunyuan3d-2.1-mac-rocm)
- **TRELLIS.2-4B** VRAM figures:
  - Official setup: NVIDIA ≥ 24 GB, Linux, Python 3.10, PyTorch 2.6, CUDA 12.4 — [sonusahani](https://sonusahani.com/blogs/trellis-2)
  - Fine-tuning: 80 GB+; storage about 16 GB — [ai-game.dev](https://ai-game.dev/packages/aigd.model3d-trellis2-4b)
  - By resolution: 512³ at 16 GB, 1024³ at 24 GB, 1536³ at 40 GB+ (less reliable source) — [lovableapp](https://lovableapp.org/blog/2025-trellis-2-4b)
  - Real-world: "just over 16 GB" during generation, "just under 30 GB" during rendering on a 48 GB card — [Medium](https://medium.com/@ammanakhtar8/one-image-in-3d-out-free-open-source-i-ran-trellis-2-3f7f5ed8e96c)
  - trellis.cpp build: 16 GB on NVIDIA/Vulkan; community GGUF builds reportedly run on 8 GB, with quality loss likely — search summary; [trify3d ComfyUI guide](https://trify3d.com/blog/trellis-2-comfyui)

### Inferences
Suggested GPU tiers for the user's (unknown) GPU:

| VRAM | Feasible local options |
|---|---|
| 8 GB | Hunyuan3D 2mini or 2GP shape-only, then texture by projecting the concept in Blender or by a hosted API; TRELLIS.2 only via quantized community builds |
| 12 GB | Hunyuan3D 2.0 shape + texture via ComfyUI (borderline) |
| 16 GB | TRELLIS.2 at reduced settings (512³) may work |
| 24 GB (RTX 3090/4090/5090-class) | TRELLIS.2 default; Hunyuan 2.1 with sequential stages |

- Local output quality for anime faces is not documented to match the hosted 2026 models.
- Cost: about $0.30–0.70 per Tripo API character (generation plus retopology) is cheap next to setup time, which favors hosted tools for a single protagonist.

### Gaps
- No Windows-specific benchmark of TRELLIS.2, including native Windows install success, was found. The official path is Linux, and WSL2 is likely needed (inference).
- No anime-character quality test of the local models was found.

## Q5. Post-processing: retopology, decimation for web, UV/baking, fixing faces, PBR → toon

### Takeaway
Raw AI meshes are triangle soups of hundreds of thousands to millions of polygons. Deforming parts (face, shoulders, hips, skirt) still need quad retopology, which is often largely manual, and static parts can be decimated. Toon conversion is not automated: the reliable route is flat albedo plus **MToon** set up with the VRM Add-on for Blender, exported as VRM and rendered in Three.js with **three-vrm**.

### Cited Findings
- Raw output sizes: about 950k triangles for a shoulder pauldron, and close to 2M for a pendant necklace — [assethub warrior workflow](https://assethub.io/warrior-workflow/blender-retopology-workflow-making-an-ai-mesh-game-ready)
- Production case (game-ready warrior):
  - AI retopology was mostly rejected for deforming parts; the artist **hand-retopologized about 80%** of the body and clothing, using AI retopo only for rigid parts like shoes
  - Tools: PolyPen landmark strips → Contours/Strokes loops → Relax brush → Mirror
  - Source: [assethub](https://assethub.io/warrior-workflow/blender-retopology-workflow-making-an-ai-mesh-game-ready)
- Standard cleanup order: fix scale and orientation, apply transforms → Merge by Distance → recalculate normals → reduce polys → check UVs → export — [vi3w.in cleanup](https://vi3w.in/guides/clean-up-ai-generated-3d-model); [Tripo blog cleanup (vendor)](https://www.tripo3d.ai/blog/how-to-clean-up-ai-generated-3d-models-in-blender)
- Decimate is fine for static props but "leaves messy triangles". Deforming meshes need quad flow via Quad Remesher or manual Shrinkwrap + Snapping retopo — [Tripo retopo guide (vendor)](https://www.tripo3d.ai/media-production/retopologize-ai-3d-model-in-blender); [neural4d](https://blog.neural4d.com/user-guide/blender-retopology-ai-3d-models/)
- Hybrid: a QuadriFlow base, then local edits with the Retopology overlay, keeping manual work to deformation zones — [Tripo blog (vendor)](https://www.tripo3d.ai/blog/blender-retopology-reduction)
- In-tool retopology:
  - Tripo Retopology (v3.0 Quad) costs $0.40 per call — [Tripo API pricing](https://developers.tripo3d.ai/en/pricing)
  - Meshy Smart Topology: up to 30k faces, triangles — [Meshy dev blog](https://www.meshy.ai/developers/blog/remesh-vs-smart-topology-game-character/)
  - Rodin native quads: 18K/50K — [makerstack](https://makerstack.co/reviews/hyper3d-rodin-review/)
  - If a mesh tears at joints, guides advise a quad remesh and then re-rigging — search summary of Meshy rigging guides
- Automated character retopology and baking: lida-retopo-bake (quad retopo, eye/mouth/hand structuring, per-part UV, Cycles bake) — [GitHub](https://github.com/Lida-V/lida-retopo-bake-Skills). Reallusion Headshot 2 can retopologize heads — [Reallusion JP](https://www.reallusion.com/JP/character-creator/headshot/default.html)
- Toon look via VRM:
  - MToon "extends Lambert lighting with shade, shift, and toony" controls and is designed to coexist with PBR scenes — [VRM spec MToon 1.0 (official)](https://github.com/vrm-c/vrm-specification/tree/master/specification/VRMC_materials_mtoon-1.0)
  - In Blender: VRM Add-on → enable MToon per material, lit color = base texture, shade = darker copy, toony 1 / shift 0; outlines need Blender 3.3 or 3.5+ — [VRM Add-on docs (official)](https://vrm-addon-for-blender.info/en-us/material-mtoon/); [code27](https://code27.tech/blogs/news/blender-vrm-beginner-export-guide-bring-your-character-to-life)
  - Three.js: three-vrm implements MToon as a TSL node material, so it supports WebGPU — [DeepWiki pixiv/three-vrm](https://deepwiki.com/pixiv/three-vrm/4-material-system)
  - Three.js GLTFExporter cannot write MMD toon materials (they come out unlit) — [animama issue #925](https://github.com/raymond-van/animama/issues/925)
  - No tool was found that automatically converts PBR textures to a toon look — search summary (PBR→toon query)

### Inferences
- Web budget, inference not sourced: a Three.js protagonist at roughly 10–30k triangles with one or two 1024–2048 px atlases is a reasonable target. Tripo P2 (about 5k) may be too coarse for an anime face, so P2 with manual face cleanup, or Meshy Smart Topology at about 10–20k, could be a sweet spot.
- To get a toon look from AI PBR textures:
  1. Prefer the generator's albedo/base-color map and drop roughness/metal/normal.
  2. Repaint or flatten baked lighting in the face and hair (Blender texture paint or an image editor).
  3. Assign MToon, or a custom Three.js `MeshToonMaterial` with a gradientMap plus an inverted-hull outline.
- Anime faces (eyes, mouth) are usually best handled with flat-texture eyes and separate eye/mouth meshes or blendshapes, which AI generators do not produce. This is a manual step.

### Gaps
- Quad Remesher's 2026 price and version, and Instant Meshes status, were not checked.
- No 2026 benchmark of AI-retopo quality on anime faces was found.

## Q6. Auto-rigging: Mixamo, Tripo/Meshy auto-rig, AccuRIG, Rigify, Auto-Rig Pro, UniRig; anime hair/skirts; VRM bone naming

### Takeaway
Body auto-rigging is solved for humanoids: Mixamo (free, royalty-free commercial), AccuRIG (free, Windows), and Tripo or Meshy built-in rigs all work. Anime-specific secondary motion (hair, skirt, ribbons) is not: it means adding **VRM spring bones** by hand. The VRM Add-on maps a Mixamo-style skeleton almost 1:1 onto VRM humanoid bones. UniRig (research) can predict VRoid-style skeletons and spring-bone parameters, but its own examples needed manual correction.

### Cited Findings
- **Mixamo**:
  - Still free with an Adobe ID in 2026, no Creative Cloud needed (Enterprise/Federated IDs and China accounts excluded). Adobe's FAQ: "use both characters and animations royalty free for personal, commercial, and non-profit projects including … video games". Bipedal humanoids only — [assetforgeindex Mixamo](https://assetforgeindex.com/tools/mixamo); [cinevva Mixamo to Blender 2026](https://app.cinevva.com/guides/mixamo-to-blender-2026)
  - Adobe's long-term plans are unverified; the FAQ was last updated in 2021 — same
  - The community Mixamo Rig add-on lists Blender 4.2 LTS as supported and "5.5 and above" as unsupported (as reported; odd version string, verify) — [cinevva](https://app.cinevva.com/guides/mixamo-to-blender-2026)
  - Mixamo cannot rig appendages and has no native VRM export — [voyager Mixamo alternatives](https://voyager.so/blog/mixamo-alternative); [tripo3d VRM blog](https://www.tripo3d.ai/blog/mixamo-alternative-for-vrm)
- **Mixamo → VRM**: export the skinned FBX → GLB in Blender → map bones and build the face; "Mixamo's skeleton maps onto VRM's humanoid bones almost one-to-one" — [riggle3d Mixamo to VRM](https://riggle3d.com/en/guides/mixamo-to-vrm/)
- **VRM humanoid**: 15 required bones (hips, spine, head, limbs); chest, neck, eyes, jaw, toes and fingers are optional. Hair and skirt are not humanoid bones; they are spring-bone chains — search summary citing the VRM spec via [UniRig paper](https://www.researchgate.net/publication/390892622_One_Model_to_Rig_Them_All_Diverse_Skeleton_Rigging_with_UniRig)
- **UniRig** (research, 2025): one model predicts skeletons for Mixamo-style humans, quadrupeds and **VRoid characters**, and can predict VRM spring-bone parameters. In the paper's examples the first-pass spring bones were unsatisfactory, and a user removed them and re-prompted — [UniRig paper](https://www.researchgate.net/publication/390892622_One_Model_to_Rig_Them_All_Diverse_Skeleton_Rigging_with_UniRig); [pith.science review](https://pith.science/paper/2504.12451)
- **AccuRIG**: free humanoid auto-rigger for Windows; export requires a free ActorCore account — [vi3w.in Mixamo alternatives](https://vi3w.in/guides/mixamo-alternative)
- **Rigify** is "the best free option already inside Blender"; AccuRIG is "the best free desktop rig-only replacement" — [voyager](https://voyager.so/blog/mixamo-alternative)
- **Built-in rigs**:
  - Meshy: humanoid auto-rig plus walk/run (API) and 500+ animations; quadruped rigging also exists (sources conflict) — [Meshy auto-rig guide](https://www.meshy.ai/tutorials/character-auto-rigging-workflow); [Meshy Mixamo tutorial](https://www.meshy.ai/tutorials/how-to-use-mixamo-with-meshy)
  - Tripo: auto-rig for characters — [blenderai.org](https://blenderai.org/compare/tripo-vs-meshy)
  - Use an A- or T-pose for clean auto-rigging — [cinevva rigging guide](https://app.cinevva.com/guides/automatic-rigging-explained)
- 2026 roundups of AI rigging tools — [ludo.ai](https://ludo.ai/compare/best-ai-auto-rigging-tools); [Meshy blog (vendor)](https://www.meshy.ai/blog/best-ai-auto-rigging-tool)

### Inferences
- Recommended route for a VRM/three-vrm target:
  1. Generate in A-pose.
  2. Auto-rig the body (Tripo or Meshy rig, Mixamo, or AccuRIG).
  3. Import into Blender with the VRM Add-on and assign humanoid bone mapping.
  4. Hand-add spring-bone chains for bangs, side hair, ponytail and skirt panels.
  5. Add expression blendshapes (blink, a/i/u/e/o).
  6. Export VRM 1.0 and load it with three-vrm.
- Hair and skirts generated as fused solid volumes will deform badly. Splitting them into separate meshes before rigging is likely needed.
- Not verified this session: **Auto-Rig Pro** (paid Blender add-on) has a VRM-friendly humanoid export and Unity/UE presets. Check its current price and features.

### Gaps
- Anything World and Auto-Rig Pro 2026 status, pricing and anime suitability not researched.
- AccuRIG 2 license terms not confirmed.
- No source specifically evaluated auto-rigging anime skirts or long hair.

## Q7. What do YouTube/X creators showing "AI made this 3D character in Blender" actually do, and how much manual work remains?

### Takeaway
Written breakdowns available in this session show the same pattern. AI generates the base mesh and texture in minutes from one or more views. Most of the visible quality then comes from manual or semi-manual Blender work: retopology of deforming areas (up to about 80% by hand in one production case), face and hair fixes, UV and texture cleanup, rigging, and toon-material setup. Japanese testers report that one-image anime conversions often look like a different face and break at the back. Polished YouTube results therefore most likely combine AI generation with substantial artist cleanup, not pure scripting.

### Cited Findings
- The 3DSkillUp video breakdown (a pirate character, Tripo → Blender → Unity, about 70 days old) is the closest video pipeline found — [3dskillup](https://3dskillup.art/ai-game-character-workflow-tripo-blender-unity/)
- Production warrior: about 80% hand retopology; AI retopo kept only for rigid parts — [assethub](https://assethub.io/warrior-workflow/blender-retopology-workflow-making-an-ai-mesh-game-ready)
- Japanese reality check: "AIで3DCG制作は本当に楽になったのか？ Blenderワークフローの理想と現実" (Mar 2026). Content could not be fetched (title only) — [t-arashiyama.com](https://t-arashiyama.com/2026/03/17/ai-blender-workflow-2026/)
- Japanese failure analysis with Tripo: wrong-looking face, broken side and back views, input-cropping errors — [fixit.co.jp](https://fixit.co.jp/insights/ai-character-3d-generation-failure/)
- Japanese low-cost test: ChatGPT illustration → 3D, 4 attempts for $2.4, with back-hair streaks and cheek artifacts — [note](https://note.com/ai_fukugyo_tips/n/nfd36d6c993e4)
- Japanese tool comparison with the same illustration (Meshy vs Tripo vs Hyper3D) — [Zenn daichi_gamedev](https://zenn.dev/daichi_gamedev/articles/3dai-compare)
- Vendor claims of time savings are "marketing-adjacent"; the evidence base is single productions, not controlled tests — search summary
- An X post by an "AIゲーム・アニメ" creator was surfaced, but its content was not readable — [X @SushiNFTart](https://x.com/SushiNFTart/status/2100164342071316713)

### Inferences
- Realistic split for an anime protagonist:
  - AI handles the concept, the turnaround, and a base mesh with a rough texture (minutes, a few dollars).
  - Manual or Claude-scripted work remains for: cleanup and decimation (scriptable); face and eye redo (manual); hair/skirt separation and spring bones (manual or semi-scripted); texture flattening for toon (semi-manual); and VRM setup plus expressions (semi-scripted via the VRM Add-on Python API).
  - Claude Code can automate the repeatable glue: API calls, Blender headless cleanup, export, and Three.js loading.
- The user's hunch, that YouTube creators use AI 3D generators rather than pure bpy scripting, is consistent with every breakdown found. A pure-scripting comparison exists (saka2jp blog) but was not read.

### Gaps
- No YouTube video transcripts or Japanese YouTube breakdowns could be accessed. Page fetching was blocked, and searches returned written guides rather than videos.
- No quantitative hours-per-character figure for anime characters was found.
