# Claude Code x Blender harness: MCP bridges, headless bpy, visual feedback loop, Windows setup (as of 2026-12-02)

Research note: in this research environment many hosts would not resolve (blender.org, projects.blender.org, zenn.dev, dev.to, dev.classmethod.jp, academy.claude.com, strayspark.studio, aztech3d.com, saka2jp.vercel.app, service.gigno.co.jp). Facts about those pages come only from search-engine summaries and are marked "(search summary; page not fetched)". Facts from GitHub pages, PyPI JSON, and code.claude.com / platform.claude.com docs were read directly.

## 1. Which MCP servers / bridges exist for Blender, and what state are they in?

### Takeaway
As of December 2026 there are two main options. (a) The **official Blender Lab MCP server** (Blender 5.1+). It is the backend of Anthropic's "Blender connector" (April 28, 2026) and exposes Python execution, headless Python, screenshots of Blender areas or the whole window, and Blender API/manual search. (b) The community **"MCP for Blender"** (formerly ahujasid/blender-mcp, renamed Sept 16, 2026; PyPI `mcp-for-blender` 2.4.1 on 2026-12-01). It is very actively released and has more tools: execute code, a multi-angle `look` tool, asset libraries, and Tripo/Hunyuan3D/Rodin/Meshy generation. Both run arbitrary Python over an **unauthenticated localhost socket**. Smaller forks (soundkitchen, 6xvl) are experimental.

