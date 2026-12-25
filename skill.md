---
name: deskhoot
description: Set up and check a DeskHoot project for a person through DeskHoot's API, one checklist step at a time. DeskHoot is customer support for a business: a chat widget on its website, email, a shared inbox and an AI assistant called AutoPilot. Use when asked to install, set up, configure or check DeskHoot.
---

# DeskHoot

DeskHoot's API is at `https://app.deskhoot.com/v1`. Every call carries a project API key as `Authorization: Bearer <key>`. A key belongs to one project, so no call names the project.

## The job

Putting a chat on the site is one step of many. The job is a working support desk for this business: the chat on its pages, signed-in customers known by name, the right people in the right inboxes, AutoPilot answering from the business's own help content, and the business's own tools beside each conversation.

DeskHoot keeps the checklist. Work it one step at a time:

1. `GET /v1/setup`
2. Do the step in `current`. It says why the step matters, what makes it done, and `next`: the call to make (`action: call`), how long to wait (`wait`), or what to ask the person (`person`).
3. `GET /v1/setup` again.

You are finished when it answers `agent_done: true`, and not before.

## Get a key

You need no key to begin. Ask the person for access.

1. `POST https://app.deskhoot.com/v1/agent/authorize` with `{"agent_name": "<the name the person knows you by>"}`. For someone with no DeskHoot project yet, add `"project": {"name": "<business name>", "website_url": "<their website>"}`.
2. The answer has `device_code`, `user_code`, `verification_url`, `expires_in` (900 seconds) and `interval` (5 seconds). Show the person `verification_url` and `user_code`, and ask them to check that the code on the page matches. Never show `device_code`.
3. `POST https://app.deskhoot.com/v1/agent/token` with `{"device_code": "<device_code>"}` every `interval` seconds. It always answers `200`:
   - `"status": "pending"`: wait and ask again.
   - `"status": "approved"`: `api_key` is in the answer, this once. Store it as a secret.
   - `"status": "denied"`: stop, and ask the person before starting again.
   - `"status": "expired"`: start again from step 1.

The person needs no account beforehand: the link lets them create one and a project. The key lasts 30 days, covers setup (project, team, inboxes, widgets, user identity, email, AutoPilot, tools) and can never read customers or conversations.

## If you are connected to DeskHoot's MCP server

Skip getting a key: you signed in when you connected. The server is at `https://app.deskhoot.com/mcp`. Every call below is a tool with the same fields, and `next.tool` names the tool to call next. Call `get_setup` first. Every result of a tool that changes something carries `setup`: how many steps are open and what is next.

## The steps

| # | Step | Call | Done when |
| --- | --- | --- | --- |
| 1 | `learn`: learn the site | `PUT /v1/setup/profile` | You reported what the site is |
| 2 | `ask`: agree on goals and placement | `PUT /v1/setup/answers` | You saved their answers |
| 3 | `websites`: say where the chat may load | `PUT /v1/widgets/{widget_id}/websites` | Each planned widget has a website |
| 4 | `look`: match the chat to the brand | `PATCH /v1/widgets/{widget_id}` | Its look is published |
| 5 | `questions`: write preset answers | `PATCH /v1/widgets/{widget_id}` | Each visible question has a preset or an agreed exception |
| 6 | `install`: put the chat on the site | `install_code` before `</body>`, then `POST /v1/widgets/{widget_id}/install-check` | Each planned widget loaded in a browser |
| 7 | `identity`: tell the chat who a signed-in customer is | `POST /v1/identity/keys`, then `POST /v1/identity/check` | A signed-in customer opened the chat |
| 8 | `inboxes`: an inbox for each topic, and routing to it | `POST /v1/inboxes`, `PUT /v1/widgets/{widget_id}/routing` | The inboxes exist and something sends to them |
| 9 | `team`: invite the team | `POST /v1/team/invitations` | Everyone named is a member or invited |
| 10 | `hours`: business hours | `PUT /v1/hours` | Hours are saved |
| 11 | `sources`: give AutoPilot the help content | `POST /v1/autopilot/sources/website` | A data source is ready |
| 12 | `instructions`: tell AutoPilot how to reply | `PATCH /v1/autopilot/instructions` | Instructions or guardrails are saved |
| 13 | `test`: check AutoPilot's answers | `POST /v1/autopilot/ask` | Three model answers were tested if using AutoPilot |
| 14 | `autopilot`: set AutoPilot per widget | `PUT /v1/autopilot/channels/widget/{widget_id}` | Each widget matches the agreed setting |
| 15 | `stripe`: connect Stripe | The link in the step's `next`, for the person | Stripe is connected |
| 16 | `own_api`: facts from the business's own API | `POST /v1/tools/integrations`, then `PATCH` it | An integration is on |
| 17 | `actions`: let the team act in the business's own system | `POST /v1/tools/actions`, then `PATCH` it | An action is on |
| 18 | `handover`: tell the person what you did | `PUT /v1/setup/steps/handover` | You told them, then recorded it |

