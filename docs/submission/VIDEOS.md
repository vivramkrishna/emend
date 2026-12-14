# Emend videos

One video is the Codegeist submission (public YouTube, under 5 minutes). Four more are for judges who want more.
They use the same pipeline and look as the Plainsight videos (copied into [`video/`](../../video/)): dark framed
screens with a headline above, burned-in captions, Remotion graphics, synthetic narration (Kokoro, local).

| Video | Status | Length | Script |
|---|---|---|---|
| **V1 · Submission**: problem, how it breaks today, Emend, Claude Code over MCP, how it's built, proof, judge path, limits | rendered | 3:44 | [v1-submission.md](../../video/scripts/v1-submission.md) |
| **V2 · Judge walkthrough**: [JUDGES.md](../JUDGES.md) step by step | rendered | 1:50 | [v2-judge-walkthrough.md](../../video/scripts/v2-judge-walkthrough.md) |
| **V3 · Every feature**, with YouTube chapters | rendered | 3:54 | [v3-feature-guide.md](../../video/scripts/v3-feature-guide.md) |
| **V4 · How it's built** (test counts on screen are from 11 Dec) | rendered | 3:15 | [v4-architecture.md](../../video/scripts/v4-architecture.md) |
| **V5 · Without Emend**: today's Confluence, no app | rendered | 0:53 | [v5-without-emend.md](../../video/scripts/v5-without-emend.md) |

YouTube links: _coming soon_ <!-- TODO after upload -->. Upload titles, descriptions and settings: [YOUTUBE.md](YOUTUBE.md).
Thumbnails: [`video-thumbnail.png`](../images/video-thumbnail.png) (16:9, YouTube) and
[`video-thumbnail-3x2.jpg`](../images/video-thumbnail-3x2.jpg) (1500×1000, Devpost), made by `video/remotion/Thumbnail.tsx`
(typographic, no generated image).

Every screen in V1–V3 and V5 is a real recording on a Confluence Cloud demo site (development install), made by
`video/record/` with Playwright. Cards and diagrams are Remotion graphics. The narration is Kokoro (local, synthetic).

## Rebuild a video

From `video/` (one render at a time on this 14 GB machine):

```bash
uv run voice/tts.py scripts/v4-architecture.md
npx tsx edit/build.ts v4
npx remotion render remotion/index.ts V4 out/v4.mp4 --concurrency=2
npx remotion still remotion/index.ts Thumbnail out/thumbnail.png
```

`edit/shots/v4.json` maps each scene to its picture. Code inserts read the real files at the current commit, so
re-run `edit/build.ts` after changing `src/engine/invariants.ts` or `test/boundary/imports.test.ts`.

Upload V1 as **public** (Codegeist rule); V2–V5 can be unlisted. Upload each `out/<video>.srt` as English captions.
