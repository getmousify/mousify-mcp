---
name: mousify-motion-card
description: Render an animated full-frame card with Remotion and drop it into the Mousify timeline — use when a video needs a title card, a step card, a before/after card or an end card with real motion, or when the user asks for "动效卡 / 动效文字 / motion graphics / Remotion" in a Mousify cut.
---

# Animated cards for a Mousify cut

Mousify's own step cards are drawn on a canvas and inserted as stills. When a card needs real
motion — text sliding in, a counter ticking, a diff wiping across — render it with Remotion and
hand Mousify the file. Mousify treats any local image or video as a full-frame **insert card**:
it is *inserted* at a source time, pushing everything after it later, so a card never covers the
recording.

You produce the pixels. Mousify owns the timeline.

## When NOT to use this

- The card is just a title and one sentence → Mousify already draws that, with the right fonts and
  the same palette, for free. `create_video` with `steps` gives you step cards without any of this.
- There is no Node toolchain on the machine → say so and fall back to the built-in cards.
- The user is mid-render → `get_video_status` says `running:true`; wait.

## Steps

1. **Find the gap.** `get_timeline` → `voiceovers` (each with `startOutputSec` / `durSec`) and
   `segments`. A card landing inside a take covers the picture while that line keeps talking.
   Pick a source time where nobody is speaking — between two takes, or before the first one.
   `inserts` shows the cards that already exist.

2. **Match the house style** so the card looks like part of the film, not a sticker:

   | | |
   |---|---|
   | canvas | 1920×1080, 30fps |
   | background | vertical gradient `#111827` → `#0b0f19`, 6px `#00d2d3` bar along the top |
   | accent | `#00d2d3` |
   | title | 88px bold, white, centred |
   | body | 44px, `#c9d1e3` |
   | mono | `Cascadia Mono, Consolas`, `#5b6680` |
   | footer | `Mousify · Agent-to-Video`, 26px, `#3a4152`, bottom-left |

   `template/` next to this file has a Remotion composition that already does all of the above.
   Copy it, change the text, keep the colours.

3. **Render** (2.5–4 s is the useful range; under 2 s nobody reads it, over 5 s it drags):

   ```bash
   npx remotion render src/index.ts StepCard out/card.mp4 --props='{"title":"合并中文稿","body":"三段新内容按板块并入正式稿","before":"86 行","after":"100 行"}'
   ```

   Output must be **h264 mp4** (Remotion's default). Mousify pre-converts anything else for preview,
   which costs a minute and gains nothing.

4. **Drop it in**:

   ```json
   {"op":"add_insert","t":31.9,"path":"E:/…/out/card.mp4","duration":3.0,"id":"card-merge"}
   ```

   `t` is SOURCE time. `duration` is how long the card occupies the finished film — make it match the
   rendered clip, or the card freezes on its last frame (longer) or gets cut off (shorter).
   Give an `id` so you can `set_insert` to retime it or `del_insert` to remove it.

5. **Re-read `get_timeline`.** Cards change the output length: every caption and take after the card
   moved later. If you are about to time captions, read the timeline again first.

6. **Look at it.** `get_output_frame` after export, or `get_preview_frame` before. A card that renders
   fine in Remotion can still be wrong here: text too small for the delivery resolution, or a caption
   from the previous line still on screen over it.

## Putting text ON a card

Captions are anchored to source time, and an insert card has **zero width** on the source timeline —
a normal caption can never land on one. To put text on a card use `insertId`, where `t` becomes an
offset *inside* the card:

```json
{"op":"add_text","insertId":"card-merge","t":0.5,"dur":2.0,"zh":"…","x":0.5,"y":0.8}
```

Usually you do not need this: burn the text into the Remotion card, where you have real layout and
motion. Use `insertId` only for something that has to change after the card is rendered.

## Don'ts

- Don't place a card inside a narration take. Check `voiceovers` first.
- Don't render 4K cards. The delivery is usually 1080p; a 4K card just costs minutes.
- Don't invent a path. `add_insert` verifies the file exists and is a supported format, and will
  reject the op with the reason — read it rather than retrying blindly.
- Don't stack cards back to back. More than a quarter of the film being cards makes it a slideshow;
  Mousify's own card budget uses that same rule.
