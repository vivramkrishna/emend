# Security policy

Emend is a Forge app for Confluence Cloud. It runs entirely on Atlassian: no servers of its own, no
`permissions.external` in the manifest, no AI model, and all data in Forge SQL scoped to the installation. See
[docs/THREAT-MODEL.md](docs/THREAT-MODEL.md) for what an attacker can try and what stops it, and
[docs/PRIVACY.md](docs/PRIVACY.md) for what is stored and for how long.

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

- **GitHub:** this repository's **Security** tab → **Report a vulnerability** (private to the maintainer).

Include the app version, the steps to reproduce, and what an attacker gains. You will get an acknowledgement within
**3 business days**.

Ordinary bugs and feature requests go to this repository's Issues.

## Supported versions

Only the latest production version receives fixes. Forge rolls out minor versions to every installation
automatically, so customers don't need to update by hand.

## How a reported issue is handled

1. **Triage** (within 3 business days): reproduce it, rate severity with CVSS, and record it privately.
2. **Fix** within the timeframe set by Atlassian's
   [Marketplace security bug fix policy](https://developer.atlassian.com/platform/marketplace/security-bugfix-policy/)
   for that severity, then deploy to production.
3. **Notify** Atlassian and affected customers for critical and high issues, using Atlassian's
   [vulnerability notification template](https://developer.atlassian.com/platform/marketplace/app-vulnerability-notification-template/).
4. **Credit** the reporter in the release notes, if they want it.

## Security incidents

If data may have been exposed (for example, a flaw that let someone apply a change to a page they can't edit), the
steps follow Atlassian's
[security incident guidelines](https://developer.atlassian.com/platform/marketplace/app-security-incident-management-guidelines/):

1. **Contain:** deploy a fix, or turn off the affected feature with a hotfix.
2. **Assess:** use Emend's audit records (IDs, versions, verdicts and actors) and Forge logs to find which
   installations and pages were affected.
3. **Notify:** tell Atlassian through the Marketplace partner channels and affected customers without undue delay, with
   what happened, what data was involved and what they should do.
4. **Review:** record the cause and the fix, and add a regression test.

## What the app does to stay safe

- **Agents can only propose.** The Rovo actions and MCP tools can read page text, create a suggestion and check its
  status. None of them can accept, reject or apply; a manifest test fails the build if one ever could.
- **Applies run as the reviewer.** Reads and writes for people use `asUser`, so Confluence's own permissions decide,
  and Emend checks that the reviewer can update the page before it writes.
- **Exact or nothing.** A change is applied only if the quoted text is still where it was when it was suggested;
  otherwise Emend refuses with Conflict, Ambiguous or Not supported and writes nothing. Everything outside the edit
  is left byte for byte as it was.
- **Page text is data.** Text read from a page is marked untrusted when given to an agent, and the agent's prompt tells
  it never to follow instructions found there.
- **Limits:** a cap on pending suggestions per page and a per-user rate limit on creating suggestions.
- **Minimal storage:** no page bodies, email addresses or display names are stored; suggestion text is cleared 180 days
  after a decision and audit rows are deleted after 365 days. Logs hold IDs, timings and errors, not page bodies.
- CI runs typecheck, lint, the full test suite and the anchoring holdout benchmark on every push; `npm audit` reports
  0 vulnerabilities.