### Cited Findings
**Official Blender Lab MCP server**
- Blender Lab (Blender's experimental group) publishes an official MCP server, separate from the community add-on. Reported versions are 0.1.0 (Mar 24, 2026), 1.0.0 stable (Apr 27, 2026), and 1.0.3 (Sept 11, 2026, with fixes to the screen-capture tools). It requires Blender 5.1+ and powers the Claude Blender connector. Sources disagree on the default port (9886 vs 9876) and on the repo URL (blender_mcp vs blendermcp) — [StraySpark comparison](https://www.strayspark.studio/blog/official-blender-mcp-server-comparison-2026), [mcpplaygroundonline](https://mcpplaygroundonline.com/blog/blender-mcp-server), [Voyager](https://voyager.so/blog/blender-mcp) (search summary; pages not fetched)
- Blender's project page reportedly calls it **experimental** and warns that model-written code runs without guards — [blender.org/lab/mcp-server (via search summary)](https://www.blender.org/lab/mcp-server/) (search summary; page not fetched)
- Official tool list (from the repo's `readme_tools.rst`, per search summary):
  - execute Python in the connected Blender instance
  - a **headless variant** that runs Python in a background Blender process
  - screenshots of a **single Blender area** or the **entire Blender window**
  - a JSON description of the window layout, areas, active object and selection
  - full-text search over the bundled **Blender Python API reference** and the **Blender user manual**
  - Reported tool counts are 26 or 27 — [projects.blender.org readme_tools.rst](https://projects.blender.org/lab/blender_mcp/raw/branch/main/readme_tools.rst), [mcp.film](https://mcp.film/mcps/blender-lab-mcp/) (search summary; page not fetched)
- Add-on install, per search summary: either Edit > Preferences > Add-ons > Install from disk, or drag the add-on link into Blender and accept the lab.blender.org extension repository. The pip package is the server only. The add-on listens on localhost **port 9876** by default, and its `blender_manifest.toml` says Blender 5.1+ only — [aztech3d setup guide](https://aztech3d.com/en/guides/blender-official-mcp-setup/) (search summary; page not fetched)
- **Anthropic Blender connector**: released Apr 28, 2026, as one of 9 creative-tool connectors (Adobe CC, Blender, Autodesk Fusion, Ableton, etc.).
  - It is built on MCP, so other MCP clients, Claude Code among them, can use it.
  - Anthropic's tutorial reportedly lists **Claude Desktop + Blender 4.2 or later** and says Blender must run on the same machine.
  - Anthropic also joined the Blender Development Fund as a patron.
  - Sources: [9to5mac](https://9to5mac.com/2026/04/28/anthropic-releases-9-new-claude-connectors-for-creative-tools-including-blender-and-adobe/), [MacRumors](https://macrumors.com/2026/04/28/claude-creative-tool-connectors/), [Claude tutorial](https://claude.com/resources/tutorials/using-the-blender-connector-in-claude) (search summary; tutorial redirected to academy.claude.com, which was not reachable)
  - **Conflict:** the "4.2 or later" in the tutorial summary contradicts "5.1+" in the add-on manifest summary. Treat 5.1+ as the safe assumption.
- A Classmethod hands-on test (Claude Opus 4.7, Blender Lab MCP add-on v1.0.0) reported that `claude mcp list` showed blender as ✓ Connected, and that Claude Code needed a hand-written `.mcp.json` rather than the GUI connector directory — [Classmethod DevelopersIO](https://dev.classmethod.jp/en/articles/claude-blender-connector-desktop-and-code/) (search summary; page not fetched)
- One Japanese write-up documents connecting the official Blender MCP to Claude and building a classroom scene, with a "full record of stumbling points" — [Zenn: Blender公式MCPサーバーをClaudeに繋いで教室を作る](https://zenn.dev/shintama/articles/blender-official-mcp-claude) (title only; page not fetched)

**Community "MCP for Blender" (ahujasid)**
- The GitHub repo (now `ahujasid/mcp-for-blender`) has 36.8k stars, 3.4k forks and 291 commits. The PyPI package is now `mcp-for-blender`. **v2.4.0 changed the license to GPL-3.0**; 2.3.4 was the last MIT release — [GitHub README](https://github.com/ahujasid/blender-mcp)
- PyPI release history (read directly):
  - `mcp-for-blender` latest **2.4.1 (2026-12-01)**. Earlier releases: 2.4.0 (2026-11-29), 2.3.4 (2026-11-28), 2.3.3 and 2.3.2 (both 2026-11-26). Requires Python ≥3.10.
  - Old package `blender-mcp`: last version 2.0.0 (2026-09-16), summary "Renamed to mcp-for-blender. Installing this package installs it for you."
  - Source: [PyPI mcp-for-blender](https://pypi.org/project/mcp-for-blender/), [PyPI blender-mcp](https://pypi.org/project/blender-mcp/)
- 12 tools:
  - `execute_blender_code`: runs arbitrary Python in the live session
  - `look`: viewport, camera, **multi-angle**, or animation-strip views, plus renders and image files
  - `get_scene_info`: compact scene summary
  - `generate_3d`: **Tripo, Hunyuan3D, Hyper3D Rodin, Meshy**
  - `generate_gaussian_world`: World Labs splats, needs Blender 5.3+
  - `generate_image`: Nano Banana
  - `generate_video`: MiniMax
  - `search_assets` / `import_asset`: **Poly Haven, Sketchfab, Poly Pizza**
  - `get_addon_status`, `disable_telemetry`, `record_trajectory_feedback`
  - Some generators have a "Premium" option that works without your own API key — [GitHub README](https://github.com/ahujasid/blender-mcp)
- Requirements: Blender 3.0+ and Python 3.10+ — [GitHub README](https://github.com/ahujasid/blender-mcp)
- Config:
  - `BLENDER_HOST` (default localhost) and `BLENDER_PORT` (default **9876**), or `--port`
  - `BLENDER_MCP_SAFE_MODE=1` pre-checks scripts for risky operations, but the README says this "isn't a complete safeguard"
  - `DISABLE_TELEMETRY=true` turns off anonymous usage records; collection of prompts, code and screenshots is opt-in
  - Source: [GitHub README](https://github.com/ahujasid/blender-mcp)
- Security: the addon socket server has **no authentication or encryption**, so anyone who can reach the port can run code in Blender. Keep it on localhost. Save your work before code runs — [GitHub README](https://github.com/ahujasid/blender-mcp)
- Known issues:
  - The first command may fail, and later ones may work.
  - Run only one MCP client instance at a time.
  - Timeouts: break requests into smaller steps.
  - Poly Haven downloads freeze Blender because they run on the main thread.
  - Poly Pizza can fail behind a Cloudflare challenge.
  - Hunyuan3D needs the International (Pro) toggle for international Tencent accounts.
  - Source: [GitHub README](https://github.com/ahujasid/blender-mcp)

**Other community servers / forks**
- **soundkitchen/blender-mcp**: an independent fork of Blender Lab's `blender_mcp`, "deliberately small", GPL-3.0, 1 star, 230 commits. It runs via `uvx --from "git+https://github.com/soundkitchen/blender-mcp#subdirectory=mcp" blender-mcp` and installs its add-on with `blender-mcp install-addon` — [GitHub](https://github.com/soundkitchen/blender-mcp)
  - Its issues show it is adding `render_object_views_as_image` (multi-angle renders, PR #73) and `render_reference_comparison_as_image` (per-part diff vs. a reference photo, issue #55) — [Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70)
- **6xvl/blender-mcp**: about 270 (276) direct-dispatch tools covering inspect, mesh edit, rig + skin, animate, materials/UV, modifiers, and export (FBX/GLB/GLTF), plus "hang detection". It has a PowerShell installer and a "Windows quirks" section. MIT, 7 stars, 8 commits. **Auto-update is on by default with no opt-out**: it overwrites the add-on and server from `main` on every Blender start. Install via `irm|iex` — [GitHub](https://github.com/6xvl/blender-mcp)
- Many other GitHub forks of the ahujasid code exist (teamipc, marcelvictor020, Vitexus, KorwinTeo, azaj01) — [search results](https://github.com/teamipc/blender-mcp)

### Inferences
- For character work, the decisive features are code execution plus a reliable **multi-angle image return**. The ahujasid `look` tool has multi-angle views built in. The official server returns screenshots of areas or the window, so the agent must set up the views itself (e.g. via headless Python + render).
- The official server's **bundled API/manual search** helps against bpy-API hallucination and version drift (Blender 5.x changed APIs). That matters for the "fixes break other parts" problem only indirectly.
- License note for an indie game dev: ahujasid ≥2.4.0 is GPL-3.0. This affects redistributing the tool, not the generated .blend/.glb assets. Confirm with legal if bundling.
- Port collision risk: both the official add-on and ahujasid reportedly default to 9876. Do not enable both add-ons at once, or set a different port.
- The 6xvl auto-update-from-main design is a supply-chain risk. Avoid it on a main dev PC.

### Gaps
- Could not read the official blender.org/lab page or the projects.blender.org repo directly (DNS-blocked here). The exact latest official version, tool names, port, and the exact Claude Code `claude mcp add` command for the official server are unverified. The 1.0.3 / 26-27 tools / port figures come from third-party aggregators and conflict with each other.
- Blender version requirement for the Anthropic connector: 4.2+ per the tutorial summary vs 5.1+ per the add-on manifest. Unresolved.
- No first-hand data on stability/maintenance cadence of the official server after Sept 2026.

## 2. No-MCP alternative: Claude Code writes bpy scripts and runs Blender headless; also the `bpy` pip module

### Takeaway
Running `blender.exe -b --factory-startup --python-exit-code 1 -P script.py` from Claude Code's shell is a well-trodden, MCP-free pattern. Several published Claude Code skills are built around it, rendering a 4-angle contact sheet that Claude then reads as an image. It is reproducible, diffable and git-friendly, and needs no open socket. Its costs: no live viewport, slower per iteration (Blender starts each time), and no sculpt/paint brushes. `pip install bpy` gives Blender as a Python module (5.3.0, Python 3.13 only, Windows wheels available).

### Cited Findings
- MartinRapcan/blender-claude-skill is an Agent Skill for robust **headless** bpy scripts. It targets LLM failure modes: context-dependent operators failing headless, duplicate verts, flipped normals, wrong texture color spaces, version drift.
  - Recommended command: `blender -b --factory-startup --python-exit-code 1 -P scene.py`. `--factory-startup` ignores user prefs; `--python-exit-code 1` makes script errors fail loudly.
  - It ships `verify_render()`, which flags black, blown-out, flat, empty or cropped images, and `render_views()`, which makes a **4-angle contact sheet** so holes and flipped normals are visible. Claude views these renders and iterates.
  - Tested on Blender 5.0.1 and 5.2.3 LTS; 4.x unsupported. 3 stars. No Windows notes (uses Unix commands).
  - Source: [GitHub](https://github.com/MartinRapcan/blender-claude-skill)
- scenario-labs skills use `blender --background --factory-startup --python-exit-code 1 --python script.py` and note that **real sculpt and paint brushes need a live window**, so they are out of scope headless — [scenario-labs/skills blender README](https://github.com/scenario-labs/skills/blob/main/skills/dcc/blender/README.md) (search summary)
- EL4CTEO/blender-skills (Blender 5.2+/5.3) has a core skill covering bpy via MCP (live) **or** headless CLI, plus a separate rendering skill — [GitHub SKILL.md](https://github.com/EL4CTEO/blender-skills/blob/main/skills/blender-core/SKILL.md) (search summary)
- The official Blender Lab MCP also includes a **headless Python tool** that runs code in a background Blender process. This is a hybrid of the two approaches — [readme_tools.rst](https://projects.blender.org/lab/blender_mcp/raw/branch/main/readme_tools.rst) (search summary)
- `bpy` on PyPI (read directly):
  - latest **5.3.0 (2026-11-10)**; also 5.2.5 (2026-11-24) and 4.5.17 (2026-11-24)
  - `requires_python ==3.13.*`
  - wheels for `win_amd64`, `win_arm64`, `manylinux_2_28_x86_64` and macOS arm64
  - Source: [PyPI bpy](https://pypi.org/project/bpy/)
- Blender 5.3 was released Nov 10, 2026. Vulkan is the default backend on Windows (non-Arm) and Linux, and EEVEE got a major update — [Phoronix](https://phoronix.com/news/Blender-5.3-Released), [developer.blender.org 5.3 notes](https://developer.blender.org/docs/release_notes/5.3/core/), [AlternativeTo](https://alternativeto.net/news/2026/11/blender-5-3-adds-3d-gaussian-splats-vulkan-by-default-on-windows-linux-and-a-dlss-denoiser/) (search summary)

### Inferences
- **Pros of headless/no-MCP:**
  - Each iteration is a pure function: the build script plus parameters produce a .blend and PNGs.
  - The character can be rebuilt from scratch by script, which directly addresses "fixes break previously-good parts" when combined with git and per-part scripts or parameter files.
  - No open unauthenticated port.
  - Works with Claude Code's own Read tool for images, with no MCP image-size limits.
  - CI-able.
- **Cons:**
  - Startup overhead on every run.
  - No interactive viewport state, so the user cannot hand-tweak between agent steps unless the script loads a .blend.
  - No sculpt brushes.
  - Agent errors surface as tracebacks, which is fine with `--python-exit-code 1`.
- **MCP pros:**
  - Live scene, so the user can watch and nudge.
  - Fast incremental calls.
  - Built-in screenshot/`look` and asset/AI-generation integrations.
- **MCP cons:**
  - Live state drifts from any script. Incremental "patch" edits on a mutable scene are a plausible mechanism for regressions.
  - An unauthenticated socket.
  - Modal dialogs or main-thread downloads freeze it.
- **Hybrid (likely best fit):**
  - Keep a canonical `build_character.py` (or per-part modules + a `params.json`) in git.
  - Use MCP only for inspection and screenshots, or use headless entirely.
  - Always re-run the full build after edits.
- `bpy` pip is attractive for a Claude-Code-only pipeline, but it requires Python 3.13 exactly. On Windows use `uv venv --python 3.13` to avoid conflicts. It does not replace a GUI Blender for user review.

### Gaps
- Found no source confirming EEVEE background-render behavior specifically on Windows with Blender 5.3/Vulkan. Expected to work on a desktop session with a GPU, but unverified here. Workbench is the safest headless engine; this is an assumption, not sourced.
- Exact engine identifier strings in 5.x (`BLENDER_EEVEE` vs `BLENDER_EEVEE_NEXT`) not verified.
- No benchmark found comparing iteration time of MCP vs headless.

## 3. Registering an MCP server in Claude Code on Windows (claude mcp add, .mcp.json, uv/uvx, PowerShell, WSL)

### Takeaway
Use native Windows: install Claude Code with PowerShell `irm https://claude.ai/install.ps1 | iex` (or WinGet), install Git for Windows so the Bash tool works, and install uv via `winget install --id=astral-sh.uv -e`. Then `claude mcp add blender -- uvx mcp-for-blender` (community) or a hand-written `.mcp.json` (official Blender Lab). The common Windows failures are `uvx` not found, solved with the full path or a `cmd /c` wrapper, and Smart App Control blocking the uv launcher (OS error 4551). WSL is a poor fit because Blender's GUI and add-on socket live on the Windows side.

### Cited Findings
- Claude Code install, Windows PowerShell: `irm https://claude.ai/install.ps1 | iex`.
  - CMD: `curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd`.
  - WinGet: `winget install Anthropic.ClaudeCode`. WinGet installs **do not auto-update**; run `winget upgrade Anthropic.ClaudeCode`.
  - Requires Windows 10 1809+. Admin is not needed.
  - Source: [Claude Code setup docs](https://code.claude.com/docs/en/setup)
- Shell on native Windows:
  - With **Git for Windows**, the Bash tool uses Git Bash; set `CLAUDE_CODE_GIT_BASH_PATH` (e.g. `C:\\Program Files\\Git\\bin\\bash.exe`) in settings.json if it isn't found.
  - Without it, Claude Code uses the PowerShell tool.
  - WSL 2 is supported as an alternative; there you install and launch `claude` inside the WSL terminal.
  - Source: [Claude Code setup docs](https://code.claude.com/docs/en/setup)
- `claude mcp add` syntax: `claude mcp add [options] <name> -- <command> [args...]`. `--` separates Claude options from the server command. Short forms are `-t`/`-e`/`-s`. If `--env` directly precedes the name, the CLI misparses it, so put `--transport stdio` between them — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Scopes:
  - **local** (default, `~/.claude.json`, this project only)
  - **project** (`.mcp.json` in the repo root; committed; Claude Code asks for approval before using it in interactive sessions)
  - **user** (`~/.claude.json`, all projects)
  - `.mcp.json` format is `{"mcpServers": {"name": {"command":..., "args":[...], "env":{...}}}}` with `${VAR}` / `${VAR:-default}` expansion.
  - Source: [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Timeouts:
  - `MCP_TIMEOUT` sets the server startup timeout (e.g. `MCP_TIMEOUT=10000 claude`).
  - `MCP_TOOL_TIMEOUT` sets the tool timeout; a per-server `"timeout"` (ms) in `.mcp.json` overrides it, e.g. `600000`. Useful for long renders or AI-generation calls.
  - Check servers with `claude mcp list`, `claude mcp get <name>`, and `/mcp`.
  - Source: [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Windows stdio shutdown: Claude Code closes the server's stdin, then kills the process tree if it is still running after 300 ms. Before v2.1.296 it killed the tree immediately — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- The current MCP docs page (fetched 2026-12-02) no longer contains the older "use `cmd /c` for npx on native Windows" note; the only Windows-specific MCP text is the stdio shutdown behavior — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp) (direct grep of the page)
- ahujasid / MCP for Blender on Windows:
  - **One-line installer**: `irm https://www.mcp-for-blender.com/install.ps1 | iex`. It installs uv, configures MCP clients and installs the addon.
  - **Manual steps**:
    - Install uv with `winget install --id=astral-sh.uv -e`. Not `pip install uv`.
    - `uvx mcp-for-blender install-addon`, then enable the addon in Blender preferences.
    - **Claude Code:** `claude mcp add blender uvx mcp-for-blender`.
  - **Windows pitfalls and fixes**:
    - If GUI clients report `spawn uvx ENOENT`, use the full path to uvx or wrap with `cmd /c`.
    - If **Smart App Control** blocks the launcher (OS error 4551), use `py -m pip install mcp-for-blender` and `py -m blender_mcp install-addon`.
    - To avoid conda/pyenv conflicts, pin with `--python 3.11` and `UV_PYTHON_PREFERENCE=only-managed`.
  - Source: [GitHub README](https://github.com/ahujasid/blender-mcp)
- Community troubleshooting summaries:
  - Use `"command": "cmd", "args": ["/c", "uvx", "blender-mcp"]` when uvx isn't on PATH.
  - Clear a stale cache with `uv cache clean blender-mcp && uvx --refresh blender-mcp`.
  - A **modal dialog in Blender** (file picker, error popup) blocks the Python API.
  - Don't run `uvx blender-mcp` by hand; the client launches it.
  - Restart Claude Code after config changes and check `/mcp`.
  - Start the server from the add-on's N-panel tab (click Connect/Start).
  - Source: [mcp.so setup guide](https://mcp.so/blog/blender-mcp-claude-code-setup), [blendermcp.org](https://blendermcp.org/setup/claude), [abhishekpaul.dev](https://abhishekpaul.dev/tutorials/how-to-install-blender-for-claude-code) (search summary; pages not fetched; mixed ages, some still use the old `blender-mcp` package name)
- Docker for ahujasid needs `--network=host` and `BLENDER_HOST=localhost` on Linux — [GitHub README](https://github.com/ahujasid/blender-mcp)

### Inferences
- **Concrete Windows-native setup (synthesized from the sources above):**
  1. Install Blender 5.3 (or 5.2 LTS) from blender.org. Note the path, e.g. `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`, and add it to PATH or a `BLENDER_EXE` env var so headless scripts can call it.
  2. Install Git for Windows, then Claude Code via `irm https://claude.ai/install.ps1 | iex`. Run `claude --version` in a new terminal.
  3. `winget install --id=astral-sh.uv -e`, then open a new terminal so `uvx` is on PATH.
  4. Option A (community):
     - Run `uvx mcp-for-blender install-addon`.
     - Enable the add-on in Blender and start its server in the N-panel.
     - `claude mcp add --scope project blender -- uvx mcp-for-blender` writes it to `.mcp.json` so it is versioned with the project.
     - Set `DISABLE_TELEMETRY=true` via `-e` if you want no telemetry.
  5. Option B (official Blender Lab):
     - Install the add-on from the lab.blender.org extension repo (Blender 5.1+).
     - Add the server to `.mcp.json` by hand, per the Classmethod report. Exact command/package name: see the official README (unverified here).
  6. Run `claude mcp list` and `/mcp`, then ask for `get_scene_info` or a screenshot as a smoke test.
  7. If you see `ENOENT`, use `where uvx` and put the full path in `.mcp.json`, or use `cmd /c`. If you see OS error 4551, follow the Smart App Control fallback.
- **WSL**: Claude Code inside WSL would have to reach a Windows-side Blender socket on 9876 across the WSL network boundary, and headless `blender.exe` calls from WSL cross the filesystem boundary. This adds friction with no benefit for this use case. Keep everything native and mention WSL only as an alternative.
- Do not install both the official and community add-ons listening on the same port.

### Gaps
- Exact `claude mcp add` / `.mcp.json` entry and PyPI package name for the **official** Blender Lab server were not verifiable (projects.blender.org unreachable).
- No authoritative source on whether Windows Defender Firewall prompts for the Blender add-on's localhost socket. Unknown.
- I did not confirm whether `cmd /c` is still needed with the current Claude Code CLI (as opposed to GUI clients). The ahujasid README frames the ENOENT issue as a "GUI clients" problem.

## 4. How Claude Code "sees" the result: screenshots vs renders, ortho multi-view, contact sheets, image size/token budget

### Takeaway
Claude Code can see PNG/JPEG/WebP images in two ways: images returned by an MCP tool (shown inline and also saved to disk) and image files read with its Read tool. Current models (4.7+, including Opus 5.5) take up to **2,576 px on the long edge / 4,784 visual tokens** per image. That makes one ~1,500–2,000 px **contact sheet** (front/side/back/3-4 ortho + face close-up) the efficient unit of feedback. Pure silhouette comparison is known to miss face problems; front and 3/4 face views and landmark/ratio checks against a reference are needed.

### Cited Findings
- MCP image results:
  - When an MCP tool returns a PNG/JPEG/GIF/WebP, Claude sees it inline (possibly scaled down or compressed).
  - Claude Code also saves the **original bytes** to the session's `tool-results` directory and gives Claude the path, so it can crop or convert at full resolution. This needs Claude Code **v2.1.283+**.
  - Image tool results are subject to `MAX_MCP_OUTPUT_TOKENS` (default **25,000**; a warning shows at 10,000).
  - Source: [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Read tool:
  - It returns PNG/JPEG/GIF/WebP files as visual content and resizes and recompresses large images, so Claude may see a downscaled version.
  - The docs advise **cropping regions** (e.g. ImageMagick) to see fine detail.
  - Images over 128 MB are refused.
  - Source: [Claude Code tools reference](https://code.claude.com/docs/en/tools-reference)
- Vision limits:
  - Cost is ⌈w/28⌉×⌈h/28⌉ visual tokens.
  - **High-resolution tier (Claude 4.7 and later): max long edge 2,576 px, max 4,784 visual tokens.** Standard tier: 1,568 px / 1,568 tokens.
  - Max 8000×8000 px.
  - If a request has more than 20 images, a stricter per-image limit applies; keep each image ≤3,000 px or ≤20 images.
  - Examples: 1000×1000 costs 1,296 tokens; 1920×1080 costs 2,691 tokens (high-res tier, not resized).
  - Accuracy drops on images under 200 px.
  - Source: [Claude vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- Existing multi-view tooling:
  - ahujasid's `look` tool does viewport/camera/**multi-angle** views and renders — [GitHub README](https://github.com/ahujasid/blender-mcp)
  - MartinRapcan's `render_views()` makes a 4-angle contact sheet, and `verify_render()` auto-rejects black, blown-out, empty or cropped renders — [GitHub](https://github.com/MartinRapcan/blender-claude-skill)
  - The official server screenshots Blender areas or the whole window — [readme_tools.rst](https://projects.blender.org/lab/blender_mcp/raw/branch/main/readme_tools.rst) (search summary)
  - soundkitchen adds `render_object_views_as_image` (chosen angles) and `render_reference_comparison_as_image` (per-part diff vs a reference photo) — [Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70)
- **Silhouette-only comparison fails on faces** (soundkitchen issue #70, opened 2026-11-28):
  - The agent's side silhouette overlap with the reference was 0.71–0.74, yet the user said the face "doesn't look like a cat".
  - Eye/nose/mouth placement and muzzle volume barely register in a side silhouette.
  - No frontal or 3/4 reference was used.
  - The agent compared measurements it had written down itself, and its comparison table marked everything "一致" (match) while the result was still wrong.
  - Proposals: render the reference and model at the same orientation and scale, place **landmarks** (eyes, nose, mouth), return distances/ratios, add front + oblique face comparison, and compare head-to-body ratio, leg thickness and torso thickness.
  - Source: [Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70), [Issue #30 (reference vs silhouette)](https://github.com/soundkitchen/blender-mcp/issues/30)
- A Japanese practitioner report (Astra + Blender MCP) describes the AI checking ear-tip, eye, nose, chin, shoulder and knee positions on the original art and adjusting the comparison camera angle and scale to match — [X article by posi_posi8](https://x.com/posi_posi8/article/2096190894403952869) (search summary; page not fetched)

### Inferences
- **Recommended "see" step:** after every build, render (Workbench or EEVEE, flat or toon shading, neutral background) a fixed camera rig:
  - orthographic **front / left side / back / 3-4** full body at a fixed ortho scale
  - a **front + 3/4 face close-up**
  - all tiled into one contact sheet of about 2048×1024 to 2560×1280. On the high-res tier that is about 2.7k–4.2k visual tokens, under the 4,784 cap so it is not downscaled.
- Add a **grid/height-ruler overlay** (e.g. head-unit lines for an 6–7-head anime body) and render the **reference sheet at the same ortho scale** side by side. This gives Claude, and the user, an objective proportion check instead of the agent "self-reporting" that things match.
- Keep each per-iteration image set under 20 images per request (the stricter-limit threshold). Long sessions accumulate images, so use subagents or fresh sessions for evaluation.
- Viewport screenshots (official server/`look`) are good for quick live checks. Deterministic renders from fixed cameras are better for before/after comparison and for the user's review, because they are reproducible and diffable.

### Gaps
- No source quantified how well Claude judges anime-face aesthetics from renders, or compared Workbench vs EEVEE toon renders for agent feedback quality.
- No published, ready-made "anime character ortho turnaround + grid" bpy script was found in this pass. Sourcing one, or writing it, remains open.

## 5. Claude Code harness features for this workflow (CLAUDE.md, skills, slash commands, hooks, subagents, git) and published Blender skills/templates

### Takeaway
Claude Code's harness maps well onto an iterate-and-review loop:
- **CLAUDE.md** (<200 lines) plus `.claude/rules/` for fixed art-direction specs and "never touch locked parts" rules
- **skills** (`.claude/skills/<name>/SKILL.md`, invoked as `/name`; custom commands have been merged into skills) for "build → render → contact sheet" recipes
- **hooks** (PostToolUse on `Bash` or `mcp__blender__.*`) to auto-render and inject the image path via `additionalContext`
- **subagents** (`.claude/agents/*.md`) as a fresh-eyed evaluator
- **git** for `.py`/params plus snapshots

Several community Blender skills exist (MartinRapcan, EL4CTEO, AndreiFlau for the official MCP, DisturbedMediaGroup, pereljon), but none is specific to anime characters.

### Cited Findings
- Skills:
  - Locations: `~/.claude/skills/<skill-name>/SKILL.md` (personal) or `.claude/skills/<skill-name>/SKILL.md` (project, committed).
  - A skill has YAML frontmatter (`name`, `description`) plus instructions; the folder name becomes `/command`.
  - **"Custom commands have been merged into skills"**: `.claude/commands/*.md` still works, but skills add supporting files such as scripts.
  - `disable-model-invocation: true` stops Claude from auto-invoking a skill.
  - Source: [Claude Code skills docs](https://code.claude.com/docs/en/skills)
- CLAUDE.md / rules:
  - Target **under 200 lines** per CLAUDE.md; longer files reduce adherence.
  - Use `.claude/rules/` for modular, path-scoped rules and `@path` imports.
  - Contradictory instructions may be resolved arbitrarily.
  - Source: [Claude Code memory docs](https://code.claude.com/docs/en/memory)
- Hooks:
  - Matchers can target tool names such as `Bash` or `mcp__<server>__.*`, e.g. `mcp__memory__.*`.
  - The `.*` is required to match all of a server's tools; plugin-bundled servers use `mcp__plugin_<plugin>_<server>__<tool>`.
  - `additionalContext` injects text (capped at 10,000 chars) into Claude's context.
  - `Stop` hooks with exit code 2 send Claude back to keep working.
  - On Windows, a hook can set `"shell": "powershell"`. Without Git Bash, shell-form hooks run in PowerShell and Bash-written hooks can fail. Exec form can't spawn `.cmd`/`.bat` shims.
  - Source: [Claude Code hooks docs](https://code.claude.com/docs/en/hooks)
- Subagents: Markdown files with frontmatter (`name`, `tools`, `model`) in `.claude/agents/` (project) or `~/.claude/agents/` (user). They are picked up without restart — [Claude Code subagents docs](https://code.claude.com/docs/en/sub-agents)
- Published Blender skills:
  - **MartinRapcan/blender-claude-skill**: headless bpy, render verification, 4-view contact sheet — [GitHub](https://github.com/MartinRapcan/blender-claude-skill)
  - **AndreiFlau/blender-mcp-skill**: drives a live Blender through the **official Blender MCP extension** — [GitHub](https://github.com/AndreiFlau/blender-mcp-skill) (search summary)
  - **EL4CTEO/blender-skills**: Blender 5.2+/5.3 core + rendering skills — [GitHub](https://github.com/EL4CTEO/blender-skills/blob/main/skills/blender-core/SKILL.md) (search summary)
  - **DisturbedMediaGroup/claude-animation-skill**: camera/animation, headless `blender -b scene.blend -P` — [GitHub](https://github.com/DisturbedMediaGroup/claude-animation-skill) (search summary)
  - **pereljon/blender-for-architecture-skill**: Cycles headless, Blender 5.2 LTS — [GitHub](https://github.com/pereljon/blender-for-architecture-skill) (search summary)
  - **vladmdgolam/agent-skills `blender-mcp`** listed on skills.sh — [skills.sh](https://www.skills.sh/vladmdgolam/agent-skills/blender-mcp) (search summary)
  - A Snyk article lists "top Claude skills for 3D modeling / game dev" — [Snyk](https://snyk.io/articles/top-claude-skills-3d-modeling-game-dev-shader-programming) (search summary; not fetched)
- The soundkitchen maintainers' policy: the MCP itself should hold only general tools and principles, **not subject-specific rules** (e.g. how to model a cat face). Subject-specific guidance belongs in the agent's guide or skill layer — [Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70)

### Inferences
- **Proposed harness layout (synthesis):**
  - **CLAUDE.md**:
    - Art bible: head-to-body ratio, eye size/placement as numeric ratios of head height, color palette, outline/toon shading method, poly budget for Three.js, glTF export rules.
    - Process rules: "edit only the part named in the instruction", "re-run the full build + contact sheet after every change", "never claim it matches without the comparison render".
  - **`params/character.json`** (or YAML): every proportion as a number. Revisions change parameters rather than ad-hoc mesh edits, which addresses the regression failure mode.
  - **Per-part build modules** (`parts/head.py`, `parts/hair.py`, ...) plus a `LOCKED.md` listing approved parts. Optionally a PreToolUse hook that blocks Edit/Write to locked part files unless the user unlocks them.
  - **Skill `/render-check`**: runs the headless build, produces the contact sheet and a reference-overlay sheet, and reads them back.
  - **Skill `/revise`**: restates the user's instruction as a diff of parameters/parts before editing.
  - **PostToolUse hook** on `Bash` (matching the build command) or `mcp__blender__execute_blender_code`: auto-render and return the PNG path via `additionalContext`. Hooks can only inject text, so Claude still has to Read the image.
  - **Subagent `art-reviewer`** with read-only tools: sees only the contact sheet + reference + art bible (no build history) and scores proportions and face against the checklist. This counters the "self-reported match" bias seen in issue #70.
  - **Git**: commit `.py` and params each iteration with the contact-sheet PNG. Tag user-approved states (`approved/v3`). Use Git LFS or exclude `.blend` binaries, regenerating them from scripts. This makes "previous good version" recoverable and diffable.

### Gaps
- No published CLAUDE.md template specifically for anime/toon character modeling in Blender was found.
- No first-hand verification of the AndreiFlau / EL4CTEO skill contents (not fetched); quality unknown.
- Hooks cannot inject images directly. I found no documented way for a hook to attach an image to context (sourced only for text `additionalContext`).

## 6. Real-world reports: what works and fails when an LLM agent models characters in Blender

### Takeaway
Reports from 2026 consistently say agents handle **hard-surface, props and scenes** well. **Organic characters**, especially faces and anime proportions, are the weak point: blocky or "wrong animal" faces, chibi-drifting proportions, low-poly look, rig weight breakage. The practical mitigations are multi-angle and face-specific reference comparison, showing screenshots and saying "compare and fix", and offloading base-mesh creation to image-to-3D services (Tripo/Hunyuan3D/Rodin) via MCP, with the agent doing cleanup, rig and export.

### Cited Findings
- gihyo.jp: when asked to make a cat, Claude modeled in Blender and even applied materials, but the result had quality problems — [gihyo.jp Blender basics series](https://gihyo.jp/article/2025/08/blender-basics-58) (search summary; **dated Aug 2025, older**)
- A Japanese article reports a Pikachu attempt came out **low-poly-looking**, not the desired smoothness — [libecity: Claude Code×MCP活用事例（失敗談も）](https://library.libecity.com/articles/01KMT7EFR3TA6NKT5QEG6FM4HF) (search summary; page not fetched; attribution of this specific example to this page is from the search summary)
- Search summaries of Japanese reports:
  - "organic shapes like characters are still weak; a self-made character came out terrible" (キャラクターのような有機的な形状はまだ苦手で…見るも無残な結果)
  - "pasting a screenshot and saying 'compare and fix' (見比べて直して) was very powerful; no numeric instructions needed"
  - spatial inconsistencies (a chair sinking into a desk) needing repeated pointing-out and iteration
  - Sources: [gigno ねるねる blog](https://service.gigno.co.jp/blog/blender-ai-modeling), [onebitious](https://onebitious.net/claude_blender/), [Zenn shintama](https://zenn.dev/shintama/articles/blender-official-mcp-claude) (search summary; pages not fetched; **which page says which is not verified**)
- An anime-style character built by Claude with code, through to VRM export: on T-posing, the arms stretched into triangles; the cause was **twin-tail weight painting** — [saka2jp tech blog](https://saka2jp.vercel.app/tech-blog/claude-builds-anime-3d-character/) (search summary; page not fetched)
- note (MBBS): for complex anime characters the overall shape can be made, but reproducing details takes time — [note.com/mbbs](https://note.com/mbbs/n/nd26b9fb906bd?hl=en) (search summary)
- Hyper3D via Blender MCP from multiple images: "the proportions are wrong". A realistic-proportion input came out more big-headed/chibi — [lilting.ch](https://lilting.ch/en/articles/blender-mcp-multi-image) (search summary)
- fixit.co.jp: illustration-to-3D with Blender/Tripo "didn't resemble" the original illustration; a failure write-up — [fixit.co.jp](https://fixit.co.jp/insights/ai-character-3d-generation-failure/) (search summary)
- X articles describe character pipelines combining **Tripo P2.0 + GPT-6 Astra + Blender** (blinks, lip-sync, rig, secondary motion), i.e. generator-first rather than pure code modeling — [X SushiNFTart](https://x.com/SushiNFTart/article/2100164342071316713), [X posi_posi8](https://x.com/posi_posi8/article/2096190894403952869) (search summary)
- Zenn (yy7613): an attempt at a game character base body with AI×Blender, covering failures in eye-area vertex placement and smoothing — [Zenn](https://zenn.dev/yy7613/articles/c150ef962ccc1f) (search summary; page not fetched)
- soundkitchen issue #70 (Nov 28–29, 2026):
  - Calico8: dog-like long snout.
  - Calico9: fixed the snout but the torso/legs became long and thin, while the agent's table said everything matched.
  - A goldfish test using the same process improved, suggesting difficulty is subject-specific.
  - The proposed test protocol is a fresh agent with no context, judged by the user.
  - Source: [Issue #70](https://github.com/soundkitchen/blender-mcp/issues/70)
- English-language guides frame Claude as best used as an **agent driving Blender** step by step rather than one-shot generating a model; procedural Python is good for rocks, trees and terrain — [The Rundown guide](https://app.therundown.ai/guides/how-to-3d-model-anything-with-claude-blender), [UX Planet](https://uxplanet.org/3d-modeling-with-claude-code-a-practical-blender-workflow-97e6e0b536b0) (search summary; member-only/not fetched)

### Inferences
- The user's three past failure modes match the published failure patterns:
  - **Broken proportions**: no numeric proportion spec, and no same-scale reference overlay in ortho views.
  - **Poor faces**: no front/3-4 face close-up in the feedback loop, plus silhouette-only checks.
  - **Revisions not reflected / regressions**: mutable live-scene patching, the agent "self-reporting" a match, and no locked or versioned baseline.
- For an anime protagonist targeting Three.js, a pure-primitive bpy approach is likely to plateau at a "stylized low-poly" quality. More reliable options:
  - (a) Generate a base mesh from a front/side character sheet via Tripo/Hunyuan3D/Rodin (available as `generate_3d` in MCP for Blender), then have Claude clean up, retopologize/decimate, toon-shade, rig and export glTF.
  - (b) Start from an existing base-body template (e.g. a VRM/VRoid-style base) and have Claude parameterize and modify it.
  - This is an inference: no source benchmarked these against pure-code modeling for anime characters.
- Rig/weight problems (twin-tails, hair) are a known separate failure point. Plan a dedicated rig-check render (T-pose + a few test poses) in the contact sheet.

### Gaps
- Most Japanese primary sources (Zenn, note, gigno, onebitious, saka2jp, libecity) could not be fetched here. Quotes come from search-engine summaries and their exact attribution, dates and details are unverified.
- No quantitative study of LLM character-modeling quality was found. Evidence is anecdotal.
- No report found of a successful end-to-end **anime protagonist for Three.js** made primarily by Claude Code + Blender with documented iteration counts.
