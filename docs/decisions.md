# Design decisions

One entry per real choice: what was decided, why, and what was rejected. Newest first.

## 2026-12-11: Run Mealie from its published image and record it with in-app navigation

**Decision:** Eval app 2 is Mealie v3.31.0, run from its published image pinned by tag and digest, in one container with SQLite and the default admin. The recording script logs in through the form, skips the first-run wizard, moves through 21 pages with the app's own Vue Router rather than reloading, then makes 179 checked API calls from the page and a public sign-up. Service workers are blocked while recording. Asset bodies are now stripped by content type as well as resource type, in a helper both recording scripts share.

**Why:** Mealie publishes ready images, so nothing needs cloning or building, and a digest pins the exact build. v3.31.0 was the newest release with four weeks of fixes behind it (v3.32.0 was nine days old). Reloading every page re-requested about 200 scripts and stylesheets each time; in-app navigation is what a user's clicks do and cut the file to 3.2 MB. Mealie's service worker pre-downloaded every screenshot and script as `fetch` requests, which no page asks for and which kept their bodies (34 MB). The UI alone mostly repeats the same reads, so direct calls reach writes, bulk actions, and errors, as for app 1. Checked statuses make a changed app fail loudly. Three findings shaped the calls: Mealie accepts its session cookie as auth, so anonymous calls must omit cookies; a password change can end the session, so it comes last; and the login form sometimes loses typed input if the script types before the page's scripts take over, so the script waits and checks.

**Findings:** the first scores show a filter bug. Module preloads served from the browser's memory cache are recorded as empty `text/javascript` responses with resource type `other`, and the filter keeps every empty response (to keep 204s), so `GET /_nuxt/*.js` counts as an endpoint.

**Rejected:** Mealie's latest tag, which changes under the same name. Postgres, which adds a second container for features the eval doesn't use. Full page loads per page. Clicking through the sidebar, which ties the script to Mealie's markup for the same requests. Dropping cached entries from the HAR after recording, which would hide realistic input.

## 2026-12-11: Score endpoints one-to-one, with recall over exercised endpoints

**Decision:** `eval/score.ts` (`pnpm eval`) runs the engine (parse, filter, group) on each committed recording and compares the generated endpoints with the app's ground-truth spec. Two endpoints match when the method agrees and the path templates are equivalent ignoring parameter names; a concrete segment never matches a parameter, and a trailing slash counts. Pairing is one-to-one in the generated order, so a second generated endpoint for the same real one counts against precision. An endpoint is *exercised* when an answered request in the recording routes to it, with literal segments winning over parameters (`/users/me` before `/users/{user_id}`); this uses the parsed recording, not the engine's filter, so filter mistakes show up as missed endpoints. Operations listed in `eval/known-spec-issues.md` are excluded from every count. Percentages are truncated with integer arithmetic. The report goes to `eval/report.md` and is committed. The matching logic lives in `eval/lib/match.ts`, tested with Node's built-in `node:test`.

**Why:** It applies the roadmap's matching rule literally, so the baseline shows exactly what exact-path grouping costs: on app 1, 14 of 23 generated endpoints match (60.8% precision) and 14 of 21 exercised endpoints are found (66.6% recall), and all 9 misses are paths with IDs. One-to-one pairing stops pattern detection from looking better by emitting the same endpoint twice. Measuring recall against exercised endpoints separates engine quality from recording coverage, which is reported on its own. A committed report makes each change's effect visible in the diff. `node:test` needs no new dependency.

**Rejected:** Letting a concrete path such as `/items/3f2a…` match `/items/{id}`, which would hide the problem the baseline is meant to measure. Counting every generated endpoint that matches any real one, which rewards duplicates. Adding Vitest to the eval package.

## 2026-12-11: The engine uses Node module resolution and `.ts` import extensions

**Decision:** The engine's tsconfig uses `module` and `moduleResolution` `NodeNext` with `allowImportingTsExtensions` and `erasableSyntaxOnly`, and every relative import names its `.ts` file. The eval package depends on the engine through `"engine": "workspace:*"` and runs it with plain Node 26.

**Why:** Node runs TypeScript by stripping types but doesn't guess file extensions, so extensionless imports only worked inside Vitest. The compiler now rejects an import without an extension, so the engine stays runnable by the eval harness and, later, the CLI, without a build step or a loader such as `tsx`. Vite and Vitest handle `.ts` imports too.

**Rejected:** Adding `tsx` to run the eval, which is a new dependency to work around the engine's import style. Building the engine to JavaScript, which adds a build step before every eval run.

