import { readFile, writeFile } from 'node:fs/promises';

// Asset bodies (minified JS, CSS, images, fonts) are most of a recording and
// nothing in the engine reads them, so drop them. The entries stay: they're the
// realistic noise the filter must remove. Pretty-print so diffs show what
// changed. `script` names the recording script in each entry's comment.
const KEEP_BODY_TYPES = new Set(['document', 'xhr', 'fetch']);
// Assets fetched with fetch() (e.g. by a page or service worker) are still assets.
const ASSET_MIME = /^(image|font|audio|video)\/|javascript|css|octet-stream/;

interface HarEntry {
  _resourceType?: string;
  response: { content: { text?: string; encoding?: string; mimeType?: string; comment?: string } };
}

function isAsset(entry: HarEntry): boolean {
  return !KEEP_BODY_TYPES.has(entry._resourceType ?? '') || ASSET_MIME.test(entry.response.content.mimeType ?? '');
}

export async function stripAssetBodies(harPath: string, script: string): Promise<void> {
  const har = JSON.parse(await readFile(harPath, 'utf8')) as { log: { entries: HarEntry[] } };
  for (const entry of har.log.entries) {
    const { content } = entry.response;
    if (content.text === undefined || !isAsset(entry)) continue;
    delete content.text;
    delete content.encoding;
    content.comment = `Body omitted by ${script} (static asset)`;
  }
  await writeFile(harPath, `${JSON.stringify(har, null, 2)}\n`);
}
