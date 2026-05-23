# EditAccel — Periods Render Brief

You are generating short branded video clips for the channel **{{channel}}**.

**Engine:** Remotion. Use the `benzi-remotion` skill for compositions, motion, and project setup conventions.

**Style contract:** read `{{style_contract_path}}` for colors, fonts, motion timings, and the canonical composition each preset maps to.

**Run folder:** `{{run_folder}}` — all output goes here.

**Sequence:** {{sequence_name}} · {{sequence_width}}x{{sequence_height}} @ {{sequence_fps}}fps · generated {{generated_at}}

---

## Output contract

For each period below:

1. Create a Remotion composition named exactly `{{output_composition}}` (will vary per period).
2. Match the period's `duration_seconds` and `fps` exactly.
3. Render to MP4 at the path `{{output_mp4}}` (relative to the run folder).
4. The composition must extend / reuse the preset's canonical composition from the style contract — do NOT invent new visual languages.
5. Event timings drive on-screen beats. Place each event's content at its `time (s)` value within the composition.

**Failure protocol:** if a period fails to render, exit non-zero with a message naming the period `key`. Other periods should still attempt.

---

## Periods

{{#each period}}
### `{{key}}` — {{title}}

- **Preset:** {{preset}}
- **Preset brief:** {{preset_description}}
- **Notes:** {{notes}}
- **Duration:** {{duration_seconds}}s @ {{fps}}fps
- **Output:** `{{output_mp4}}` (composition: `{{output_composition}}`)

**Transcript (rebased to period start):**

```
{{transcript}}
```

**Event timeline:**

{{events_table}}

{{/each}}
