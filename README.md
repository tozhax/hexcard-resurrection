# HexCard

A web-based resurrection of Apple's 1987 HyperCard, bringing immediate-mode authoring and natural language scripting to a faithful 1-bit Macintosh System 7 environment.

**Try it live:** https://tozhax.github.io/hexcard-resurrection/

**Demo video (2:48):** https://youtu.be/1cgKN1ajUoY

[![HexCard demo video](https://img.youtube.com/vi/1cgKN1ajUoY/maxresdefault.jpg)](https://youtu.be/1cgKN1ajUoY)

## What it is

HexCard resurrects Apple's 1987 HyperCard as a modern web application styled after Macintosh System 7. Build interactive micro-apps, retro adventure games, sound synthesizers and data dashboards using a stack of cards without compilation steps.

Every application is a **HexStack** containing shared **HexBackground** templates and individual **HexCard** instances. Cards inherit bitmap graphics, parts (buttons and fields), and scripts from their linked background. Background text fields support `sharedText` semantics: when `false`, text is stored per-card (database record semantics); when `true`, text is shared across all cards.

UI and lifecycle events (`mouseUp`, `mouseDown`, `openCard`, `closeCard`, `idle`) bubble through a deterministic message path: HexPart → HexCard → HexBackground → HexStack → HexRuntimeBuiltIns, one dispatch at a time in a single-threaded runtime with a message queue.

Selecting the Browse (Hand) tool makes the stack immediately live and interactive. Selecting button, field or paint tools switches immediately to live authoring mode. Toggling Edit Background (Cmd/Ctrl+B) routes all paint and part edits directly to the active HexBackground.

Scripts are written in **HexTalk** or described in natural language. The AI layer produces only a `HexScriptAST`, which must pass schema validation; HexTalk shown to the user is printed from it. Scripts run only inside the gas-limited VM. The guarantee is safety, not correctness: generated scripts are always previewed before they are applied.

## Who it's for

- **People who want to make a small interactive thing without becoming programmers.** A lesson, a quiz, a story, a tiny tool or a game: draw it, place buttons and fields, and describe what they do in plain English or in HexTalk. Nothing to install, no account, no server.

- **Anyone who needs to hand it on.** A stack travels as a link that carries the whole stack (up to a size limit), as a `.hexstack` file, or as one HTML file that plays offline, so a class or a friend can open it without signing up anywhere.

- **AI agents and the people who use them.** Every script runs in a gas-limited sandbox VM and every stack passes a validator before it loads. The HexCard Kiro power lets an agent build, check and preview a stack with the app's own engines, so the result is something a person can open and change.

## Try it

**Live app:** https://tozhax.github.io/hexcard-resurrection/

On first launch the studio opens **The Haunted Stack of 1987**. File > Open Showcase Stack offers four stacks:

1. **The Haunted Stack of 1987**: 1-bit horror/puzzle adventure with inventory in background fields (`sharedText: false`), LFSR dissolve transitions and harpsichord motifs.
2. **HexSynth Sequencer**: harpsichord and 8-bit step sequencer driven by `PlaySound`.
3. **HexOracle 1987**: live data dashboard built on `fetch` with offline fallback data.
4. **Pumpkin Lane After Dark**: a stack built in a Kiro chat with the HexCard Kiro power, its skills and its five tools.

Select the Browse (Hand) tool to interact with a stack. Select button, field or paint tools to author it.

### Try it in 3 minutes

Use desktop Chrome.

1. The Haunted Stack of 1987 opens first. Click its buttons to explore.

2. File > Open Showcase Stack... > HexSynth Sequencer. Click the piano keys, then click Sequencer and press Play: every sound is synthesized live.

3. File > New Stack, then Objects > New Button. Double-click the button to open its Inspector, choose the HexAI Spellcaster tab, type `Shake button on click with boing sound` and press Return. Read the HexTalk it wrote, click Apply, pick the Browse tool (the hand) and click your button. Also try `Beep three times` or `Go to a random card`; the tab lists all 24 Grimoire spells, and when it does not understand a sentence it names the words it missed and suggests the closest spells.

4. Go > Message Box, type `3 * 4` and press Return.

5. File > Export Standalone HTML, switch your network off and open the downloaded file.

## Features

### Stack Model
- 5-layer HyperCard hierarchy: HexStack containing HexBackground templates and HexCard instances
- Cards inherit bitmap graphics, parts (buttons/fields) and scripts from their linked background
- Background text field `sharedText` semantics: `false` stores text per-card (database records), `true` shares text across all cards
- Deterministic message passing path with single-threaded runtime and message queue
- Observable stack store with 50-step undo/redo ring buffer
- Authoring mutations (reversible commands) and runtime mutations (auto-saved, not undoable)

### HexTalk Scripting
- Pure TypeScript HexTalk parser and printer
- HexScriptAST node types with Zod schema validation (AI acceptance gate)
- Gas-limited async interpreter (10,000 evaluated AST nodes per top-level dispatch)
- Sandboxed fetch with JSON path extraction (https only, GET, 8s timeout, 256 KB cap)
- Script cache: ASTs rebuilt from persisted `scriptSource` on load

### AI Spellcaster
- Zero-config natural language to HexScriptAST compiler (works out of the box without API key)
- 24 curated prompt-to-AST presets (Grimoire)
- Runs in the browser with no API key and no network call (Tier 1). The optional proxy and bring-your-own-key tiers of the design, spec 04 task 5.2, are not implemented.

### 1-Bit Graphics Engine
- 512×342 native resolution Canvas2D with raw pixel buffers
- 2-bit packing + PackBits bitmap codec with Base64 encoding
- Frame compositor with card and background layers
- Bill Atkinson 6/8 error-diffusion dithering for image import
- 38 classic 8×8 Macintosh bit patterns with 4-way flood fill
- Paint tools: pencil, brush, eraser, line, rect, spray, bucket, select, lasso
- Part renderer: rasterizes buttons and fields into the frame with geometric hit testing and 32×32 icons
- Crisp 1-bit text rasterization with font mapping (System, Sans, Serif, Mono)
- FatBits zoom view with cell drawing, inset, pointer mapping and panning

### Visual Effects
- Dissolve (18-bit Galois LFSR), wipes, iris, blinds and other transitions on two composed frames

### Audio Engine
- WebAudio Karplus-Strong harpsichord, pitch-modulated boing, 8-bit square wave
- Note parser for `PlaySound` commands
- Zero external audio asset dependencies

### Authoring Tools
- System 7 GUI shell with tools palette, viewport, inspector and stack graph
- New/Delete Card, New Background, New Button/Field, Delete Part commands
- Object Inspector for editing part and card properties
- Icon Editor: 32×32 editing grid with 12 original `hex-...` button icons
- Menu commands with keyboard shortcuts and enabling rules

### Navigation & Search
- Message Box: line classification, find command, statement/expression runner (Go > Message Box)
- Find: word-start matching and next-match search over cards and fields (Go > Find)
- Recent Cards: miniatures of the last 12 visited cards (Go > Recent)
- Stack Graph: visual map of the stack structure

### Persistence & Sharing
- IndexedDB for local auto-save
- `.hexstack` file import/export (deflate-raw + Base64URL)
- URL-hash share links (deflate-raw + Base64URL)
- Single-file standalone HTML export (embeds the player bundle)
- Zod stack validator: every loaded stack passes validation before reaching the store

## The HexCard Kiro Power

The `powers/hexcard/` directory contains a Kiro power (Agent Plugins 1.0.0) that exposes HexCard's validation, compilation and rendering engines as MCP tools and provides two agent skills for building HexCard stacks inside Kiro.

### Five MCP Tools

1. **validate_stack**: checks a stack, given as JSON or `.hexstack` text, with the same load check the studio uses, and reports every reason it would be rejected, script errors and notes
2. **compile_hextalk**: compiles a HexTalk script with the HexCard parser and returns the canonical form of the script, or the compile error with its line and column
3. **conjure_script**: turns an English description into a HexTalk script with the Spellcaster, Tier 1 only: the built-in Grimoire spells and the local compiler
4. **render_card**: draws one card of a stack with the studio's own compositor and part renderer, and returns a 1-bit PNG image plus a JSON summary of the card and its parts
5. **draw_layer**: draws simple 1-bit art on a blank card or background layer from a list of drawing commands, such as rectangles, lines, sprites and text, and returns the layer's canonical `rleData`

### Two Agent Skills

1. **author-hexcard-stack**: plan the cards and backgrounds, add buttons and fields, draw their pictures with `draw_layer`, check every change with `validate_stack`, preview each card with `render_card`, and save the result as a `.hexstack` file
2. **write-hextalk**: write, check and fix HexTalk scripts with the exact grammar, the VM's limits, common compile errors and their fixes, `compile_hextalk` for the canonical text and `conjure_script` for a first draft

### How to Import

In Kiro, open the Powers panel and choose **Add Custom Power**, then **Import power from GitHub** with the folder URL:

```
https://github.com/tozhax/hexcard-resurrection/tree/main/powers/hexcard
```

The power's MCP server requires Node.js 22.13 or later (except 23.0 to 23.4) on the PATH.

## How Kiro Was Used

HexCard was built with Kiro using spec-driven development, steering files, agent hooks, the task runner, property-based testing, and the HexCard Kiro power itself to build the fourth showcase stack.

### Specifications

Seven numbered specs in `.kiro/specs/`: `01-core-stack-engine`, `02-hextalk-ast-vm`, `03-1bit-canvas-dither`, `04-ui-audio-showcase`, `05-authoring-loop`, `06-hypercard-classics`, `07-kiro-power`. One bugfix spec: `partrenderer-test-timeouts`. Each numbered spec has `requirements.md`, `design.md` and `tasks.md`; the bugfix spec has `bugfix.md`, `design.md` and `tasks.md`. Specs 01–04 were written before implementation began, partly outside Kiro; see "Work outside Kiro" in KIRO_USAGE.md. Specs 05, 06 and 07 were generated with Kiro's spec workflow, and the bugfix spec with its bugfix workflow. Later spec changes were applied by Kiro from user-approved prompts.

### Steering Files

Four always-included steering files in `.kiro/steering/`: `product.md` (the product vision and architectural pillars), `tech.md` (the core stack and security guardrails), `structure.md` (the canonical directory tree and module boundaries), and `workflow.md` (the spec task workflow rules).

### Agent Hooks

Two PostFileSave hooks in `.kiro/hooks/`: `enforce-1bit-ui.json` (audits saved files for forbidden CSS properties and canvas operations that break 1-bit fidelity) and `validate-ast-safety.json`, which audits each saved TypeScript file in src/core, src/ai and src/storage against the sandbox rules, the VM's gas limit and the data contracts.

### Task Runner

Spec tasks were run with Kiro's "Start task" button, and each run is recorded in the spec's `tasks.meta.json`. A few steps ran in regular Kiro chats instead; KIRO_USAGE.md tags them [chat].

### Property-Based Testing

23 test files use fast-check. Examples: the parser round-trip test, `src/core/__tests__/parser.roundtrip.test.ts`; the undo property over random sequences of structural commands, `src/core/__tests__/authoringCommands.property.test.ts`; the bitmap codec property tests; and the six properties of the power's tools, `src/power/__tests__/tools.property.test.ts`.

### The HexCard Kiro Power

The power in `powers/hexcard/` was used in Kiro chats to build the fourth showcase stack (`src/presets/powerShowcase.json`). The power's MCP server is bundled from `src/power/` by `scripts/buildPowerServer.ts`.

**Full session log:** See `KIRO_USAGE.md` for the complete dated session log, feature index, and "Work outside Kiro" section.

At the last full run, `npx vitest --run` passed 83 test files and 2185 tests (2 skipped).

## Run It Locally

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build the production bundle:

```bash
npm run build
```

Type-check the project:

```bash
npx tsc -b
```

Run tests:

```bash
npx vitest --run
```

Build the power's MCP server:

```bash
npm run build:power
```

Compare the power's text and card rendering with the studio in headless Chrome; it needs Google Chrome and a build from npm run build:

```bash
npm run check:power-chrome
```

## Repository Layout

- **`.github/workflows/`**: GitHub Pages deployment workflow
- **`.kiro/`**: Kiro configuration (steering files, specs, hooks)
- **`powers/hexcard/`**: The HexCard Kiro power (Agent Plugins 1.0.0)
- **`public/fonts/`**: OFL-1.1, CC0 and public-domain bitmap fonts with licences
- **`scripts/`**: Build-time scripts (power bundler, preset art generator, PNG helper, Chrome check)
- **`src/core/`**: Pure TypeScript stack store, history, message bus, parser, VM, AST validator (zero React dependencies)
- **`src/engine/`**: Pure TypeScript graphics and audio engines (zero React dependencies)
- **`src/ai/`**: Spellcaster and its Grimoire presets
- **`src/storage/`**: IndexedDB, `.hexstack` files, URL codec, stack loader, HTML exporter
- **`src/player/`**: Browse-only runtime for exported HTML (no authoring, no AI, inlined fonts)
- **`src/power/`**: The power's MCP server sources (bundled into `powers/hexcard/server/hexcard-mcp.mjs`)
- **`src/presets/`**: Four showcase stacks (Haunted Mansion, Synth, Weather Oracle, power stack)
- **`src/ui/`**: React System 7 shell, tools palette, viewport, inspector, stack graph

## License

HexCard is licensed under the MIT License (see `LICENSE`). Copyright © 2026 Tugay Öztürk.

### Fonts

The bundled fonts in `public/fonts/` are licensed as follows:

- **Pixel Operator** (8 `.ttf` files) by Jayvee Enaguas (HarvettFox96): CC0-1.0
- **Fairfax Serif** (`FairfaxSerif-Latin.ttf`, Latin subset) by Kreative Software (Rebecca G. Bettencourt): OFL-1.1

See `public/fonts/LICENSES.md` for full licence texts, provenance and SHA-256 hashes. The power's licence files are in `powers/hexcard/licenses/`.

---

HexCard is not affiliated with or endorsed by Apple. HyperCard is a trademark of Apple Inc.