What each call takes and answers is in https://docs.deskhoot.com/api-reference/overview.md. Read it before your first call to an endpoint.

## How a step ends

A step turns done because the project shows it, never because you say so. Never leave a step out silently: every step ends as one of these.

| Status | Meaning | How it gets there |
| --- | --- | --- |
| `done` | The project shows it | By itself |
| `not_applicable` | This site has no use for it | From the site profile or the answers you sent, with your evidence |
| `declined` | The person said no, in so many words | `PUT /v1/setup/steps/{step_id}` with `{"outcome": "declined", "reason": "<their words>"}` |
| `waiting_for_person` | Your part is finished; they have to deploy, sign in or connect. Also when you asked and they have not answered: no answer is not a no | The same call with `"outcome": "waiting_for_person"` and what they have to do, or what you asked |
| `blocked` | Your key may not change that area | By itself; say so in your hand-over |

## Learn the site first

Read the site's code, or its live pages when you have no code. Report with `PUT /v1/setup/profile`:

- `sign_in`: do customers sign in? `{"value": "yes" | "no" | "unknown", "evidence": "<file path or URL>"}`
- `payments`: `stripe`, `other`, `none` or `unknown`, with evidence.
- `own_api`: does the business have endpoints that return a customer's records (orders, subscriptions, trials)? With evidence.
- `own_actions`: can that system do something for a customer that support would otherwise do by hand (send an order again, extend a trial)? Name the endpoints.
- `help_url`, `topics`, `stack`.

`unknown` becomes a question for the person. The profile and the person's answers decide which steps apply.

## Agree on goals and page choices

Read https://deskhoot.com/agents.md for the full setup and cost review. Share what you found, ask in short rounds, wait for replies and clarify gaps. Use answers already given.

- Who needs help, what do they ask most and which outcome matters? Where should chat appear, and where must it never load? Check signed-in pages, checkout and login explicitly.
- Who answers each topic, when and in which time zone? Confirm invitations, handoffs, what AutoPilot must never promise, and usage preferences for live and test answers.
- Read `GET /v1/widgets`. Propose separate widgets for distinct needs such as pricing, docs and signed-in support. Share one where needs match. Confirm each greeting, preset answer, inbox, AI choice and exclusion before publishing. Explain identity and lookups. Get explicit approval for actions that change data.

Save the whole plan with `PUT /v1/setup/answers`. Include `goals`, `excluded_pages`, `usage`, `team`, `topics`, `hours`, `never`, `from_person` and `placements`. Each placement needs `install_id`, `purpose`, `pages` and `autopilot`. Include `inbox` for an agreed primary inbox. Reuse matching widgets and create missing ones with `POST /v1/widgets`. Use each widget's UUID for changes. Exact origins go in `websites`. Apply paths in site code with the returned `install_code`, preserving `data-inbox`. Check included and excluded pages and route changes for duplicates or lingering chat.

## Style each page

Ask about corner, colour, button text, logo and greeting. Publish common defaults. For a page variation set `window.DeskHootSettings.appearance` before loading the default script, preserving the signed pair. Example object: `{accent_color:"#674199", position:"left", button_message:"Ask sales", title:"Sales", logo_url:"/brand.png"}`. For named chats pass `appearance` to `createClient`. After load, `client.setAppearance(design)` replaces overrides and returns false on invalid fields. Use `client.setAppearance(null)` on route exit. Check the result with a draft and test mobile. Keep different presets, routing and AI choices in separate widgets. Read https://docs.deskhoot.com/sdk/theme.md.

