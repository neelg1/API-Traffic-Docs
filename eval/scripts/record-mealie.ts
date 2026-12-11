// Drives eval app 2 (Mealie) in Chromium and records every request and
// response to a HAR file. Start the app first: pnpm eval:mealie up
// Never print HAR contents or response bodies here (CLAUDE.md rule 5): only
// labels and status codes come back from the page.
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import { stripAssetBodies } from './strip-asset-bodies.ts';

const BASE_URL = 'http://localhost:9000';
const HAR_PATH = fileURLToPath(new URL('../recordings/mealie.har', import.meta.url));

// Mealie's default admin (see eval/targets/mealie/README.md): synthetic and local-only.
const ADMIN_EMAIL = 'changeme@example.com';
const ADMIN_PASSWORD = 'MyPassword';

// Makes names unique per run, so the script also works without a fresh volume.
const RUN_ID = Date.now().toString(36);

// Pages the UI walkthrough visits. Each loads the data it shows through the API.
const PAGES = [
  '/g/home',
  '/g/home/recipes/categories',
  '/g/home/recipes/tags',
  '/g/home/recipes/tools',
  '/household/mealplan/planner/view',
  '/shopping-lists',
  '/household',
  '/household/members',
  '/household/webhooks',
  '/household/notifiers',
  '/group',
  '/group/data/foods',
  '/group/data/units',
  '/group/data/labels',
  '/user/profile',
  '/user/profile/api-tokens',
  '/admin/site-settings',
  '/admin/manage/users',
  '/admin/manage/households',
  '/admin/manage/groups',
  '/admin/maintenance',
];

async function assertAppIsUp(): Promise<void> {
  const response = await fetch(`${BASE_URL}/api/app/about`).catch(() => null);
  if (!response?.ok) {
    throw new Error(`App not reachable at ${BASE_URL}. Start it with: pnpm eval:mealie up`);
  }
}

// Logs in through the login form. A fresh instance sends the admin to a setup
// wizard first; the script takes its "already set up" exit.
async function logIn(page: Page, username: string, password: string): Promise<void> {
  await page.goto('/login');
  // Wait for the app to take over the server-rendered form: typing earlier is
  // sometimes wiped when it does, and the login then fails.
  await page.waitForLoadState('networkidle');
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  if ((await page.locator('#username').inputValue()) !== username) throw new Error('Login form lost its input');
  const token = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/auth/token');
  await page.getByRole('button', { name: 'Login' }).click();
  if ((await token).status() !== 200) throw new Error('Login failed');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { waitUntil: 'commit' });
  await page.waitForLoadState('networkidle');
  if (new URL(page.url()).pathname.startsWith('/admin/setup')) {
    await page.getByText("I'm already set up, just bring me to the homepage").click();
    await page.waitForURL((u) => !u.pathname.startsWith('/admin/setup'), { waitUntil: 'commit' });
    await page.waitForLoadState('networkidle');
  }
}

// Runs `action`, then resolves once the page has had no requests in flight for
// `quietMs`. Playwright's networkidle only covers page loads, not navigation
// inside the app. Listening starts before `action`, so no request is missed.
async function settleAfter(page: Page, action: () => Promise<unknown>, quietMs = 500): Promise<void> {
  let inFlight = 0;
  let lastChange = Date.now();
  const start = () => ((inFlight += 1), (lastChange = Date.now()));
  const end = () => ((inFlight -= 1), (lastChange = Date.now()));
  page.on('request', start);
  page.on('requestfinished', end);
  page.on('requestfailed', end);
  try {
    await action();
    while (inFlight > 0 || Date.now() - lastChange < quietMs) await page.waitForTimeout(50);
  } finally {
    page.off('request', start);
    page.off('requestfinished', end);
    page.off('requestfailed', end);
  }
}

