import { describe, expect, it } from 'vitest';
import type { Exchange } from '../../src/ingest/exchange.ts';
import { groupByExactPath, type EndpointGroup } from '../../src/group/exact-path.ts';

// A synthetic JSON API call; only the index, method, and URL vary.
function call(index: number, method: string, url: string): Exchange {
  const parsed = new URL(url);
  return {
    index,
    startedAt: undefined,
    method,
    url: { full: url, origin: parsed.origin, host: parsed.host, path: parsed.pathname },
    query: [...parsed.searchParams].map(([name, value]) => ({ name, value })),
    requestHeaders: [],
    requestContentType: undefined,
    requestBody: { kind: 'none' },
    status: 200,
    responseHeaders: [],
    responseContentType: 'application/json',
    responseBody: { kind: 'json', value: null, sniffed: false },
    resourceType: 'fetch',
  };
}

// Each group as [origin, method, path, exchange indices], for compact expectations.
function summary(groups: readonly EndpointGroup[]) {
  return groups.map((g) => [g.origin, g.method, g.path, g.exchanges.map((e) => e.index)]);
}

const API = 'https://api.example.com';

describe('groupByExactPath', () => {
  it('returns no groups for no exchanges', () => {
    expect(groupByExactPath([])).toEqual([]);
  });

  it('merges repeat calls, keeping their capture order', () => {
    const groups = groupByExactPath([
      call(0, 'GET', `${API}/items`),
      call(1, 'GET', `${API}/users`),
      call(2, 'GET', `${API}/items`),
    ]);
    expect(summary(groups)).toEqual([
      [API, 'GET', '/items', [0, 2]],
      [API, 'GET', '/users', [1]],
    ]);
  });

  it('keeps the exchanges themselves, not copies', () => {
    const exchange = call(0, 'GET', `${API}/items`);
    expect(groupByExactPath([exchange])[0]?.exchanges[0]).toBe(exchange);
  });

  it('ignores the query string', () => {
    const groups = groupByExactPath([call(0, 'GET', `${API}/items?skip=0`), call(1, 'GET', `${API}/items?skip=10&limit=5`)]);
    expect(summary(groups)).toEqual([[API, 'GET', '/items', [0, 1]]]);
  });

  it('separates methods on the same path, sorted by method', () => {
    const groups = groupByExactPath([call(0, 'POST', `${API}/items`), call(1, 'GET', `${API}/items`), call(2, 'DELETE', `${API}/items`)]);
    expect(summary(groups)).toEqual([
      [API, 'DELETE', '/items', [2]],
      [API, 'GET', '/items', [1]],
      [API, 'POST', '/items', [0]],
    ]);
  });

  it('separates origins with the same path, sorted by origin', () => {
    const groups = groupByExactPath([call(0, 'GET', 'https://b.example.com/v1/users'), call(1, 'GET', 'https://a.example.com/v1/users')]);
    expect(summary(groups)).toEqual([
      ['https://a.example.com', 'GET', '/v1/users', [1]],
      ['https://b.example.com', 'GET', '/v1/users', [0]],
    ]);
  });

  it('treats the same host on another port as another origin', () => {
    const groups = groupByExactPath([call(0, 'GET', 'http://localhost:8000/items'), call(1, 'GET', 'http://localhost:9000/items')]);
    expect(groups).toHaveLength(2);
  });

  it('never merges different origin/method/path triples whose parts join into the same string', () => {
    // 'http://h.test:8' + '1GET' and 'http://h.test:81' + 'GET' both join to 'http://h.test:81GET'.
    // The parser accepts any non-empty method, so odd ones like '1GET' can reach grouping.
    const groups = groupByExactPath([call(0, '1GET', 'http://h.test:8/x'), call(1, 'GET', 'http://h.test:81/x')]);
    expect(summary(groups)).toEqual([
      ['http://h.test:8', '1GET', '/x', [0]],
      ['http://h.test:81', 'GET', '/x', [1]],
    ]);
  });

  it('does not normalize paths: trailing slash, case, and percent-encoding stay distinct', () => {
    const groups = groupByExactPath([
      call(0, 'GET', `${API}/items`),
      call(1, 'GET', `${API}/items/`),
      call(2, 'GET', `${API}/Items`),
      call(3, 'POST', `${API}/recover/a%40example.com`),
      call(4, 'POST', `${API}/recover/a@example.com`),
    ]);
    expect(summary(groups).map(([, method, path]) => `${String(method)} ${String(path)}`)).toEqual([
      // Code-unit order: upper-case letters sort before lower-case.
      'GET /Items',
      'GET /items',
      'GET /items/',
      'POST /recover/a%40example.com',
      'POST /recover/a@example.com',
    ]);
  });

  it('gives the same groups in the same order whatever order the input arrives in', () => {
    const calls = [
      call(0, 'GET', `${API}/users/me`),
      call(1, 'POST', `${API}/items`),
      call(2, 'GET', 'https://auth.example.com/token'),
      call(3, 'GET', `${API}/items`),
      call(4, 'DELETE', `${API}/items/1`),
    ];
    const keys = (groups: readonly EndpointGroup[]) => groups.map((g) => `${g.origin} ${g.method} ${g.path}`);
    expect(keys(groupByExactPath([...calls].reverse()))).toEqual(keys(groupByExactPath(calls)));
    expect(keys(groupByExactPath(calls))).toEqual([
      `${API} GET /items`,
      `${API} POST /items`,
      `${API} DELETE /items/1`,
      `${API} GET /users/me`,
      'https://auth.example.com GET /token',
    ]);
  });
});
