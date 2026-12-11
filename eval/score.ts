// Scores the engine against each eval app: runs the engine on the committed
// recording, matches its endpoints to the app's real spec, and prints and saves
// a Markdown report (eval/report.md). Run with `pnpm eval`.
//
// Rule 5: the report holds methods, paths, and counts only, never bodies or
// header values.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { filterExchanges, groupByExactPath, parseHar } from 'engine';
import { percent, routeRequest, scoreEndpoints, type Endpoint, type EndpointScore } from './lib/match.ts';

interface EvalApp {
  readonly name: string;
  /** Paths relative to eval/. */
  readonly recording: string;
  readonly groundTruth: string;
  /** "METHOD /path" operations left out of scoring; each has an entry in known-spec-issues.md. */
  readonly excluded: readonly string[];
}

const APPS: readonly EvalApp[] = [
  {
    name: 'fastapi-template',
    recording: 'recordings/fastapi-template.har',
    groundTruth: 'ground-truth/fastapi-template.openapi.json',
    excluded: ['POST /api/v1/password-recovery-html-content/{email}'],
  },
  {
    name: 'mealie',
    recording: 'recordings/mealie.har',
    groundTruth: 'ground-truth/mealie.openapi.json',
    excluded: [],
  },
];

const HTTP_METHODS = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);

const readJson = (path: string): unknown => JSON.parse(readFileSync(join(import.meta.dirname, path), 'utf8'));
const label = (e: Endpoint) => `${e.method} ${e.path}`;

/** Every operation in an OpenAPI document, in document order. */
function specEndpoints(spec: unknown): Endpoint[] {
  const paths = (spec as { paths?: Record<string, Record<string, unknown>> }).paths ?? {};
  return Object.entries(paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((key) => HTTP_METHODS.has(key))
      .map((method) => ({ method: method.toUpperCase(), path })),
  );
}

interface AppResult {
  readonly app: EvalApp;
  readonly score: EndpointScore;
}

function scoreApp(app: EvalApp): AppResult {
  const { exchanges, errors } = parseHar(readJson(app.recording));
  if (errors.length > 0) throw new Error(`${app.name}: ${errors.length} HAR entries failed to parse`);

  const real = specEndpoints(readJson(app.groundTruth)).filter((e) => !app.excluded.includes(label(e)));
  const generated = groupByExactPath(filterExchanges(exchanges).kept).map((g) => ({ method: g.method, path: g.path }));

  // Exercised: real endpoints that at least one answered request in the recording reached.
  const reached = new Set(
    exchanges.filter((e) => e.status !== null).map((e) => routeRequest({ method: e.method, path: e.url.path }, real)),
  );
  const exercised = real.filter((e) => reached.has(e));

  return { app, score: scoreEndpoints(generated, real, exercised) };
}

function summaryRow({ app, score }: AppResult): string {
  const matched = score.matched.length;
  const recalled = score.exercisedCount - score.missed.length;
  return [
    app.name,
    score.generatedCount,
    score.realCount,
    score.exercisedCount,
    matched,
    `${percent(matched, score.generatedCount)} (${matched}/${score.generatedCount})`,
    `${percent(recalled, score.exercisedCount)} (${recalled}/${score.exercisedCount})`,
    `${percent(score.exercisedCount, score.realCount)} (${score.exercisedCount}/${score.realCount})`,
  ].join(' | ');
}

const list = (endpoints: readonly Endpoint[]) =>
  endpoints.length === 0 ? '- None\n' : endpoints.map((e) => `- \`${label(e)}\`\n`).join('');

function report(results: readonly AppResult[]): string {
  const summary = [
    '| App | Generated | Real | Exercised | Matched | Endpoint precision | Endpoint recall | Coverage |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...results.map((r) => `| ${summaryRow(r)} |`),
  ].join('\n');

  const details = results.map(
    ({ app, score }) =>
      `## ${app.name}\n\n` +
      `Excluded from scoring (see \`eval/known-spec-issues.md\`): ${app.excluded.map((e) => `\`${e}\``).join(', ') || 'none'}.\n\n` +
      `### Generated endpoints with no real match\n\n${list(score.unmatchedGenerated)}\n` +
      `### Exercised real endpoints that were missed\n\n${list(score.missed)}`,
  );

  return [
    '# Evaluation report',
    '',
    'Written by `pnpm eval` (`eval/score.ts`) from the committed recordings. Percentages are truncated, never rounded up.',
    '',
    '- **Endpoint precision:** generated endpoints that match a real one (one-to-one, so duplicates count against it), over all generated endpoints.',
    '- **Endpoint recall:** exercised real endpoints that were matched, over all exercised real endpoints.',
    '- **Coverage:** real endpoints the recording exercised, over all real endpoints.',
    '',
    summary,
    '',
    ...details,
  ].join('\n');
}

const results = APPS.map(scoreApp);
const markdown = report(results);
writeFileSync(join(import.meta.dirname, 'report.md'), markdown);
console.log(markdown.slice(markdown.indexOf('| App |'), markdown.indexOf('\n## ')).trimEnd());
console.log('\nFull report: eval/report.md');
