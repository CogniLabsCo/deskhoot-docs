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

## What you can do with the key

| Call | What it gives you |
| --- | --- |
| `GET /v1/project` | The project, its public ID (starts with `prj_`), whether it can be used, and the scopes your key has. Call it first. |
| `GET /v1/setup` | The setup checklist: which steps are done, the next one, the widget's allowed websites, whether AutoPilot can answer. |
| `POST /v1/autopilot/ask` with `{"question": "..."}` | The answer a customer would get from the project's data sources and instructions, with its sources and whether AutoPilot would hand off. Nothing is saved. Each answer takes one of the project's monthly test answers. |

More of the dashboard is being added to the API. Until a call exists for something, tell the person where to do it in the dashboard at `https://app.deskhoot.com` and do not guess at endpoints.

## Install the chat on their website

Add this before `</body>` on every page, with the `id` from `GET /v1/project`:

```html
<script
  async
  src="https://widget.deskhoot.com/widget/v1.js"
  data-project="PROJECT_ID"
></script>
```

The chat only works on websites the widget allows; `GET /v1/setup` lists them under `widget.websites`. The install step turns done once a real page with this code opens the chat. It cannot be set by a call.

## Rules

- An error is `{"error": {"code", "message", "request_id"}}`. Decide what to do from `code`.
- When an error carries `url`, a person has to take a step first, such as choosing a plan. Give them the link, wait, then repeat the same call.
- A `429` carries `Retry-After` in seconds. Every answer to a key carries `X-RateLimit-Remaining`.
- Unknown addresses answer `404` with `not_found`. Do not probe for endpoints: the documented ones are the ones that exist.
- Keep the key out of any web page, app or commit.