## Reduce AutoPilot usage

1. Before enabling AI, read each widget and prepare up to four page-specific questions. Use verified preset answers by default. Ask for missing facts. Preserve existing actions and approved replies when publishing the full list with `PATCH /v1/widgets/{widget_id}`. For example, if verified, send `{"look":{"suggested_questions":[{"question":"How do I track my order?","answer":"Open the tracking link in your shipping email."}]}}`. Read it back and verify the result. Menu routing hides questions.
2. Preset taps use no AutoPilot answer. Follow-ups may use one. Consider an approved form, booking or team handoff with the preset. Leave a question blank only by agreement when the response varies. Save its exact wording under that placement's `live_questions`. Never invent customer-specific facts.
3. Skip AI setup and tests for a presets-and-team setup. Otherwise reuse relevant sources, fill gaps, set handoff rules and review `GET /v1/autopilot/guardrails` with the person. Message limits and spam detection do not set a billing cap.
4. Reserve `POST /v1/autopilot/ask` for distinct open questions and a handoff case. Check `test_answers.left` after each model test and respect the agreed budget. Fix weak answers before retesting. Enable only approved widgets after successful checks.
5. Report pages checked, presets, exceptions, test usage, AI settings and remaining risks. Ask for feedback. Recommend reviewing frequent questions and converting repeatable answers into presets.

## Identity, when customers sign in

Read https://docs.deskhoot.com/sdk/identify.md and trace login, logout, expiry, account switches and cross-tab events. Ask about replay protection. Check `GET /v1/identity/keys` and the server configuration before creating a key. Reuse the matching secret if available.

1. If needed, `POST /v1/identity/keys` gives a signing secret, once. Put it in the server's secret store as `DESKHOOT_SIGNING_KEY`. Never in a web page, a commit or a message.
2. On the server, build one JSON string about the signed-in customer (`id`, `name`, `email`, `email_verified` when known, `plan`, and `billing_id` with their Stripe customer ID when there is one) and sign that exact string with HMAC-SHA256, as hex.
3. Derive the stable ID from the authenticated server session. Never trust a browser-supplied ID. Return the exact pair with `Cache-Control: private, no-store`. Keep it out of logs, URLs, shared caches and persistent browser storage. On login and each new embed use `await client.setUser({user, hash})` for each client or put the pair beside `appearance` in the default pre-load settings.
4. `POST /v1/identity/check` with one `user` and `hash` your code made. Review `advice` and `ignored` even if the signature passes.

**Check email ownership separately, including existing installs.** Both widget email modes require a verified address. Trace each login and address-change flow. Put a JSON boolean beside `email` before signing.

- Send `email_verified: true` only for the exact current address confirmed by a completed link or code, or by a trusted provider claim validated on the server. A login, payment, imported email or browser flag is insufficient. Never hardcode true.
- Send `email_verified: false` for a known pending or revoked address. This clears prior verification. After a change, verify the new address independently and sign again.
- If unknown, omit the flag. Signed users keep prior verification for the same address and start unverified on a new address. With no email, omit both fields. For one-time proofs use `profile.email_verified` with `profile.email`. Supplying the email without true makes it unverified.
- Test verified, pending and changed addresses. Confirm the inbox email status and the widget's Notification setting with the owner. Report missing evidence and untested cases. Never use a customer mailbox for tests.

A signed pair has no built-in expiry and remains reusable while the key is active. Reset cannot invalidate a copy. A proof and its challenge work once, for at most five minutes in one session. On `identityRequired` the loader resends a signed pair itself. For proofs obtain a fresh challenge only for a confirmed login. The instance cookie lasts 24 hours. Guest return cookies and server sessions last up to 30 days. Follow the site's own login lifetime.

