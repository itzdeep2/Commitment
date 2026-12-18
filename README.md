Upgrading? Read [UPGRADE.md](UPGRADE.md) first.

# Commitment

12 weekly updates for teen makers. A Cloudflare Worker serves the site and a single SQLite-backed Durable Object stores this event. No separate D1 setup, Pages Functions, password, GitHub Actions or build step.

## Launch checklist

1. Extract the ZIP. Put its contents at the GitHub repository root, including public/, worker.js, app.js and wrangler.jsonc. Replace old site files first. Never commit tokens or .dev.vars. Back up your old Worker before replacing it. This app starts with an empty event database and does not import old records.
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
7. Confirm the RSVP address, December deadline, website copy and #commitment Slack channel in public/index.html. The CTA goes to an external RSVP page, not an internal counter. Update the static prize examples if the lineup changes. Confirm event approval, prize funding, eligibility, privacy and fulfillment arrangements before opening.

## Operating the event

- /dashboard shows progress, history and orders. Connect Hackatime within your session to ship. Identity must match by Slack ID when both provide one, otherwise by email. Tokens stay server-side. Reconnect after signing out or when access expires. Expired sessions are cleared at the next sign-in.
- Each UTC week is seven days from kickoff. One submission per week, rejected work can be resubmitted that week. Hackatime's date-range hours are an account-wide ceiling, rounded down, not proof of time spent on a specific project. Provider date boundaries may differ. Check evidence manually. Ship after tracking your weekly hours, since the snapshot is taken at submission.
- /reviewer is the queue. Approve whole hours, reject with feedback or escalate to fraud review. Feedback is visible to participants. Self-review is blocked. The competition counts distinct projects acted on per staff member in the active window, including escalations. Starting another replaces the standings window.
- /admin lets admins search members, inspect all statuses, resolve fraud, roll back decisions, adjust balances with a reason, inspect history, start a review-a-thon, edit inventory and fulfill orders. Only OWNER_EMAIL can set kickoff and grant/revoke roles by primary email or Slack ID. Remove both grants if both identifiers were used. Unauthorized panel visits return home.
- 1 approved whole hour = 1 stake. 10+ approved hours qualifies a week. 45 hours shows certificate eligibility, issuance is manual. All 12 qualifying weeks unlock one grand choice independent of normal purchases. Grand choices default to 0 stakes and zero stock. Set stock only when confirmed. Create regular rewards with Grand prize unchecked. Upload small images or use trusted HTTPS URLs. Set stock to 0 to pause an item.
- Fulfill privately using the order email and an approved delivery workflow. Check eligibility before sending anything. Mark fulfilled after delivery arrangements. Rollback reverses credits and can create a negative balance. It does not cancel orders or undo shipments. Resolve affected orders manually.
- Before collecting participant data, publish your privacy/retention terms and restrict staff access. Stores account identifiers, submissions, decisions, transactions, orders and suggestions. No postal addresses collected. This is a small-event implementation with unpaginated admin history and inline images. Keep images small. No automated shipping, certificate generation, or external fraud integration.

## Local checks

Node 24. Run npm test (in-memory SQLite, simulated provider) and npx wrangler dev. For production use npx wrangler deploy from the extracted directory if deploying manually. No external dependencies for runtime. Worker secrets must be configured separately for each environment. For local OAuth use a registered HTTPS development origin and separate credentials.

## Credits

Dhritideep Pathak · Hack Club community project.
[Flag](https://assets.hackclub.com/flag-orpheus-top.svg) · [Brand](https://hackclub.com/brand) · [Rawr gallery](https://rawr.hackclub.com/) (rad_skater_dino.png and Robertrover811_dino_rocket.png).
DM Sans, Bricolage Grotesque and Caveat from Google Fonts, Lucide icons. Licenses in public/.
[Hackatime OAuth](https://hackatime.hackclub.com/docs/oauth/oauth-apps) · [Hack Club Auth](https://auth.hackclub.com/docs/oauth-guide).
