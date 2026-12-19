---
name: mousify-video
description: Turn work you just did (or any recent screen recording) into a finished video with Mousify — use when the user asks for a video, short, tutorial or demo of what was built, or says "make a video of this / of my latest recording".
---

# Mousify: work → video

Mousify runs on this machine and exposes an MCP server (`mousify`). It records the screen with
telemetry (clicks, windows, sites, typed text, agent milestones), so its director writes narration
from **what actually happened**, not from guessing at pixels. Your job is small: tell it what the
video is for, then let it work.

## Steps

**Mousify not installed yet?** If the tool list has `install_mousify` (and little else), Mousify is missing on this
computer. Ask the user whether it may be installed, then call `install_mousify({ consent: true })` and call it again
every 20–30 s until it reports the full tool list; it downloads the signed official installer, installs it for this
user, opens Mousify and turns on its MCP server. On a fresh install there are no recordings: `record_start`, do the
task on screen, `record_stop`, then use that recording.

1. **Give it the context** — always, right before `create_video`, even if the Stop hook already sent one:
   `attach_context({ source:"claude-code", task, files:[...], commands:[...], summary })`
   **The one exception: the recording is not of your work** (the user's own gameplay, a screen recording they made
   themselves). Skip this step then — a work record there makes the narration talk about your coding over their
   footage. Mousify already leaves out a hook-sent record on gameplay recordings (`create_video` returns
   `agentContext: "(left out) …"`), but a record you attach yourself is always used, so only attach when the video
   is about what you did.
   The hook only guesses from the transcript (last non-trivial user message = task, recent edits/commands);
   when the user just said "go" or the session mixed several jobs, that guess is wrong and the narration
   will state wrong facts. You know exactly what you did — say it: one-line task, the files you changed,
   the commands that mattered, a 3–6 sentence summary in the order things happened. The latest attach wins.
   **Attach from the same MCP connection that calls `create_video`** (and pass your `sessionId`): Mousify only uses
   the work record of the caller, so a helper script that calls `create_video` under another client name gets
   *no* steps — `get_video_status` then shows a `work_record_unused` flag.
   **Always pass `steps`** — one entry per step in the order it happened, written for a viewer, because they
   become the on-screen step cards: `title` = a 2–6 word verb phrase ("Read the old notes"), `detail` = one plain
   sentence with the concrete result ("zh/en bodies are 86 lines each, the addendum 33"), and `before`/`after`
   only when the step changed something nameable ("v0.8.0" → "v0.8.1", "86 lines" → "100 lines"). Raw commands
   go in `evidence`, never in the title. A viewer cannot read a screenshot of a text UI; they can read a sentence.
   Mousify picks the card layout from what the step leaves behind — a command becomes a terminal card, a commit id
   becomes a commit card, a changed file becomes a file card, `before`+`after` become a comparison card, and a step
   with only a sentence becomes a plain one. That guess is right most of the time; override it with
   `card: "terminal" | "commit" | "file" | "diff" | "state"` when it is wrong, or `card: "none"` when a step does not
   deserve a card at all (setup, waiting, anything the viewer gains nothing from seeing named).
   task = what the user asked for; files/commands = what you touched and ran; summary = what changed.

2. **Pick the source**:
   - the user just worked while Mousify was recording → `source:"latest"`;
   - they name a recording → `get_recent_recordings()` and pass its `path` (or its `project` if one exists);
   - a project is already open in the Mousify editor → omit `source`.

3. **One call**:
   `create_video({ source, goal, audience, tone, format, duration, narration, voice })`
   Agent videos narrate at least one line per step you passed in `steps`, more for long steps (no opener — the step card titles the video; at most one short closer), in a neutral technical voice;
   pass `persona:"user"` to use the user's saved persona instead, `style` to override the pacing style.
   `voice`: local Chinese voices are zh-m2 (male, Beijing accent — most stable, the default for Chinese), zh-m1, zh-f1; English en-f1 / en-m1.
   - `format`: `youtube_short` / `tiktok` / `reels` / `vertical` → 9:16 reel; `landscape` / `youtube` → 16:9.
   - `duration` (10–180 s) → highlight reel of about that length; omit for full length with idle stretches sped up.
   - `narration:false` → silent cut (no AI key needed).
   - `goal` is the most important field: say what the viewer should understand, not what the footage contains.
   - Several recordings → ONE video: pass `sources: [path1, path2, …]` (in playing order) instead of `source`.
     Mousify joins them first (stage `stitching`, seconds to minutes), carries each recording's click / window /
     typing telemetry and your milestones across, then cuts as usual. `range` cannot be combined with `sources`;
     game combat logs are not carried across recordings yet.
   - The user does not need the Mousify editor open. With no editor open the job runs in an editor window the user
     never sees (nothing pops up, nothing steals focus); `get_video_status` reports `window: "hidden"`. Pass
     `window: "visible"` if the user wants to watch. When a stage needs a human (`privacy_review`, `precheck_blocked`),
     call `get_video_status({ reveal: true })` to bring that window in front of them, and tell them why.

4. **Poll** `get_video_status()` every 15–30 s. Stages: selecting → drafting narration → voicing → exporting → done
   (with `sources`, `stitching` → `opening` come first; `stage:"failed"` there carries the reason in `error`).
   A 1-minute 4K recording takes about a minute; narrated reels take a few minutes.

5. **Acceptance gate — do all of it before you say "done"**. When `stage:"done"`:
   1. Read `qa` in that same `get_video_status` reply. `needsReview:true` means the cut is NOT acceptable as is.
      Each flag names the defect: wrong voice, line count ≠ steps, a take sped ≥1.2× or cut off at 1.35×, a card
      title that had to be shrunk, a caption bleeding over a card. Fix the cause (shorter `detail`/`title`, the right
      `voice`, fewer steps) and run `create_video` again — or, if you cannot, tell the user the exact flags. Never
      report a flagged cut as finished.
   2. Call `review_cut({ deliveryLanguage })` with the language the narration is in; treat `high` issues like flags.
   3. Call `get_output_frame({t})` at every `qa.cardTimesOut` entry (each step card, and the summary card last), plus
      one frame in the middle of a zoomed stretch and one near the end. Look at each: is the card text readable and
      complete? Is the pushed-in view showing the thing the step talks about? If not, say so.
   4. Only then give the user the `output` path, together with what QA and the frames showed (voice used, lines/steps,
      anything that is still off). A clean report is "qa pass, review_cut ok, N frames checked", not "rendered".

## Don'ts

- Don't drop to the fine-grained tools (`apply_ops`, `dub_subtitles`, …) unless the user wants to edit a specific timeline by hand.
- Don't start a second `create_video` while one is running — `get_video_status` says `running:true`.
- Don't describe the video before you've looked at a frame of it.
- Don't skip the acceptance gate because the render "succeeded" — every defect in the first dozen agent videos
  (wrong voice, cut-off narration, unreadable cards) was visible in `qa` / frames and was caught by the user instead.
