import type { Exchange } from '../ingest/exchange.ts';

/** One endpoint: every exchange with the same origin, method, and path. */
export interface EndpointGroup {
  /** Scheme, host, and port, e.g. `http://localhost:8000`. */
  readonly origin: string;
  /** Upper-case HTTP method. */
  readonly method: string;
  /** The exact path as captured for now; a template like `/items/{itemId}` once E3 lands. */
  readonly path: string;
  /** The group's exchanges, in input (capture) order. */
  readonly exchanges: readonly Exchange[];
}

/** Orders strings by UTF-16 code unit. Unlike `localeCompare`, it doesn't depend on the runtime's locale. */
function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/**
 * Groups exchanges by origin, method, and exact path. Groups are sorted by
 * origin, then path, then method, comparing strings by code unit (not
 * `localeCompare`), so the same input always gives the same output.
 */
export function groupByExactPath(exchanges: readonly Exchange[]): EndpointGroup[] {
  const groups = new Map<string, { origin: string; method: string; path: string; exchanges: Exchange[] }>();
  for (const exchange of exchanges) {
    const { method } = exchange;
    const { origin, path } = exchange.url;
    // A JSON array keeps the three parts apart: joined strings can collide,
    // e.g. ('http://h:8', '1GET') and ('http://h:81', 'GET').
    const key = JSON.stringify([origin, method, path]);
    const group = groups.get(key);
    if (group) group.exchanges.push(exchange);
    else groups.set(key, { origin, method, path, exchanges: [exchange] });
  }
  return [...groups.values()].sort(
    (a, b) =>
      compareCodeUnits(a.origin, b.origin) || compareCodeUnits(a.path, b.path) || compareCodeUnits(a.method, b.method),
  );
}
