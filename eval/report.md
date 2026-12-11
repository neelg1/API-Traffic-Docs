# Evaluation report

Written by `pnpm eval` (`eval/score.ts`) from the committed recordings. Percentages are truncated, never rounded up.

- **Endpoint precision:** generated endpoints that match a real one (one-to-one, so duplicates count against it), over all generated endpoints.
- **Endpoint recall:** exercised real endpoints that were matched, over all exercised real endpoints.
- **Coverage:** real endpoints the recording exercised, over all real endpoints.

| App | Generated | Real | Exercised | Matched | Endpoint precision | Endpoint recall | Coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fastapi-template | 23 | 21 | 21 | 14 | 60.8% (14/23) | 66.6% (14/21) | 100.0% (21/21) |
| mealie | 177 | 285 | 175 | 93 | 52.5% (93/177) | 53.1% (93/175) | 61.4% (175/285) |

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

## mealie

Excluded from scoring (see `eval/known-spec-issues.md`): none.

### Generated endpoints with no real match

- `GET /_nuxt/CGZplRyy.js`
- `DELETE /api/admin/groups/2c584e36-5ff8-4dee-819e-89a8d64089d2`
- `GET /api/admin/groups/2c584e36-5ff8-4dee-819e-89a8d64089d2`
- `PUT /api/admin/groups/2c584e36-5ff8-4dee-819e-89a8d64089d2`
- `DELETE /api/admin/households/786f31b7-0b39-4064-a4b5-594f9f0c1a1c`
- `GET /api/admin/households/786f31b7-0b39-4064-a4b5-594f9f0c1a1c`
- `PUT /api/admin/households/786f31b7-0b39-4064-a4b5-594f9f0c1a1c`
- `DELETE /api/admin/users/5d94830f-2c74-491d-9b79-d9d282b4fb2a`
- `GET /api/admin/users/5d94830f-2c74-491d-9b79-d9d282b4fb2a`
- `PUT /api/admin/users/5d94830f-2c74-491d-9b79-d9d282b4fb2a`
- `DELETE /api/comments/a1ad8883-4d46-476b-afbc-996900716b71`
- `GET /api/comments/a1ad8883-4d46-476b-afbc-996900716b71`
- `PUT /api/comments/a1ad8883-4d46-476b-afbc-996900716b71`
- `DELETE /api/foods/1b1555f8-7452-494c-841e-4ab2283f5337`
- `GET /api/foods/1b1555f8-7452-494c-841e-4ab2283f5337`
- `PUT /api/foods/1b1555f8-7452-494c-841e-4ab2283f5337`
- `GET /api/foods/not-a-uuid`
- `GET /api/groups/households/family`
- `DELETE /api/groups/labels/6e414f6b-dc4c-40c8-8944-42b4f3adc084`
- `GET /api/groups/labels/6e414f6b-dc4c-40c8-8944-42b4f3adc084`
- `PUT /api/groups/labels/6e414f6b-dc4c-40c8-8944-42b4f3adc084`
- `GET /api/groups/members/admin`
- `DELETE /api/households/cookbooks/caf343f8-16a5-4ee8-837b-6781d97a8884`
- `GET /api/households/cookbooks/caf343f8-16a5-4ee8-837b-6781d97a8884`
- `PUT /api/households/cookbooks/caf343f8-16a5-4ee8-837b-6781d97a8884`
- `DELETE /api/households/events/notifications/73d0e42a-89ab-4c08-9d4f-791e896ba1a0`
- `GET /api/households/events/notifications/73d0e42a-89ab-4c08-9d4f-791e896ba1a0`
- `PUT /api/households/events/notifications/73d0e42a-89ab-4c08-9d4f-791e896ba1a0`
- `DELETE /api/households/mealplans/1`
- `GET /api/households/mealplans/1`
- `PUT /api/households/mealplans/1`
- `DELETE /api/households/mealplans/rules/6dec1c44-ad4c-4eab-bb6d-3ca657b42a7d`
- `GET /api/households/mealplans/rules/6dec1c44-ad4c-4eab-bb6d-3ca657b42a7d`
- `PUT /api/households/mealplans/rules/6dec1c44-ad4c-4eab-bb6d-3ca657b42a7d`
- `DELETE /api/households/recipe-actions/7b9324ce-7661-4578-9b3e-13834f0ce555`
- `GET /api/households/recipe-actions/7b9324ce-7661-4578-9b3e-13834f0ce555`
- `PUT /api/households/recipe-actions/7b9324ce-7661-4578-9b3e-13834f0ce555`
- `GET /api/households/self/recipes/eval-pancakes-mxj6upsr`
- `DELETE /api/households/shopping/items/02545c05-928e-47ba-a2e0-fdbbf5a35839`
- `GET /api/households/shopping/items/02545c05-928e-47ba-a2e0-fdbbf5a35839`
- `PUT /api/households/shopping/items/02545c05-928e-47ba-a2e0-fdbbf5a35839`
- `DELETE /api/households/shopping/lists/407305c1-64cd-45d7-8409-a9ef12bebf6d`
- `GET /api/households/shopping/lists/407305c1-64cd-45d7-8409-a9ef12bebf6d`
- `PUT /api/households/shopping/lists/407305c1-64cd-45d7-8409-a9ef12bebf6d`
- `POST /api/households/shopping/lists/407305c1-64cd-45d7-8409-a9ef12bebf6d/recipe/d858dd20-e597-4ca3-a7e0-ff8d125a2497`
- `DELETE /api/households/webhooks/1896fce4-c878-469c-bb4c-9c27f6e313ea`
- `GET /api/households/webhooks/1896fce4-c878-469c-bb4c-9c27f6e313ea`
- `PUT /api/households/webhooks/1896fce4-c878-469c-bb4c-9c27f6e313ea`
- `DELETE /api/organizers/categories/44e255f2-c51c-4d86-af92-aa1bae4f5396`
- `GET /api/organizers/categories/44e255f2-c51c-4d86-af92-aa1bae4f5396`
- `PUT /api/organizers/categories/44e255f2-c51c-4d86-af92-aa1bae4f5396`
- `GET /api/organizers/categories/slug/eval-categories-mxj6upsr`
- `DELETE /api/organizers/tags/a2ec7581-0caf-4b5e-b7e6-6ff04935dba1`
- `GET /api/organizers/tags/a2ec7581-0caf-4b5e-b7e6-6ff04935dba1`
- `PUT /api/organizers/tags/a2ec7581-0caf-4b5e-b7e6-6ff04935dba1`
- `GET /api/organizers/tags/slug/eval-tags-mxj6upsr`
- `DELETE /api/organizers/tools/1b1f44eb-7e72-433d-b8a9-171719d7124e`
- `GET /api/organizers/tools/1b1f44eb-7e72-433d-b8a9-171719d7124e`
- `PUT /api/organizers/tools/1b1f44eb-7e72-433d-b8a9-171719d7124e`
- `GET /api/organizers/tools/slug/eval-tools-mxj6upsr`
- `DELETE /api/recipes/eval-pancakes-mxj6upsr`
- `GET /api/recipes/eval-pancakes-mxj6upsr`
- `PATCH /api/recipes/eval-pancakes-mxj6upsr`
- `PUT /api/recipes/eval-pancakes-mxj6upsr`
- `GET /api/recipes/eval-pancakes-mxj6upsr/comments`
- `POST /api/recipes/eval-pancakes-mxj6upsr/duplicate`
- `PATCH /api/recipes/eval-pancakes-mxj6upsr/last-made`
- `GET /api/recipes/no-such-recipe-mxj6upsr`
- `GET /api/recipes/shared/b2d72f50-0cc0-4860-85c6-453cb2ec718c`
- `DELETE /api/recipes/timeline/events/868fc1c8-6843-4ffc-8ee4-29a3e99098ac`
- `GET /api/recipes/timeline/events/868fc1c8-6843-4ffc-8ee4-29a3e99098ac`
- `PUT /api/recipes/timeline/events/868fc1c8-6843-4ffc-8ee4-29a3e99098ac`
- `DELETE /api/shared/recipes/b2d72f50-0cc0-4860-85c6-453cb2ec718c`
- `GET /api/shared/recipes/b2d72f50-0cc0-4860-85c6-453cb2ec718c`
- `DELETE /api/units/4f15c752-dc92-48a7-9ccb-2d469617ee9a`
- `GET /api/units/4f15c752-dc92-48a7-9ccb-2d469617ee9a`
- `PUT /api/units/4f15c752-dc92-48a7-9ccb-2d469617ee9a`
- `GET /api/users/78b5fec8-3322-4f1d-a990-0efc593ded18/favorites`
- `DELETE /api/users/78b5fec8-3322-4f1d-a990-0efc593ded18/favorites/eval-pancakes-mxj6upsr`
- `POST /api/users/78b5fec8-3322-4f1d-a990-0efc593ded18/favorites/eval-pancakes-mxj6upsr`
- `GET /api/users/78b5fec8-3322-4f1d-a990-0efc593ded18/ratings`
- `POST /api/users/78b5fec8-3322-4f1d-a990-0efc593ded18/ratings/eval-pancakes-mxj6upsr`
- `DELETE /api/users/api-tokens/1`
- `GET /api/users/self/ratings/d858dd20-e597-4ca3-a7e0-ff8d125a2497`