## 2026-12-10: Group by origin, method, and exact path, sorted by code unit

**Decision:** `groupByExactPath` puts exchanges with the same origin, method, and path into one `EndpointGroup`, which holds the exchanges themselves in input order. Paths are not normalized: trailing slashes, letter case, and percent-encoding stay as captured, and the query string is ignored. Groups are keyed by `JSON.stringify([origin, method, path])` and sorted by origin, then path, then method, comparing strings by UTF-16 code unit.

**Why:** This is the deliberately naive baseline that scoring (1.12) and the baseline report (1.14) measure, before pattern detection (E3) turns `/items/3f2a…` into `/items/{itemId}`. Including the origin keeps two APIs that share a path like `/v1/users` apart. FastAPI treats `/items` and `/items/` as different routes, so normalizing paths here could merge real endpoints; E3 decides that deliberately. Joined-string keys can collide, e.g. (`http://h:8`, `1GET`) and (`http://h:81`, `GET`) both join to `http://h:81GET`, and the parser accepts any method; a JSON array can't. Sorting makes the output independent of visit order, so two recordings of the same API give the same groups; `localeCompare` would make that order depend on the runtime's locale (rule 1). Groups keep the exchanges, not indices, because inference needs their bodies; rule 3 concerns what is stored, not what passes between stages. On the eval recording, the 58 kept calls form 23 groups against 21 recorded operations, because `GET /api/v1/items/{id}` splits into three.

**Rejected:** First-seen group order, which changes with how the app was used. Keys joined with a separator, which are only safe if the separator provably never appears in a part. Holding indices into the exchange list, which every later stage would have to pair back up.

## 2026-11-24: Filter noise with ordered rules that report a reason

**Decision:** `filterExchanges` keeps API calls and records, for every other exchange, its index and the first rule that dropped it: `no-response` (status `null`), `preflight` (`OPTIONS`), `analytics-host` (a built-in domain denylist, matching subdomains), `not-api-resource` (a known non-API Chrome resource type such as `document`, `script`, `image`, `ping`), then `not-json`. Error statuses (4xx, 5xx) are kept. Unknown or missing resource types, including `other`, fall through to the JSON check. A response counts as JSON when its body parsed as JSON (sniffed included), is empty (e.g. 204), or wasn't captured but is typed as JSON.

**Why:** Error responses are part of an API's contract, and the ground-truth specs document 400, 401, 404, and 422. Dropping only known non-API resource types, rather than keeping only `fetch` and `xhr`, avoids losing API calls Chrome tags as `other`, and HARs without resource types are still filtered by the JSON check. Keeping empty and uncaptured JSON-typed responses keeps DELETEs that return 204 and calls whose body Chrome couldn't return after a reload. Reasons make each rule testable alone and let the panel explain why a request is missing, without copying captured data. On the eval recording, the 58 answered API calls are kept; 221 assets and page loads and 3 aborted calls are dropped.

**Rejected:** Keeping only `fetch` and `xhr`. Dropping all 4xx and 5xx. A list of file extensions for assets, which the JSON check already covers. A user-editable denylist, which belongs with the extension's settings (Phase 3).

## 2026-11-22: Parse HAR leniently into typed exchanges with tagged bodies

