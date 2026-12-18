<div align="center">

  <a href="https://hackclub.com/">
    <img src="https://assets.hackclub.com/flag-standalone.svg" width="180" alt="Hack Club Flag">
  </a>

Commitment 🌱

A community YSWS for teen makers, by teen makers.

12 weeks. 10 hours a week. Ship something every week.

Finish that project you've been putting off.

Website · RSVP · #commitment







</div>

What's Commitment?

Every year, we start projects with big plans and leave some of them unfinished.

Commitment is a proposed community YSWS where you spend 12 weeks building a project you care about, sharing your progress and shipping weekly updates alongside other Hack Clubbers.

You can build a website, a game, an app, a tool, or something completely different. The main idea is to keep showing up and actually finish something.

How it works

Build

Ship

Earn

Track at least 10 hours each week using Hackatime.

Submit a weekly project update and show what changed.

Earn stakes for approved hours and redeem rewards in the shop.

1 approved hour = 1 stake

45+ approved hours — Certificate of Dedication eligibility

12 qualifying weeks — eligible to choose one grand reward

Take breaks, work at a sustainable pace, and make time for school and other responsibilities.

Rewards

Here's what we're hoping to offer:

Apple iPad

Nintendo Switch

A $500 laptop grant towards a Framework or another laptop

Smaller rewards available through the shop

Community-suggested prizes

Participants who finish all 12 qualifying weeks can choose one grand reward. Prize availability depends on event approval, funding and stock.

Features

For makers

Hack Club Auth sign-in and Hackatime integration

Personal dashboard, weekly ships and project journals

Stake balance, transaction history and progress tracking

Reward shop, regional prices and prize suggestions

Order history, shipment tracking and Slack outreach preferences

For staff

Separate admin, organiser and reviewer permissions

Reviewer batches, journal reviews and review-a-thons

Project search, team management and double-dip review tools

Fraud escalation, decision rollbacks and staff audit history

Stake adjustments and CSV ledger exports

Shop inventory, item images, pricing, refunds and fulfillment

Optional Slack welcome DMs and scheduled campaigns with opt-outs

Owner-only budget management

Admin MCP tools with OAuth and revocable manual tokens

Tech stack

HTML, CSS and JavaScript

Cloudflare Workers and SQLite-backed Durable Objects

Hack Club Auth and Hackatime OAuth

Slack API and Cloudflare Cron Triggers

MCP (Streamable HTTP)

Wrangler

Local development

Open a terminal at the repository root. Node.js 24 is recommended for the included tests.

npm test
npx wrangler dev

The database is initialized automatically. There is no separate D1 migration or frontend build step.

Authentication

Create applications in Hack Club Auth and Hackatime.

Register these callback URLs, replacing the example hostname with your deployment domain.

https://commitment.itzdeep2.workers.dev/auth/hackclub/callback
https://commitment.itzdeep2.workers.dev/auth/hackatime/callback

Use email and slack_id for Hack Club Auth, and profile and read for Hackatime. Enable the confidential application and Hack Club Auth login options in Hackatime.

Configure the following runtime secrets in Cloudflare, or use an untracked .dev.vars file for registered local development.

Variable

Description

HC_ID

Hack Club Auth client ID

HC_SECRET

Hack Club Auth client secret

HT_ID

Hackatime client ID

HT_SECRET

Hackatime client secret

OWNER_EMAIL

Owner's Hack Club Auth primary email

Never commit OAuth secrets, bot tokens, bearer tokens or private participant data.

Deploy

npx wrangler deploy

For Cloudflare Git builds, use the repository root, leave the build command empty and use the deploy command above. Preserve the existing Durable Object binding and migration history when upgrading.

See UPGRADE.md for Slack, batch management, MCP, budgets, regional pricing and fulfillment setup.

Project structure

commitment/
├── public/          # Website, dashboard UI and assets
├── worker.js        # Cloudflare Worker entry point
├── app.js           # Authentication, submissions and rewards
├── ops.js           # Staff tools, journals, batches and Slack
├── oauth.js         # MCP authorization
├── tools.js         # Shop and budget MCP tools
├── test.js          # Automated tests
├── wrangler.jsonc   # Cloudflare configuration
└── UPGRADE.md       # Staff and integration setup

Project status

Commitment is currently under active development and seeking community interest.

The participant dashboard, staff tools and shop are implemented. Live OAuth and Slack integrations still need configured credentials and end-to-end testing. Double-dip checks are manual, budget imports require a separate adapter, and fulfillment is managed locally by staff.

We're aiming for 200 RSVPs before December 31, 2026. If you're interested in the event, share it with other makers!

Sponsors

We're looking for sponsors to help make Commitment happen.

If you'd like to support the event with funding, hardware, developer tools, hosting credits or other rewards, reach out in #commitment.

Credits

Hack Club — community and branding

Rawr — community dinosaur artwork

Hack Club Auth and Hackatime

Bricolage Grotesque, DM Sans, Caveat and Lucide icons

<div align="center">

  <a href="https://hackclub.com/">
    <img src="https://assets.hackclub.com/icon-rounded.svg" width="60" alt="Hack Club H Logo">
  </a>

Made with ❤️ by Dhritideep Pathak.

A community-led YSWS project.

Hack Club · Hack Club Brand

</div>