// Moves between pages inside the app, as clicking its links does, instead of
// reloading: a full load re-requests every script and stylesheet (~200 each
// time). It calls the app's own Vue Router, which is what its links do.
async function visitPages(page: Page): Promise<void> {
  for (const path of PAGES) {
    await settleAfter(page, () =>
      page.evaluate(async (to) => {
        // Vue 3 keeps the app on its mount element; $router is Vue Router.
        type VueApp = { config: { globalProperties: { $router: { push(to: string): Promise<unknown> } } } };
        const app = (document.querySelector('#__nuxt') as { __vue_app__?: VueApp } | null)?.__vue_app__;
        if (!app) throw new Error('Mealie app not found on #__nuxt');
        await app.config.globalProperties.$router.push(to);
      }, path),
    );
    if (new URL(page.url()).pathname.replace(/\/$/, '') !== path) throw new Error(`Navigation to ${path} ended elsewhere`);
  }
}

// Calls the API from inside the page with the session's token, so the browser
// records each call: CRUD across Mealie's resources, paging, search, and
// errors. Only labels and statuses come back to Node.
async function exerciseApiDirectly(page: Page): Promise<[string, number, number][]> {
  return page.evaluate(async (runId) => {
    const token = /(?:^|; )mealie\.access_token=([^;]+)/.exec(document.cookie)?.[1] ?? '';
    const out: [string, number, number][] = [];
    // Response bodies stay in the page; `any` because each endpoint returns its own shape.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type Json = any;
    const call = async (
      label: string,
      expected: number,
      method: string,
      path: string,
      body?: unknown,
      options: { anonymous?: boolean } = {},
    ): Promise<Json> => {
      const response = await fetch(`/api${path}`, {
        method,
        // Anonymous calls also drop the session cookie, which Mealie accepts as auth.
        credentials: options.anonymous ? 'omit' : 'same-origin',
        headers: {
          ...(options.anonymous ? {} : { Authorization: `Bearer ${token}` }),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      // Read the whole body so Chrome reports the request as finished (task 1.4).
      const text = await response.text();
      out.push([label, expected, response.status]);
      const isJson = response.headers.get('content-type')?.includes('json');
      return isJson && text ? JSON.parse(text) : {};
    };
    const q = (params: Record<string, string | number>) =>
      `?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()}`;
    const today = new Date().toISOString().slice(0, 10);

    // Who am I, and my household and group.
    const me: Json = await call('read self', 200, 'GET', '/users/self');
    await call('read my ratings', 200, 'GET', '/users/self/ratings');
    await call('read my favorites', 200, 'GET', '/users/self/favorites');
    await call('read household', 200, 'GET', '/households/self');
    const prefs: Json = await call('read household preferences', 200, 'GET', '/households/preferences');
    await call('update household preferences', 200, 'PUT', '/households/preferences', prefs);
    await call('household statistics', 200, 'GET', '/households/statistics');
    await call('household members', 200, 'GET', '/households/members');
    await call('read group', 200, 'GET', '/groups/self');
    const groupPrefs: Json = await call('read group preferences', 200, 'GET', '/groups/preferences');
    await call('update group preferences', 200, 'PUT', '/groups/preferences', groupPrefs);
    await call('group members', 200, 'GET', '/groups/members');
    await call('group member by username', 200, 'GET', `/groups/members/${me.username}`);
    await call('group storage', 200, 'GET', '/groups/storage');
    const households: Json = await call('group households', 200, 'GET', '/groups/households');
    await call('group household by slug', 200, 'GET', `/groups/households/${households.items[0].slug}`);

    // Organizers: categories, tags, and tools share one API shape.
    const organizers: Record<string, Json> = {};
    for (const kind of ['categories', 'tags', 'tools']) {
      const created: Json = await call(`create ${kind}`, 201, 'POST', `/organizers/${kind}`, { name: `Eval ${kind} ${runId}` });
      organizers[kind] = created;
      await call(`list ${kind}`, 200, 'GET', `/organizers/${kind}${q({ page: 1, perPage: 10 })}`);
      await call(`read ${kind}`, 200, 'GET', `/organizers/${kind}/${created.id}`);
      await call(`read ${kind} by slug`, 200, 'GET', `/organizers/${kind}/slug/${created.slug}`);
      await call(`update ${kind}`, 200, 'PUT', `/organizers/${kind}/${created.id}`, { name: `Eval ${kind} ${runId} (edited)` });
      await call(`empty ${kind}`, 200, 'GET', `/organizers/${kind}/empty`);
    }

    // Foods, units, and labels: create two, merge one into the other.
    const food: Json = await call('create food', 201, 'POST', '/foods', { name: `eval flour ${runId}` });
    const food2: Json = await call('create second food', 201, 'POST', '/foods', { name: `eval wheat flour ${runId}` });
    await call('list foods', 200, 'GET', `/foods${q({ page: 1, perPage: 10, search: 'flour' })}`);
    await call('read food', 200, 'GET', `/foods/${food.id}`);
    await call('update food', 200, 'PUT', `/foods/${food.id}`, { ...food, description: 'Synthetic eval food' });
    await call('merge foods', 200, 'PUT', '/foods/merge', { fromFood: food2.id, toFood: food.id });
    const unit: Json = await call('create unit', 201, 'POST', '/units', { name: `eval cup ${runId}`, abbreviation: 'c' });
    const unit2: Json = await call('create second unit', 201, 'POST', '/units', { name: `eval mug ${runId}` });
    await call('list units', 200, 'GET', `/units${q({ page: 1, perPage: 10 })}`);
    await call('read unit', 200, 'GET', `/units/${unit.id}`);
    await call('update unit', 200, 'PUT', `/units/${unit.id}`, { ...unit, pluralName: 'cups' });
    await call('merge units', 200, 'PUT', '/units/merge', { fromUnit: unit2.id, toUnit: unit.id });
    const label: Json = await call('create label', 200, 'POST', '/groups/labels', { name: `Eval aisle ${runId}` });
    await call('list labels', 200, 'GET', `/groups/labels${q({ page: 1, perPage: 10 })}`);
    await call('read label', 200, 'GET', `/groups/labels/${label.id}`);
    await call('update label', 200, 'PUT', `/groups/labels/${label.id}`, { ...label, color: '#4CAF50' });

    // Recipes: create, page, search, read, edit, duplicate, rate, favorite.
    const slug: string = await call('create recipe', 201, 'POST', '/recipes', { name: `Eval pancakes ${runId}` });
    await call('list recipes', 200, 'GET', `/recipes${q({ page: 1, perPage: 5, orderBy: 'created_at', orderDirection: 'desc' })}`);
    await call('list recipes page 2', 200, 'GET', `/recipes${q({ page: 2, perPage: 5 })}`);
    await call('search recipes', 200, 'GET', `/recipes${q({ search: 'pancakes', page: 1, perPage: 5 })}`);
    const recipe: Json = await call('read recipe', 200, 'GET', `/recipes/${slug}`);
    await call('patch recipe', 200, 'PATCH', `/recipes/${slug}`, { description: 'Synthetic eval recipe', recipeServings: 4 });
    await call('update recipe', 200, 'PUT', `/recipes/${slug}`, {
      ...recipe,
      description: 'Synthetic eval recipe, edited',
      tags: [organizers.tags],
      recipeCategory: [organizers.categories],
      tools: [organizers.tools],
      recipeIngredient: [{ quantity: 2, unit, food, note: '', display: '' }],
      recipeInstructions: [{ text: 'Mix and cook.', ingredientReferences: [] }],
    });
    await call('recipe last made', 200, 'PATCH', `/recipes/${slug}/last-made`, { timestamp: new Date().toISOString() });
    const copy: Json = await call('duplicate recipe', 201, 'POST', `/recipes/${slug}/duplicate`, { name: `Eval pancakes copy ${runId}` });
    await call('recipe suggestions', 200, 'GET', `/recipes/suggestions${q({ foods: food.id, limit: 5 })}`);
    await call('household recipe', 200, 'GET', `/households/self/recipes/${slug}`);
    await call('rate recipe', 200, 'POST', `/users/${me.id}/ratings/${slug}`, { rating: 4 });
    await call('read my rating', 200, 'GET', `/users/self/ratings/${recipe.id}`);
    await call('read user ratings', 200, 'GET', `/users/${me.id}/ratings`);
    await call('favorite recipe', 200, 'POST', `/users/${me.id}/favorites/${slug}`);
    await call('read user favorites', 200, 'GET', `/users/${me.id}/favorites`);
    await call('unfavorite recipe', 200, 'DELETE', `/users/${me.id}/favorites/${slug}`);
    await call('tag recipes', 200, 'POST', '/recipes/bulk-actions/tag', { recipes: [copy.slug ?? copy], tags: [organizers.tags] });
    await call('categorize recipes', 200, 'POST', '/recipes/bulk-actions/categorize', {
      recipes: [copy.slug ?? copy],
      categories: [organizers.categories],
    });
    await call('recipe exports', 200, 'GET', '/recipes/exports');
    await call('parse ingredient', 200, 'POST', '/parser/ingredient', { ingredient: '2 cups flour' });
    await call('parse ingredients', 200, 'POST', '/parser/ingredients', { ingredients: ['1 egg', '1 cup milk'] });

    // Comments, timeline events, and share links on the recipe.
    const comment: Json = await call('create comment', 201, 'POST', '/comments', { recipeId: recipe.id, text: 'Synthetic comment' });
    await call('list comments', 200, 'GET', `/comments${q({ page: 1, perPage: 10 })}`);
    await call('read comment', 200, 'GET', `/comments/${comment.id}`);
    await call('update comment', 200, 'PUT', `/comments/${comment.id}`, { id: comment.id, text: 'Synthetic comment (edited)' });
    await call('recipe comments', 200, 'GET', `/recipes/${slug}/comments`);
    await call('delete comment', 200, 'DELETE', `/comments/${comment.id}`);
    const event: Json = await call('create timeline event', 201, 'POST', '/recipes/timeline/events', {
      recipeId: recipe.id,
      subject: 'Synthetic event',
      eventType: 'comment',
    });
    await call('list timeline events', 200, 'GET', `/recipes/timeline/events${q({ page: 1, perPage: 10 })}`);
    await call('read timeline event', 200, 'GET', `/recipes/timeline/events/${event.id}`);
    await call('update timeline event', 200, 'PUT', `/recipes/timeline/events/${event.id}`, { subject: 'Synthetic event (edited)' });
    await call('delete timeline event', 200, 'DELETE', `/recipes/timeline/events/${event.id}`);
    const share: Json = await call('share recipe', 201, 'POST', '/shared/recipes', { recipeId: recipe.id });
    await call('list share links', 200, 'GET', `/shared/recipes${q({ recipe_id: recipe.id })}`);
    await call('read share link', 200, 'GET', `/shared/recipes/${share.id}`);
    await call('read shared recipe', 200, 'GET', `/recipes/shared/${share.id}`, undefined, { anonymous: true });
    await call('delete share link', 200, 'DELETE', `/shared/recipes/${share.id}`);

    // Shopping list with items, including bulk create, update, and delete.
    const list: Json = await call('create shopping list', 201, 'POST', '/households/shopping/lists', { name: `Eval groceries ${runId}` });
    await call('list shopping lists', 200, 'GET', `/households/shopping/lists${q({ page: 1, perPage: 10 })}`);
    const listFull: Json = await call('read shopping list', 200, 'GET', `/households/shopping/lists/${list.id}`);
    await call('update shopping list', 200, 'PUT', `/households/shopping/lists/${list.id}`, { ...listFull, name: `Eval groceries ${runId} (edited)` });
    await call('add recipe to list', 200, 'POST', `/households/shopping/lists/${list.id}/recipe/${recipe.id}`, { recipeIncrementQuantity: 1 });
    const added: Json = await call('create list item', 201, 'POST', '/households/shopping/items', { shoppingListId: list.id, note: 'Synthetic item' });
    const bulk: Json = await call('create list items in bulk', 201, 'POST', '/households/shopping/items/create-bulk', [
      { shoppingListId: list.id, note: 'Synthetic item 2' },
      { shoppingListId: list.id, note: 'Synthetic item 3' },
    ]);
    await call('list items', 200, 'GET', `/households/shopping/items${q({ page: 1, perPage: 20, queryFilter: `shopping_list_id=${list.id}` })}`);
    const item = added.createdItems[0];
    const itemFull: Json = await call('read list item', 200, 'GET', `/households/shopping/items/${item.id}`);
    await call('check list item', 200, 'PUT', `/households/shopping/items/${item.id}`, { ...itemFull, checked: true });
    await call('update list items in bulk', 200, 'PUT', '/households/shopping/items', bulk.createdItems.map((i: Json) => ({ ...i, checked: true })));
    await call('delete list items in bulk', 200, 'DELETE', `/households/shopping/items?${bulk.createdItems.map((i: Json) => `ids=${i.id}`).join('&')}`);
    await call('delete list item', 200, 'DELETE', `/households/shopping/items/${item.id}`);
    await call('delete shopping list', 200, 'DELETE', `/households/shopping/lists/${list.id}`);

    // Meal plan entries and rules.
    const plan: Json = await call('create meal plan entry', 201, 'POST', '/households/mealplans', { date: today, entryType: 'dinner', recipeId: recipe.id });
    await call('list meal plan', 200, 'GET', `/households/mealplans${q({ start_date: today, end_date: today, page: 1, perPage: 10 })}`);
    await call('meal plan today', 200, 'GET', '/households/mealplans/today');
    const planFull: Json = await call('read meal plan entry', 200, 'GET', `/households/mealplans/${plan.id}`);
    await call('update meal plan entry', 200, 'PUT', `/households/mealplans/${plan.id}`, { ...planFull, entryType: 'lunch' });
    await call('delete meal plan entry', 200, 'DELETE', `/households/mealplans/${plan.id}`);
    const rule: Json = await call('create meal plan rule', 201, 'POST', '/households/mealplans/rules', { day: 'monday', entryType: 'dinner' });
    await call('list meal plan rules', 200, 'GET', `/households/mealplans/rules${q({ page: 1, perPage: 10 })}`);
    await call('read meal plan rule', 200, 'GET', `/households/mealplans/rules/${rule.id}`);
    await call('update meal plan rule', 200, 'PUT', `/households/mealplans/rules/${rule.id}`, { day: 'tuesday', entryType: 'lunch' });
    await call('delete meal plan rule', 200, 'DELETE', `/households/mealplans/rules/${rule.id}`);

    // Household cookbooks, webhooks, notifiers, recipe actions, and invitations.
    const cookbook: Json = await call('create cookbook', 201, 'POST', '/households/cookbooks', { name: `Eval favorites ${runId}` });
    await call('list cookbooks', 200, 'GET', `/households/cookbooks${q({ page: 1, perPage: 10 })}`);
    const cookbookFull: Json = await call('read cookbook', 200, 'GET', `/households/cookbooks/${cookbook.id}`);
    await call('update cookbook', 200, 'PUT', `/households/cookbooks/${cookbook.id}`, { ...cookbookFull, description: 'Synthetic cookbook' });
    await call('update cookbooks in bulk', 200, 'PUT', '/households/cookbooks', [{ ...cookbookFull, position: 1 }]);
    await call('delete cookbook', 200, 'DELETE', `/households/cookbooks/${cookbook.id}`);
    const webhook: Json = await call('create webhook', 201, 'POST', '/households/webhooks', {
      enabled: false,
      name: `Eval webhook ${runId}`,
      url: 'http://localhost:9/eval-webhook',
      webhookType: 'mealplan',
      scheduledTime: '12:00',
    });
    await call('list webhooks', 200, 'GET', `/households/webhooks${q({ page: 1, perPage: 10 })}`);
    const webhookFull: Json = await call('read webhook', 200, 'GET', `/households/webhooks/${webhook.id}`);
    await call('update webhook', 200, 'PUT', `/households/webhooks/${webhook.id}`, { ...webhookFull, scheduledTime: '13:00' });
    await call('delete webhook', 200, 'DELETE', `/households/webhooks/${webhook.id}`);
    const notifier: Json = await call('create notifier', 201, 'POST', '/households/events/notifications', {
      name: `Eval notifier ${runId}`,
      appriseUrl: 'json://localhost:9/eval-notifier',
    });
    await call('list notifiers', 200, 'GET', `/households/events/notifications${q({ page: 1, perPage: 10 })}`);
    const notifierFull: Json = await call('read notifier', 200, 'GET', `/households/events/notifications/${notifier.id}`);
    await call('update notifier', 200, 'PUT', `/households/events/notifications/${notifier.id}`, { ...notifierFull, enabled: false });
    await call('delete notifier', 204, 'DELETE', `/households/events/notifications/${notifier.id}`);
    const action: Json = await call('create recipe action', 201, 'POST', '/households/recipe-actions', {
      actionType: 'link',
      title: `Eval action ${runId}`,
      url: 'http://localhost:9/eval-action',
    });
    await call('list recipe actions', 200, 'GET', `/households/recipe-actions${q({ page: 1, perPage: 10 })}`);
    const actionFull: Json = await call('read recipe action', 200, 'GET', `/households/recipe-actions/${action.id}`);
    await call('update recipe action', 200, 'PUT', `/households/recipe-actions/${action.id}`, { ...actionFull, title: `Eval action ${runId} (edited)` });
    await call('delete recipe action', 200, 'DELETE', `/households/recipe-actions/${action.id}`);
    await call('create invitation', 201, 'POST', '/households/invitations', { uses: 1 });
    await call('list invitations', 200, 'GET', '/households/invitations');

    // Long-lived API token.
    const apiToken: Json = await call('create api token', 201, 'POST', '/users/api-tokens', { name: `Eval token ${runId}` });
    await call('delete api token', 200, 'DELETE', `/users/api-tokens/${apiToken.id}`);

    // Admin: about, users, groups, households, maintenance.
    await call('admin about', 200, 'GET', '/admin/about');
    await call('admin statistics', 200, 'GET', '/admin/about/statistics');
    await call('admin check', 200, 'GET', '/admin/about/check');
    const user: Json = await call('admin create user', 201, 'POST', '/admin/users', {
      username: `eval-user-${runId}`,
      fullName: 'Eval User',
      email: `eval-user-${runId}@example.com`,
      password: 'eval-only-user-pass',
    });
    await call('admin list users', 200, 'GET', `/admin/users${q({ page: 1, perPage: 10 })}`);
    const userFull: Json = await call('admin read user', 200, 'GET', `/admin/users/${user.id}`);
    await call('admin update user', 200, 'PUT', `/admin/users/${user.id}`, { ...userFull, fullName: 'Eval User (edited)' });
    await call('admin reset token', 201, 'POST', '/admin/users/password-reset-token', { email: user.email });
    await call('admin unlock users', 200, 'POST', `/admin/users/unlock${q({ force: 'false' })}`);
    await call('admin delete user', 200, 'DELETE', `/admin/users/${user.id}`);
    const group: Json = await call('admin create group', 201, 'POST', '/admin/groups', { name: `Eval group ${runId}` });
    await call('admin list groups', 200, 'GET', `/admin/groups${q({ page: 1, perPage: 10 })}`);
    const groupFull: Json = await call('admin read group', 200, 'GET', `/admin/groups/${group.id}`);
    await call('admin update group', 200, 'PUT', `/admin/groups/${group.id}`, { id: group.id, name: `Eval group ${runId} (edited)`, preferences: groupFull.preferences });
    const household: Json = await call('admin create household', 201, 'POST', '/admin/households', { name: `Eval household ${runId}`, groupId: group.id });
    await call('admin list households', 200, 'GET', `/admin/households${q({ page: 1, perPage: 10 })}`);
    const householdFull: Json = await call('admin read household', 200, 'GET', `/admin/households/${household.id}`);
    await call('admin update household', 200, 'PUT', `/admin/households/${household.id}`, {
      id: household.id,
      groupId: group.id,
      name: `Eval household ${runId} (edited)`,
      preferences: householdFull.preferences,
    });
    await call('admin delete household', 200, 'DELETE', `/admin/households/${household.id}`);
    await call('admin delete group', 200, 'DELETE', `/admin/groups/${group.id}`);
    await call('admin maintenance', 200, 'GET', '/admin/maintenance');
    await call('admin storage', 200, 'GET', '/admin/maintenance/storage');
    await call('admin clean temp', 200, 'POST', '/admin/maintenance/clean/temp');
    await call('admin backups', 200, 'GET', '/admin/backups');
    await call('admin email check', 200, 'GET', '/admin/email');

    // Errors: missing, invalid, and unauthenticated requests.
    await call('missing recipe', 404, 'GET', `/recipes/no-such-recipe-${runId}`);
    await call('recipe without name', 422, 'POST', '/recipes', {});
    await call('malformed food id', 422, 'GET', '/foods/not-a-uuid');
    await call('anonymous read self', 401, 'GET', '/users/self', undefined, { anonymous: true });

    // Clean up: delete the copy in bulk, then the recipe and organizers.
    await call('delete recipes in bulk', 200, 'POST', '/recipes/bulk-actions/delete', { recipes: [copy.slug ?? copy] });
    await call('delete recipe', 200, 'DELETE', `/recipes/${slug}`);
    await call('delete label', 200, 'DELETE', `/groups/labels/${label.id}`);
    await call('delete unit', 200, 'DELETE', `/units/${unit.id}`);
    await call('delete food', 200, 'DELETE', `/foods/${food.id}`);
    for (const [kind, created] of Object.entries(organizers)) {
      await call(`delete ${kind}`, 200, 'DELETE', `/organizers/${kind}/${created.id}`);
    }
    return out;
  }, RUN_ID);
}

// Public sign-up, then the new user's own session: log in through the form,
// get a 403 from an admin endpoint, refresh the token, and change their password.
async function exerciseSignUp(page: Page): Promise<[string, number, number][]> {
  const username = `eval-signup-${RUN_ID}`;
  const password = 'eval-only-signup-pass';
  const registered = await page.evaluate(
    async ({ username, password }) => {
      const response = await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: `${username}@example.com`,
          username,
          fullName: 'Eval Signup',
          password,
          passwordConfirm: password,
          advanced: false,
          private: false,
          group: `Eval signup group ${username}`,
          household: 'Eval signup household',
        }),
      });
      await response.text();
      return response.status;
    },
    { username, password },
  );
  if (registered !== 201) throw new Error(`Sign-up: expected 201, got ${registered}`);
  await logIn(page, username, password);
  const results = await page.evaluate(async (password) => {
    const token = /(?:^|; )mealie\.access_token=([^;]+)/.exec(document.cookie)?.[1] ?? '';
    const out: [string, number, number][] = [];
    const call = async (label: string, expected: number, method: string, path: string, body?: unknown) => {
      const response = await fetch(`/api${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      await response.text();
      out.push([label, expected, response.status]);
    };
    await call('non-admin reads admin users', 403, 'GET', '/admin/users');
    await call('refresh token', 200, 'GET', '/auth/refresh');
    // Last: changing the password can end the session, so later calls would get 401.
    await call('change password', 200, 'PUT', '/users/password', { currentPassword: password, newPassword: `${password}-changed` });
    return out;
  }, password);
  return [['register user', 201, registered], ...results];
}

await assertAppIsUp();
await mkdir(dirname(HAR_PATH), { recursive: true });

const browser = await chromium.launch();
const results: [string, number, number][] = [];
try {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    // Everything the browser loads, bodies included: static assets are the
    // realistic noise the engine's filter must remove.
    recordHar: { path: HAR_PATH, content: 'embed' },
    // Mealie's service worker pre-downloads every asset (screenshots, scripts),
    // which the app's pages never ask for. Block it so the recording holds what
    // the pages themselves load.
    serviceWorkers: 'block',
  });
  const page = await context.newPage();

  await logIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await visitPages(page);
  results.push(...(await exerciseApiDirectly(page)));
  await context.clearCookies();
  results.push(...(await exerciseSignUp(page)));

  // The HAR file is written when the context closes.
  await context.close();
} finally {
  await browser.close();
}

const wrong = results.filter(([, expected, actual]) => expected !== actual);
if (wrong.length > 0) {
  const detail = wrong.map(([label, expected, actual]) => `${label}: expected ${expected}, got ${actual}`);
  throw new Error(`Unexpected API statuses:\n${detail.join('\n')}`);
}

await stripAssetBodies(HAR_PATH, 'eval/scripts/record-mealie.ts');
console.log(`Saved ${HAR_PATH} (${results.length} checked API calls)`);