**Decision:** `parseHar` (whole log) and `parseHarEntry` (one entry, as Chrome's `onRequestFinished` gives it) take `unknown` and never throw. An entry missing what every later stage needs (method, absolute URL, numeric status, header lists) becomes a `ParseError` with a fixed reason that names the field, never its value; the rest still parse. Bodies are a tagged union: `json` (with `sniffed` when the type didn't say JSON), `form`, `text`, `binary`, `none` (no body), and `omitted` (a body existed but wasn't captured). A malformed body never fails its entry. Content type comes from the `Content-Type` header, then the HAR's `mimeType`. Status 0 or -1 becomes `null`. Header names are lower-cased; paths stay percent-encoded. `src/platform.d.ts` declares the four standard APIs the parser uses (`URL`, `URLSearchParams`, `atob`, `TextDecoder`) instead of adding the DOM lib. Engine tests, and only tests, get `@types/node` to read the recording from disk.

**Why:** Captures are messy: aborted requests, bodies Chrome couldn't keep, odd content types. One bad entry shouldn't lose a whole HAR, and the caller can count and report errors safely (rule 5). Separating `none` from `omitted` lets inference tell "this operation has no body" from "we didn't see it". Sniffing JSON only for `text/plain` or untyped bodies catches misconfigured APIs without turning HTML into JSON. Declaring four APIs keeps `fetch`, `document`, and timers failing to typecheck in `src` (rule 1). On the eval recording all 282 entries parse with no errors; all 58 answered API responses are JSON, login is a form, and nothing needed sniffing.

**Rejected:** Throwing on the first bad entry. A validation library such as Zod, which is a new dependency for checks that fit in a few small functions. Adding the DOM lib for `URL`, which would also let `fetch` and `document` through. Decoding percent-encoded paths here, which can merge `/a%2Fb` with `/a/b`; grouping (task 1.11) decides that.

## 2026-11-15: Record eval apps with a scripted Playwright walkthrough

**Decision:** `eval` is a workspace package. `eval/scripts/record-fastapi.ts` (run with Node 26 directly, using the `playwright` library rather than its test runner) drives eval app 1 in Chromium with HAR recording on. It covers the UI flows a user would take, then calls the API from inside the logged-in page for operations the UI never calls, paging, and deliberate errors, checking every status it expects. The HAR keeps every request the browser made, but body text is removed from scripts, stylesheets, and images (each marked with a `content.comment`), and the file is pretty-printed. Email is enabled through a local Mailcatcher so the recovery flow can be recorded; the script reads Mailcatcher from Node, outside the recording. Names and emails get a per-run suffix, and waits use API responses instead of toasts, so the script reruns on a used or fresh database. Commit recordings made from a fresh `up`.

**Why:** The engine needs a realistic, repeatable input whose answer key is known. Keeping all entries gives the noise filter (task 1.10) real static assets, failed requests, and pre-login checks to drop; removing asset bodies cut the file from 8.2 MB to about 0.8 MB, and nothing reads them. In-page calls record like any browser request and reach operations, errors (400, 401, 404, 422), and query parameters the UI alone wouldn't, giving 21 of the spec's 22 operations. Checking statuses makes a changed app fail the script loudly instead of silently producing a different recording.

**Findings:**
- Playwright's HAR matches Chrome's closely, including `_resourceType` (`document`, `script`, `xhr`, ...), so recordings and extension captures can be handled the same way.
- Chromium marks some successful requests as aborted (`status: -1`, `net::ERR_ABORTED`): the UI's DELETEs every time, and sometimes the app's pre-login `users/me`. The engine must not assume every entry has a response.
- The login request is form-encoded (`postData.params`); everything else is JSON. The HAR parser (task 1.9) must handle both.
- The template's `POST /password-recovery-html-content/{email}` crashes the server after a `200` (an invalid `subject:` header name), so it can't be recorded and is excluded from scoring (`eval/known-spec-issues.md`).

**Rejected:** Recording only `/api/` traffic, which would leave the noise filter untested on real assets. Keeping full asset bodies (8.2 MB per recording, added to git history on every re-record). Driving the API with Node's `fetch` or Playwright's request client, which bypass the browser and aren't recorded. Patching the template to fix its bug, which would stop it being the real app. Leaving email off, which left three more operations unrecorded.

## 2026-11-13: Run eval apps from a pinned clone, never vendored

**Decision:** Each eval app gets a folder under `eval/targets/<app>/` with a `run.sh`, a Compose override, synthetic settings, and a README. `run.sh up` clones the app at a pinned release and commit into a gitignored `src/` and fails if the tag points anywhere else. Only our wrapper files and the app's served spec (in `eval/ground-truth/`, with its version recorded in that folder's README) are committed. `down` also deletes the app's data, so every recording starts from the same empty state. CI never runs the apps: scoring uses committed recordings and specs. The first app is the Full Stack FastAPI Template 0.12.0 (`84c5a9e`), running only `db` and `backend` with migrations and the first superuser created on every start, since neither of the template's Compose files does that.

**Why:** Scores are only comparable against a fixed app version, and checking the commit catches a moved tag. Cloning on demand keeps thousands of third-party files out of the repo and its history. Synthetic settings in a committed `eval.env` are fine because they only exist inside local containers, and recordings of eval apps are allowed fixtures (CLAUDE.md). Wiping data on `down` makes re-recordings reproducible. Keeping Docker out of CI keeps CI fast and simple.

**Rejected:** A git submodule, which pins equally well but adds clone and update friction. Copying the app's source into the repo, which bloats history and mixes licenses. Using the template's `compose.override.yml`, which adds dev-only services (mailcatcher, a large Playwright image) and more ports.

## 2026-11-08: Require CI to pass before merging into main

**Decision:** GitHub branch protection on `main` requires the `check` job (`.github/workflows/ci.yml`) to pass, requires the branch to be up to date with `main`, applies to admins too, and blocks force pushes and deletion. No reviews are required. This lives in the repository settings, not in the code.

