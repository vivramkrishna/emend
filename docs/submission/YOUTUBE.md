# YouTube upload kit: V1–V5

Paste-ready titles and descriptions. Upload V1 first: Devpost needs it **Public** (an unlisted video is refused).
After uploading, send the links back so the README, VIDEOS.md and DEVPOST.md placeholders can be replaced in one edit.

## Files

| Video | Video file | Captions | Thumbnail |
|---|---|---|---|
| V1 · Submission (3:44) | `video/out/v1.mp4` | `video/out/v1.srt` | `docs/images/video-thumbnail.png` (16:9) |
| V2 · Judge walkthrough (1:50) | `video/out/v2.mp4` | `video/out/v2.srt` | `docs/images/videos/v2.jpg` |
| V3 · Every feature (3:54) | `video/out/v3.mp4` | `video/out/v3.srt` | `docs/images/videos/v3.jpg` |
| V4 · How it's built (3:15) | `video/out/v4.mp4` | `video/out/v4.srt` | `docs/images/videos/v4.jpg` |
| V5 · Without Emend (0:53) | `video/out/v5.mp4` | `video/out/v5.srt` | `docs/images/videos/v5.jpg` |

The `.mp4` and `.srt` files are on this machine only (git-ignored). Devpost's own thumbnail is
`docs/images/video-thumbnail-3x2.jpg` (1500×1000; Devpost crops to 3:2).

## Settings (the same for all five)

| Setting | Value |
|---|---|
| Visibility | **Public** for V1 (required). Public or Unlisted for V2–V5. |
| Audience | No, it's not made for kids |
| Altered or synthetic content | No. The narrator is a synthetic voice that doesn't imitate a real person, and every screen recording is real. The description says the voice is synthetic. |
| Category | Science & Technology |
| Video language | English |
| Captions | Subtitles → Add language → English → Upload file → **With timing** → pick the `.srt` |
| Playlist | New public playlist **"Emend · Codegeist 2026"**, in this order: V1, V2, V5, V3, V4 |

Links below use `https://github.com/vivramkrishna/emend` (public since 14 Dec).

Lessons from Plainsight's uploads (14 Dec):
- YouTube Studio's file picker needs a person: pick the `.mp4` yourself; Claude can fill in everything else.
- Description links stay plain text until the channel's one-off phone verification is done
  (Studio → Settings → Channel → Feature eligibility). A playlist description with a link also asks for it.
- After upload, check each video is Public (or Unlisted) and that the English subtitles show as published.

## Published (17 Dec 2026)

All Public, captions (our timed `.srt`) published, custom thumbnails, end screens (playlist + next video in playlist order).

| Video | Link |
|---|---|
| V1 · Submission | https://youtu.be/1JIUCAabjBc |
| V2 · Judge walkthrough | https://youtu.be/DyHBijQlHTo |
| V3 · Every feature | https://youtu.be/WsIVyUOX7no |
| V4 · How it's built | https://youtu.be/MA0MHJebhb8 |
| V5 · Without Emend | https://youtu.be/sXzUJVf6qDg |
| Playlist "Emend · Codegeist 2026" (V1, V2, V5, V3, V4) | https://www.youtube.com/playlist?list=PLTTE2nfOad-c |

## V1 · Submission

**Title**

```
Emend: suggested edits for Confluence, from people and AI agents (Codegeist 2026)
```

**Description**

```
Confluence Cloud has no suggesting mode. Someone spots a wrong number on a page and can only leave a comment; an AI agent asked to "update the runbook from this PR" either edits the page as you with no review, or leaves a chat reply nobody applies.

Emend is a Forge app that gives people and agents one reviewed queue of exact text edits. Select text → Suggest edit. The page editor sees the change word by word, previews the whole paragraph before and after, and applies it as a new page version. If the text has changed since, Emend refuses with Conflict, Ambiguous or Not supported and writes nothing.

Agents (Rovo, Claude Code and other MCP clients via Atlassian's MCP server) can only propose. No agent tool can apply.

0:00 The problem today
0:58 Suggest an edit
1:24 The review queue and agent suggestions
1:45 Claude Code over Atlassian MCP
1:58 Preview and apply
2:11 Conflict and refusals
2:32 How it's built
3:09 Try it in three minutes
3:30 Known limits

Try it: https://github.com/vivramkrishna/emend/blob/main/docs/JUDGES.md
Code: https://github.com/vivramkrishna/emend

More videos (playlist): https://www.youtube.com/playlist?list=PLTTE2nfOad-c
Judge walkthrough (1:50): https://youtu.be/DyHBijQlHTo

The narration is a synthetic voice. Every screen recording is real, on a Confluence Cloud demo site.
```

Chapter times come from the edit timeline of the final render.

## V2 · Judge walkthrough

**Title**

```
Emend judge walkthrough: install and try it in 7 steps (Codegeist 2026)
```

**Description**

```
The judge's path through Emend, the same steps as the guide inside the app. Under two minutes. Written guide with the install link: https://github.com/vivramkrishna/emend/blob/main/docs/JUDGES.md

0:00 What you need
0:07 Step 1 · Install
0:13 Step 2 · Settings → Emend
0:20 Step 3 · Create the demo page
0:36 Step 4 · Preview and apply
0:51 Step 5 · Conflict
1:10 Step 6 · Rovo agent (optional)
1:32 Step 7 · Live check

The narration is a synthetic voice. Every screen recording is real.
```

## V3 · Every feature

**Title**

```
Emend: every feature, from suggesting to undo (Codegeist 2026)
```

**Description**

```
Every Emend feature in under four minutes: suggesting (which copy, evidence links), reviewing (preview, batch apply, reject with a note, withdraw), refusals (Conflict, Ambiguous, Not supported, stale preview), revert and highlight repair, agents (Rovo and MCP), and the admin settings.

0:00 Suggesting
0:41 Reviewing
1:56 When Emend says no
2:34 Fixing and undoing
2:54 Agents
3:31 Admin

Code and docs: https://github.com/vivramkrishna/emend
The narration is a synthetic voice. Every screen recording is real.
```

Chapter times are from `video/out/v3-chapters.txt`; check them against the final render.

## V4 · How it's built

**Title**

```
Emend architecture: a pure TypeScript edit engine on Forge (Codegeist 2026)
```

**Description**

```
How Emend is built: one Forge app, all inside Atlassian, no AI model and no outside hosts. A pure TypeScript engine finds the quoted text, plans the smallest edit and proves nothing else on the page changed (invariant I-1). Apply needs a single-use preview token, re-reads the page and writes once, as the reviewer. Agents get propose-only tools, and a test fails the build if they could reach the page writer.

Architecture and decisions: https://github.com/vivramkrishna/emend/blob/main/docs/ARCHITECTURE.md
Benchmark (self-authored, synthetic): https://github.com/vivramkrishna/emend/blob/main/docs/BENCHMARK.md

The narration is a synthetic voice. Test counts on screen are from 11 Dec 2026.
```

## V5 · Without Emend

**Title**

```
Suggesting a Confluence edit today, without Emend (Codegeist 2026)
```

**Description**

```
What happens today when someone spots a mistake on a Confluence Cloud page and can't edit it: an inline comment, a phrase that appears three times, and a sentence that may have changed in the meantime. The comment is recorded on a real Confluence Cloud site with no app involved; the points about agents are shown as text cards.

The Emend submission video: https://youtu.be/1JIUCAabjBc
All Emend videos (playlist): https://www.youtube.com/playlist?list=PLTTE2nfOad-c
The narration is a synthetic voice.
```
