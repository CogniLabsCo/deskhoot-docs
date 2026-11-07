# DeskHoot documentation

The standalone Mintlify project for DeskHoot. It uses Mintlify’s built-in **Mint** preset with blue accents (`#2563EB`), the DeskHoot wordmark, and the preset’s native typography, backgrounds, navigation, and components. There is no custom stylesheet or homepage layout. Light/dark appearance follows the system preference and can be changed in the docs.

## Run locally

Use Node 22 or 24. From this directory:

```sh
npm ci
npm run dev
```

Open <http://localhost:5100>. The CLI prints a different port if that one is occupied. The app stays at <http://localhost:5090>; the public website stays at <http://localhost:5080>.

## Check and maintain

```sh
npm run check
npm run check:api
```

`check` runs Mintlify strict validation and internal links/anchors. `check:api` requires the local Platform API and confirms the public request schema is current. `npm run sync:api` regenerates that schema. Set `DESKHOOT_OPENAPI_URL` to use another development API’s schema URL.

The public API snapshot deliberately contains only the supported backend operations: create or update a customer, delete a customer, and update metadata. Request models are extracted from the actual FastAPI schema. Explicit headers, authentication, response models, and custom errors are annotated in `scripts/sync-openapi.mjs` from source because FastAPI does not infer them. Review those annotations when the implementation changes.

The downloadable `downloads/deskhoot-widget.d.ts` is a copy of `../Platform/widget-loader/index.d.ts`. Refresh it when the SDK contract changes. Local Mintlify search activation requires `mint login`; reading and navigating the preview works without a Mintlify account.

No production hostname is invented in the API schema. The API docs render as a reference with copyable examples; users supply their reachable API host. The local proxy does not forward `/integrations/v1/`, so local server integrations use `http://api:8000` within the Compose network or add an intentional API edge route.

## Content

- `index.mdx` / `quickstart.mdx`: welcome and first conversation.
- `guides/`: HTML, React/Next.js, WordPress, verified identity, context, hosted chat, multiple projects, and troubleshooting.
- `concepts/` / `workspace/`: project boundaries, conversation lifecycle, privacy, inbox, routing, notifications, widget settings, and API keys.
- `sdk/`: typed methods, events, identity, metadata, and errors.
- `api-reference/`: supported backend integration and source-derived OpenAPI.
- `operations/`: local development, deployment, and recovery.
- `docs.json`: native Mint preset, blue accents, branding, and navigation. All pages use Mintlify’s built-in components.

Implementation runbooks and release evidence remain in `../Platform/docs/`; those records are not public product pages. User-facing facts and examples were verified against the loader, declarations, iframe, backend, and dashboard source.

## Publish with Mintlify

Connect this project to a Mintlify site and select `Documentation` as its repository content directory, or publish this directory as its own documentation repository. Mintlify uses `docs.json` at the documentation root. Follow the official [monorepo setup](https://www.mintlify.com/docs/deploy/monorepo) and [deployment guide](https://www.mintlify.com/docs/deploy/deployments) for your connected repository.

Before publishing, replace the local Website/Open workspace links in `docs.json` and the `http://localhost:5090/app/widget?tab=install` links in the guides and SDK overview with the actual production URLs. Keep `/app/widget?tab=install` on the app URL to open the installation tab directly. Configure the chosen docs domain in Mintlify. No Mintlify account, Git remote, or production domain is assumed by this local project.

The included GitHub Actions workflow works when this directory is published as a standalone docs repository. For a monorepo, place the workflow at the repository’s `.github/workflows/` root, add `working-directory: Documentation` to the run defaults, and use `Documentation/package-lock.json` for the cache path.

The application’s `/docs` links redirect here through `DOCS_URL`. Set that variable to the actual Mintlify site URL for production; the frontend rejects an unset or local production destination.

## Sources and assets

Mintlify configuration uses the current official [docs.json schema](https://www.mintlify.com/docs/organize/settings-reference), [local font support](https://www.mintlify.com/docs/customize/fonts), [OpenAPI setup](https://www.mintlify.com/docs/api-playground/openapi-setup), and [CLI](https://www.mintlify.com/docs/cli/commands).

The copied Inter font is covered by `fonts/OFL.txt`. Logo and owl assets come from the workspace’s existing DeskHoot brand assets.