**Why:** CI that only reports can still be ignored; a required check can't. With no bypass for admins, every change, including docs-only edits, goes through a pull request. Reviews aren't required because the project has one developer.

**Rejected:** Reporting-only CI. Allowing admins to bypass the check. To switch it off temporarily (for example during a GitHub Actions outage), use Settings → Branches.

## 2026-11-08: Lint with ESLint on TypeScript 6 while the packages use TypeScript 7

**Decision:** ESLint with typescript-eslint, configured once at the repo root (`eslint.config.mjs`). The root has `typescript@6.0.3` only so typescript-eslint can parse code; the packages keep `typescript@7.0.2` for typechecking. Linting doesn't use type information. Lint rules back up two CLAUDE.md rules: `no-console` in the extension (rule 5), and a ban on clock and random reads in `packages/engine/src` (`Math.random`, `Date.now`, `new Date()` with no arguments, `Date()`) (rule 1). CI runs lint, typecheck, test, and the extension build on every pull request and push to `main`.

**Why:** typescript-eslint 8.72.1, including its pre-releases, supports TypeScript only below 6.1. A lint-only TypeScript 6 keeps the roadmap's ESLint plan without downgrading the code, and pnpm resolves each tool to the right copy (checked: typescript-eslint gets 6.0.3, both packages' `tsc` report 7.0.2). Untyped linting is faster and avoids running TypeScript 6's checker on TypeScript 7 code. The purity rules close the gaps the engine's tsconfig can't (standard JavaScript has `Math` and `Date`), while deterministic `Date.parse` and `new Date(value)` stay available for format detection. CI builds the extension because CLAUDE.md requires the build to pass after every step.

**Rejected:** Oxlint, which needs no TypeScript but departs from the roadmap and might not support every rule needed here. Downgrading every package to TypeScript 6, which undoes the 1.1 choice. Banning `Date` entirely, which would block deterministic date parsing. **Revisit** when typescript-eslint supports TypeScript 7: remove the root `typescript@6.0.3`.

## 2026-11-08: Enforce engine purity with the compiler; no engine build step yet

**Decision:** `packages/engine/tsconfig.json` includes only the standard JavaScript library (`lib: ["ES2024"]`, `types: []`): no DOM types and no Node types, so `fetch`, `document`, `chrome`, `fs`, and timers in `src/` fail typecheck. Tests have their own `test/tsconfig.json` with the same strict settings, so test-only types (Node, for reading HAR fixtures) never reach `src/`. The package exports `src/index.ts` directly, with no build step.

**Why:** Rule 1 (the engine is pure) is checked by a tool on every typecheck instead of relying on review. A probe confirmed `fetch`, `setTimeout`, and `document` are rejected. `Math.random()` and `Date` are standard JavaScript and can't be blocked this way; lint rules (task 1.6) are the place for those. Without a separate test config, type errors in tests would go unnoticed, since the main config only covers `src/`. Every current consumer (the extension via Vite, Vitest) reads TypeScript directly, so a build step would add work and no value yet.

**Rejected:** Including DOM or Node types and relying on code review, which is how purity rules erode. One tsconfig covering both `src/` and `test/`, which would let test-only Node types leak into `src/`. A compile step to `dist/` now; revisit when the CLI needs to run on plain Node.

## 2026-11-01: Read response bodies on click, for fetch and XHR rows only

**Decision:** The panel calls `getContent()` only when a `fetch` or `xhr` row is clicked, and shows the body on screen: JSON pretty-printed, other text as-is, binary not shown, and anything past 100,000 characters cut off. Only those rows' request objects are kept, in memory and capped like the rows. Bodies are never logged or stored.

**Why:** It is the smallest change that proves the extension can read API responses, which is the project's biggest risk. No raw bodies sit in memory before redaction exists (E2). Scripts, images, and fonts aren't API traffic, so their bodies aren't worth reading.

**Finding:** Chrome discards response bodies when the inspected page reloads. Clicking an older row then gets a `getContent()` callback with no arguments, and DevTools logs "Extension server error: Object not found". The panel shows "Body no longer available" and stops asking for that row. **Consequence for X1:** capture must read each body inside `onRequestFinished`, redact it, and only then keep it; reading on demand later will miss bodies.

**Testing note:** `onRequestFinished` only fires once the whole response body has arrived. A `fetch()` typed in the Console whose body is never read may never finish (seen with dummyjson.com), so it never reaches the panel. Read the body when testing by hand: `fetch(url).then(r => r.text())`. Real apps read their responses, so this doesn't affect capture.

