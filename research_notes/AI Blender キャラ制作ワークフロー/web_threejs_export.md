# Blender → Three.js pipeline for an anime/toon rigged character (as of 2 Dec 2026)

Scope: how to get a cel-shaded, outlined, rigged and animated protagonist from Blender (on Windows) into a Three.js web game, what "done" means for a web-ready character, and which export steps and checks an agent (Claude Code) can automate.

Version snapshot, checked 2 Dec 2026 on the npm and PyPI registries. These are the numbers to pin:

| Component | Latest version | Release date | Source |
|---|---|---|---|
| three (three.js) | 0.187.0 (r187) | 2026-10-30 | [npm registry: three](https://registry.npmjs.org/three) |
| @pixiv/three-vrm (+ -animation, -springbone, -materials-mtoon) | 3.6.1 | 2026-12-01 | [npm registry: @pixiv/three-vrm](https://registry.npmjs.org/@pixiv/three-vrm) |
| VRM Add-on for Blender / `bpy-vrm-format` (PyPI) | 4.10.5 | 2026-11-11 | [PyPI bpy-vrm-format](https://pypi.org/pypi/bpy-vrm-format/json), [GitHub releases](https://github.com/saturday06/VRM-Addon-for-Blender/releases) |
| Blender (`bpy` module on PyPI) | 5.3.0, released 2026-11-10; 5.2.5 and 4.5.17 got patches on 2026-11-24 | 2026-11 | [PyPI bpy](https://pypi.org/pypi/bpy/json) |
| @gltf-transform/cli | 4.5.1 | 2026-09-28 | [npm registry](https://registry.npmjs.org/@gltf-transform/cli) |
| gltfpack / meshoptimizer | 1.3.0 | 2026-09-25 | [npm registry](https://registry.npmjs.org/gltfpack) |
| gltf-validator (npm build of the Khronos validator) | 2.0.0-dev.3.10 | 2024-10-22 (old) | [npm registry](https://registry.npmjs.org/gltf-validator) |
| @playwright/test | 1.65.2 | 2026-12-01 | [npm registry](https://registry.npmjs.org/@playwright/test) |

---

## 1. Format choice: glTF/GLB vs VRM (0.x vs 1.0), three-vrm, MToon, spring bones, expressions, humanoid mapping, VRM Add-on compatibility

### Takeaway
For an anime protagonist with swaying hair or skirt and facial expressions, the best-supported route in Dec 2026 is **VRM 1.0**, exported from Blender with VRM Add-on for Blender 4.10.x and loaded with @pixiv/three-vrm 3.6.x. That route gives MToon cel shading with outlines, spring bones, expressions and humanoid retargeting, on both WebGLRenderer and WebGPURenderer. Animations do not belong inside the .vrm file. Ship them as separate .vrma files or as Mixamo/GLB clips that are retargeted at runtime.

### Cited Findings
**three-vrm (runtime)**
- The latest @pixiv/three-vrm is **3.6.1, published 2026-12-01**. Its npm peer dependency is `three >=0.137`. The sibling packages `@pixiv/three-vrm-animation`, `@pixiv/three-vrm-springbone` and `@pixiv/three-vrm-materials-mtoon` are also at 3.6.1 (2026-12-01) — [npm registry](https://registry.npmjs.org/@pixiv/three-vrm)
- v3.6.1 (01 Dec) notes: "**Breaking:** WebGPU `MToonNodeMaterial` now requires Three.js r174 or later". The outline width is now read from the green channel of `outlineWidthMultiplyTexture`, as the MToon 1.0 spec requires. `MToonNodeMaterial` now samples `shadingShiftTexture` and applies its scale. The Three.js dependency was bumped to r186 — [three-vrm releases](https://github.com/pixiv/three-vrm/releases)
- v3.6.0 (24 Nov 2026) added support for `VRMC_springBone_limit`, which limits spring bone angles. Its beta (29 Sep) said that spec is "expected to be ratified as 1.0". v3.5.0 (26 Feb 2026) made MToon honour `rimLightingMixFactor`, so some models look different. v3.4.5 (13 Jan 2026) fixed MToon shadow casting with SpotLight — [three-vrm releases](https://github.com/pixiv/three-vrm/releases)
- Conflict on the minimum version: the current README and v3.6.1 say MToonNodeMaterial needs **r174+**. Older docs and READMEs (3.5.x) said **r167+** — [README (npm, 3.6.1)](https://registry.npmjs.org/@pixiv/three-vrm); [older README 3.5.5](https://unpkg.com/@pixiv/three-vrm@3.5.5/README.md). Treat r174 as the floor and r186/r187 as the tested target.
- WebGPU usage, from the README: `import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes'`, then `new MToonMaterialLoaderPlugin(parser, { materialType: MToonNodeMaterial })`, passed as `new VRMLoaderPlugin(parser, { mtoonMaterialPlugin })`. "The NodeMaterial system of Three.js is still under development, so we may break compatibility with older versions of Three.js more frequently than other parts of three-vrm." The README's importmap pins `three@0.186.0` — [three-vrm README via npm](https://registry.npmjs.org/@pixiv/three-vrm)
- The official WebGPU example imports `three/webgpu`, creates `new THREE.WebGPURenderer()`, and after loading calls `VRMUtils.removeUnnecessaryVertices(gltf.scene)`, `VRMUtils.combineSkeletons(gltf.scene)`, `VRMUtils.combineMorphs(vrm)` and `VRMUtils.rotateVRM0(vrm)`. It uses `VRMUtils.deepDispose` when swapping models — [webgpu-dnd.html](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/webgpu-dnd.html)
- `VRMUtils` exports `combineMorphs`, `combineSkeletons`, `deepDispose`, `removeUnnecessaryJoints`, `removeUnnecessaryVertices` and `rotateVRM0` — [VRMUtils/index.ts](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/src/VRMUtils/index.ts)
- `combineMorphs` docs: "This function prevents crashes caused by the limitation of the number of morph targets, especially on mobile devices." `combineSkeletons` docs: "Each frame the bone matrices are computed for every skeleton. Combining skeletons reduces the number of calculations needed" — [three-vrm VRMUtils source](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/src/VRMUtils/combineMorphs.ts)
- `rotateVRM0`: "If the given VRM is VRM0.0, rotate the `vrm.scene` by 180 degrees around the Y axis." This means VRM 0.x and VRM 1.0 models face opposite directions in three.js — [rotateVRM0.ts](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/src/VRMUtils/rotateVRM0.ts)
- MToon outlines are produced by the loader. `MToonMaterialLoaderPlugin` has a "Generate outline" step that runs for any material whose `outlineWidthMode !== 'none'`. `MToonNodeMaterial` (WebGPU) has `isOutline`, `outlineWidthMode`, `outlineWidthFactor`, `outlineColorFactor`, `outlineLightingMixFactor` and `outlineWidthMultiplyTexture`, so the WebGPU path supports outlines too — [MToonMaterialLoaderPlugin.ts](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm-materials-mtoon/src/MToonMaterialLoaderPlugin.ts); [MToonNodeMaterial.ts](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm-materials-mtoon/src/nodes/MToonNodeMaterial.ts)

**VRM spec (1.0)**
- Required humanoid bones in VRM 1.0: **hips, spine, head, leftUpperLeg, leftLowerLeg, leftFoot, rightUpperLeg, rightLowerLeg, rightFoot, leftUpperArm, leftLowerArm, leftHand, rightUpperArm, rightLowerArm, rightHand**. Chest, upperChest, neck, eyes, jaw, toes, shoulders and fingers are optional. Humanoid bones must be unique. Non-humanoid nodes may sit between humanoid bones. Hips is the root of the hierarchy, under a non-humanoid root node. Humanoid bone scale must be positive, never zero — [VRMC_vrm-1.0 humanoid.md](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md)
- VRM 1.0 is a `.glb` saved with the `.vrm` extension, with `extensions.VRMC_vrm.specVersion = "1.0"`. It uses metric units "based on glTF coordinate-system-and-units". It works with KHR_materials_unlit, KHR_texture_transform, KHR_materials_emissive_strength, VRMC_materials_mtoon, VRMC_springBone and VRMC_node_constraint. **glTF animations and cameras are listed as unused.** The VRM 0.x "BlendShape" was renamed to "Expression". To move a model, move the glTF scene root, not only the Hips bone — [VRMC_vrm-1.0 README](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/README.md)

**VRM Add-on for Blender (authoring)**
- The README says it supports "**Blender 2.93 to 5.3**". On Blender 4.2+ it installs through Preferences (online) or as a downloaded extension zip (offline). Blender 2.93–4.1 use the project website download. It also ships as the PyPI package `bpy-vrm-format`. It configures MToon shaders and has tutorials for anime-style materials and animation — [VRM-Addon-for-Blender README](https://github.com/saturday06/VRM-Addon-for-Blender)
- Recent releases: v4.10.5 (11 Nov 2026) "support blender 5.3"; v4.10.4 (4 Nov 2026) sped up bone assignment and VRM1 expression previews; v4.10.0 (10 Oct 2026) added **experimental spring bone limits**, matching three-vrm 3.6.0's `VRMC_springBone_limit`; v4.10.1 and v4.10.2 fixed VRM0 and VRM1 import issues where expressions or blend shapes came unbound from the mesh — [VRM add-on releases](https://github.com/saturday06/VRM-Addon-for-Blender/releases)
- PyPI `bpy-vrm-format` 4.10.5 was uploaded 2026-11-11. It "provides the same API without requiring an installation of Blender itself" and is used with the `bpy` PyPI module. The sample script calls `bpy.ops.preferences.addon_enable(module="io_scene_vrm")` and assigns humanoid bones via `armature_data.vrm_addon_extension.vrm1.humanoid.human_bones.<bone>.node.bone_name = ...`. It sets meta via `armature_data.vrm_addon_extension.vrm1.meta.vrm_name/version` and exports with `bpy.ops.export_scene.vrm(filepath=...)`, checking for `{"FINISHED"}` — [PyPI bpy-vrm-format description](https://pypi.org/pypi/bpy-vrm-format/json)
- The `bpy` PyPI module's latest version is 5.3.0 (uploaded 2026-11-10) and requires Python `==3.13.*`. The 4.5.x and 5.2.x lines are still getting patch releases (4.5.17 and 5.2.5 on 2026-11-24) — [PyPI bpy](https://pypi.org/pypi/bpy/json)

### Inferences
- **Recommended format: VRM 1.0, not 0.x.** three-vrm has to rotate 0.x models (`rotateVRM0`) and flip axes for 0.x in the Mixamo retarget code. Community glTF-Transform tooling (vrm-transform) supports only VRM 1.0. Spring bone limits and other new features are 1.0 extensions.
- Pin `three@0.186.x` or `0.187.x` with `@pixiv/three-vrm@3.6.1`. That matches what three-vrm 3.6.1 was built and tested against (r186). Treat a three.js upgrade as a regression-test event when using `MToonNodeMaterial`.
- Use WebGLRenderer + `MToonMaterial` for the widest compatibility. Use WebGPURenderer + `MToonNodeMaterial` if the game already depends on TSL or WebGPU features. three-vrm supports both, so this choice is about the rest of the game, not the character.
- Plain glTF/GLB (no VRM) is still reasonable if the character needs no spring bones or expressions, or if you want gltfpack-style aggressive optimisation (see §3). In that case MToon, spring bones and the expression system have to be rebuilt by hand.
- On Windows, Blender 5.3 plus VRM add-on 4.10.5 is the newest supported pairing. Blender 4.5 LTS is a conservative fallback (both are inside the "2.93–5.3" range). The continued 4.5.x and 5.2.x patch releases suggest those are the maintained LTS lines (inference from release cadence, not confirmed).

### Gaps
- vrm.dev, vrm-addon-for-blender.info and extensions.blender.org were unreachable from this session. Not verified: the exact VRM 1.0 forward-axis wording (+Z for 1.0 vs −Z for 0.x is implied only by `rotateVRM0`), the expression preset name list (happy/angry/sad/relaxed/surprised, aa/ih/ou/ee/oh, blink, blinkLeft/Right, lookUp/Down/Left/Right, neutral is from background knowledge and needs checking against expressions.md), the add-on's full scripting API, and whether the add-on exports VRMA (its README lists only an "Animation" tutorial).
- For Blender 4.2+ extension installs, the module name for `addon_enable` (e.g. `bl_ext.blender_org.vrm` vs `io_scene_vrm`) was not verified. The PyPI sample uses `io_scene_vrm`.

---

## 2. Plain glTF toon route: what survives export, toon shading and outlines in Three.js, WebGL vs WebGPU

### Takeaway
The Blender glTF exporter writes only PBR metal/rough (Principled BSDF) and unlit materials. Toon node setups (Shader-to-RGB ramps, Solidify outline materials) do not survive as shaders. Rebuild the toon look in three.js with `MeshToonMaterial` and a nearest-filtered `gradientMap` (or a TSL/MToon material). Do outlines with `OutlineEffect` (WebGL only) or `ToonOutlinePassNode` (WebGPU), or bake an inverted-hull mesh. As of r187, WebGPURenderer is the actively developed renderer and falls back to WebGL2 automatically.

### Cited Findings
- glTF exporter material support: Principled BSDF maps to glTF metal/rough (Base Color, Metallic, Roughness, Normal, Emissive). Emission is also read from an Emission shader. Unlit uses `KHR_materials_unlit`, set up by mixing a camera ray rather than a custom group. Alpha mode is chosen automatically (Opaque, Mask, Blend), and Blend "may show visual artifacts". "Not all glTF readers support multiple UV maps or texture transforms." — [glTF-Blender-IO docs (scene_gltf2.rst)](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- The Blender manual (JA) says the exporter handles "Metal/Rough PBR (core glTF) and Shadeless (KHR_materials_unlit) materials". It also says quads and n-gons are triangulated automatically on export — [Blender manual (ja) scene_gltf2, via search snippet](https://docs.blender.org/manual/ja/3.5/addons/import_export/scene_gltf2.html) (docs.blender.org itself could not be fetched; snippet only)
- `OutlineEffect` (three.js addon, inverted-hull post-render): "Note that this class can only be used with WebGLRenderer. When using WebGPURenderer, use ToonOutlinePassNode." It uses BackSide ShaderMaterials. Defaults: `defaultThickness` 0.003, `defaultColor` [0,0,0], `defaultAlpha` 1.0, `defaultKeepAlive` false — [OutlineEffect.js source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/effects/OutlineEffect.js)
- `ToonOutlinePassNode` (WebGPU/TSL): constructor `(scene, camera, colorNode, thicknessNode, alphaNode)`, with defaults color black, thickness 0.003, alpha 1. It draws a BackSide outline material with extruded positions **only for objects whose material is `MeshToonMaterial` or `MeshToonNodeMaterial`**, then draws the original. Usage: `postProcessing.outputNode = toonOutlinePass(scene, camera)` on a RenderPipeline. Thickness is per-pass, not per-vertex (a TODO in the code) — [ToonOutlinePassNode.js source](https://raw.githubusercontent.com/mrdoob/three.js/dev/src/nodes/display/ToonOutlinePassNode.js)
- WebGPURenderer: "This renderer is the new alternative of `WebGLRenderer`... By default, the renderer tries to use a WebGPU backend if the browser supports WebGPU. If not, `WebGPURenderer` falls backs to a WebGL 2 backend". There is a `forceWebGL` option, and on fallback it warns "WebGPU is not available, running under WebGL2 backend." — [WebGPURenderer.js source](https://raw.githubusercontent.com/mrdoob/three.js/dev/src/renderers/webgpu/WebGPURenderer.js)
- three.js release activity: r187 (npm 2026-10-30) added many WebGPURenderer fixes. r186 added `compileComputeAsync()`, a DirectRenderPipeline and depth-only render targets. r185 added WebXR support to WebGPURenderer. WebGLRenderer is still maintained: r187 added FrustumArray and `getProgramVariant()`, r186 added SunLight with cascaded shadow maps. r186 warns that PCFSoftShadowMap was removed. r187 removed code deprecated in r177 — [three.js releases](https://github.com/mrdoob/three.js/releases). Minor date conflict: GitHub shows r186 on 24 Sep and r185 on 01 Jul, while npm shows 0.186.0 on 2026-09-08 and 0.185.0 on 2026-06-25 — [npm registry](https://registry.npmjs.org/three)
- The gradient map controls the look of MeshToonMaterial. A small ramp texture with nearest-neighbour filtering keeps the bands hard (third-party tutorial) — [salivity three.js cel shading](https://salivity.github.io/three.js/article/three-js-cel-shading-with-meshtoonmaterial)
- Inverted-hull basics: render the mesh again, slightly enlarged, with front faces culled and coloured black (third-party) — [masterallarts Three.js From Zero s4-09](https://masterallarts.pages.dev/learn/threejs-from-zero/s4-09-stylized-npr/)
- `KTX2Loader.detectSupportAsync()` is deprecated since r181: "Use `detectSupport()` and `await renderer.init();` when creating the renderer." This matters for WebGPU init order — [KTX2Loader.js source](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/loaders/KTX2Loader.js)

### Inferences
- **What to tell the modelling agent for the plain-glTF route:**
  - Use Principled BSDF with a Base Color texture only, plus Emission where needed. Metallic should be 0 and Roughness 1. Put the toon look into the texture: painted shade areas, or a separate "shade color" texture stored as an extra or as a second material slot.
  - Don't rely on Shader-to-RGB, ColorRamp lighting or Solidify-outline material tricks reaching the web.
  - At load time, traverse the scene and swap each `MeshStandardMaterial` for a `MeshToonMaterial` that keeps `map`, adding a shared 3–5 step `gradientMap` (NearestFilter, no mipmaps).
- **Outline options, ranked for this project:**
  1. MToon outline via VRM: per-material width and colour, width-mask texture, and it works on both WebGL and WebGPU.
  2. `ToonOutlinePassNode` (WebGPU) or `OutlineEffect` (WebGL). Zero authoring cost, but one global thickness, and the pass only applies to MeshToon materials.
  3. Baked inverted hull from Blender (Solidify + flipped normals + black backface-culled material). It exports as real geometry, so it roughly doubles triangles and adds a draw call. If baked, use a separate material with `side: BackSide` in three.js, because glTF has no "backface-only" flag; glTF `doubleSided=false` culls back faces, which is the opposite of what a hull needs.
- Outline thickness in all three.js approaches above is clip-space or screen-relative and scaled by `pos.w`. Test it at gameplay camera distances, not only in a close-up turntable.
- `KHR_materials_unlit` loads as `MeshBasicMaterial` in three.js. That works for a flat-colour anime look without lighting, but loses the cel shadow band.

### Gaps
- threejs.org docs were unreachable. The exact `MeshToonNodeMaterial` API and an official TSL inverted-hull example were not retrieved.
- No source found on whether the Blender glTF exporter (5.3) now carries any NPR or "Line Art" data. A three.js forum post mentions an in-progress effort to export lines to glTF, but it is old and unverified — [discourse thread](https://discourse.threejs.org/t/i-wanna-render-a-3d-model-with-lines/23415).
- WebGPU browser availability in Dec 2026 was not verified this session. Background knowledge (unverified here): Chrome/Edge since 113 (2023), Safari 26 (2025), Firefox 141 on Windows (2025), with mobile coverage still uneven. Rely on WebGPURenderer's WebGL2 fallback.

---

## 3. Budgets for web/mobile, compression (Draco / meshopt / KTX2) and tools (gltf-transform, gltfpack), file size targets

### Takeaway
No official three.js or VRM "character budget" exists. The most concrete public numbers come from VRChat's mobile performance ranks (7.5k / 10k / 15k / 20k triangles), plus "avoid textures >1K on Android". For VRM files, **do not run gltfpack**: it discards VRMC_* extensions. Plain glTF-Transform also skips unregistered extensions. Use VRM-aware tooling (mrxz/vrm-transform, VRM 1.0 only), or compress only textures and meshes in ways that keep the extensions.

### Cited Findings
- VRChat mobile triangle thresholds: **Excellent 7,500 / Good 10,000 / Medium 15,000 / Poor 20,000**. Mobile thresholds are stricter than PC. PC texture-memory thresholds are 40 / 75 / 110 / 150 MB — [VRChat wiki: Avatar Performance Ranking](https://wiki.vrchat.com/wiki/Avatar_Performance_Ranking) (the official creators.vrchat.com page could not be fetched)
- VRChat Android guidance: "Large textures over 1k are the primary culprit of high memory usage." Crunch compression reduces download size, not memory — [VRChat Quest content optimization](https://creators.vrchat.com/platforms/android/quest-content-optimization) (search snippet)
- An academic paper (IOS Press) states that three-vrm "suffers from serious performance problems" in the browser and proposes optimisations — [IOS Press ATDE221162](https://ebooks.iospress.nl/volumearticle/62266) (abstract only; details not retrieved)
- **gltfpack**: optimises for the vertex cache, quantizes (`KHR_mesh_quantization`, three.js r111+), merges meshes to cut draw calls, and resamples animations. `-c`/`-cc` use `EXT_meshopt_compression` (three.js r122+ via `GLTFLoader.setMeshoptDecoder`). `-cz` uses `KHR_meshopt_compression`. `-tc` gives KTX2/BasisU and `-tw` gives WebP. `-kn` keeps named nodes, `-km` keeps materials, `-ke` keeps extras. **"gltfpack does not support vendor-specific extensions or custom extensions... Unknown extension nodes are discarded from the output."** Draco is not supported. Morph target names in `extras.targetNames` are kept — [gltfpack README (npm 1.3.0)](https://registry.npmjs.org/gltfpack)
- **glTF Transform CLI 4.5.1** has commands including `inspect`, `validate`, `optimize`, `draco`, `meshopt` ("compresses geometry, morph targets, and keyframe animation"), `quantize`, `weld`, `simplify`, `join`, `palette`, `resize`, `etc1s`, `uastc`, `webp`, `avif`, `resample` and `prune`. Example: `gltf-transform optimize input.glb output.glb --texture-compress webp` — [glTF-Transform CLI README](https://raw.githubusercontent.com/donmccurdy/glTF-Transform/main/packages/cli/README.md); [cli.ts command list](https://raw.githubusercontent.com/donmccurdy/glTF-Transform/main/packages/cli/src/cli.ts)
- glTF-Transform writes extensions only if they are registered with the I/O object; unregistered extensions are skipped (changelog). The reader only creates extensions from the registered set — [glTF-Transform CHANGELOG](https://www.github.com/donmccurdy/glTF-Transform/blob/main/CHANGELOG.md); [reader.ts](https://raw.githubusercontent.com/donmccurdy/glTF-Transform/main/packages/core/src/io/reader.ts)
- **mrxz/vrm-transform** (work in progress) is a set of glTF-Transform extensions and functions for **VRM 1.0 only** (convert 0.0 first). It supports VRMC_vrm, MToon, node_constraint and springBone. It does not support springBone_extended_collider, hdr_emissiveMap or vrm_animation. Functions: `combineSkins`, `pruneMorphTargets`, `pruneSolidMToonTextures`, `pruneSpringBones`, `pruneVrmVertexAttributes`, `optimizeThumbnail` and `compressTexturesKTX2` — [vrm-transform](https://github.com/mrxz/vrm-transform). A separate npm package, `gltf-transform-vrm-extensions`, exports `VRMC_VRM_EXTENSIONS` for registration — [pkgstats listing](https://www.pkgstats.com/pkg:gltf-transform-vrm-extensions) (not verified in depth)
- three.js GLTFLoader (dev branch) handles `EXT_meshopt_compression`, **`KHR_meshopt_compression`**, `KHR_draco_mesh_compression`, `KHR_texture_basisu`, `EXT_texture_webp`, `KHR_mesh_quantization`, `KHR_texture_transform` and `KHR_materials_unlit`. Decoders are attached with `setDRACOLoader`, `setKTX2Loader` and `setMeshoptDecoder` — [GLTFLoader.js (dev)](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/loaders/GLTFLoader.js)
- `KTX2Loader` usage: `loader.setTranscoderPath('examples/jsm/libs/basis/'); loader.detectSupport(renderer);`. It transcodes Basis Universal to a GPU format the device supports — [KTX2Loader.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/loaders/KTX2Loader.js)
- Blender's own glTF exporter (main branch, `bl_info` 5.4.23, requires Blender 5.3.0) now has `export_meshopt_compression_enable` + `export_meshopt_extension` (EXT_ or KHR_meshopt_compression), `export_use_ktx_compression`, `export_compressed_images_type` (WEBP/KTX2) and Draco options (`export_draco_mesh_compression_level` default 6, position quantization 14, normal 10, texcoord 12) — [glTF-Blender-IO __init__.py (main)](https://raw.githubusercontent.com/KhronosGroup/glTF-Blender-IO/main/addons/io_scene_gltf2/__init__.py)

### Inferences
- **Proposed budget for the protagonist.** These are heuristics derived from the VRChat mobile tiers and three-vrm's mobile warnings, not an official standard:
  - **10k–20k triangles** in total, including the outline hull if one is baked (aim ≤15k for "good on mid-range phones"). A close-up-only hero could go to ~30k on desktop.
  - **1 skinned mesh** after `combineSkeletons`. Body, hair, face and clothes can stay separate meshes in Blender, but should share one armature.
  - **Up to ~60–75 deform bones** for the humanoid, plus **≤~40–60 spring-bone joints** for hair and skirt. Spring bones cost CPU every frame; vrm-transform's `pruneSpringBones` targets this.
  - **2–4 materials** (e.g. skin/body, face/eyes with alpha-cutout, hair, outfit). Outlines double draw calls for outlined materials.
  - **Textures:** 1–3 maps at **1024² (mobile) to 2048² (desktop)**. Use base colour plus optional shade/emission, avoid normal and roughness maps for a cel look, and use power-of-two sizes. Ship KTX2: ETC1S for colour, UASTC for anything precise.
  - **Morph targets:** only the expressions actually used (~15–25), with sparse accessors. Call `combineMorphs` at runtime.
  - **Skin influences:** ≤4 per vertex. This is the exporter default, `export_influence_nb=4`.
  - **Transfer size:** about **≤3–5 MB .vrm/.glb** with textures, and ≤200–500 KB per animation clip after meshopt/resample.
- **Compression choice:**
  - Plain GLB character with animations and morph targets: meshopt (gltfpack `-cc`, or `gltf-transform meshopt`) beats Draco, because meshopt also compresses morph targets and animation, and gltfpack can't do Draco anyway. Add KTX2 textures.
  - VRM: avoid gltfpack. Either compress textures inside Blender before export (downscale to 1K, JPEG/WebP-compatible settings), or post-process with vrm-transform (KTX2 + pruning) and re-validate that the VRMC_* extensions are still present.
- Check whether the three-vrm loader path tolerates `KHR_mesh_quantization` and meshopt-compressed .vrm files before committing. It should, because three-vrm sits on GLTFLoader, but this was not verified.

### Gaps
- No authoritative "web game character budget" from three.js, Khronos or the VRM Consortium was found. The numbers above are inferences.
- The official VRChat mobile limits for bones, materials and texture memory could not be fetched (creators.vrchat.com blocked).
- Whether VRM Add-on 4.10.x applies texture compression, or keeps KTX2 and meshopt on export, is unknown.
- three.js WebGL skinning limits (bone texture vs uniforms) and the morph-target count limits on WebGPU were not verified this session.

---

## 4. Animations: Mixamo retargeting, Blender NLA/Actions → glTF animations, AnimationMixer, VRMA, root motion

### Takeaway
A .vrm file is not meant to carry animations; the VRM 1.0 spec lists glTF animations as unused. Animate the protagonist with separate **.vrma** files (via `@pixiv/three-vrm-animation`), or retarget **Mixamo FBX at runtime** with three-vrm's official `loadMixamoAnimation` example, then drive everything with `THREE.AnimationMixer` and call `vrm.update(dt)` afterwards. For a plain GLB route, export one Blender Action per clip (`export_animation_mode='ACTIONS'`), use in-place clips, and move the character's root in game code.

### Cited Findings
- VRM 1.0 lists glTF `animations` and `cameras` as unused. Move the model by moving the glTF scene root, not only Hips — [VRMC_vrm-1.0 README](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/README.md)
- three-vrm-animation example flow:
  - `loader.register(parser => new VRMAnimationLoaderPlugin(parser))`
  - `gltf.userData.vrmAnimations[0]`
  - `const mixer = new THREE.AnimationMixer(vrm.scene)`
  - `const clip = createVRMAnimationClip(vrmAnimation, vrm)`
  - each frame: `mixer.update(dt)` then `vrm.update(dt)`
  - `VRMLookAtQuaternionProxy(vrm.lookAt)` for lookAt tracks

  Package `@pixiv/three-vrm-animation` 3.6.1 (2026-12-01) — [three-vrm-animation dnd example](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm-animation/examples/dnd.html); [npm](https://registry.npmjs.org/@pixiv/three-vrm-animation)
- Official Mixamo → VRM runtime retarget (`examples/humanoidAnimation/loadMixamoAnimation.js` + `mixamoVRMRigMap.js`):
  - Loads the FBX with FBXLoader and takes the clip named `'mixamo.com'`.
  - Maps `mixamorig*` names to VRM humanoid bones and targets `vrm.humanoid.getNormalizedBoneNode(...)`.
  - Converts each rotation as parent rest world rotation × track rotation × inverse rest world rotation.
  - Scales the hips position track by `vrmHipsHeight / motionHipsHeight`, using `vrm.humanoid.normalizedRestPose.hips.position[1]`.
  - Negates X/Z components for VRM 0.x (`metaVersion === '0'`).

  [loadMixamoAnimation.js](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/humanoidAnimation/loadMixamoAnimation.js)
- Blender glTF exporter animation options (main branch):
  - `export_animation_mode`: ACTIONS (default), ACTIVE_ACTIONS, BROADCAST, NLA_TRACKS, SCENE.
  - `export_merge_animation`: ACTION (default), NLA_TRACK, NONE.
  - `export_force_sampling=True`, `export_sampling_interpolation_fallback` (LINEAR/STEP), `export_frame_step=1`, `export_optimize_animation_size=True`.
  - `export_def_bones=False`; when enabled it "exports only deform bones and bakes their animation".
  - `export_anim_single_armature=True`, `export_reset_pose_bones=True`, `export_bake_animation=False`.
  - `export_negative_frame` (SLIDE/CROP), `export_anim_slide_to_zero=False`, `export_rest_position_armature=True`.

  [__init__.py](https://raw.githubusercontent.com/KhronosGroup/glTF-Blender-IO/main/addons/io_scene_gltf2/__init__.py)
- Exporter docs: "Do not sample animation can lead to wrong animation export". Only Actions and Active Actions modes handle non-sampled animation. "Remove Armature Object" fails with multiple root bones. "Export all Armature Actions" doesn't support multiple armatures. "Bake All Objects Animations" is useful for constrained objects — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- A Japanese article (note, by npaka) covers testing VRMA after its official release with three-vrm — [【VRMA正式リリース】 three-vrm による VRMアニメーション を試す](https://note.com:443/npaka/n/nf632f283f89a) (search result only; note.com could not be fetched)

### Inferences
- **Recommended setup:**
  - The VRM character holds no animations.
  - Keep a library of `.vrma` clips: idle, walk, run, jump, wave, swim and fishing-cast for a summer game. Author them in Blender with the VRM add-on (if its VRMA export is confirmed), or convert from Mixamo.
  - Alternatively, load Mixamo FBX "In Place" clips through `loadMixamoAnimation`.
  - Crossfade with `AnimationAction.crossFadeTo`. Facial expressions are driven by `vrm.expressionManager.setValue()`, not baked into the clips.
- **Root motion:** three.js `AnimationMixer` has no built-in root-motion extraction. Use "In Place" Mixamo clips, or strip the X/Z translation from the hips track and keep Y for bobbing. Move `vrm.scene` (the scene root) in game code, as the VRM spec advises.
- **Plain GLB route:**
  - One Action per clip, named exactly as the game expects (e.g. `Idle`, `Walk`, `Run`).
  - `export_animation_mode='ACTIONS'`, `export_def_bones=True` (drops IK and control bones), `export_force_sampling=True`, `export_optimize_animation_size=True`.
  - Use NLA tracks only if you need several objects (armature + shape keys) grouped into one clip (`NLA_TRACKS` + `export_merge_animation='NLA_TRACK'`).
- Resample and compress animations afterwards (`gltf-transform resample` + `meshopt`) for plain GLB. For .vrma files, confirm that the tool keeps `VRMC_vrm_animation`; vrm-transform does not support it.

### Gaps
- The VRM add-on's VRMA import/export status and its API in 4.10.x were not confirmed (docs site blocked).
- No 2026 source compares Blender-side Mixamo retargeting tools (Rokoko, Auto-Rig Pro, Blender 5.x built-ins) with three-vrm's runtime retarget.
- three-vrm-animation's handling of hips translation (root motion) inside VRMA clips was not verified.

---

## 5. Automated validation the agent can run (glTF-Validator, gltf-transform inspect, headless Three.js/Playwright, scale/axis/transforms/normals/manifold/UV checks)

### Takeaway
Validation should be a scripted gate with three stages, each able to fail the build:
- **(a) Blender-side bpy checks** before export: transforms, scale, weights, non-manifold, UVs, counts.
- **(b) File-level checks** after export: Khronos glTF-Validator (npm `gltf-validator`, muting `UNSUPPORTED_EXTENSION` for VRMC_*), plus `gltf-transform inspect` for counts and sizes.
- **(c) Render-level checks**: a Playwright-driven three.js test page that loads the .vrm/.glb, asserts the bounding box, facing, animation and expression lists and a clean console, and saves turntable screenshots for diffing or visual review.

### Cited Findings
- `gltf-validator` (npm; the official Khronos glTF Validator compiled from Dart to JS) provides `validator.validateBytes(new Uint8Array(asset), { uri, maxIssues, ignoredIssues: ['UNSUPPORTED_EXTENSION'], onlyIssues, severityOverrides: { ACCESSOR_INDEX_TRIANGLE_DEGENERATE: 0 }, externalResourceFunction })` and returns a JSON report. Its latest version is 2.0.0-dev.3.10 (2024-10-22), so it is old but still the official build — [gltf-validator README (npm)](https://registry.npmjs.org/gltf-validator)
- The glTF-Transform CLI has `inspect` ("Inspect contents of the model") and `validate` ("Validate model against the glTF spec") — [cli.ts](https://raw.githubusercontent.com/donmccurdy/glTF-Transform/main/packages/cli/src/cli.ts)
- @playwright/test latest is 1.65.2 (2026-12-01) — [npm registry](https://registry.npmjs.org/@playwright/test)
- WebGPURenderer can be forced onto WebGL2 with `forceWebGL: true`. This helps for headless CI, where WebGPU adapters may be missing — [WebGPURenderer.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/src/renderers/webgpu/WebGPURenderer.js)
- VRM structural requirements to assert: the 15 required humanoid bones, unique humanoid bones, positive non-zero scale on humanoid bones, and metric units — [humanoid.md](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md); [VRMC_vrm-1.0 README](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/README.md)
- Exporter defaults to assert in the export script: `export_yup=True` (glTF +Y up), `export_apply=False`, `export_influence_nb=4`, `export_all_influences=False`, `export_leaf_bone=False`, `export_texcoords=True`, `export_normals=True`, `export_tangents=False` — [__init__.py](https://raw.githubusercontent.com/KhronosGroup/glTF-Blender-IO/main/addons/io_scene_gltf2/__init__.py)

### Inferences
These are concrete recipes for the agent. The bpy operator names are standard Blender API, but where marked "(verify)" they were not re-checked this session.

**(a) bpy pre-export gate.** Run headless on Windows with `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b char.blend --python check_export.py -- --out build/`, or with `pip install bpy==5.3.0 bpy-vrm-format` on Python 3.13. Checks:
- Every mesh and the armature has `matrix_world` scale (1,1,1) and rotation 0 (transforms applied). The armature object is at the origin.
- The character's total height, from the evaluated bounding box, is in the expected metres range, e.g. 1.45–1.70 m for a teen protagonist. This catches the cm-vs-m (×100) error.
- The character faces the expected axis: Blender −Y front, which becomes glTF/three.js +Z after the Y-up conversion. That is the VRM 1.0 convention implied by `rotateVRM0` (verify).
- Zero non-manifold edges on body meshes (`bmesh`: `[e for e in bm.edges if not e.is_manifold]`). Hair cards and open meshes need an allow-list.
- No loose vertices and no zero-area faces.
- Normals: no flipped faces. Compare `bmesh` face normals against the outward direction from the mesh centroid as a heuristic. Custom split normals are allowed.
- Exactly 1 UV map per mesh (`len(mesh.uv_layers)==1`), named consistently. Check UV bounds in 0–1 and island overlap with `bpy.ops.uv.select_overlap()` (verify), with mirrored or overlapped islands allow-listed.
- Weights: every vertex has ≥1 deform weight, ≤4 influences, normalized sum ≈1. No vertex groups for non-deform bones.
- Shape keys: the expected set exists (`Basis` + expression keys), and no non-armature modifiers remain on meshes with shape keys (see §6).
- Counts are under budget (triangles, deform bones, materials, texture dimensions ≤2048 and power of two).
- Every material is Principled BSDF or MToon (VRM add-on) with no unsupported nodes on the export path.
- Images are packed or relative.

**(b) Post-export file gate (Node).**
- `gltf-validator`: zero errors, warnings reviewed, `UNSUPPORTED_EXTENSION` ignored only for `VRMC_*`.
- `gltf-transform inspect build/char.vrm --format md`: assert vertex, triangle, texture and animation counts, plus file size ≤ target.
- Check that `extensionsUsed` still includes `VRMC_vrm`, `VRMC_springBone` and `VRMC_materials_mtoon` after any optimisation step. This is critical because gltfpack and glTF-Transform drop unknown extensions.

**(c) Render gate (Playwright + Vite test page).**
- Load the model with `GLTFLoader` + `VRMLoaderPlugin` (+ KTX2/meshopt decoders) and assert all of the following:
  - no console errors or warnings
  - `gltf.userData.vrm` exists and `vrm.meta.metaVersion === '1'`
  - `vrm.humanoid.getNormalizedBoneNode('hips')` is not null, and the same for each required bone
  - `Box3().setFromObject(vrm.scene)` height is in range and min.y ≈ 0 (feet on the ground)
  - the expression names list matches the spec
  - after `mixer.update` on the walk clip, hips moves only within the expected range (in-place)
- Capture front, side, back and 3/4 screenshots, then a few frames of idle and walk with spring bones settling. Compare against baselines, for example with a pixel-diff threshold, or have Claude review the images.
- Run once with WebGLRenderer + MToonMaterial and once with WebGPURenderer (`forceWebGL` in CI) + MToonNodeMaterial.

**Definition of done for the web-ready protagonist (proposed):**
1. A VRM 1.0 `.vrm` passes gltf-validator (0 errors) and the VRM checks: 15 required bones and expressions present.
2. The model is 1 unit = 1 m, the correct height, feet at y=0, facing +Z in three.js without `rotateVRM0`.
3. Budgets are met (§3) and the file is under the size target.
4. MToon shade and outline look correct on both renderers at gameplay distance.
5. Spring bones are stable at 30 and 60 fps with no explosions after teleporting (call `vrm.springBoneManager.reset()` after teleports, verify).
6. All required clips (.vrma or retargeted Mixamo) play in place without foot sliding, beyond what root motion compensates.
7. Turntable screenshots are approved.
8. The source `.blend` and the export script are versioned so the pipeline can be re-run.

### Gaps
- No official "VRM validator" CLI was found or verified this session. A VRM 1.0 validator is referenced by community docs, but its availability and its CLI were not checked.
- `gltf-validator` npm has not been updated since Oct 2024. Whether newer Khronos extensions (e.g. `KHR_meshopt_compression`) trigger unsupported-extension warnings was not verified.
- WebGPU availability in headless Chromium in CI (Playwright) was not verified.

---

## 6. Blender-side export automation via bpy (export_scene.gltf / export_scene.vrm) and common pitfalls

### Takeaway
Both exports can be scripted end to end: `bpy.ops.export_scene.gltf(...)` with explicit `export_*` parameters, and `bpy.ops.export_scene.vrm(filepath=...)` from the VRM add-on or the pip `bpy-vrm-format`. The biggest pitfalls:
- Shape keys are dropped whenever "Apply Modifiers" is on.
- Unapplied object scale.
- Extra UV maps.
- Alpha-blend sorting.
- Toon and outline node setups that silently don't export.
- Optimisers that strip VRM extensions.

### Cited Findings
- Exporter parameter names, defaults and enums (glTF-Blender-IO main, `bl_info` 5.4.23, required Blender 5.3.0):
  - Format, transforms and geometry: `export_format` (GLB default, GLTF_SEPARATE, GLTF_EMBEDDED if allowed in prefs), `export_yup=True`, `export_apply=False`, `export_texcoords=True`, `export_normals=True`, `export_tangents=False`.
  - Materials, images and selection: `export_materials` (EXPORT/PLACEHOLDER/VIEWPORT/NONE), `export_image_format` (AUTO/JPEG/WEBP/NONE), `export_jpeg_quality=75`, `use_selection`, `use_visible`, `export_vertex_color` (MATERIAL/ACTIVE/NAME/NONE), `export_extras=False`.
  - Compression: the `export_draco_*` options, `export_meshopt_compression_enable`, `export_meshopt_extension`, `export_use_ktx_compression`, `export_image_add_compressed_images`, `export_compressed_images_type` (WEBP/KTX2).
  - Morph targets: `export_morph=True`, `export_morph_normal=True`, `export_morph_tangent=False`, `export_morph_animation=True`, `export_try_sparse_sk=True`.
  - Skinning and hierarchy: `export_skins=True`, `export_influence_nb=4`, `export_armature_object_remove=False`, `export_hierarchy_flatten_bones=False`, `export_leaf_bone=False`.
  - Other: `export_shared_accessors=False`, `export_gpu_instances=False`, `export_unused_textures=False`, `export_attributes=False`, `export_import_convert_lighting_mode` (SPEC/COMPAT/RAW).

  [__init__.py](https://raw.githubusercontent.com/KhronosGroup/glTF-Blender-IO/main/addons/io_scene_gltf2/__init__.py)
- Custom properties are exported only with the "Custom Properties" option and are written to `extras`. Animated custom properties are experimental. "Use Current Frame as Object Rest Transformations" sets the rest pose from the current frame, or from frame 0 when off. "Flatten Object/Bone Hierarchy" helps with non-decomposable TRS. UDIM textures must share one UV map — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- **Shape keys + Apply Modifiers:** the glTF exporter drops shape keys when "Apply Modifiers" and "Shape Keys" are both on. Developers call this a Blender API limitation; modifiers can't be applied while shape keys are kept. A v3.3 commit changed the exporter to read shape keys only when apply-modifiers is off (a crash fix), so the keys still aren't exported in that mode — [Blender issue #73724](https://projects.blender.org/blender/blender/issues/73724); [bf-extensions-cvs commit (2022-09)](https://lists.blender.org/pipermail/bf-extensions-cvs/2022-September/011129.html); [developer.blender.org T69622](https://developer.blender.org/T69622)
- Background mode: an old report (2020) said `bpy.ops.export_scene.gltf` could not be called in background mode — [T83188](https://developer.blender.org/T83188). It is historical; the VRM add-on's official sample calls `bpy.ops.export_scene.vrm` from a plain script and checks for `{"FINISHED"}` — [bpy-vrm-format](https://pypi.org/pypi/bpy-vrm-format/json)
- A community guide (Character Studio docs) shows headless batch VRM export (`blender -b file.blend --python script.py -- args`). It warned that material export misbehaved on Blender 4.0 at the time — [Character Studio: Preparing Assets](https://m3-org.github.io/characterstudio-docs/docs/Modders/process-avatars) (older guide; possibly outdated)
- gltfpack keeps morph target names only via `extras.targetNames` and discards unknown extensions — [gltfpack README](https://registry.npmjs.org/gltfpack)

### Inferences
**Reference export call (plain GLB), to give to the agent:**
```python
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', use_selection=False, use_visible=True,
    export_yup=True, export_apply=False,                # keep shape keys
    export_texcoords=True, export_normals=True, export_tangents=False,
    export_materials='EXPORT', export_image_format='AUTO',
    export_skins=True, export_influence_nb=4, export_def_bones=True, export_leaf_bone=False,
    export_morph=True, export_morph_normal=True, export_try_sparse_sk=True,
    export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
    export_optimize_animation_size=True, export_extras=True)
```
Check option availability in the installed Blender (e.g. via `bpy.ops.export_scene.gltf.get_rna_type().properties.keys()`) before passing meshopt or KTX options; they are confirmed only on the exporter's main branch.

**Pitfall list for the modelling agent's brief:**
1. Apply all object transforms (`bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)`) on meshes and the armature before skinning. Unapplied armature scale is the classic "character is 100× / tiny / twisted in three.js" bug.
2. Collapse Mirror, Subdivision and similar non-armature modifiers **before** creating shape keys. Otherwise you are forced to choose between modifiers and morph targets at export. Keep only the Armature modifier live.
3. Use one UV map per mesh. Remove extra or lightmap UVs. MToon and MeshToonMaterial expect the first UV set.
4. Alpha: use alpha clip (Mask) for eyelashes, hair tips and eye highlights. Reserve Blend for a few small materials, because sorting artifacts are a known issue.
5. Emission above 1.0 needs `KHR_materials_emissive_strength`. Keep anime eye highlights as base-colour painting or unlit cutouts instead.
6. A Solidify-based outline doesn't carry its "backface-only" material semantics into glTF. Either rely on MToon outlines (VRM) or the runtime outline passes, or bake and export the hull as its own mesh with a dedicated material, handled at load time (see §2).
7. Name bones consistently (`.L`/`.R`) and map them explicitly in the VRM humanoid panel or script. Leave control and IK bones non-deform and export with `export_def_bones=True` (plain GLB).
8. Never run gltfpack, or unregistered glTF-Transform pipelines, on `.vrm`. Re-assert `extensionsUsed` after every optimisation step.
9. Treat the export script as the single source of truth: it should check, export, validate and screenshot. The agent re-runs it after every modelling change.

### Gaps
- docs.blender.org (manual and API for 5.3) was unreachable, so the parameter list comes from the exporter's **main branch** source, which may be ahead of Blender 5.3's bundled exporter (especially the meshopt and KTX options).
- Whether the background-mode export issue (T83188) still matters in 5.3 was not re-verified. Modern pipelines generally run it headless, but this has not been confirmed here.
- The VRM add-on's `export_scene.vrm` options (e.g. export-only-selected, VRM 0.x vs 1.0 switch) were not retrieved because the scripting-API docs were blocked.

---

## 7. Japanese-community best practices (VRoid/VRM ecosystem, three-vrm on Zenn/Qiita)

### Takeaway
The Japanese ecosystem is centred on VRoid Studio → VRM → three-vrm, and pixiv maintains both three-vrm and VRoid. Practical write-ups found were mostly introductions (VRoid → Next.js display, three-vrm v1 migration, VRMA trials). No substantive 2026 Zenn or Qiita article on a Blender → three.js **toon/outline game pipeline** was found. Use the official three-vrm examples and guides as the reference, not old blog code.

### Cited Findings
- Zenn (naruya) is a first-hand account of adopting three-vrm as a lightweight VRM renderer by rewriting loader code from the official README. It used three-vrm '1.0.0', so it is old — [zenn.dev/naruya](https://zenn.dev/naruya/articles/e4642d817f77bf)
- Zenn (t_ponta) walks through exporting a VRoid Studio model as VRM and showing it in a Next.js app. It warns that each VRoid Hub model has its own usage conditions to check — [zenn.dev/t_ponta](https://zenn.dev/t_ponta/articles/f131defa22ce1f)
- A note article by npaka on trying VRMA with three-vrm after VRMA's official release — [note.com/npaka](https://note.com:443/npaka/n/nf632f283f89a) (could not be fetched)
- A Scrapbox memo on migrating to three-vrm v1 (VRM load), and one on building a VRM from scratch for "256fes" — [ke456memo #29](https://scrapbox.io/ke456memo/%2329_three-vrm_v1%E3%81%B8%E7%A7%BB%E8%A1%8C%E3%81%99%E3%82%8B%EF%BC%9AVRM%E3%83%AD%E3%83%BC%E3%83%89%E7%B7%A8); [ke456memo #22](https://scrapbox.io/ke456memo/%2322_256fes%E3%81%AB%E3%81%82%E3%82%84%E3%81%8B%E3%81%A3%E3%81%A6%E3%82%BC%E3%83%AD%E3%81%8B%E3%82%89VRM%E3%83%A2%E3%83%87%E3%83%AB%E3%82%92%E4%BD%9C%E3%81%A3%E3%81%A6%E3%81%BF%E3%82%8B)
- The vue-vrm wrapper's README requires `three >=0.184` and `@pixiv/three-vrm >=3.5`, which shows the 2026 baseline in community wrappers — [vue-vrm README](https://cdn.jsdelivr.net/npm/vue-vrm@0.1.1/README.md)
- three-vrm's official Mixamo example has Japanese code comments, e.g. 「親のレスト時ワールド回転 * トラックの回転 * レスト時ワールド回転の逆」 — [loadMixamoAnimation.js](https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/humanoidAnimation/loadMixamoAnimation.js)
- The VRM Add-on for Blender is developed by saturday06, with tutorials for anime-style (MToon) materials and animation. It is published on PyPI as `bpy-vrm-format` for Blender-less automation — [README](https://github.com/saturday06/VRM-Addon-for-Blender); [PyPI](https://pypi.org/pypi/bpy-vrm-format/json)

### Inferences
- Ecosystem practices to apply:
  - Use VRoid Studio-style material and mesh splits (face / body / hair / outfit) and the standard VRM expression set, so the character works with VRMA clips and any VRM tooling.
  - Prefer VRM 1.0.
  - Always copy loader code from the current three-vrm README and examples, because old Zenn and Qiita snippets target v0.x/v1/v2 APIs.
- A VRoid Studio base mesh, refined in Blender with the VRM add-on, is a realistic shortcut for Claude Code + Blender. Check the VRoid licence terms for game use if any VRoid Hub assets are used.

### Gaps
- note.com, vrm.dev and ics.media (Japanese technical sites) were unreachable, and Zenn/Qiita article bodies were not fetched in depth. No Japanese source with concrete polygon or texture budgets for VRM on the web was found.
- No Japanese article on combining three-vrm with TSL/WebGPU (`MToonNodeMaterial`) was found.
