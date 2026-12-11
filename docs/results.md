# Evaluation results

Each run of `pnpm eval` that matters gets a row here. Never round up.

| Date | Commit | App | Endpoint precision | Endpoint recall | Field precision | Field recall | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-11 | `00f1f30` | fastapi-template | 60.8% (14/23) | 66.6% (14/21) | not measured | not measured | Baseline: exact-path grouping. Coverage 100% (21/21) |
| 2026-12-11 | `00f1f30` | mealie | 52.5% (93/177) | 53.1% (93/175) | not measured | not measured | Baseline: exact-path grouping. Coverage 61.4% (175/285) |

## 2026-12-11: Baseline (Phase 1)

The engine at this point parses the HAR, filters noise, and groups calls by exact path; there is no pattern detection or schema inference yet, so only endpoint metrics exist. Full lists of misses are in `eval/report.md`.

**What failed:**

- **Values in paths (almost all of it).** Every exercised real endpoint that was missed has a path parameter, and every generated endpoint without a match but one has a concrete value where the spec has a parameter. In fastapi-template that is 9 generated endpoints (7 with a UUID, 1 with an email, 1 with the invalid ID `not-a-uuid`) for 7 real ones. In Mealie it is 83 (64 UUIDs, 15 slugs such as recipe, organizer, username, and household names, 4 numeric IDs) for 82 real ones. Pattern detection (E3) is the fix; UUIDs and numbers are the easy majority, slugs the hard 15.
- **A filter bug.** Mealie's module preloads served from the browser's memory cache are recorded with resource type `other`, type `text/javascript`, and an empty body. The filter keeps every empty response (so 204s survive) without checking the content type, so `GET /_nuxt/CGZplRyy.js` became an endpoint. Fix: keep an empty response only when its content type is JSON or missing.
- **Coverage, not the engine, limits Mealie's recall ceiling.** The recording reaches 175 of 285 operations. The rest need email, AI providers, scraping external URLs, file uploads, backup restore, or OIDC, or are variants the walkthrough doesn't call yet.

**What this means for Phase 2:** with perfect ID and slug detection, every unmatched endpoint except the filter bug would collapse onto a real one, so both apps' endpoint precision and recall could reach close to 100% on what was recorded. Field-level metrics arrive with schema inference.
