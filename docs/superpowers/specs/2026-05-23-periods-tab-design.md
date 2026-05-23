# Periods Tab — Design Doc

**Date:** 2026-05-23
**Status:** Approved, ready to build

## Goal

A new EditAccel tab that turns timeline markers into a structured "period + key events" spec. The spec is useful on its own (shareable, portable to other editing tools) and serves as input for an agent-driven video generation workflow (Remotion now, Hyperframes later).

Shipped in two additive phases:
- **Phase 1:** Marker → spec/prompt export (standalone value).
- **Phase 2:** Claude Code → render → review → inject (built on top of Phase 1 artifacts).

## Marker Convention

A new tab `Periods` with its own marker color slots (configurable in Settings).

- **Period** = duration marker.
  - **Name:** period title.
  - **Comments:** optional; supports `preset: <name>` plus free-form notes.
- **Event** = point marker falling inside a period's range.
  - **Name:** event label.
  - **Comments:** optional payload (text content, chart label, quote, etc.).

Event times are exported **relative to the period start** (seconds, float). Original Premiere ticks are also kept for lossless round-trip.

## Validation

Shown inline in the panel preview:
- 🔴 Event outside any period.
- 🟡 Overlapping periods.
- 🟡 Period missing a preset assignment.

## Sequence Keys

Format: `p{NNN}-{slug}` (e.g. `p001-bystander-intro`). Auto-generated from period order + name. Editable inline in the preview before export. Used as: Remotion composition name, output folder name, MP4 filename.

## Phase 1 — Artifacts

Written side-by-side to a run folder under the Premiere project directory:

```
<project_dir>/.editaccel/runs/<timestamp>/
  spec.json
  prompt.md
```

### `spec.json`

Structured, engine-agnostic, human-readable. Seconds as float; ticks preserved for round-trip.

```json
{
  "sequence": { "name": "...", "fps": 30, "width": 1920, "height": 1080 },
  "channel": "本子在隔壁",
  "periods": [
    {
      "key": "p001-bystander-intro",
      "title": "...",
      "preset": "quote",
      "start_seconds": 12.0,
      "duration_seconds": 22.0,
      "start_ticks": "...",
      "transcript": "... (rebased to period start) ...",
      "events": [
        { "time_relative_seconds": 0.0, "label": "title appears", "payload": "" },
        { "time_relative_seconds": 4.2, "label": "stat reveal", "payload": "73% of bystanders" }
      ]
    }
  ]
}
```

### `prompt.md`

Rendered from a user-editable template at `com.benzi.editaccel/config/prompt-template.md` with `{{placeholders}}`. Includes:

- Channel & engine preamble (use `benzi-remotion` skill, read style contract).
- Output contract (folder layout, render command, MP4 destination per period).
- Per-period block: sequence key, preset name + preset prompt description, duration, fps, transcript excerpt, event timeline table, output paths.
- Failure protocol (exit codes, log location).

## Phase 1 — Panel UI

```
[ Scan Markers ]   Period color: [▾]   Event color: [▾]

┌─ Periods preview ────────────────────────────────────────┐
│ ▸ p001-bystander-intro  00:00:12-00:00:34  preset: quote │
│      • 0.0s   "title appears"      —                     │
│      • 4.2s   "stat reveal"        "73% of bystanders"   │
│ ▸ p002-...                                               │
└──────────────────────────────────────────────────────────┘

Issues: 1 event outside any period · 1 period missing preset

[ Copy spec.json ]  [ Copy prompt.md ]  [ Export to folder ]
                                            [Phase 2 ▾]
```

## Settings Additions

- **Style contract path** — default `com.benzi.editaccel/config/style-contract.json`.
- **Preset list editor** — rows of `name + prompt description`. Used in marker comments (`preset: <name>`) and rendered into `prompt.md`.
- **Default period / event marker colors.**
- **Whisper config** — language (default `zh`), model (default `large-v3`), engine (`whisper.cpp` local / `openai` API).
- *(No path override for prompt template — edit it in place.)*

## Phase 2 — Flow

1. User clicks **Run with Claude Code**.
2. Plugin ensures transcript:
   - If Premiere has captions on the active sequence → read via ExtendScript, rebase to period starts.
   - Else → run whisper on full sequence audio (cached by content hash), slice per period.
3. Plugin writes `spec.json` + `prompt.md` to `<project_dir>/.editaccel/runs/<timestamp>/`.
4. Plugin shells out:
   ```
   claude -p "$(cat prompt.md)" --cwd <run-folder> --output-format stream-json
   ```
   Tails output into the panel log.
5. Claude (using `benzi-remotion` skill + style contract) generates per-period Remotion projects and renders MP4s under `runs/<ts>/out/<sequence-key>.mp4`.
6. Plugin watches `out/`; per-period **Review** row lights up as MP4s arrive.

## Phase 2 — Review Checkpoint UI

```
┌─ Review ─────────────────────────────────────────────┐
│ ✓ p001-bystander-intro  out/p001-...mp4  [▶ Preview] │
│   [ Inject ] [ Retry ] [ Open in Claude ] [ Skip ]   │
│ … p002-...               (rendering)                 │
│ ✗ p003-...               (failed — see log)          │
└──────────────────────────────────────────────────────┘
[ Inject All Accepted ]
```

Per-period actions:
- **Inject** — insert MP4 on target track at the period's start (reuses Video tab's clip-insert ExtendScript).
- **Retry** — re-invoke Claude with the prior error appended to the prompt.
- **Open in Claude** — launch interactive `claude` session in the period's run subfolder.
- **Skip** — mark failed, don't block other periods.

## Style Contract

`com.benzi.editaccel/config/style-contract.json` — engine-agnostic single source of truth for on-brand output. The `benzi-remotion` skill reads it; a future `benzi-hyperframes` skill reads the same file with a different field per preset.

```json
{
  "channel": "本子在隔壁",
  "tokens": {
    "colors": { "...": "..." },
    "fonts":  { "...": "..." },
    "motion": { "...": "..." }
  },
  "presets": {
    "quote":   { "remotion_composition": "QuoteCardV2" },
    "concept": { "remotion_composition": "ConceptCardsV2" },
    "chart":   { "remotion_composition": "..." }
  }
}
```

Presets in Settings reference these keys.

## Scope Boundary

- **v1 of Phase 2 = Remotion only.** Style contract is structured so Hyperframes is a future additive change (new skill + new preset field), not a rewrite.
- **Phase 1 ships standalone.** Manual handoff (paste `prompt.md` into a Claude Code session) keeps working forever, even after Phase 2's auto-trigger lands.

## File Layout (additions to plugin)

```
com.benzi.editaccel/
├── client/
│   ├── index.html                        # + Periods tab markup
│   └── js/
│       └── periods-tab.js                # NEW
├── host/
│   └── premiereBridge.jsx                # + caption read, period-aware marker scan
├── node/
│   ├── periods-export.js                 # NEW — spec.json + prompt.md generation
│   ├── whisper-runner.js                 # NEW — whisper.cpp / openai whisper
│   └── claude-runner.js                  # NEW (Phase 2) — claude CLI shell-out
└── config/
    ├── prompt-template.md                # NEW — user-editable
    └── style-contract.json               # NEW
```
