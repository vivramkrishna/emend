# Emend videos

One video is the Codegeist submission (public YouTube, under 5 minutes). Four more are for judges who want more.
They use the same pipeline and look as the Plainsight videos (copied into [`video/`](../../video/)): dark framed
screens with a headline above, burned-in captions, Remotion graphics, synthetic narration (Kokoro, local).

| Video | Status | Length | Script |
|---|---|---|---|
| **V1 · Submission**: problem, how it breaks today, Emend, how it's built, proof, judge path, limits | needs recordings | ~4:30 | [v1-submission.md](../../video/scripts/v1-submission.md) |
| **V2 · Judge walkthrough**: [JUDGES.md](../JUDGES.md) step by step | needs recordings | ~3:00 | [v2-judge-walkthrough.md](../../video/scripts/v2-judge-walkthrough.md) |
| **V3 · Every feature**, with YouTube chapters | needs recordings | ~7:00 | [v3-feature-guide.md](../../video/scripts/v3-feature-guide.md) |
| **V4 · How it's built** | **rendered** (`video/out/v4.mp4`) | 3:16 | [v4-architecture.md](../../video/scripts/v4-architecture.md) |
| **V5 · Without Emend**: today's Confluence, no app | needs recordings | ~2:30 | [v5-without-emend.md](../../video/scripts/v5-without-emend.md) |

YouTube links: _coming soon_ <!-- TODO after upload -->. Thumbnail: [`docs/images/video-thumbnail.png`](../images/video-thumbnail.png), made by `video/remotion/Thumbnail.tsx` (typographic, no generated image).

## Why V1–V3 and V5 aren't rendered yet

They show the app on a Confluence site. Emend (development 2.14.0) is deployed but not installed anywhere: the
install on the demo site was held back (PROJECT_STATUS), and no screen may be faked. Each script ends with the list of
recordings it needs (`rec:<name>`). Record them, then build as below.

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
