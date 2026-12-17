# Try Emend in five minutes

You need a Confluence Cloud site where you can install apps, and a space where you can add pages. Rovo is optional (step 6). Video of these steps (1:50): https://youtu.be/DyHBijQlHTo

## 1. Install

1. Open the **[install link][install-link]** (production app, Confluence).
2. Pick your site and approve the requested access. The scopes are listed in [PRIVACY.md](PRIVACY.md#scopes).
3. When Confluence first asks, allow Emend to act as you. This is Forge's one-time consent; every read and write then runs with your own Confluence permissions.

## 2. Open the settings page

Confluence → **Settings** (gear, top right) → in the left menu under **Apps**, choose **Emend**. (Or type "Emend" in the settings search box.) The page opens with **Try Emend in 3 minutes**, and each step ticks off as you do it.

## 3. Create the demo page

In the guide, pick a space and choose **Create demo page**. It creates "Emend demo – Refund policy" with five suggestions:

| Suggestion | From | What it shows |
|---|---|---|
| refund window 14 → 30 days (the *second* of three identical phrases) | you | Choosing which copy when text repeats |
| gateway timeout 30 → 45 seconds, with a pull-request link | "Demo agent (seeded example)" | An agent's suggestion: declared agent name, evidence |
| gateway timeout 30 → 60 seconds | you | A competing change to the same sentence |
| finance on-call "within one business day" → "within four business hours" | you | A change inside an info panel |
| retries "three times" → "five times" | you | A change next to bold text; formatting is kept |

## 4. Review, preview and apply

1. Choose **Open the demo page**. The byline at the top shows **Emend · 5**, and the suggested phrases are highlighted.
2. Select **Emend** in the byline. Each card shows the change, who proposed it, the reason, the evidence link and a live verdict (**Ready**).
3. On the **45 seconds** suggestion, choose **Preview & accept**. You see the paragraph before and after.
4. Choose **Apply change as you**, then **Reload page to see the change**: the new wording is there, page history shows a new version **by you**, and the highlight thread has a reply "✔ Accepted by … in version N".

## 5. Watch it refuse

Open the queue again. The **60 seconds** suggestion now shows **Conflict**: the text it wanted to change is gone, so Emend will not write it. Reject it with a note, or leave it.

Then try your own: select any text on the page, open the selection menu (**•••**) and choose **Suggest edit**. Try selecting text inside the code block at the bottom: Emend refuses it and explains why.

## 6. Ask the agent (optional, needs Rovo)

Open Rovo chat on the demo page, choose **Emend Copy Editor**, and paste:

> Payments raised the gateway timeout to 90 seconds in https://example.com/payments/pull/512. Suggest that fix on this page.

The agent reads the page and proposes; it cannot apply. Its suggestion appears in the queue as "via Emend Copy Editor (declared by agent) for *you*".

## 7. Run the live check

Back in **Settings → Emend**, choose a space under **Live check** and select **Run live check**. On a scratch page in your site, it:

1. creates the page,
2. saves two suggestions for the same sentence and highlights them,
3. refuses text that appears twice until a copy is chosen,
4. refuses text inside a code block,
5. previews and applies one suggestion through the normal Apply path,
6. checks everything else on the page is unchanged,
7. refuses the competing suggestion as a Conflict,
8. moves the scratch page to the trash.

It reports **10 of 10 checks passed** on your site.

## MCP clients (optional)

1. A site admin enables the app's tools: **Atlassian Administration → Apps → Sites → your site → Connected apps → Emend → expose tools to MCP-compatible apps**.
2. In Claude Code: `claude mcp add --transport http emend https://mcp.atlassian.com/forge/1f3d684d-4616-4adb-a9f4-2ef170ae1c52`, then `/mcp` to sign in.
3. Ask it to use `get-page-text` and then `suggest-page-edit` with a short exact quote, a replacement, a reason and an evidence link. Review the result in the page's queue.

## Clean up

**Settings → Emend → Remove demo data** asks for confirmation, then moves the demo page to the trash and deletes only its seeded suggestions.

## Limits to know

- Emend guards edits made through Emend; people and other apps can still edit pages directly.
- Edits stay inside one paragraph, list item, heading or table cell. Macros, code blocks, mentions and text across a link edge are refused.
- Highlights can fail near links and macros; the suggestion is still saved as "Not highlighted".
- Live docs and blog posts are not supported.

[install-link]: https://developer.atlassian.com/console/install/1f3d684d-4616-4adb-a9f4-2ef170ae1c52?signature=AYABePXyFNKFS0BziUm13m%2B9ldcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBBL1kOqPNkaNyQ2CFZNDaVQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOYdImsgATwiGkvirgIBEIA7Af0ISl%2FxTv9msY2bjp%2F9fpk7z3gs%2BMMJyEk9SNdgyZGFlmsfmK4wtCO5qpqWEXKHy4ASOnSEW%2FOhs9UAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH042LtrJ00tEXsNVoG7Af8AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMpep4%2BKfmJEsdx9gkAgEQgDtugcGNXH7R9cPC0kxhNVASoRnATVnoS2x2xEhqsNTUjQO97QlQBPnBwRzB0YeMN61UACLIqhXVtLnVMwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAa0qiMmsRxZI0QhuL7Nwij4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxMZTUrPiBHdFIsHe4CARCAOwVgBkuHWgvy2go9Gr%2FUKB0JxaF7gDL%2BEJvUzz95Qt64dHmOG7N48bJCFD9xVbBV198YOKzO9RcznBiIAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEf5OVHRhafO%2BlmKKKO0OT%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJu90H%2Bcec%2BF5QR6IpuAjdp0o%2FBtEInyzqyl17F%2Fj7OxmhcL6MMX2jKR1D%2FeDHgq7HQ3bijPtXZpxiJEIz%2FvxRlmSc%3D&product=confluence
