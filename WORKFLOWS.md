# Commitment • Project and review update

## Deploying over Commitment Ships

1. Back up the existing Worker and its data. Extract the ZIP at the repository root. Preserve custom Worker names, secrets, routes and existing migration history. This package uses the same EVENT binding and EventStore class. No R2, D1, URI or new credentials are needed.
2. With Node 24, run `npm test`. Deploy to a staging Worker with separate test accounts first. Use `npx wrangler deploy` for the existing production Worker when ready. Leave the build command blank. The new parts table is created on first use. Existing gate and award records are preserved.
3. Sign in as owner and check the submission switch in /admin. Opening it also requires an active event week and a maker with linked Hackatime before they can ship. The default on a fresh installation is closed.
4. Verify an upload, video playback, Ships response, Hackatime account and staff roles on the deployed host. Never use real participant data for a staging test.

## Where to work

| Page | Tasks |
| --- | --- |
| /dashboard | Maker home for every role. Projects, time, awards, certificate, orders and Slack preferences. |
| /projects/new | Add a cover, screenshots and description, then select Hackatime sources. Save to open the individual project. |
| /projects/PROJECT-ID | Edit, add project devlogs with files and links, pick a platform and submit a weekly update. |
| /reviewer | Filter by platform, claim, inspect devlogs, check Ships and record a decision. Open My decisions & spot checks for scores. |
| /admin | Monitor activity, control submissions, run a review-a-thon, manage settings. |
| /admin/people | Pre-register, search, ban or restore, inspect work and orders, add or remove stakes. Only the owner grants roles or suspends staff. Remove both email and Slack grants when applicable. |
| /admin/decisions | Review recordings and reasons, score another staff member from 0–10, provide feedback, roll back decisions. Legacy reviews remain in the decision log without retroactive recordings. |
| /admin/orders | Confirm, process, attach tracking, ship, mark delivered, then fulfill. Digital deliveries can go from processing to fulfilled with confirmation. Only carrier/tracking and stage are shown to the maker. |
| /admin/inventory | Create and edit rewards. Shop tools still handle advanced pricing and owner refunds. |
| /admin/audit | Stake ledger and staff actions. |

## Rules

- Each project has its own submission form. One weekly update is allowed per maker across projects. Rejected or returned updates can be resubmitted in the same week. Save project edits first. The submission stores a snapshot of project details. Devlogs remain linked to the project.
- Approvals require a staff recording, 30 characters of technical details and 80 of justification. Changes and rejection need maker-facing feedback and allow an optional private note or recording. Admin and fraud referrals require a private explanation. A match in Ships requires confirmation of new work before approval.
- The time ceiling comes from the account-wide weekly Hackatime total. Inspect the selected project evidence separately. Approved hours equal the ceiling minus hour deflation. The award is the whole number of stakes rounded down from (approved hours minus reward-only deduction) × 10 × selected multiplier. The default multiplier is 1. Bonuses are manual. There is no vote feed or Airtable sync. Only approved hours count for certificates and weekly qualification.
- A, C and R select decisions outside input fields. Ctrl or Command + Enter submits the active decision with confirmation. Staff see a disclosure about pastes into review text fields and macro use. These browser signals are incomplete and cannot establish authorship. The app does not capture clipboard text separately, track keystrokes or monitor other apps.
- Use a clean recording without personal tabs, credentials or private messages. Proof videos are accessible to staff only. Makers can access their own project files. Uploaded media is private to signed-in permitted accounts. External links have their own privacy settings.

## Media and scale

Images up to 6 MiB, videos up to 48 MiB. JPG, PNG, WebP, MP4, MOV and WebM are accepted. Playback and clipboard support depend on the browser and codec. Use file selection or drag and drop if paste is unavailable. Up to eight files per devlog or gallery. The cover uses the existing compressed image flow.

Media uses 512 KiB chunks in the existing SQLite Durable Object. The app limits file storage to 256 MiB per maker or 2 GiB per staff account, subject to lower Cloudflare plan limits. This is a small-event setup. Failed forms can leave uploaded files behind and removing an attachment does not delete stored bytes. There is no automatic purge. Establish a retention policy and monitor total storage and Worker memory before opening uploads broadly. Consider separate object storage for larger events. The app checks file signatures, not video contents. Review recordings manually.

## Submission receipts and corrections

Each maker gets one weekly slot. The initial submission counts as attempt 1. Only a request for changes or rejection unlocks another attempt, on the same project and in the same event week. Attempt 3 is the final one. An existing submission without a recorded count starts at 1. Older overwritten revisions cannot be reconstructed. Rolling back a decision returns that attempt to review. It does not grant an extra attempt.

The dashboard and the project summary link to the receipt. Use Refresh status after the reviewer responds. Check the past weeks section for decisions after a week rolls over. A staff referral stays in review for the maker. Admins can open /reviewer?tab=escalated from the event office. Staff see previous feedback on revisions and attempt numbers on new decisions. The cover and devlog are optional. Confirm eligibility each time you send work. Save project edits and publish unfinished devlogs before submitting. Unsaved fields can survive another form saving on this page, but leaving or reloading the page discards them.

## Local workflow checks

Run npm test with Node 24. The second pass exercises simultaneous requests, stale decisions, weekly ownership and the attempt limit. For the optional Chromium smoke test, install Python Playwright with Chromium and FFmpeg with libvpx. Run sh tests/browser.sh on a development machine. Set CHROMIUM_PATH to use a local Chromium executable. The test server binds to loopback port 3923 and uses synthetic accounts in memory with simulated external API responses. Never expose the fixture server or put tests under public. Deploy the Worker from the repository root. Keep your current Worker configuration and secrets.
