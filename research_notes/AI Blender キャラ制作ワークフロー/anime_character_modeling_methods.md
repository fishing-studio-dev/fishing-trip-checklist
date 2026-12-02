# Anime/toon 3D game character construction in Blender: methods, and which ones an LLM coding agent (Claude Code + bpy) can actually execute (as of Dec 2026)

> Research note, written 2026-12-02. **Source access caveat:** in this research session several key hosts could not be fetched (DNS blocked by the session's network allowlist): zenn.dev, note.com, vroid.com, extensions.blender.org, service.gigno.co.jp, www.mindstudio.ai, saka2jp.vercel.app. Findings attributed to those URLs come from **search-engine result summaries/snippets, not from reading the full page**. They are labelled "(via search summary)". github.com pages were fetched directly. Treat search-summary details as likely but not verified line-by-line.

---

## Q1. Standard human workflow for anime/toon game characters in Blender (reference sheets, blocking, box/poly modeling, face loops, hair cards, eyes, toon shading, outlines, normal editing, polycounts)

### Takeaway
The human pipeline runs: three-view reference sheets → blockout → box/poly-model with edge loops around the eyes, mouth and jaw → hair built from curve ribbons/strips converted to mesh → eyes and mouth mostly as painted textures on low-poly faces → toon shading (2–3 step ramp) + inverted-hull outline + custom face normals. Web/mobile budgets are roughly 1k–5k polys for casual and 10k–30k for "AAA mobile" characters (marketing sources only). For Three.js, the shading and outline must be rebuilt in the engine (MeshToonMaterial/MToon + a BackSide outline mesh). Blender-only tricks do not carry over.

### Cited Findings
**Pipeline stages**
- A published AI-oriented character pipeline names the stages as blockout → sculpt → clothes → retopology → UVs → hair → shading → rig → lighting. This mirrors the conventional human order. — [TimothyVang/blender-character-skill (GitHub)](https://github.com/TimothyVang/blender-character-skill)
- Low-poly face topology: start from simple planes to block the head mass, then place the primary loops around the eyes, mouth and jaw. Good topology "flows around the mouth, eyes, brows, and jawline" for predictable deformation. — [Quality Digest article (search summary)](https://www.qualitydigest.com/user/128804)
- Edge loops should be placed "only where they serve functional purposes for movement or shape definition". — [Gnomon Workshop: Topology for Animated Characters](https://www.thegnomonworkshop.com/workshops/topology-for-animated-characters)
- Anime look: correcting loops means rearranging geometry, not adding it, which helps keep the model low poly. The anime look may call for a thinner, sharper nose. — [Blender Artists: "Through the anime tutorial…"](https://blenderartists.org/t/through-the-anime-tutorial-and-what-loren-found-there/682760)
- Eyelids are made by inserting extra edge loops around the eye socket for the upper and lower lids. — [OSU ACCAD head-modeling exercise](https://accad.osu.edu/~sconroy/ac5003/head_modeling.html)
- A low-poly anime course (Udemy) models the head and body with loop cuts and extrudes, then **paints eyes and hair details as Krita textures**. This is the texture-eye approach. — [Udemy: Low Poly Anime Character Creation in Blender](https://www.udemy.com/course/low-poly-anime-character-creation-in-blender/)
- A UAL student 3D-character log notes that anime proportions are made "softer than real anatomy but must keep structure", and that eyelids/eyes can be done as flat textures or modeled in 3D. — [tinakuang.myblog.arts.ac.uk, 3D Character Body](https://tinakuang.myblog.arts.ac.uk/2024/03/26/3d-character-body/)
- Blender Studio has free official courses, "Toon Character Workflow" (including the chapter "The Outline – Backface Culling") and "Stylized Character Workflow". A commenter notes parts of the toon course target an older Blender version. — [Blender Studio: Toon Character Workflow](https://studio.blender.org/training/toon-character-workflow/); [Stylized Character Workflow](https://studio.blender.org/training/stylized-character-workflow/5e5408688faf011a381510e2)

**Hair (strips/cards)**
- The standard stylized-hair route is to draw curves, give them a bevel profile and a taper (per-point radius), then **Convert → Mesh**. — [Roblox DevForum: How to make hair in Blender](https://devforum.roblox.com/t/how-to-make-hair-in-blender/480098); [Anime Hair Maker docs (Superhive)](https://superhivemarket.com/products/anime-hair-maker/docs)
- Anime Hair Maker (paid add-on) converts hair curves to mesh, with options to merge pointy ends, fill caps and create a root pin vertex group for simulation. — [Anime Hair Maker docs](https://superhivemarket.com/products/anime-hair-maker/docs)
- A free 80.lv-featured tool turns curves into "curve ribbons" (hair cards) and lets you switch between ribbon and mesh while preserving UVs. — [80.lv: free Blender tool for stylized anime hair](https://80.lv/articles/free-blender-tool-for-creating-stylized-anime-hair); [80.lv: Hair Tool for Blender](https://80.lv/articles/hair-tool-for-blender)
- Known pitfall: converting a curve to mesh ignores a **bevel object** when "Keep Original" is checked (Blender bug report). — [projects.blender.org issue #65295 (search summary)](https://projects.blender.org/blender/blender/issues/65295)
- Single-sided "plane" hair can disappear from the side in-engine. Hair cards need double-sided materials or real thickness. — [Unity Discussions: Blender to Unity graphic problem](https://discussions.unity.com/t/blender-to-unity-graphic-problem/871744)

**Toon shading, outline, normals**
- Inverted-hull outline in Blender: add a Solidify modifier (flipped normals, outline material) and enable backface culling. The Solidify Thickness sets the line width. — [TheOuterLinux: Toon Outline](https://theouterlinux.gitlab.io/Public/Docs/Blender/HTML/ToonOutline.html); [Blender Studio toon course chapter](https://studio.blender.org/training/toon-character-workflow/5859a5da1f47427e3fe82330)
- In Three.js the same trick is a second, slightly enlarged mesh with `side: THREE.BackSide`. `DoubleSide` breaks it. — [three.js forum: outline with BackSide](https://discourse.threejs.org/t/unsure-of-correct-approach-to-apply-outline-shader/68515); [three.js forum: how WebGL renderer determines visible faces](https://discourse.threejs.org/t/how-does-webgl-renderer-determine-which-faces-are-visible/7671)
- Three.js has `MeshToonMaterial` with a 2–3-pixel `gradientMap` to quantize lighting. — [Three.js From Zero s4-09 Stylized NPR](https://masterallarts.pages.dev/learn/threejs-from-zero/s4-09-stylized-npr/)
- Three.js `OutlineEffect` works only with WebGLRenderer. With WebGPURenderer, use `ToonOutlinePassNode`. — [threejs.org docs: OutlineEffect](https://threejs.org/docs/pages/OutlineEffect.html)
- Anime face shading uses custom normals. One approach transfers normals with the Data Transfer modifier from a proxy (a sphere-like shape), so the face shades as a smooth ball instead of showing nose and cheek shadows. Practitioners recommend **sphere** normals over a plain duplicate. — [Unreal forum: Normal editing discussion](https://forums.unrealengine.com/t/normal-editing-and-3d-modeling-discussion/150158); [Blender Artists: Customizing Normals tutorial series](https://blenderartists.org/t/customizing-normals-tutorial-series/1369038)
- BNPR's "Abnormal" normal-sphering docs recommend keeping the **head and body as separate meshes** for an anime look. — [BNPR gitbook: abnormal normal sphering](https://bnpr.gitbook.io/bnpr/shaders/toon-shading-nbpr-abnormal-normal-sphering)
- Fondant, a free add-on, authors custom vertex normals for toon/cel shading and includes a face-proxy option for anime characters. — [80.lv: custom normals add-on](https://80.lv/articles/achieve-clean-stylized-rendering-with-custom-normals-add-on-for-blender); [80.lv: clean normals for stylized shading](https://80.lv/articles/get-clean-normals-for-stylized-shading-with-this-free-blender-tool)
- The VRM Add-on for Blender configures **MToon** (the VRM anime shader) materials. `@pixiv/three-vrm` (MIT) loads MToon in Three.js, including an `MToonNodeMaterial` for WebGPURenderer (needs three r174+). The README example pins three@0.186.0 and three-vrm v3. — [saturday06/VRM-Addon-for-Blender](https://github.com/saturday06/VRM-Addon-for-Blender); [pixiv/three-vrm](https://github.com/pixiv/three-vrm)

**Polycounts**
- One vendor FAQ gives casual mobile games 1,000–5,000 polygons per character and "AAA mobile" 10,000–30,000. This is a marketing source, not a study. — [hi3d.ai FAQ](https://www.hi3d.ai/ai-faq/what-are-the-industry-thresholds-for-polygon-counts-in-mobile-games)
- Another generic guide suggests 1,000–3,000 triangles for a hero character in real-time/AI-generated contexts. It is not anime-specific. — [Sloyd blog](https://www.sloyd.ai/llms/blog/how-to-optimize-3d-models-for-real-time-generation.md)
- A real agent-built game base mesh had a head of **2,568 vertices** and an MPFB2-based body of **10,478 vertices** (via search summary). — [Zenn yy7613: AI×Blenderでゲーム用キャラ素体の作成に挑戦した記録](https://zenn.dev/yy7613/articles/c150ef962ccc1f)
- In VRoid models, most of the polygons sit in **hair, hair smoothness, and outfit**. These are reduced first, via the VRoid Studio sliders before export. — [knbyo: Optimising a VRoid Model for VRChat](https://knbyo.neocities.org/posts/vroid-vrchat-optimisation-guide)

### Inferences
- For a Three.js web game, plan the "look" in engine terms from day one: MToon (via three-vrm) or MeshToonMaterial with a gradient ramp, plus a BackSide-hull outline. Blender's Shader-to-RGB (EEVEE-only) and Line Art (Grease Pencil) are viewport/render-only and won't export to glTF (general Blender knowledge, not verified in this session). Use them only for review renders, if at all.
- A plausible budget for a protagonist on mid-range phones/browsers is ~5k–15k triangles total, with the face at ~1–3k and hair at ~2–5k. This is extrapolated from the sources above, not a sourced standard.
- For anime faces at this budget, the dominant professional pattern is **low-poly face + painted eye/brow/mouth textures** (or decal planes), not modeled eyeballs. The geometry only needs a clean silhouette, cheek/jaw line and a minimal nose.

### Gaps
- No primary source gave real per-character triangle counts for shipped anime games (Genshin, Uma Musume, etc.) or for VRoid default exports. These remain unverified.
- Could not confirm whether Blender's glTF exporter preserves a Solidify-based inverted hull with a backface-culled material well enough for Three.js. This needs a test export.
- No single written tutorial covering the full chain (sphere-normal transfer + toon ramp + inverted hull) was found. The pieces are scattered across sources.

---

## Q2. Proportion systems for anime characters, encodable as numeric parameters

### Takeaway
The numbers are conventions, not standards. The sources agree that typical anime adults run ~7–8 heads, super-deformed (chibi) figures 2–3 heads, and young teens ~5.5–7 heads, depending on style. In anime faces the eyes sit **on or below** the head's vertical midline, and the nose lands about halfway between the eye line and the chin. Both are easy to encode as script parameters plus automated landmark checks.

### Cited Findings
- The average anime character is "usually about seven to eight heads tall". In super-deformed (chibi) figures the head is 1/3 to 1/2 of total height, i.e. about 2–3 heads. — [Wikipedia: Chibi (style)](https://en.wikipedia.org/wiki/Chibi_(style))
- Real-human reference (Wikipedia summary quoted on Zenn): about 7 heads at age 12, 7.5 at 16, 8 for adults (via search summary). — [Zenn szgk article](https://zenn.dev/szgk/articles/9f08846590aef1)
- A CLIP STUDIO 3D height-comparison asset uses about 180 cm ≈ 8 heads, 160 cm ≈ 7.5 heads, and 140 cm ≈ 6.5 heads. — [CLIP STUDIO ASSETS: 3Dモデル身長比較](https://assets.clip-studio.com/en-us/detail?id=1687537)
- Japanese child average height and head counts for ages 0–10 exist as a CLIP STUDIO asset, useful for a child protagonist. — [CLIP STUDIO ASSETS: 日本人の平均身長&平均頭身 0~10歳](https://assets.clip-studio.com/en-us/detail?id=2182819)
- Character-design framing: ages 13–15 read as middle-schooler. Keeping a childlike look up to 15 and going more mature from 16 is a common design choice. Head count can be deliberately changed to suit the work's role. — [CLIP STUDIO: 子供らしさは15歳まで?](https://www.clipstudio.net/oekaki/archives/151869)
- A low-authority source gives "Young Child (Chibi): 3–4 heads" and "Teen Girl: 5.5–6.5 heads; use 6 for teen girl, 8 for adult hero". This could not be confirmed against a second source. — [Alibaba product-insights article](https://www.alibaba.com/product-insights/how-to-draw-anime-characters-with-correct-proportions-step-by-step.html)
- Eye placement: anime eyes go "on the middle line or under it". The one-eye-width gap between the eyes is "often broken for a stylized effect". — [Envato Tuts+: How to Draw Anime Heads and Faces](https://design.tutsplus.com/tutorials/how-to-draw-anime-heads-and-faces--cms-31884)
- The nose sits roughly halfway between the eye line and the chin. — [Tuts+ (same)](https://design.tutsplus.com/tutorials/how-to-draw-anime-heads-and-faces--cms-31884); [animeoutline: anime heads & faces](https://animeoutline.com/?p=2304)
- Chibi: big eyes, with the gap between them about one "third eye". The head is shorter and rounder than a normal head. — [CLIP STUDIO TIPS: General guide to drawing chibis](https://tips.clip-studio.com/en-us/articles/4863)
- An agent pipeline (claude-3d-character-skill) records proportions as a numeric "contract" from the reference. Every shape change is a number in the Blender script, and the reviewer returns fixes as fractions of height, angles and offsets. — [droppedoutofcontext/claude-3d-character-skill](https://github.com/droppedoutofcontext/claude-3d-character-skill)
- Head-count changes are a real iteration axis: a VRChat avatar blog has an entry "頭を小さくして頭身を上げる" (shrink the head to raise the head count). — [amaotolog #61](https://amaotolog.com/vr/72)

### Inferences
- A suggested parameter block for a "summer vacation" child/teen protagonist (my synthesis of the ranges above; to be tuned against the user's three-view):
  - `total_height_heads`: 5.0–5.5 (≈10–12 y/o stylized), 6.0–6.5 (≈13–15 y/o), 2.5–3.0 (chibi variant).
  - `eye_center_y`: 0.45–0.50 of head height from the chin (anime eyes on or slightly below the midline. Lower for younger and chibi characters).
  - `eye_width`: ~0.20–0.25 of head width (bigger for younger), `eye_gap` ≈ 0.8–1.2 eye widths.
  - `nose_y` ≈ midpoint between eye line and chin. `mouth_y` ≈ 1/3 of the way from nose to chin.
  - Body landmarks in head units: crotch near the half-height mark for teens (legs ≈ 50% of height, longer legs read as older). Shoulder width ≈ 1.3–1.6 head widths for kids/teens.
  - These landmark percentages are not sourced in this session except the eye-line and nose rules above. Validate visually.
- Encode the landmarks both as **generation parameters** and as **assertions**: after each script run, measure the bounding box, head height, and eye/nose/chin vertex heights, and fail the run if they drift. This addresses the "fixes not sticking" problem (see Q4).

### Gaps
- No authoritative (studio/textbook) numeric table for anime **3D** landmark positions (eye line %, leg %, shoulder width) was found. Drawing-guide numbers vary by style and source.
- No source gave anime-specific numbers for a 10–14-year-old protagonist in 3D game form.

---

## Q3. Methods an agent can execute by code, and which give good faces

### Takeaway
Ranked by how executable each method is for an LLM writing bpy, combined with how good the face comes out:
1. **Start from an existing anime base (VRoid export / anime base mesh) and edit numerically.**
2. **A parametric low-poly mesh built from explicit vertex/face tables**, with faces as textures/decals.
3. **A template body (MPFB2/CharMorph) + morphs**, with a realistic face, so wrong for anime unless the head is replaced.
4. **Primitives + Subdivision/Skin/Mirror/metaballs**: blockout quality only, "mannequin" look.
5. **Scripted sculpting**: fragile, crashed Blender in one test.

Image-to-3D (Tripo/TRELLIS/Hunyuan) + scripted cleanup is a separate, agent-orchestratable route for complex shapes, but faces still need fixing. Faces are the universal failure point for pure code.

### Cited Findings
**Pure primitives/modifiers: limits**
- Commentators report that Blender MCP/agents can build a humanoid from primitives (sphere head, cylinder torso and limbs), but "it looks like a mannequin, not a character". Builds come out as "an assembly of stretched spheres". — [3daistudio: Blender MCP honest guide](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/blender-mcp); [StraySpark: Blender + MCP 2026](https://www.strayspark.studio/blog/blender-mcp-natural-language-3d-modeling)
- Sculpt mode is not reachable via MCP, and building complex organic forms from Python primitives is "extremely difficult" (via search summary). — [StraySpark](https://www.strayspark.studio/blog/blender-mcp-natural-language-3d-modeling); [MindStudio: Claude + Blender MCP](https://www.mindstudio.ai/blog/claude-blender-mcp-real-world-performance)
- An end-to-end MCP character was "a deliberately simple primitive-based blockout: the point is the round trip, not the polish" (search summary). — [Medium/gitconnected: hooking up an AI agent to Blender](https://levelup.gitconnected.com/hooking-up-an-ai-agent-to-blender-and-freecad-be3f5e3dd5d6)

**Scripted sculpting / measuring**
- TimothyVang/blender-character-skill implements `sculpt_strokes` by moving vertices with numpy, because Blender's brush operator **crashed Blender 4.5.16 when scripted**. It adds `outline_match` (silhouette IoU vs reference, target 0.98 per view) and `visual_match` (SSIM, edge F1, colour difference). — [GitHub](https://github.com/TimothyVang/blender-character-skill)
- That project's end-to-end run built the head and 710 hair curves with symmetry error 0.000385, yet "the face and front hair locks are crude until shaped against reference pictures". Retopology used voxel/clean-mesh proxies, not hand-placed edge loops. The front view reached IoU 0.9055 against a 0.98 target, and the other views were not run for lack of references. — [GitHub](https://github.com/TimothyVang/blender-character-skill)

**Blender-script vs image-to-3D split**
- claude-3d-character-skill (MIT, Blender 4.x): a pure Blender script works for characters "made of a few large forms". For **faces, animals, many parts, machinery** the skill switches to an image-to-3D service (Tripo3D, TRELLIS) and cleans up in Blender. — [droppedoutofcontext/claude-3d-character-skill](https://github.com/droppedoutofcontext/claude-3d-character-skill)
- Japanese practitioners compared 3D generative AI (Tripo, Hunyuan) on Blender, including retopologizing AI-generated characters. A Japanese studio wrote up "AI でイラストを 3D 化したら似なかった" (the AI 3D conversion didn't resemble the illustration). — [sakasaai.com: Tripo・Hunyuanで検証](https://sakasaai.com/3d-ai-generation/); [3dmodels-free.com: 3D生成AIのキャラクターをリトポロジー](https://3dmodels-free.com/%E3%80%90blender%E3%80%913d%E7%94%9F%E6%88%90ai%E3%81%AE%E3%82%AD%E3%83%A3%E3%83%A9%E3%82%AF%E3%82%BF%E3%83%BC%E3%82%92%E3%83%AA%E3%83%88%E3%83%9D%E3%83%AD%E3%82%B8%E3%83%BC%E3%81%99%E3%82%8B/); [fixit.co.jp](https://fixit.co.jp/insights/ai-character-3d-generation-failure/)
- Hyper3D Rodin driven from Claude generated an anime character, but single-image input lost the hair and the back of the body. Multiple angles were suggested. — [lilting.ch: Blender MCP practice](https://lilting.ch/en/articles/blender-mcp-practice)

**Template/base-mesh generators (licences)**
- CharMorph (MB-Lab reimplementation, GPLv3 code, compatible with Blender 4.4 as of Mar 2025) ships bases: **MB-Lab (AGPL)**, **Antonia & Reom (CC-BY)**, **Vitruvian (CC0)**. — [CharMorph docs](https://charmorph-docs.readthedocs.io/en/main/Introduction.html); [CG Channel, 2025-03-24](https://www.cgchannel.com/2025/03/check-out-new-open-source-3d-character-generator-charmorph/)
- MB-Lab docs: models generated by the software default to **AGPL 3**, and the AGPL can propagate from base models/database to output models. That is risky for a commercial game. — [MB-Lab docs: license](https://mb-lab-docs.readthedocs.io/en/latest/license.html)
- A Japanese agent-built game base used an **MPFB2-based** body (10,478 verts) with a separately made head (2,568 verts) (via search summary). — [Zenn yy7613](https://zenn.dev/yy7613/articles/c150ef962ccc1f)
- Anime base meshes are sold on marketplaces (e.g., CGTrader "anime character basemesh"). Licences vary per listing. — [CGTrader anime character basemesh](https://cgtrader.com/3d-models/character/woman/anime-character-basemesh)

**VRoid as base (details in Q5)**
- VRoid → Blender tooling is mature and scriptable: the VRM Add-on exposes a Python API (PyPI `bpy-vrm-format`). — [saturday06/VRM-Addon-for-Blender](https://github.com/saturday06/VRM-Addon-for-Blender)

### Inferences
**Executability × face-quality ranking (synthesis)**

| Rank | Method | Agent executability (pure bpy) | Anime face quality | Notes for this user |
|---|---|---|---|---|
| 1 | **VRoid Studio base (human makes face/hair/proportions in GUI) → VRM → agent edits in Blender** (decimate hair/outfit, delete hidden faces, tweak bone lengths/scales, recolour textures, atlas materials, export glTF/VRM) | High: mechanical edits are what scripts do well | High: VRoid's face/eye/hair system is purpose-built anime | Best fit for "web game + anime + fixes must stick". Face never touched by agent except textures/blendshapes. |
| 2 | **Parametric low-poly mesh from explicit vertex/face tables** (agent writes a head as a designed quad topology with named landmark vertices; eyes/brows/mouth as **textures or decal planes** generated by code, e.g. PIL/SVG → PNG) | Medium–high: deterministic, diffable, landmarks assertable | Medium: acceptable for "flat-shaded toon" / PS1-ish / chibi looks; weak for modern VRoid-like faces | Viable if the art direction is simple (2.5–3-head chibi). Faces read via textures, not geometry. |
| 3 | **Image-to-3D (Tripo/TRELLIS/Hunyuan) from a three-view → agent cleanup** (decimate, symmetrize, re-UV, rig) | Medium: agent orchestrates API + cleanup. Retopo by script is poor | Low–medium: faces/hair often mushy. Topology messy | Useful for props/silhouette starting points. Not for the hero face. |
| 4 | **Template humans (MPFB2, CharMorph) + numeric morphs** | High for morphing | Low for anime: realistic faces. Licence traps (MB-Lab AGPL) | Use only for body proportions, with a separate anime head. |
| 5 | **Primitives + Mirror/Subdivision/Skin/metaballs/geometry nodes** | High | Very low: "mannequin"/stretched spheres | Blockout & proportion previews only. |
| 6 | **Scripted sculpting** | Low: brush ops crash when scripted, numpy workaround | Low | Avoid. |

- Faces fail in pure code because (a) anime faces are defined by tiny silhouette and curvature decisions (cheek/jaw line, nose tip, eye-socket plane) that are hard to state numerically, (b) the agent "knows coordinates, not looks" (see Q4), and (c) most of the anime "face" is actually **2D texture work** (eyes, brows, mouth lines, blush), which is a drawing task, not a modeling task.
- For texture-based eyes, an agent can realistically generate vector-drawn eye/iris/highlight PNGs procedurally (layered ellipses, gradients). This is within reach of code and fully parametric (iris size, highlight position). Hand-drawn eye textures from the human (or from VRoid's eye texture editor) will look better.

### Gaps
- Did not verify current versions/licences of **Human Generator** (commercial add-on) or **MPFB2** asset licences. MakeHuman assets are believed to be CC0, but this is unverified here.
- Did not find a reputable CC0 *anime-style* base mesh with good face topology to recommend. BOOTH base meshes exist, but licence terms must be checked per item.
- Geometry Nodes-based character generators for anime faces: no relevant examples found.

---

## Q4. Evidence of what pure-code (bpy) character modeling by LLMs can and cannot do; why faces fail; why fixes don't stick

### Takeaway
2026 Japanese and English write-ups show LLM agents (Claude Code with Opus 5.5, Codex) **can** produce rigged, simple, low-head-count characters, export VRM/FBX/glTF, and run render-compare-fix loops. Complex/anime faces, eyes and hair stay crude. Fixes "not sticking" are a process problem: vague image-based feedback, no frozen numeric targets, unapplied transforms, and no version pinning. Successful practitioners switched to numeric/geometric verification and versioned, frozen parameters.

### Cited Findings
**Successes / scope**
- Zenn (kawauchi_lab): Claude Code (**Opus 5.5**) modeled a **3-head-tall** character in Blender, including the rig, then posed and rendered it in Unity. The human handled rough requirements, visual judgement and pointing out problems (via search summary). — [Zenn: Claude Code(Opus5.5)に3頭身キャラをBlenderとUnityで制作のTIPS](https://zenn.dev/kawauchi_lab/articles/9901baf3166198)
- saka2jp tech blog: with no 3D skills, Claude wrote bpy for a **2.5-head** anime-style character and exported VRM (via search summary). — [3Dのスキルなしで、Claudeにアニメ調キャラを作らせてみた](https://saka2jp.vercel.app/tech-blog/claude-builds-anime-3d-character/)
- gigno blog: given a **three-view sheet (三面図)** via Blender MCP, Claude produced a rigged company mascot "almost in one shot". Note this was a simple mascot (via search summary). — [【Blender×Claude】自社キャラをAIだけでモデリングしてみた](https://service.gigno.co.jp/blog/blender-ai-modeling)
- note (miimii): with Claude Code × Blender, **how the reference images are prepared** may be the key factor in getting close to the original drawing (title-level evidence only). — [note: AIで3Dキャラクター作成…参照画像の作り方が大事かもしれない](https://note.com/miimii_aianime/n/ne30bd115cafe)
- shader.jp: from a three-view to a skinning-ready robot with **Codex** and Blender. Verification recomputed vertices from glTF and compared them to Blender's evaluated mesh. — [shader.jp: 三面図からスキニング用ロボットへ](https://www.shader.jp/blog/silver-robot-blender-codex/)
- Hoodling (claude-3d-character-skill): built from script by two agents (maker + reviewer). Shape review took **five rounds** before no MUST items remained. — [GitHub](https://github.com/droppedoutofcontext/claude-3d-character-skill)
- A plushie project needed **nine** render → compare → fix rounds (fur rebuilt as strands, eyes added, lighting fixed) (search summary). — [AI in Plain English: Claude plushie](https://ai.plainenglish.io/i-missed-the-claude-plushie-drop-so-i-told-claude-to-make-itself-8496e9f5f2e5)

**Failures**
- libecity: automating Blender via Claude Code × MCP worked, but **shape accuracy** was the problem when trying to model Pikachu (via search summary). — [リベシティ: Claude Code×MCP活用事例（失敗談も）](https://library.libecity.com/articles/01KMT7EFR3TA6NKT5QEG6FM4HF)
- kawauchi_lab: saying "the fingers look wrong" got only a slightly re-angled re-render, **four times in a row**. The author's diagnosis: they had not decided up front *what to show from where*. Around the 10th correction they told Claude to verify with **coordinates, normals and vertices**, not just images. After FBX→Unity the **face looked scary because the eye size was off**. The bangs seemed to grow after the head was shrunk, but the real cause was that **scale wasn't applied at runtime** (via search summary). — [Zenn kawauchi_lab](https://zenn.dev/kawauchi_lab/articles/9901baf3166198)
- The LLM sees scene data, not the viewport: "it knows your cube is at (2,3,0) with scale (1,1,2) but doesn't 'see' that it looks like a pillar" (search summary). — [aamir.codes: How Blender MCP works with Claude Code](https://aamir.codes/blog/how-blender-mcp-works-with-claude-code); [StraySpark](https://www.strayspark.studio/blog/blender-mcp-natural-language-3d-modeling)
- A Blender MCP server issue notes the server ships **no modeling-technique guidance**, so the agent can operate Blender without knowing which modeling technique is appropriate. — [djeada/blender-mcp-server issue #28](https://github.com/djeada/blender-mcp-server/issues/28)
- A Claude Code write-up generated facial morphs procedurally (thousands of vertices moved) and could only confirm correctness via close-up renders (search summary). — [How Blender MCP Works with Claude Code](https://aamir.codes/blog/how-blender-mcp-works-with-claude-code)
- Common human face-modeling errors also bite agents: all face normals flipped when making brows/lashes/double eyelids, and moving vertices that should not move while aligning the eye hole. — [note もいもい: 眉毛・まつ毛・二重](https://note.com/moimoi_sp/n/n58b68d099dd2)
- Local LLMs (LM Studio) asked to "create a beautiful girl" in Blender struggled. One refused because tools were disabled, which is a different failure mode. — [note 地方SE](https://note.com/light_moraea8936/n/n937118a740d1)

**Making fixes stick (process evidence)**
- yy7613 (headless Blender): before each shape change, **declare the intent, change range and fixed boundaries**. **Freeze rule-generated vertex displacements into an .npz** and apply those exact values. Before freezing, **re-run the rule and confirm a zero diff**. Every fix is a **new numbered derivative**, and prior versions are kept. Shape is inspected via **cross-section graphs and numbers** (via search summary). — [Zenn yy7613](https://zenn.dev/yy7613/articles/c150ef962ccc1f)
- claude-3d-character-skill: a reviewer compares renders with the concept **from the same angles** and returns **MUST/SHOULD items with numbers** (fractions of height, angles, offsets). The reviewer runs **in a separate context with no edit history**, and a model from another family (e.g., Codex via MCP) is suggested for important gates. — [GitHub](https://github.com/droppedoutofcontext/claude-3d-character-skill)
- TimothyVang: quantitative gates on silhouette IoU (target 0.98 per view), SSIM, edge F1 and symmetry error. — [GitHub](https://github.com/TimothyVang/blender-character-skill)

### Inferences
- Why fixes don't stick, synthesized into concrete countermeasures for the user's pipeline:
  1. **Single source of truth**: all shape in one parametric script (or a frozen .npz/.json of vertex offsets/shape-key values). Never hand-patch the .blend, and never let the agent "edit the last result" interactively without writing the change back to the script.
  2. **Fixed camera rig for reviews**: orthographic front/side/back + 3/4 + face close-up at fixed focal length and positions, with the three-view reference overlaid at matching scale. Every fix request references the same views.
  3. **Numeric fix requests**: "raise eye line from 0.46 to 0.49 head-heights", not "eyes look off". Reviewer output as MUST/SHOULD with numbers.
  4. **Automated landmark assertions** after each build (head-count, eye-line, symmetry, IoU against the silhouette mask). Regressions fail loudly.
  5. **Apply transforms / check export** (kawauchi's scale-not-applied bug): apply scale/rotation before export and verify in the target engine (Three.js viewer), not only in Blender.
  6. **Versioned outputs** (v001, v002…), keeping the previous version, so regressions are diffable.
- Faces are where pure code fails, so remove the face from the agent's modeling scope: either keep VRoid's face or treat the face as texture art made/approved by the human.

### Gaps
- Could not read the full text of the Zenn/note/gigno/saka2jp/libecity articles (blocked hosts). Details such as Blender versions, exact prompts, polycounts and screenshots are unverified. A follow-up fetch is recommended if zenn.dev and note.com are allowed.
- No YouTube demos were located/verified in this session.
- No controlled comparison (same character, different methods) was found. All evidence is anecdotal practitioner reports.

---

## Q5. VRoid Studio as a base: output, VRM export, Blender VRM Add-on, licensing, and a hybrid "VRoid base + agent edits" pipeline

### Takeaway
VRoid Studio (pixiv, free, v2.x, with v2.14.0 reported June 2026) produces anime humanoids with purpose-built faces, eyes and hair, and exports VRM 1.0 (default for new models) or VRM 0.x. Preset meshes and textures may be used commercially unless an item's licence says otherwise. The VRM Add-on for Blender (MIT/GPL-3.0, Blender 2.93–5.3) and `@pixiv/three-vrm` (MIT) make **VRoid → Blender (scripted edits) → Three.js** the most robust route for this user. The agent's job becomes optimisation and adjustment, not face creation.

### Cited Findings
**VRoid Studio versions / VRM export**
- v1.20.0 added VRM 1.0 export alongside VRM 0.0. v1.20.1 temporarily disabled it, and v1.20.2 re-enabled it. VRM 1.0 data can't be used in apps lacking VRM 1.0 support. — [VRoid notice v1.20.2](https://vroid.com/en/studio/notice/62qSFvhlfsQMgFY7xzqeIH)
- A later release made VRM 1.0 the default when exporting a new model (search summary). — [steamdb patch notes](https://steamdb.info/patchnotes/10653071/)
- v2.0.0 officially released the dress-up feature and the **XWear** format. v2.1.2 fixed XAvatar/VRM export bugs. — [VRoid notice v2.0.0](https://vroid.com/en/studio/notice/3rgHw1j8oCVkdWM0LKHBH6); [VRoid notice v2.1.2](https://vroid.com/en/studio/notice/219h2zVVqiauCPO1MmvIDv)
- **v2.14.0** was released on **2026-06-29**, and the iPad version gained ads plus an ad-removal subscription (MoguraVR, via search summary). No newer build was confirmed. — [MoguraVR](https://www.moguravr.com/?p=378634)
- VRoid announced a "lightweight model export" (軽量化モデルの書き出し) feature in 2020 to reduce rendering load. Its current options were not verified. — [MoguraVR (2020)](https://www.moguravr.com/?p=118834)

**Licensing**
- VRoid Studio guidelines: hair meshes and textures you make yourself belong to you. Pixiv owns the preset model/clothing meshes, but "any individual or corporation may sell or use for commercial purposes any mesh, texture, or preset item provided by VRoid Studio… provided that no special clauses are indicated in the license". Selling exported models and modified presets is allowed on the same condition. Terms of Use Articles 5 and 11 hold the details, which were not checked (via search summary. vroid.com was blocked for direct fetch). — [VRoid Studio Guidelines](https://vroid.com/en/studio/guidelines); [VRoid developer conditions of use](https://developer.vroid.com/en/guidelines/conditions_of_use.html)
- Third-party VRoid items on BOOTH carry their own terms. Example: one licence allows commercial use, modification and game embedding with a credit request, but forbids redistribution/resale. Another hair preset allows individual commercial use with no credit but forbids redistribution. — [BOOTH ゆるれあ VRoid商品利用規約](https://booth.pm/ja/items/8067126); [BOOTH hair preset](https://booth.pm/en/items/6732795)

**Blender side**
- VRM Add-on for Blender (saturday06): VRM import/export, VRM Humanoid setup, MToon material config, and a Python scripting API (PyPI `bpy-vrm-format`). Supports **Blender 2.93 to 5.3**. **MIT and GPL-3.0** licence files. — [GitHub saturday06/VRM-Addon-for-Blender](https://github.com/saturday06/VRM-Addon-for-Blender)
- The extensions.blender.org listing shows builds numbered around 2.20.8x. One user review claims incompatibility with Blender ≥5.0, which **conflicts** with the GitHub README's "2.93 to 5.3". Trust the README. — [extensions.blender.org VRM](https://extensions.blender.org/add-ons/vrm/) (search summary)
- **Malloc's VRoid Blender Tools** (free, BOOTH/GitHub, requires Blender 5.0+ and the VRM Add-on): bone renaming, splitting meshes per material, **MToon → Principled BSDF** conversion, material renaming. — [BOOTH Malloc's VRoid Blender Tools](https://booth.pm/en/items/8828972)
- **VRM Export Pro** (paid, "fully supports Blender 5.0") automates spring-bone/physics setup, material and anti-clipping colliders. **VRM 0.x Adjuster Ultimate** (free tier, "commercial use OK, modification OK") batch-applies physics. — [BOOTH VRM Export Pro](https://booth.pm/zh-cn/items/7909331); [BOOTH VRM 0.x Adjuster Ultimate](https://booth.pm/ja/items/7888978)
- Rigify conversion scripts exist (vrm-rigify, vrm-to-rigify-metarig). — [nanoskript/vrm-rigify](https://github.com/nanoskript/vrm-rigify); [burhanloey/vrm-to-rigify-metarig](https://github.com/burhanloey/vrm-to-rigify-metarig)

**Optimisation of VRoid output**
- Reduce polygons in VRoid Studio first (per-section sliders). Hair, hair smoothness and outfit dominate the polycount. Then, in Blender, delete meshes hidden under clothes (the guide used the CATS plugin). — [knbyo VRoid optimisation guide](https://knbyo.neocities.org/posts/vroid-vrchat-optimisation-guide)
- VRoid uses many transparent textures, which may cause heaviness in some apps (CLIP STUDIO case). — [CLIP STUDIO TIPS: make VRoid VRM lighter](https://tips.clip-studio.com/en-us/articles/9053)
- Decimating meshes that carry blendshapes tends to break or distort the shape keys. That matters because VRoid facial expressions are blendshapes. — [itch.io post](https://itch.io/post/15324150); [knbyo guide](https://knbyo.neocities.org/posts/vroid-vrchat-optimisation-guide)
- Three.js runtime: `@pixiv/three-vrm` (MIT, v3) loads VRM with MToon, including a WebGPU `MToonNodeMaterial` (three r174+). — [pixiv/three-vrm](https://github.com/pixiv/three-vrm)

### Inferences
**Hybrid pipeline proposal (VRoid base + agent-driven Blender edits)**
1. **Human (VRoid Studio GUI, ~hours):** set body proportions with the sliders to match the three-view (head size, leg length, child/teen build). Pick or paint the face (eye shape, iris, brows, mouth) with VRoid's face/eye texture editors, design the hair with VRoid's hair tools, and set the outfit (summer clothes). Lower hair/outfit smoothness sliders, then export VRM 1.0 (or 0.x if a downstream tool needs it).
2. **Agent (bpy, headless, deterministic script):** import via the VRM Add-on API. Delete hidden body faces under clothes (by material/vertex-group masks). Decimate **only** non-blendshape meshes (outfit, hair), or reduce hair via VRoid settings instead. Merge/atlas materials. Apply transforms. Normalise scale (1 unit = 1 m) and pivot. Optionally adjust proportions numerically via bone scaling/shape keys with frozen values (.json). Recolour textures for variants. Re-export VRM (for three-vrm) or glTF. Render a fixed review sheet (front/side/back/3/4/face close-up) and run landmark/polycount assertions.
3. **Agent (Three.js side):** load with three-vrm, use MToon (or swap to MeshToonMaterial + BackSide-hull outline), verify in a headless browser screenshot from the same camera set.
4. **Human:** approve renders. Any face change goes back to step 1 (VRoid), not to the agent.
- Why this addresses the past failures: proportions come from VRoid's tested humanoid sliders (no broken silhouettes), the face/eyes/hair come from a tool built for anime faces, and the agent only performs **reversible, scripted, re-runnable** edits, so fixes stick by construction (re-run the pipeline from the VRM).
- Risk: VRoid characters have a recognisable "VRoid look". For distinctiveness, the human can paint custom eye/face textures and hair in VRoid, or later replace hair meshes with agent-generated curve-ribbon hair.
- Risk: VRoid default polycounts are reportedly high for mobile web (unverified here). Measure after export and budget.

### Gaps
- Could not read the official VRoid Studio Terms of Use (Articles 5 and 11) or the guidelines page directly (vroid.com blocked). Licensing statements are from search summaries of the official guidelines.
- No verified triangle count for a default VRoid export or for its "lightweight export" setting.
- Did not verify whether VRoid Studio v2.14 still offers the 2020 "lightweight export" (軽量化) options, or which hair/clothing reduction controls exist now.
- Did not verify the current VRM Add-on release number (the extensions site was blocked, and the GitHub releases section was not captured).

---

## Q6. Hybrid human + AI division of labour recommended by practitioners

### Takeaway
Practitioners converge on: **human decides look and judges renders (especially face/eyes/hair), AI executes repetitive, measurable, scripted work.** That AI work is blockouts, proportion adjustments to numeric specs, rigging/skinning setup, cleanup/optimisation, export, verification and render sheets. Faces and complex organics go to a purpose-built tool (VRoid), image-to-3D or the human.

### Cited Findings
- kawauchi_lab: the human did rough requirements, visual judgement and pointing out issues, and Claude Code did modeling and rigging. The author learned to define up front what views to show and to verify by coordinates/normals/vertices (via search summary). — [Zenn kawauchi_lab](https://zenn.dev/kawauchi_lab/articles/9901baf3166198)
- claude-3d-character-skill: separate maker and reviewer roles, with a reviewer in a fresh context and possibly from another model family. Pure script only for few-large-form characters, with complex assets (faces) routed to image-to-3D plus Blender cleanup. — [GitHub](https://github.com/droppedoutofcontext/claude-3d-character-skill)
- Commentators: Blender MCP handles scene setup, lighting and render triggers well. Detailed faces, eyes and hair need a dedicated generator or manual sculpting. One assessment says rigging is "not realistic with current MCP capabilities". This **conflicts** with the Zenn/gigno reports of agents producing rigs (search summary). — [MindStudio](https://www.mindstudio.ai/blog/claude-blender-mcp-real-world-performance); contradicted by [Zenn kawauchi_lab](https://zenn.dev/kawauchi_lab/articles/9901baf3166198) and [gigno blog](https://service.gigno.co.jp/blog/blender-ai-modeling)
- TimothyVang: even with sculpt and measure tools, face and front hair stay crude until shaped against reference pictures, and multi-view references plus iterative fitting are required. — [GitHub](https://github.com/TimothyVang/blender-character-skill)
- Ecosystem tools already automate the repetitive VRoid→Blender chores (bone renaming, material split/convert, physics, colliders), so the agent can call or replicate them. — [Malloc's VRoid Blender Tools](https://booth.pm/en/items/8828972); [VRM Export Pro](https://booth.pm/zh-cn/items/7909331)

### Inferences
**Recommended split for this user (synthesis):**

| Task | Owner | Why |
|---|---|---|
| Three-view sheet (front/side/back) with head-unit grid lines | Human (or AI image tool + human approval) | Defines the target. The quality of the reference image drives results (miimii note, TimothyVang). |
| Numeric spec (head count, eye line, widths) | AI drafts from the sheet, human approves | Turns taste into assertable numbers. |
| Face, eyes, brows, mouth, hair design | **Human in VRoid** (or human-painted textures) | Universal failure point for code. |
| Proportion adjustments, decimation, hidden-face deletion, material atlas, scale/transform fixes, export | **AI (bpy script)** | Deterministic, repeatable, verifiable. |
| Review render sheet + numeric checks (IoU, landmarks, tri count) | **AI** | Fixed cameras and assertions make fixes stick. |
| Accept/reject + numeric fix requests | Human (optionally a second-model reviewer) | Visual judgement remains human. |
| Three.js integration (three-vrm, MToon/toon + outline, spring bones) | AI | Code task. |

- For a pure-code fallback (no VRoid), restrict the art style to what code does well: 2.5–3-head chibi, simple low-poly forms, flat/toon shading, and **texture-drawn eyes and mouth** (decals). Build the head from an explicit, named-landmark vertex table, and keep all parameters in one JSON spec with assertions.

### Gaps
- No practitioner source gives time/cost comparisons between VRoid-hybrid and pure-code routes.
- No source tested Claude Code specifically on *editing* a VRoid export via bpy (agent-driven VRoid modification). The hybrid route is assembled from component evidence, not a documented end-to-end case.
