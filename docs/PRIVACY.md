# Privacy and data handling

## Stored data

Forge SQL, scoped to the installation, stores:
- suggestions: the quoted text (up to 2,000 characters), up to 40 characters of context on each side, the replacement, the reason, the evidence URL, page and version numbers, hashes, the author's account ID, the channel (person or agent), an optional self-declared agent name, the state and decision;
- apply attempts, preview tokens and page leases (short-lived records that make applies safe);
- audit records: IDs, versions, verdicts and actors, never page bodies;
- settings (reviewer policy, demo page IDs).

Emend does not store page bodies, email addresses or display names. Names are resolved live by Confluence when shown. Page bodies are read to find text, preview and apply a change, and are not kept.

## Retention

- Content fields of decided suggestions (quote, context, replacement, reason, note) are cleared **180 days** after the decision.
- Audit rows are deleted after **365 days**.
- Expired preview tokens and old rate-limit counters are deleted.
- Pending suggestions are kept until someone decides or withdraws them.

The purge runs in the hourly scheduled trigger after maintenance (`src/index.ts`, `src/service/maintenance.ts`). Its live runs log without errors (V-029); a purge of real aged data has not been observed live, since no data is that old yet.

## Uninstall

After uninstall, Forge's own data-deletion policy for Forge-hosted storage applies; Emend adds no copy elsewhere. Uninstall is not a promise of immediate deletion. Pages, and the highlight comments Emend created on them, stay in Confluence.

## Access and processing

- No external backend and no external egress: the manifest declares no `permissions.external`. Evidence URLs are shown, never fetched by the app.
- No AI model runs in Emend. Agents can propose text; only an authorized person can apply it.
- Reads and writes for people run **as that user** (`asUser`), so Confluence's own permissions apply. The hourly job runs as the app and only reads pages, closes highlights and purges old data.
- Each user grants Forge's one-time consent for acting as them. Scope changes need admin re-approval.
- External agent clients (Claude Code, Cursor) have their own data handling; this statement covers Emend only.

## Scopes

| Scope | Why |
|---|---|
| `read:page:confluence` | Read the published body and version as the user |
| `write:page:confluence` | Apply an accepted suggestion as the reviewer; create the demo and live-check pages |
| `delete:page:confluence` | Move the demo or live-check page to the trash |
| `read:comment:confluence`, `write:comment:confluence` | Create, reply to, resolve and reopen highlight comments |
| `read:space:confluence` | Space picker for the demo and live check |
| `read:confluence-content.permission` | Confluence's "can this user update this page" check |