**Rejected:** Reading every fetch/XHR body at capture time now, which survives reloads but holds unredacted bodies in memory before redaction exists; that is X1's job, together with E2. Making every row clickable, which mostly shows large HTML, JS, or binary bodies.

## 2026-11-01: Keep captured requests across page loads

**Decision:** The panel's request list keeps growing when the inspected page navigates or reloads. It holds the newest 1,000 rows and says when older ones were dropped. A Clear control comes with the capture controls in roadmap X1.

**Why:** Mapping an API needs traffic from many pages: a login redirect or a reload shouldn't wipe what was already captured. The cap keeps a long session from slowing the panel, and the summary line makes the cap visible instead of silently losing rows.

**Rejected:** Clearing on navigation (via `onNavigated`), like Chrome's Network panel does by default. That suits debugging one page, not building up a picture of a whole API.

## 2026-11-01: Listen for requests in the panel page, without backfill for now

**Decision:** The `onRequestFinished` listener runs in the panel page (`entrypoints/devtools-panel`), inside a React effect that removes it on cleanup. Requests made before the panel tab is first opened are not captured yet. Backfilling them with `getHAR()` is a follow-up.

**Why:** Rows go straight into React state with no messaging layer between pages. Chrome only loads the panel when its tab is first clicked, so the gap is real, but the empty-state hint tells users to reload, and `getHAR()` can close it later without moving the listener.

**Rejected:** Listening in the hidden DevTools page, which catches requests from the moment DevTools opens but needs a channel to hand rows to the panel. Adding `getHAR()` backfill now, which needs de-duplication against live events and would have made task 1.3 a three-step change.

## 2026-10-31: Build the DevTools panel with React via the WXT module, without Tailwind yet

**Decision:** The DevTools page (`entrypoints/devtools`) only registers a panel; the panel itself is a separate unlisted page (`entrypoints/devtools-panel`). React is wired in with `@wxt-dev/module-react`. Tailwind waits until the panel has real UI (task 1.3 or later). Task 1.2 lands in two steps: a plain-HTML panel first, then React.

**Why:** Chrome never shows the DevTools page, so the visible UI has to live in its own page. The WXT module configures Vite's React plugin and auto-imports in one line and tracks WXT upgrades. Registering the panel before adding React means a missing tab can only be a registration problem, not a build problem. An empty panel has nothing to style, so Tailwind would be setup with nothing to check it against.

**Rejected:** Adding `@vitejs/plugin-react` to the Vite config by hand, which does the same job with more config to maintain. Rendering UI in the DevTools page itself, which Chrome doesn't display.

## 2026-10-31: Name the project APITrafficDocs

**Decision:** The display name is `APITrafficDocs` (store title, DevTools tab, README). Package, CLI, and repo identifiers use `api-traffic-docs`. The Chrome Web Store title is "APITrafficDocs – OpenAPI docs from your browser's API traffic".

**Why:** No conflicts for "apitrafficdocs" on GitHub or the Chrome Web Store. One joined word is distinctive and searchable, while the store title's subtitle carries the plain-English description. It matches the existing repo and package names, so nothing needs renaming. It is short enough for a DevTools tab.

**Rejected:** "API Traffic Docs" with spaces, which reads slightly easier but is a generic phrase that is hard to search for. Names containing "OpenAPI" or "Swagger", which are other organizations' trademarks.

## 2026-10-31: Hand-write a minimal WXT scaffold

**Decision:** `apps/extension` was written by hand with only a DevTools page entrypoint, no permissions, and only `wxt` and `typescript` as dependencies (exact versions). React is added in task 1.2, when there is a panel to render.

**Why:** Every file in the scaffold is one we keep, so the first diff is small enough to review. The DevTools page is the entrypoint the extension actually needs; an empty permission list keeps store review simple (roadmap X4).

**Rejected:** `wxt init`, which generates a popup, content script, background script, and sample assets that would all be deleted. A placeholder background script, which WXT would accept but the extension doesn't use.

## 2026-10-24: Split the project into an engine and an extension

**Decision:** All inference logic lives in a pure TypeScript package (`packages/engine`). The Chrome extension, CLI, and eval harness are thin wrappers that call it.

**Why:** The hard parts (URL patterns, schema merging, redaction) can be unit tested without loading an extension. The eval runs the exact same code users run. The CLI comes almost for free.

**Rejected:** Putting the logic inside the extension. Faster to start, but slow to test and impossible to evaluate in CI.
