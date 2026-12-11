/** An operation: upper-case method plus a path, either concrete or a template. */
export interface Endpoint {
  readonly method: string;
  readonly path: string;
}

export interface EndpointScore {
  /** Generated endpoints paired one-to-one with a real endpoint. */
  readonly matched: readonly { readonly generated: Endpoint; readonly real: Endpoint }[];
  /** Generated endpoints with no real endpoint left to pair with. */
  readonly unmatchedGenerated: readonly Endpoint[];
  /** Exercised real endpoints that no generated endpoint matched. */
  readonly missed: readonly Endpoint[];
  readonly generatedCount: number;
  readonly realCount: number;
  readonly exercisedCount: number;
}

function isParam(segment: string): boolean {
  return segment.startsWith('{') && segment.endsWith('}');
}

/** Path segments; the leading empty segment is dropped, a trailing slash is kept as ''. */
function segments(path: string): string[] {
  return path.split('/').slice(1);
}

/**
 * The roadmap's matching rule: same method, and the path templates are
 * equivalent ignoring parameter names (`/users/{id}` = `/users/{userId}`).
 * A concrete segment never matches a parameter.
 */
export function endpointsMatch(a: Endpoint, b: Endpoint): boolean {
  if (a.method !== b.method) return false;
  const as = segments(a.path);
  const bs = segments(b.path);
  return as.length === bs.length && as.every((s, i) => (isParam(s) && isParam(bs[i] ?? '')) || s === bs[i]);
}

/** True when a concrete request path is an instance of a template. */
function instanceOf(path: string, template: string): boolean {
  const ps = segments(path);
  const ts = segments(template);
  return ps.length === ts.length && ts.every((t, i) => (isParam(t) ? (ps[i] ?? '') !== '' : t === ps[i]));
}

/**
 * The real endpoint a concrete request was routed to, or undefined. Literal
 * segments win over parameters (`/users/me` before `/users/{id}`), as in
 * OpenAPI path matching.
 */
export function routeRequest(request: Endpoint, real: readonly Endpoint[]): Endpoint | undefined {
  const literals = (e: Endpoint) => segments(e.path).filter((s) => !isParam(s)).length;
  const candidates = real.filter((e) => e.method === request.method && instanceOf(request.path, e.path));
  return candidates.reduce<Endpoint | undefined>((best, e) => (best === undefined || literals(e) > literals(best) ? e : best), undefined);
}

/**
 * Scores generated endpoints against the real spec. Each real endpoint pairs
 * with at most one generated endpoint, so duplicates count against precision.
 * Precision is over all generated endpoints; recall is over the real
 * endpoints the recording exercised.
 */
export function scoreEndpoints(
  generated: readonly Endpoint[],
  real: readonly Endpoint[],
  exercised: readonly Endpoint[],
): EndpointScore {
  const claimed = new Set<Endpoint>();
  const matched: { generated: Endpoint; real: Endpoint }[] = [];
  const unmatchedGenerated: Endpoint[] = [];
  for (const g of generated) {
    const r = real.find((e) => !claimed.has(e) && endpointsMatch(g, e));
    if (r) {
      claimed.add(r);
      matched.push({ generated: g, real: r });
    } else {
      unmatchedGenerated.push(g);
    }
  }
  const missed = exercised.filter((e) => !claimed.has(e));
  return {
    matched,
    unmatchedGenerated,
    missed,
    generatedCount: generated.length,
    realCount: real.length,
    exercisedCount: exercised.length,
  };
}

/** `part / whole` as a percentage truncated (never rounded up) to one decimal, e.g. `60.8%`. */
export function percent(part: number, whole: number): string {
  if (whole === 0) return 'n/a';
  // Integer arithmetic first: (57 / 100) * 1000 is 569.99…, which would truncate to 56.9%.
  return `${(Math.floor((part * 1000) / whole) / 10).toFixed(1)}%`;
}
