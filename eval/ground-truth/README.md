# Ground-truth specs

Each eval app's real OpenAPI spec: the answer key the scoring script (task 1.12) compares generated specs against. Files are saved exactly as each app serves them, only pretty-printed. Don't edit them by hand; record known errors in [`../known-spec-issues.md`](../known-spec-issues.md) instead.

| File | App | App version | Fetched from | Refresh with |
| --- | --- | --- | --- | --- |
| `fastapi-template.openapi.json` | [Full Stack FastAPI Template](../targets/fastapi-template/README.md) | 0.12.0 (`84c5a9e`) | `GET /api/v1/openapi.json` | `pnpm eval:fastapi up`, then `pnpm eval:fastapi spec` |
| `mealie.openapi.json` | [Mealie](../targets/mealie/README.md) | v3.31.0 (image digest `97e21ac9…`) | `GET /openapi.json` | `pnpm eval:mealie up`, then `pnpm eval:mealie spec` |

A spec's own `info.version` (for example `0.1.0` in the FastAPI template) is the app's label, not the release we run; the table above is the source of truth for versions.

## Notes per app

**fastapi-template:** 22 operations across `login`, `users`, `items`, and `utils`. Email goes to a local Mailcatcher, so the password-recovery, reset-password, and test-email operations can be recorded. `POST /password-recovery-html-content/{email}` can't: it crashes the server in this template version (see [`known-spec-issues.md`](../known-spec-issues.md)), so the recording covers 21 of 22.

**mealie:** 285 operations on 197 paths (OpenAPI 3.1). The recording exercises 175 of them. Most of the rest need what the eval setup doesn't have (email, AI providers, scraping recipes from external URLs, file uploads, restoring backups, OIDC) or are bulk and admin variants the walkthrough doesn't cover yet.
