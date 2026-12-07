import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FeedItem } from '#shared';
import { createApiClient } from '#web/api/client.ts';
import { parseLocalIsoDate, toLocalIsoDate } from '#web/lib/calendar-date.ts';
import { highlightCodeTokens, resolveHighlightLang } from '#web/lib/code-highlight.ts';
import { buildQueuedImportDraft, guessMetadata } from '#web/lib/import-file.ts';
import { buildReaderFeedLookup, normalizeLookupUrl } from '#web/lib/reader-lookup.ts';
import { computeVersionDiff } from '#web/lib/version-diff.ts';

test('computeVersionDiff counts additions/removals and folds long unchanged runs', () => {
  const same = computeVersionDiff('line 1\nline 2\n', 'line 1\nline 2\n');
  assert.equal(same.identical, true);
  assert.equal(same.added, 0);
  assert.equal(same.removed, 0);

  const unchangedBlock = Array.from({ length: 14 }, (_, idx) => `keep-${idx + 1}`).join('\n');
  const oldRaw = `title old\n${unchangedBlock}\nfooter v1\n`;
  const newRaw = `title new\n${unchangedBlock}\nfooter v2\nextra line\n`;
  const diff = computeVersionDiff(oldRaw, newRaw, 2);

  assert.equal(diff.identical, false);
  assert.equal(diff.added, 3);
  assert.equal(diff.removed, 2);
  const fold = diff.chunks.find((c) => c.kind === 'fold');
  assert.ok(fold && fold.kind === 'fold');
  assert.equal(fold.count, 10);
});

test('highlightCodeTokens uses pure-JS Shiki engine with dual light/dark colors and ignores unknown langs', async () => {
  assert.equal(resolveHighlightLang('ts'), 'typescript');
  assert.equal(resolveHighlightLang('zsh'), 'bash');
  assert.equal(resolveHighlightLang('unknown-dsl'), null);
  assert.equal(await highlightCodeTokens('unknown-dsl', 'foo()'), null);

  const lines = await highlightCodeTokens('ts', 'const answer = 42;\nexport default answer;');
  assert.ok(lines);
  assert.equal(lines.length, 2);
  const flat = lines.flat();
  assert.equal(flat.map((t) => t.content).join(''), 'const answer = 42;export default answer;');
  assert.ok(flat.some((t) => Boolean(t.light) && Boolean(t.dark)));
});

test('buildReaderFeedLookup indexes normalized URLs and CVE/GHSA identifiers for HoverCard cross-reference', () => {
  assert.equal(normalizeLookupUrl('https://example.com/post/?utm_source=x#sec'), 'https://example.com/post');

  const items: FeedItem[] = [
    {
      id: 'kev:1',
      source: 'kev',
      channel: 'kev',
      channelName: 'CISA KEV',
      title: 'CVE-2026-4242 actively exploited',
      url: 'https://www.cisa.gov/kev/CVE-2026-4242/',
      discussionUrl: 'https://news.ycombinator.com/item?id=99',
      summary: 'Related to GHSA-abcd-1234-efgh',
      author: null,
      score: 120,
      severity: 'critical',
      tags: ['CVE-2026-4242'],
      publishedAt: '2026-10-19T10:00:00Z',
    },
  ];

  const lookup = buildReaderFeedLookup(items);
  assert.equal(lookup.byUrl.get('https://www.cisa.gov/kev/CVE-2026-4242')?.id, 'kev:1');
  assert.equal(lookup.byUrl.get('https://news.ycombinator.com/item?id=99')?.id, 'kev:1');
  assert.equal(lookup.byIdentifier.get('CVE-2026-4242')?.length, 1);
  assert.equal(lookup.byIdentifier.get('GHSA-ABCD-1234-EFGH')?.length, 1);
});

test('parseLocalIsoDate round-trips calendar dates without UTC drift and rejects invalid dates', () => {
  const parsed = parseLocalIsoDate('2026-10-16');
  assert.ok(parsed);
  assert.equal(toLocalIsoDate(parsed), '2026-10-16');
  assert.equal(parseLocalIsoDate('2026-02-30'), null);
  assert.equal(parseLocalIsoDate('bad'), null);
});

test('buildQueuedImportDraft validates batch Markdown files and detects security topic from heading', () => {
  const body = `# 2026-10-18 安全专题日报\n\n${'安全研究与漏洞分析正文记录。'.repeat(12)}`;
  const valid = buildQueuedImportDraft({ name: 'briefing.md', size: 1024 }, body);
  assert.equal(valid.date, '2026-10-18');
  assert.equal(valid.topic, '安全专题');
  assert.equal(valid.problem, null);

  const missingDate = buildQueuedImportDraft({ name: 'notes.md', size: 500 }, '无日期短文'.repeat(30));
  assert.match(missingDate.problem ?? '', /未能识别日期/);

  const tooShort = buildQueuedImportDraft({ name: '2026-10-18.md', size: 40 }, '# 2026-10-18 短');
  assert.match(tooShort.problem ?? '', /不足 100 字符/);

  assert.equal(guessMetadata('unlabeled.md', '# 2026-10-19 安全专题简报').topic, '安全专题');
});

test('api.getVersionText fetches historical version Markdown text', async () => {
  let requestedPath = '';
  const api = createApiClient({
    fetcher: async (input) => {
      requestedPath = input;
      return new Response('# old version markdown', { status: 200 });
    },
  });
  const text = await api.getVersionText('2026-10-16', 'v-1');
  assert.equal(text, '# old version markdown');
  assert.equal(requestedPath, '/api/reports/2026-10-16/versions/v-1');
});

test('analyzeStorySpecimen does not falsely flag negated in-the-wild text as KEV', async () => {
  const { analyzeStorySpecimen } = await import('#web/lib/specimen.ts');
  const negated = analyzeStorySpecimen({
    id: 's1',
    index: 0,
    title: 'OpenBSD 7.9 root exploit 链',
    summary: '漏洞已于 9 月修补，无已知在野利用。',
    tags: ['网络安全'],
    reportId: '2026-10-16',
    date: '2026-10-16',
    topic: '全球技术社区',
  });
  assert.equal(negated.inTheWild, false);
});
