# Evaluation report

Written by `pnpm eval` (`eval/score.ts`) from the committed recordings. Percentages are truncated, never rounded up.

- **Endpoint precision:** generated endpoints that match a real one (one-to-one, so duplicates count against it), over all generated endpoints.
- **Endpoint recall:** exercised real endpoints that were matched, over all exercised real endpoints.
- **Coverage:** real endpoints the recording exercised, over all real endpoints.

| App | Generated | Real | Exercised | Matched | Endpoint precision | Endpoint recall | Coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fastapi-template | 23 | 21 | 21 | 14 | 60.8% (14/23) | 66.6% (14/21) | 100.0% (21/21) |

## fastapi-template

Excluded from scoring (see `eval/known-spec-issues.md`): `POST /api/v1/password-recovery-html-content/{email}`.

### Generated endpoints with no real match

- `GET /api/v1/items/00000000-0000-0000-0000-000000000000`
- `DELETE /api/v1/items/3cae9e8b-b55e-4755-99e7-b50ea0d6d12e`
- `GET /api/v1/items/3cae9e8b-b55e-4755-99e7-b50ea0d6d12e`
- `PUT /api/v1/items/bebfb97c-d25e-47d4-bda2-65cf0d4f1e27`
- `GET /api/v1/items/not-a-uuid`
- `POST /api/v1/password-recovery/eval-signup-mwf9bzox%40example.com`
- `DELETE /api/v1/users/619c6b75-6c94-4f28-a533-3cecdc0c11ce`
- `PATCH /api/v1/users/86db34a7-06f0-4894-b632-df4783229919`
- `GET /api/v1/users/bc657cd5-faad-459a-9544-aec75e574881`

### Exercised real endpoints that were missed

- `POST /api/v1/password-recovery/{email}`
- `GET /api/v1/users/{user_id}`
- `PATCH /api/v1/users/{user_id}`
- `DELETE /api/v1/users/{user_id}`
- `GET /api/v1/items/{id}`
- `PUT /api/v1/items/{id}`
- `DELETE /api/v1/items/{id}`