### Exercised real endpoints that were missed

- `GET /api/users/self/ratings/{recipe_id}`
- `DELETE /api/users/api-tokens/{token_id}`
- `GET /api/users/{id}/ratings`
- `GET /api/users/{id}/favorites`
- `POST /api/users/{id}/ratings/{slug}`
- `POST /api/users/{id}/favorites/{slug}`
- `DELETE /api/users/{id}/favorites/{slug}`
- `GET /api/households/cookbooks/{item_id}`
- `PUT /api/households/cookbooks/{item_id}`
- `DELETE /api/households/cookbooks/{item_id}`
- `GET /api/households/events/notifications/{item_id}`
- `PUT /api/households/events/notifications/{item_id}`
- `DELETE /api/households/events/notifications/{item_id}`
- `GET /api/households/recipe-actions/{item_id}`
- `PUT /api/households/recipe-actions/{item_id}`
- `DELETE /api/households/recipe-actions/{item_id}`
- `GET /api/households/self/recipes/{recipe_slug}`
- `GET /api/households/shopping/lists/{item_id}`
- `PUT /api/households/shopping/lists/{item_id}`
- `DELETE /api/households/shopping/lists/{item_id}`
- `POST /api/households/shopping/lists/{item_id}/recipe/{recipe_id}`
- `GET /api/households/shopping/items/{item_id}`
- `PUT /api/households/shopping/items/{item_id}`
- `DELETE /api/households/shopping/items/{item_id}`
- `GET /api/households/webhooks/{item_id}`
- `PUT /api/households/webhooks/{item_id}`
- `DELETE /api/households/webhooks/{item_id}`
- `GET /api/households/mealplans/rules/{item_id}`
- `PUT /api/households/mealplans/rules/{item_id}`
- `DELETE /api/households/mealplans/rules/{item_id}`
- `GET /api/households/mealplans/{item_id}`
- `PUT /api/households/mealplans/{item_id}`
- `DELETE /api/households/mealplans/{item_id}`
- `GET /api/groups/households/{household_slug}`
- `GET /api/groups/members/{username_or_id}`
- `GET /api/groups/labels/{item_id}`
- `PUT /api/groups/labels/{item_id}`
- `DELETE /api/groups/labels/{item_id}`
- `GET /api/recipes/{slug}`
- `PUT /api/recipes/{slug}`
- `PATCH /api/recipes/{slug}`
- `DELETE /api/recipes/{slug}`
- `POST /api/recipes/{slug}/duplicate`
- `PATCH /api/recipes/{slug}/last-made`
- `GET /api/recipes/{slug}/comments`
- `GET /api/recipes/shared/{token_id}`
- `GET /api/recipes/timeline/events/{item_id}`
- `PUT /api/recipes/timeline/events/{item_id}`
- `DELETE /api/recipes/timeline/events/{item_id}`
- `GET /api/organizers/categories/{item_id}`
- `PUT /api/organizers/categories/{item_id}`
- `DELETE /api/organizers/categories/{item_id}`
- `GET /api/organizers/categories/slug/{category_slug}`
- `GET /api/organizers/tags/{item_id}`
- `PUT /api/organizers/tags/{item_id}`
- `DELETE /api/organizers/tags/{item_id}`
- `GET /api/organizers/tags/slug/{tag_slug}`
- `GET /api/organizers/tools/{item_id}`
- `PUT /api/organizers/tools/{item_id}`
- `DELETE /api/organizers/tools/{item_id}`
- `GET /api/organizers/tools/slug/{tool_slug}`
- `GET /api/shared/recipes/{item_id}`
- `DELETE /api/shared/recipes/{item_id}`
- `GET /api/comments/{item_id}`
- `PUT /api/comments/{item_id}`
- `DELETE /api/comments/{item_id}`
- `GET /api/foods/{item_id}`
- `PUT /api/foods/{item_id}`
- `DELETE /api/foods/{item_id}`
- `GET /api/units/{item_id}`
- `PUT /api/units/{item_id}`
- `DELETE /api/units/{item_id}`
- `GET /api/admin/users/{item_id}`
- `PUT /api/admin/users/{item_id}`
- `DELETE /api/admin/users/{item_id}`
- `GET /api/admin/households/{item_id}`
- `PUT /api/admin/households/{item_id}`
- `DELETE /api/admin/households/{item_id}`
- `GET /api/admin/groups/{item_id}`
- `PUT /api/admin/groups/{item_id}`
- `DELETE /api/admin/groups/{item_id}`
- `GET /api/media/users/{user_id}/{file_name}`