On logout, confirmed expiry, revocation or account switch, hide each client, unsubscribe, abort identity requests, discard late results, clear credentials including any settings pair and await `client.reset()` in every affected tab before another sign-in. A reset starts a new guest and keeps history. If it fails, finish site logout and keep chat hidden until clean. Preserve identity on navigation, rerender, same-user token refresh, loading, close and hide. Never reset on every guest visit. Test A → logout → B, expiry, reload and a delayed sign-in. Check for leaked messages, drafts or attachments.

The check validates signing and fields. It cannot prove mailbox ownership. Verify a signed-in visit after deployment. If you cannot reach the server's secrets, ask the person to make the key in the dashboard, and record `waiting_for_person`.

## Tools

| Tool | What it is for | Add it |
| --- | --- | --- |
| Integration | The team reads facts about the customer beside the conversation | By yourself, when the site has those facts. It only reads |
| Action | A teammate does something in the business's system from the conversation | Only what the person said yes to |
| Form | The chat asks the customer for details: a lead's contact details, an order number | When the site collects them today |
| Webhook | The business's server is told when something happens | Only when you see where the events would go. Ask first |

**An integration.** `POST /v1/tools/integrations` with `name`, `endpoint_url`, `fields` and `"status": "active"` sets it up in one call and gives a signing `secret`, once. Best is one route made for DeskHoot that checks `DeskHoot-Signature` with that secret (https://docs.deskhoot.com/api-reference/signatures.md) and answers one flat JSON object about the customer in the request. Each of `fields` is a `path` into the answer, a `label`, a `format` and `shown`. Change it later with `PATCH /v1/tools/integrations/{integration_id}`. AutoPilot reads a field only when its `see.autopilot` is true: turn that on for what helps an answer. The card fills only for signed-in customers, so identity comes first.

**An action.** `POST /v1/tools/actions`, in one call, with `name`, `description` (when to use it: AutoPilot decides from this), the request (`method`, `url`, `body`, with inputs and customer details in double braces: `{{order_id}}`, `{{customer.id}}`), `inputs`, `rules` and `"status": "active"`. Rules: agents get `approval` for anything that costs money or cannot be undone; AutoPilot stays `off` unless the person asked for it to act, and then `procedure` before `free`.

**Forms, webhooks, procedures.** `POST /v1/tools/forms` (`lead` or `data`), `POST /v1/tools/webhooks` (`url`, `events`), `POST /v1/autopilot/procedures` (steps AutoPilot follows for one kind of request, which may name a form or an action).

**Try what you built.** `POST /v1/autopilot/ask` with `{"question": "...", "tools": true}` gives AutoPilot the project's procedures, forms, actions and lookups for that one answer, and nothing really happens: `used`, `form` and `procedure` in the answer say what it would have done.

## What stays with the person

- **Opening the website once.** A widget counts as installed when the chat loads in a real browser.
- **A plan.** When `GET /v1/project` answers `access.allowed: false`, give them `access.url`, wait, and call again.
- **Signing in to Stripe, Cal.com or Calendly.** You give the link; they sign in.
- **The right answers.** When AutoPilot answers a test question wrongly and you do not know the right answer, ask. Never make one up.
- **Paying, and deleting or handing over the project.**

The project already has a support email address (`email.address` in `GET /v1/setup`). Tell them it exists.

## Rules

- An error is `{"error": {"code", "message", "request_id"}}`. Decide what to do from `code`.
- When an error carries `url`, a person has to take a step first, such as choosing a plan. Give them the link, wait, then repeat the same call.
- A `429` carries `Retry-After` in seconds. Every answer to a key carries `X-RateLimit-Remaining`.
- Unknown addresses answer `404` with `not_found`. Do not probe for endpoints: the documented ones are the ones that exist.
- The person chooses which areas you may change. `GET /v1/project` lists your scopes; a call outside them answers `403` with `scope_missing`, and the checklist marks those steps `blocked`. Say so in your hand-over instead of asking for access again.
- Ask before every call that deletes or removes something.
- Keep the key out of any web page, app or commit, and out of the website's own folder: a file there can be deployed with the site. Keep it where it lasts between your turns and sessions: your secret store, or a file outside the website's folder that only the person's user can read, such as `~/.config/deskhoot/<project id>.key` (a variable exported in one shell is gone by the next command). Reuse it in every later turn; ask for access again only when a call answers `401`.
