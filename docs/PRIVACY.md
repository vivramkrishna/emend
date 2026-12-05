# Privacy and data handling

This describes the planned data policy in §J.2 and NFR-06. Live behavior and retention enforcement have not been verified. See [VERIFY-LOG.md](VERIFY-LOG.md).

## Stored data

Forge-hosted SQL stores account IDs, suggestion quotes (up to 2,000 characters), up to 40 characters of context on each side, replacements, reasons, evidence URLs, versions and hashes. It also stores suggestion states, audit records, preview tokens and apply leases. Storage is scoped to the installation.

The app does not store full page bodies, email addresses or people's display names. Names are resolved live for display. An optional agent label is self-declared, not verified identity. Page bodies are read to locate, preview and apply a change; they are not retained as suggestion or audit content.

## Retention and uninstall

Content fields of decided suggestions, including quote, replacement and reason, are cleared 180 days after the suggestion leaves PENDING. Audit rows retain IDs, hashes and versions for 365 days, then are deleted. Pending suggestions are not covered by the decided-suggestion countdown. A daily Forge scheduled trigger (`redline-retention`) runs this purge and also deletes expired preview tokens and old rate-limit counters. Expired leases are replaced on the next lock attempt. The trigger is tested offline only; it has not run on a live site.

Uninstall uses the platform's soft-delete behavior. Reinstalling within 21 days can allow relinking on request. Uninstall is not a promise of immediate permanent deletion.

## Access and processing

Redline has no external backend or external egress. Evidence URLs are stored and displayed, never fetched by the app. Opening a link uses the viewer's own access. External agent clients have their own data handling; this statement covers Redline.

No AI model runs on the write path. Agents can propose text, but only an authorized human reviewer can apply it. Each user grants one-time consent for asUser calls. Scope changes require admin re-approval.
