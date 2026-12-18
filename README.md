<div align="center">

<a href="https://hackclub.com/">
  <img src="https://assets.hackclub.com/flag-standalone.svg" width="180" alt="Hack Club Flag">
</a>

# Commitment 🌱

**A community YSWS for teen makers, by teen makers.**

**12 weeks. 10 hours a week. Ship something every week.**

Finish that project you've been putting off.

[Website](https://commitment.itzdeep2.workers.dev/) · [RSVP](https://rsvp.hackclub.community/commitment) · **#commitment** on Hack Club Slack

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-Durable_Objects-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Hack Club Auth](https://img.shields.io/badge/Auth-Hack_Club-EC3750?style=flat-square)
![Hackatime](https://img.shields.io/badge/Tracking-Hackatime-0A8F84?style=flat-square)

</div>

## What's Commitment?

Every year we start projects with big plans, then leave some of them unfinished.

**Commitment** is a proposed community [YSWS](https://hackclub.com/) (You Ship, We Ship) where you spend **12 weeks building a project you care about**, share your progress, and ship an update every week alongside other Hack Clubbers.

A website, game, app, useful tool, or something completely different—it's your call. The point is to keep showing up and actually finish something.

## How it works

| | What you do |
|---|---|
| **1. Build** 🛠️ | Track **at least 10 hours each week** with Hackatime. |
| **2. Ship** 🚀 | Submit a weekly progress update showing what changed. |
| **3. Earn** 🎁 | Get stakes for approved hours and spend them in the reward shop. |

- **1 approved hour = 1 stake** (proposed reward rate).
- **45+ approved hours** — eligibility for a Certificate of Dedication.
- **12 qualifying weeks** — eligibility to choose **one** grand prize.

The goal is consistency, not coding yourself into the ground. Keep time for school, sleep and life outside your editor.

## Prizes & rewards

Here's what we're hoping to offer:

| Grand prize choices | |
|---|---|
| **Apple iPad** | A tablet for notes, sketches, projects and everything else. |
| **Nintendo Switch** | A reward for sticking with your project. |
| **$500 laptop grant** | Put it toward a Framework laptop or another laptop. |

Participants who complete all 12 qualifying weeks would be able to choose **one** available grand prize. There are also plans for smaller shop rewards and **community-suggested prizes**.

> **Heads-up:** Commitment is still seeking approval and funding. Prizes, stock, eligibility and the stake rate are proposals—not guaranteed rewards.

## What's in the website?

### For makers

- Sign in using **Hack Club Auth**, then connect **Hackatime** to submit work.
- Track weekly progress, project journals and shipped updates.
- View your stakes balance and transaction history.
- Browse the reward shop, suggest prizes and follow orders.
- Control optional Slack outreach preferences.

### For reviewers, organisers and admins

- Role-based dashboards and permissions.
- Review queues, **journal reviews**, reviewer batches and review-a-thons.
- Project tools for team details, double-dip investigations and user lookup.
- Approval decisions, fraud escalation, rollbacks and audit logs.
- Stake adjustments and CSV ledger exports.
- Shop item images, inventory, regional pricing, refunds and fulfillment.
- Optional Slack welcome messages and scheduled DM campaigns.
- Owner-only budget tools and admin MCP integrations.

> Some integrations require additional configuration and real-world testing; see **Project status** below.

## Tech stack

- **Frontend:** HTML, CSS and JavaScript.
- **Backend:** Cloudflare Workers.
- **Storage:** SQLite-backed Cloudflare Durable Objects.
- **Sign-in:** Hack Club Auth and Hackatime OAuth.
- **Integrations:** Slack API, Cron Triggers and MCP (Streamable HTTP).
- **Deployment:** Wrangler.

## Getting started

You'll need Node.js and a Cloudflare account.

```bash
git clone https://github.com/itzdeep2/Commitment.git
cd Commitment
npm test
npx wrangler dev
```

The Durable Object initializes its database automatically. No separate D1 migration or frontend build command is needed.

### Configure authentication

Register your applications with [Hack Club Auth](https://auth.hackclub.com/developer/apps/new) and [Hackatime](https://hackatime.hackclub.com/oauth/applications), using these callback URIs for the production domain:

```text
https://commitment.itzdeep2.workers.dev/auth/hackclub/callback
https://commitment.itzdeep2.workers.dev/auth/hackatime/callback
```

For Hack Club Auth, request `email` and `slack_id`. For Hackatime, request `profile` and `read`, and use a confidential application with Hack Club Auth login enabled.

Add the following **Worker runtime secrets** in Cloudflare (or use an untracked `.dev.vars` for local development):

| Variable | Purpose |
|---|---|
| `HC_ID` | Hack Club Auth client ID |
| `HC_SECRET` | Hack Club Auth client secret |
| `HT_ID` | Hackatime client ID |
| `HT_SECRET` | Hackatime client secret |
| `OWNER_EMAIL` | Primary email of the owner account |

**Never commit** client secrets, bot tokens, bearer tokens or participant data to a public repository.

### Deploy to Cloudflare

```bash
npx wrangler deploy
```

For Git-based builds, use the repository root, leave the build command empty and use `npx wrangler deploy` as the deploy command. Preserve existing Durable Object bindings and migrations when updating a live deployment.

## Project structure

```text
Commitment/
├── public/          Website and dashboard UI
├── worker.js        Cloudflare Worker entry point
├── app.js           Authentication, submissions and rewards
├── ops.js           Staff tools, journals, batches and Slack
├── oauth.js         MCP authorization
├── tools.js         Shop and budget MCP tools
├── test.js          Automated tests
└── wrangler.jsonc   Cloudflare configuration
```

## Project status

Commitment is **under active development** and gathering interest. We're aiming for **200 RSVPs before December 31, 2026** to seek approval.

The participant dashboard, staff tools and shop have been implemented in the codebase. Live Hack Club Auth, Hackatime and Slack integrations still need credentials and end-to-end verification. Double-dip investigations are manual, budget imports require an adapter, and fulfillment is managed by staff rather than automatically shipped.

Found a bug or have an idea? [Open an issue](https://github.com/itzdeep2/Commitment/issues) or join **#commitment** on Hack Club Slack.

## Sponsors

We're looking for sponsors who want to support teen makers with funding, hardware, developer tools, hosting credits or other prizes.

If you're interested, reach out through **#commitment** in Hack Club Slack.

## Credits

- [Hack Club](https://hackclub.com/) — community and [brand assets](https://hackclub.com/brand).
- [Rawr](https://rawr.hackclub.com/) — community dinosaur artwork.
- Hack Club Auth, Hackatime, Bricolage Grotesque, DM Sans, Caveat and Lucide icons.

---

<div align="center">

<a href="https://hackclub.com/">
  <img src="https://assets.hackclub.com/icon-rounded.svg" width="60" alt="Hack Club H Logo">
</a>

**Made with ❤️ by Dhritideep Pathak.**

*A community-led YSWS project.*

[Hack Club](https://hackclub.com/) · [Hack Club Brand](https://hackclub.com/brand/) · [RSVP](https://rsvp.hackclub.community/commitment)

</div>
