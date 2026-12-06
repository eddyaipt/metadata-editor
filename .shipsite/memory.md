# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-04 · 不要在红色标签条上用红字或红底作 hover/active（不得出现 #CE1A10 字压 #CE1A10 底）；条上的动作一律白字白下划线，hover/active 只压深底色。 — why: 渲染的控件状态表量到"Replace photo"在红标签条上 hover 时对比 1.0:1、静止 3.1:1，两档都不合格；白字对红 5.6:1 才过。 (from run_b51c6192-1b0-design)

## Product decisions
- 2026-12-05 · Maker chose build: The editor's primary action reaches a real terminal state: on a completed run the surface's data-state becomes "success" (and "error" on failure), with the [dat — why: The one blocker is a defect in the built editor the QA agent measured on the preview and sent to frontend: the primary action's data-state sits at "done" forever instead of transitioning to "success"/"error", even though the tool itself wor (from run_65c24c0c-806-qa)
- 2026-12-05 · Editor rule: the primary action's surface data-state must always terminate — "success" after a completed run, "error" on failure; never leave it sitting at "done". Also each Privacy/Rights/Provenance group header carries — why: QA blocked ver_ab16abaf: data-state stuck at "done" 11.5s; field groups had per-field ticks but no per-group clear, only the global Erase personal fields. (from run_65c24c0c-806-qa)
- 2026-12-04 · 首页工具出文件后，桌面字段区必须是两栏（隐私左，版权与溯源右）、回执替换字段区而不是接在它下面；单栏字段列表会把下载键推到 1440×900 之外。 — why: 上一轮渲染实测：单栏时 moment "marked" 的主按钮结束在 1222px、回执首控件在 900px，两个折叠类阻断都由这一条修掉；改回单栏会原样复现。 (from run_b51c6192-1b0-design)
- 2026-12-04 · The site launches free first: the /pricing/ Pro and Studio cards are marked "Coming soon" with a button to the in-page #comparison table, and nothing may link to the editor's plan gate or unlock a paid tier (?plan= is go — why: QA blocked /pricing/ because "Preview Pro / Studio in the editor" opened the plan gate without payment and no visitor could reach checkout; public_sales is false until the owner connects payments, so the cards sell nothing and say so. (from run_9196b3fb-639)
- 2026-12-04 · Maker chose build: All three QA blockers are fixed on the built pages, and the core loop that QA proved (read → edit → save → download, 472 ms desktop / 367 ms phone, valid JPEG b — why: All three blockers are defects in the built pages, not in the plan or the words: the QA agent measured them on the preview and sent every one to frontend. The plan and the pricing contract already promise the sample photos (PRD I1/D18) and (from run_bb912620-d4c-infra-qa)
- 2026-12-04 · The three sample-photo buttons (Dog portrait / Camera listing / Phone snapshot) must stay on the editor page after a photo has been read, edited or saved — they are not an empty-state-only control. The platform's real-us — why: QA reproduced it: before a photo the button loaded listing-camera.jpg in 207 ms; after Save/Download a query for the three names returned [] and a 6 s click timed out. PRD I1/D18 promise one-click real sample loads. (from run_bb912620-d4c-infra-qa)
- 2026-12-03 · Maker chose build: Deliver what the site promises, on the pages as drawn in DESIGN.md (the memory note stands: DESIGN.md's visual_recipe, not the old hero render, is the standard) — why: The plan and the pricing contract do promise batch, presets and CSV/JSON reports (prd.md lines 58-59, 92, 284; done-criteria D10-D16, D23), and the QA tester + QA agent both measured them absent from the editor while /pricing/ sells them. S (from run_49cbf876-ebe-infra-qa)
- 2026-12-03 · Batch (25 files on Pro, 200 on Studio), saved presets (10/50) and CSV (Pro) / CSV+JSON (Studio) before/after reports are promises the contract and PRD make (parity T4, T8; done-criteria D10–D16, D23): the editor must imp — why: QA blocked /pricing/ because it sells batch/presets/reports the editor does not have; the PRD (lines 58–59, 92, 284), the pricing contract and the backend contract's /api/batch/start, /api/presets, /api/report all own them, so the missing piece is the build, n (from run_49cbf876-ebe-infra-qa)

## Open issues
- 2026-12-03 · The site's Content-Security-Policy must allow fonts.gstatic.com (and fonts.googleapis.com) or Instrument Serif and Public Sans never load and every page silently falls back to the system stack. — why: Chromium console on every preview page blocked the two woff2 files; the drawn typography is part of the identity, so this must not come back. (from run_49cbf876-ebe-infra-qa)

## Lessons
- 2026-12-06 · 390 宽首屏：主按钮须在约 440px 内——手机上隐藏 hero 照片、导语压一句、红条并入工具卡单行；render 实测导语+照片会把按钮压到 693px。 — why: run 本轮 render 1 手机截图量得主按钮起点 693px，超首屏一半，属阻断项。 (from run_1cafbe3d-d90-design)
- 2026-12-04 · Keep `name` under `[env.preview]` in wrangler.toml: without it `wrangler deploy --env preview` falls back to the top-level name, which is the production Worker. — why: A repair that edited the top-level [vars] also dropped the preview's own name line; the preview deploy then pointed at production's Worker name. (from run_a9ab5626-39b)
- 2026-12-04 · The owner's analytics tags are loaded by components/native/AnalyticsTags.tsx, mounted in PageRenderer's <body>, production builds only; every id and address comes from lib/site-config.json analyticsTags (Shipsite keeps i — why: QA's read of the live page found Plausible missing; a new tag needs no code, but a new vendor host does need the CSP list or the browser blocks it. (from run_63103642-a42)
- 2026-12-04 · lib/site-config.json must be edited in place (edit_file); a Python json.load/json.dump round trip rewrites the whole file (indentation and key order change, a ~1500-line diff) and hides the real edit from review. — why: An earlier turn re-serialized it and the review diff showed only a full-file rewrite; the config had to be hand-checksummed against HEAD (npx tsc --noEmit) to prove nothing real changed. (from run_e79b7435-c02)
- 2026-12-03 · Do not claim a device or hardware requirement the tool has not been shown to have — a narrow browser window on a phone is still the tool working. — why: QA sent it back on /terms/ (from copy agent)
- 2026-12-03 · The editor completes the whole run (read a 6.2 MB JPEG, edit, save, download) at 390 px with no WebGPU. Never write that a desktop computer is needed or that phones are unsupported anywhere — /terms/ was blocked for exac — why: QA measured the full loop at 390x844 in Chromium with Navigator.prototype.gpu deleted; the site's own principle says everything it says about itself must be true now. (from run_49cbf876-ebe-infra-qa)
- 2026-12-03 · 首页草稿（render 1，/images/hero-listing-photo.png 那一版）是修复前的版本，别把它当实现基准：它带着 .tool 的 box-shadow、#6E9E92 控件边线、11 档字号和会折行的手机页眉。以 DESIGN.md 里的 visual_recipe 为准。 — why: 渲染回执要求"把 fail 的修法写进文档、由工程师照文档建"；本设计只剩 1 次渲染且已用完，草稿无法重画，doc 才是标准。 (from run_1b566db5-44e-design)
