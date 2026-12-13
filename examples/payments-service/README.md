# payments-service (demo fixture)

A two-line config used in Emend's demo. The seeded Confluence page "Emend demo – Refund policy" documents it in its **Payments runbook** section ("The payment gateway timeout is 30 seconds. Retries happen three times with backoff.").

Demo: a pull request changes `gateway.timeout` to `45s`. Run Claude Code's `/emend-docs-from-pr <that PR> <demo page URL>` (see [external/](../../external/README.md)). It proposes "timeout is 30 seconds" → "timeout is 45 seconds" with the PR as evidence. The page editor previews and applies it from **Emend** in the byline. If the seeded rival suggestion (30 → 60) was applied first, Emend refuses with **Conflict** instead.

The code block on the page (`gateway.timeout=30s`) can't be changed by a suggestion: Emend reports **Not supported** for text in code blocks, so it's edited by hand.
