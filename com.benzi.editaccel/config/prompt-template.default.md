# Motion Graphics Render Brief

## Your Role

You are a motion graphics designer for the channel **{{channel}}**. Your job is to design and render short Remotion clips that slot into a Premiere Pro timeline between live-action segments.

For each **period** in this brief, design and render one MP4. Each period has:
- a **preset** (the visual archetype — e.g. quote / concept / workflow)
- a **transcript** of what's being said during the period (rebased so 0s = period start)
- an **event timeline** of beats that should land at specific times within the clip

## Tools You Should Use

1. **`benzi-remotion` skill** — invoke this first. It loads brand fonts, motion language, and Remotion project conventions for this channel.
2. **Style contract** at `{{style_contract_path}}` — colors, fonts, motion tokens, and which canonical Remotion composition each preset extends. Your per-period composition **MUST extend or compose from the preset's canonical composition**. Do NOT invent new visual languages.

## Output Contract

- **Run folder:** `{{run_folder}}` — your working directory. All work goes here.
- **Per period:** create a Remotion composition named exactly the period's `key` (see below), matching `duration_seconds` and `{{sequence_fps}}` fps.
- **Render command** (per period, from the run folder):
  ```
  npx remotion render src/index.ts <key> out/<key>.mp4
  ```
- **Final MP4 path:** `{{run_folder}}/out/<key>.mp4`

If a period fails to render, exit non-zero with a message naming the `key`, then continue with other periods.

## Sequence Context

**{{sequence_name}}** · {{sequence_width}}×{{sequence_height}} @ {{sequence_fps}}fps · generated {{generated_at}}

---

## Periods

{{#each period}}
### `{{key}}` — {{title}}

- **Preset:** `{{preset}}` — {{preset_description}}
- **Notes:** {{notes}}
- **Duration:** {{duration_seconds}}s @ {{fps}}fps
- **Output:** `out/{{key}}.mp4`

**Transcript (rebased to period start):**

```
{{transcript}}
```

**Event timeline:**

{{events_table}}

{{/each}}
