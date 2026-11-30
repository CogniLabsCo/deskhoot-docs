# DeskHoot documentation

The help site for DeskHoot, built with Mintlify. Guides for people who use DeskHoot, and a Developers tab for the widget SDK and the server API.

## Run locally

Use Node 22 or 24. From this directory:

```sh
npm ci
npm run dev
```

Open <http://localhost:5100>. The app stays at <http://localhost:5090> and its `/docs` links land here.

Search needs `mint login` locally; reading and navigating work without it.

## Check

```sh
npm run check
npm run check:api
```

`check` runs Mintlify's validation and looks for broken links and anchors. `check:api` needs the local Platform API and confirms `api-reference/openapi.json` is current; `npm run sync:api` regenerates it.

## How it is organised

`docs.json` holds the navigation. Two tabs:

- **Guides**: Get started, Install DeskHoot, Widgets, Email, Conversations, Team and inboxes, AutoPilot, Tools, Customers, Analytics, Account and billing. The order follows the app's sidebar.
- **Developers**: Get started (overview, install with code), Widget features (one page per feature), Reference, and Server API. Anything that needs code lives here; Guides stay code-free apart from pasting the install code.

Pages that only say "This guide is being written." are placeholders for guides not written yet. They keep the navigation and links whole while the rewrite goes group by group.

Old page addresses are kept working by the `redirects` list in `docs.json`. The app's `/docs/<name>` links (see `DOCS_GUIDES` in `Platform/frontend/app.py`) still point at the old addresses and arrive through those redirects.

## Writing a page

- One page, one job. Start with one line that says what the page is for.
- Numbered steps, in the words the app uses on screen. Bold the names of things people select.
- When a step names a page in the app, link the name to that page: `[**Channels › Widgets**](https://app.deskhoot.com/app/channels?tab=widgets)`. Leave out the project; the app opens the reader's own. In a local preview `deskhoot.js` points these links at the local app. Buttons and options stay bold without a link.
- Plain words. Code belongs on the install pages and in the Developers tab.
- Check every step against the app as it is today before writing it.
- Every page has an `icon` (a [Tabler](https://tabler.io/icons) name) for the sidebar.

## Look

Mintlify's `willow` theme, restyled in `style.css`: one flat page, a quiet sidebar with an icon per page, a centred reading column, Plus Jakarta Sans and the app's blue. The logo is the app's owl and wordmark (`logo/logo.svg`).

The welcome page (`index.mdx`) is built from its own markup: a search box and picture cards. The classes it uses (`dh-*`) are in `style.css`.

## Pictures

Pictures are cut from the real app, in light and dark, and shown with:

```mdx
<img className="dh-shot block dark:hidden" src="/images/<page>/<name>-light.png" alt="..." />
<img className="dh-shot hidden dark:block" src="/images/<page>/<name>-dark.png" alt="..." />
```

The welcome page's card pictures (`images/home/`) are different: each is one whole piece of the app, cut out on a see-through background, and `scripts/home-pictures.py` makes all of them from the running app.

The current ones come from a local test project. Retake them from a tidy demo project before the site goes public.

## What `deskhoot.js` does

Mintlify loads every `.js` file here on every page. `deskhoot.js`:

- makes the welcome page's search box open the search;
- shows every section (Guides, Developers) as links in the top bar, in place of the theme's dropdown. Its `SECTIONS` list must match the tabs in `docs.json`;
- shows a signed-in reader their own details where a page asks for them.

## A reader's own details

Write `YOUR_PROJECT_ID` in a code example. A reader who is signed in to DeskHoot in the same browser sees their own ID there and copies what they see. A "Your project" line appears above every such example, with a dropdown to pick between their projects; the choice applies to the whole page. Everyone else sees `YOUR_PROJECT_ID` and a "Sign in" line.

For wording that depends on being signed in, put both versions on the page:

```mdx
<span data-dh-signed-out>[Create an account on DeskHoot](https://app.deskhoot.com/signup).</span>
<span data-dh-signed-in className="dh-done">Account created with email: <a href="https://app.deskhoot.com/app" target="_blank" rel="noopener" data-dh-email></a></span>
```

Signed-out readers (and anyone the app does not answer) see the first; signed-in readers see the second, with their email filled in. The same attributes work on a `<div>` around a picture. Use them when a signed-in reader already has the thing on the page: the Quickstart shows "Copy it from Channels › Widgets › Install" and the picture of that page only to signed-out readers, because signed-in readers see their own code right there.

The dropdown is our own, in the style of the app's (`Platform/frontend/static/css/form-controls.css`), not the browser's default. Its list opens in the browser's top layer, so nothing on the page clips it.

How it stays private:

- The docs ask the app, `GET /api/v1/docs/context` (`Platform/backend/app/api/docs.py`). The app answers only the docs' own address, only a browser signed in to the app, and only with the reader's own email, their project names and their public project IDs. Those IDs already sit in the page source of the customer's own website. It never returns keys, or anything about anyone else.
- The sign-in cookie belongs to the app and scripts cannot read it. The docs never hold it.
- Nothing the app returns is stored in the browser. Only the reader's choice of project is remembered, for the tab.
- If the reader is signed out or anything fails, the examples keep `YOUR_PROJECT_ID`.

Never extend this to keys or signing secrets: this site's scripts are served by Mintlify, so the app must hand them nothing a reader could be harmed by. The email is the one personal detail it returns, shown only to its owner.

## Share picture

A pasted docs link shows one picture on every page: `seo.metatags` in `docs.json` points at `https://deskhoot.com/static/images/share/place-docs.png`. The picture is made in the website repo (`Website/tools/share_images.py`, `place-docs`) and served by the website, so it changes when the website is deployed.

## Publish

Connect this repository to a Mintlify site and give it a domain beside the app, such as `docs.deskhoot.com`. Then set `DOCS_URL` to that address for both the Dashboard and the API:

- the Dashboard sends `/docs` links there;
- the API answers the docs' request for a reader's project IDs from exactly that address, and from no other. Without `DOCS_URL` in production that request is switched off.

The docs domain must be a sibling of the app's (`docs.` next to `app.`), or browsers will not send the sign-in cookie and readers only ever see sample values.

## Files

- `api-reference/openapi.json`: the public request schema, written by `scripts/sync-openapi.mjs` from the running API.
- `downloads/deskhoot-widget.d.ts`: a copy of `../Platform/widget-loader/index.d.ts`. Refresh it when the SDK contract changes.
