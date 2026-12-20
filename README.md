<div align="center">

  <a href="https://hackclub.com/">
    <img src="https://assets.hackclub.com/flag-standalone.svg" width="180" alt="Hack Club Flag">
  </a>

  # Commitment 🌱

  **A community YSWS for teen makers, by teen makers.**

  12 weeks. 10 hours a week. Ship something every week.

  Finish that project you've been putting off.

  [Website](https://commitment.itzdeep2.workers.dev/) · [RSVP](https://rsvp.hackclub.community/commitment) · [#commitment](https://hackclub.enterprise.slack.com/archives/C0CPFSMESA2)

  ![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)
  ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
  ![Database](https://img.shields.io/badge/Database-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
  ![Auth](https://img.shields.io/badge/Auth-Hack_Club-EC3750?style=flat-square)
  ![Hackatime](https://img.shields.io/badge/Time_tracking-Hackatime-33D6A6?style=flat-square)

</div>

## Build something you care about

RSVP by **January 15, 2027**. Set up a project, add a cover image and record your progress in devlogs. Connect Hackatime to choose which tracked projects belong to your build. When submissions open, share a working link and explain what changed that week.

| Milestone | Reward |
|---|---|
| Each approved whole hour | 10 stakes |
| 40 approved hours | Printable Certificate of Dedication |
| 12 qualifying weeks and 1,200 unspent stakes | Redeem one available grand prize |

Proposed prizes include an iPad, Nintendo Switch and a $500 laptop grant. Availability depends on funding and stock.

## Maker and staff update

Read [WORKFLOWS.md](WORKFLOWS.md) for the new routes, approval evidence, recording limits, reward rules and fulfillment steps.

## Upgrading Commitment

Read [UPGRADE.md](UPGRADE.md) for staff permissions, campaigns, MCP and budget settings. Keep the existing Worker, secrets and migration history. Include desk.js, ships.js, maker.js and qrcode.mjs at repository root. No D1 migration is needed.

- **Submissions start closed.** Makers can still save projects and publish devlogs. Admins can open submissions in /admin after setting kickoff.
- The dashboard lists lifetime Hackatime totals. Weekly review uses a separate account-wide time ceiling. Reviewers must check project evidence. Previous balances are preserved. Reconcile any awards made at the old rate using a documented adjustment before opening the shop.
- Makers set a public certificate name once and can change it three times from their signed-in dashboard. With a name saved, reaching 40 approved hours issues a certificate automatically. Setting a name after qualifying also issues it. The QR and printed URL point to /verify/ followed by the unique code. This verifies the award and current self-selected name. Anyone with the link can read it. A rollback below 40 invalidates the link until the maker qualifies again.
- Use the same Hack Club account for /dashboard, /reviewer and /admin. Go to **Event office → ＋ Add item** for a photo, price and stock. Reviewers can claim work and view their own decisions. Admins can inspect all staff decisions and roll back reviews.

## Launch checklist

1. Extract the ZIP. Put its contents at the GitHub repository root, including public/, worker.js, app.js and wrangler.jsonc. Replace old site files first. Never commit tokens or .dev.vars. Back up your old Worker before replacing it. Fresh installations start empty. Existing installations must preserve the same Worker and EventStore binding.
2. In Cloudflare Workers & Pages create a **Worker**, connect your GitHub repository, name it commitment, root /, leave build command empty, deploy command npx wrangler deploy. For an existing Worker connect the repo under Builds. Check the resulting HTTPS address. Use one canonical domain for login and callbacks.
3. In https://auth.hackclub.com/developer/apps/new create Commitment. Use Authorization Code, confidential server-side client, scopes email and slack_id. Homepage is your live root. Redirect URI (replace the example hostname everywhere with the actual Worker or custom domain):
   https://commitment.itzdeep2.workers.dev/auth/hackclub/callback
4. In https://hackatime.hackclub.com/oauth/applications create Commitment. Select profile and read, Confidential application ON, Use Hack Club Auth for login ON. Redirect URI:
   https://commitment.itzdeep2.workers.dev/auth/hackatime/callback
5. In Worker Settings → Variables and Secrets, add five **runtime secrets** and deploy changes. These are not build tokens.
   - HC_ID and HC_SECRET from Hack Club Auth
   - HT_ID and HT_SECRET from Hackatime
   - OWNER_EMAIL matching your Hack Club Auth primary email exactly
6. Sign in on the live site. Open /admin to set the first day in UTC before anyone ships. Test both providers with real accounts before announcing. If a provider returns 401, reconnect. Do not share callback URLs containing codes.
7. Confirm the RSVP address, January 15, 2027 deadline, website copy and #commitment Slack channel in public/index.html. The CTA goes to an external RSVP page, not an internal counter. Update the static prize examples if the lineup changes. Confirm event approval, prize funding, eligibility, privacy and fulfillment arrangements before opening.

## Operating the event

- /dashboard shows progress, history and orders. Connect Hackatime within your session to ship. Identity must match by Slack ID when both provide one, otherwise by email. Tokens stay server-side. Reconnect after signing out or when access expires. Expired sessions are cleared at the next sign-in.
- Each UTC week is seven days from kickoff. One submission per week, rejected work can be resubmitted that week. Hackatime's date-range hours are an account-wide ceiling, rounded down to hundredths, not proof of time spent on a specific project. Provider date boundaries may differ. Check evidence manually. Ship after tracking your weekly hours, since the snapshot is taken at submission.
- /reviewer is the queue. Approve up to two decimal places of hours, reject with feedback or escalate to fraud review. Feedback is visible to participants. Self-review is blocked. The competition counts distinct projects acted on per staff member in the active window, including escalations. Starting another replaces the standings window.
- /admin lets admins search members, inspect all statuses, resolve fraud, roll back decisions, adjust balances with a reason, inspect history, start a review-a-thon, edit inventory and fulfill orders. Only OWNER_EMAIL can set kickoff and grant/revoke roles by primary email or Slack ID. Remove both grants if both identifiers were used. Signed-in makers without access return to /dashboard.
- 1 approved whole hour earns 10 stakes. 10+ approved hours qualifies a week. 40 approved hours qualify for automatic certification. One grand reward requires 12 qualifying weeks and costs 1,200 unspent stakes. Set stock only when confirmed. Create regular rewards with Grand prize unchecked. Upload small images or use trusted HTTPS URLs. Set stock to 0 to pause an item.
- Fulfill privately using the order email and an approved delivery workflow. Check eligibility before sending anything. Mark fulfilled after delivery arrangements. Rollback reverses credits and can create a negative balance. It does not cancel orders or undo shipments. Resolve affected orders manually.
- Before collecting participant data, publish your privacy/retention terms and restrict staff access. Stores account identifiers, submissions, decisions, transactions, orders and suggestions. No postal addresses collected. This is a small-event implementation with unpaginated admin history and inline images. Keep images small. Shipping and fraud investigation are manual.

## Local checks

Node 24. Run npm test (in-memory SQLite, simulated provider) and npx wrangler dev. For production use npx wrangler deploy from the extracted directory if deploying manually. No external dependencies for runtime. Worker secrets must be configured separately for each environment. For local OAuth use a registered HTTPS development origin and separate credentials.

## Credits

Dhritideep Pathak · Hack Club community project.
[Flag](https://assets.hackclub.com/flag-orpheus-top.svg) · [Brand](https://hackclub.com/brand) · [Rawr gallery](https://rawr.hackclub.com/) (rad_skater_dino.png and Robertrover811_dino_rocket.png).
DM Sans, Bricolage Grotesque and Caveat from Google Fonts, Lucide icons. Licenses in public/.
[Hackatime OAuth](https://hackatime.hackclub.com/docs/oauth/oauth-apps) · [Hack Club Auth](https://auth.hackclub.com/docs/oauth-guide).

[Slack glyph](https://fontawesome.com/icons/slack) by Fonticons, Inc. (CC BY 4.0, white fill). QR generator by Kazuhiko Arase, see [license](QR-LICENSE.md).

## Ships double-dip checks

Deploy the full archive to the same Worker as v3. Include ships.js and preserve your existing Worker secrets, migration history and Durable Object binding. No new keys or database migrations are required.

1. Makers enter a project or demo URL and optionally a separate HTTPS repository URL when shipping.
2. Commitment saves the ship first and checks the public Ships feed in the background. No maker credentials or project details are sent to Ships. Open /reviewer or /admin/projects to see the result. Refresh after a pending check. Use Check Ships for older records or Recheck Ships after an interrupted check.
3. Staff compare previous program, date, hours, links and excerpt against the new work. A possible match or existing manual flag requires confirmation of new hours before approval. Lower the approved hours if some work overlaps, or escalate for fraud review if uncertain. The existing staff verdict stays separate. No automatic penalties or changes to balances.

The checker streams the public ysws_entries array. GitHub repository links are compared by owner and repository. Other links retain meaningful queries. Description-only matches use at least eight shared words and 75% Jaccard similarity. Commitment entries are skipped. Results show up to eight examples, with link matches first. Identical checks can reuse a cached result for five minutes. Reports are saved with the submission until rechecked.

No match does not prove originality. Renamed repositories, redirects and unlisted projects can be missed. If the feed fails or times out, check manually. Previously reported matches remain visible on failed retries. A check stuck in progress requires a staff recheck before approval. Test against the real feed under your Worker CPU limits before launch.
