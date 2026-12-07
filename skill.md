---
name: deskhoot
description: Set up and check a DeskHoot project for a person through DeskHoot's API. DeskHoot is customer support for a business: a chat widget on its website, email, a shared inbox and an AI assistant called AutoPilot. Use when asked to install, set up, configure or check DeskHoot.
---

# DeskHoot

DeskHoot's API is at `https://app.deskhoot.com/v1`. Every call carries a project API key as `Authorization: Bearer <key>`. A key belongs to one project, so no call names the project.

## Get a key

You need no key to begin. Ask the person for access.

1. `POST https://app.deskhoot.com/v1/agent/authorize` with `{"agent_name": "<the name the person knows you by>"}`. For someone with no DeskHoot project yet, add `"project": {"name": "<business name>", "website_url": "<their website>"}`.
2. The answer has `device_code`, `user_code`, `verification_url`, `expires_in` (900 seconds) and `interval` (5 seconds). Show the person `verification_url` and `user_code`, and ask them to check that the code on the page matches. Never show `device_code`.
3. `POST https://app.deskhoot.com/v1/agent/token` with `{"device_code": "<device_code>"}` every `interval` seconds. It always answers `200`:
   - `"status": "pending"`: wait and ask again.
   - `"status": "approved"`: `api_key` is in the answer, this once. Store it as a secret.
   - `"status": "denied"`: stop, and ask the person before starting again.
   - `"status": "expired"`: start again from step 1.

The person needs no account beforehand: the link lets them create one and a project. The key lasts 30 days, covers setup (project, team, inboxes, widgets, email, AutoPilot, tools) and can never read customers or conversations.

## If you are connected to DeskHoot's MCP server

Skip getting a key: you signed in when you connected. Call `get_setup` first and follow `next` in every result, where `next.tool` names the tool to call next. Each call in the table below is a tool with the same fields: `get_project`, `get_setup`, `list_widgets`, `set_widget_websites`, `check_widget_install`, `change_widget`, `add_website_source`, `get_data_source`, `ask_autopilot`, `add_qa_source`, `set_autopilot_channel` and `change_autopilot_instructions`. The server is at `https://app.deskhoot.com/mcp`.

## Set it up, in order

After every step, follow `next` in the answer: it names the call to make, how long to wait, or what only a person can do. `GET /v1/setup` gives one `next` for each step, so come back to it whenever you finish something.

| Step | Call |
| --- | --- |
| 1. See the project and what is left | `GET /v1/project`, then `GET /v1/setup` |
| 2. Say where the chat may load | `PUT /v1/widgets/{widget_id}/websites` with `{"websites": ["https://www.example.com"]}` |
| 3. Put the chat on the website | Add the widget's `install_code` (from `GET /v1/widgets`) before `</body>` on every page, deploy, then `POST /v1/widgets/{widget_id}/install-check` with `{"url": "<a live page>"}` |
| 4. Match the chat to the website | `PATCH /v1/widgets/{widget_id}` with `{"look": {"accent_color": "#0f766e", "title": "...", "welcome_message": "..."}}` |
| 5. Give AutoPilot something to answer from | `POST /v1/autopilot/sources/website` with `{"url": "<their help pages>"}`, then `GET /v1/autopilot/sources/{id}` every 10 seconds until `status` is `ready` |
| 6. Check the answers | `POST /v1/autopilot/ask` with `{"question": "..."}`. Fix a wrong answer with `POST /v1/autopilot/sources/qa` |
| 7. Switch AutoPilot on | `PUT /v1/autopilot/channels/widget/{widget_id}` with `{"enabled": true}` |
| 8. Say how AutoPilot should reply | `PATCH /v1/autopilot/instructions` with `{"general": "...", "guardrails": "..."}` |
| 9. Give customers questions to tap | `PATCH /v1/widgets/{widget_id}` with `{"look": {"suggested_questions": [{"question": "..."}]}}`: up to 4, only ones AutoPilot answered in step 6 |

What each call takes and answers is in https://docs.deskhoot.com/api-reference/overview.md. Read it before your first call to an endpoint.

## What stays with the person

- **Opening the website once.** A widget counts as installed when the chat loads in a real browser. The install check tells you the code is in place; it cannot stand in for that visit.
- **A plan.** When `GET /v1/project` answers `access.allowed: false`, give them `access.url`, wait, and call again.
- **Email.** The project already has a support address (`email.address` in `GET /v1/setup`). Tell them it exists; its setup step turns done when an email arrives there.
- **Signing in to Stripe, Cal.com or Calendly.** These are connected by the person, at `https://app.deskhoot.com/app/integrations`. The business's own API you connect yourself.
- **Paying, and deleting or handing over the project.** These stay in the dashboard.

Everything else has a call: more widgets and their routing, inboxes and who is in them, teammates and invitations, email addresses and domains, integrations with the business's own API, actions, forms, webhooks, business hours, and AutoPilot's guardrails and procedures. The API reference lists each one. Ask the person before you invite anyone, and before any call that deletes or removes something.

## Rules

- An error is `{"error": {"code", "message", "request_id"}}`. Decide what to do from `code`.
- When an error carries `url`, a person has to take a step first, such as choosing a plan. Give them the link, wait, then repeat the same call.
- A `429` carries `Retry-After` in seconds. Every answer to a key carries `X-RateLimit-Remaining`.
- Unknown addresses answer `404` with `not_found`. Do not probe for endpoints: the documented ones are the ones that exist.
- The person chooses which areas you may change. `GET /v1/project` lists your scopes; a call outside them answers `403` with `scope_missing`. Tell the person which area is missing instead of asking for access again.
- Keep the key out of any web page, app or commit, and out of the website's own folder: a file there can be deployed with the site. Use an environment variable or your secret store, and remove any copy you made when you finish.
