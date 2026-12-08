import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { storiesFor, sectionsFor, isValidDate, validateImport, validateSyncRun, tagsFor, ValidationError, countLinks } from '#shared';
import type { Report } from '#shared';

const seeds: Report[] = JSON.parse(fs.readFileSync(new URL('../../data/seed-reports.json', import.meta.url), 'utf8'));

test('all history editions parse exactly ten top-level events', () => {
  for (const report of seeds) {
    assert.equal(storiesFor(report).length, 10, report.id);
    assert.equal(sectionsFor(report.raw).length, 6);
  }
});

const grokReport = (section: string) => ({ id: 'g', date: '2026-10-18', topic: '全球技术社区' as const, raw: `# 2026-10-18 全球技术社区日报\n\n## ① 昨日重要动态\n\n${section}\n\n## ② 核心博主追踪\n\n**不是动态**\n作者：x\n` });

test('Grok-style bold titles are stories; group headings and the top-3 list are not', () => {
  const stories = storiesFor(
    grokReport(`### 最值得看的 3 条
1. Sakana AI 开源 Agentic Scientist v3
2. Plex Media Server 未授权 RCE 链

### AI
**Sakana AI 发布 Agentic Scientist v3 并开源**  
作者：Sakana AI Labs  
发生了什么：开源 AI-Scientist-v3。  
原始链接：https://x.com/a

### 开源社区 / 软件工程
**公司开始阻断 AI agent 访问**  
讨论：Delta 阻断 agent 订票。`),
  );
  assert.deepEqual(
    stories.map((s) => s.title),
    ['Sakana AI 发布 Agentic Scientist v3 并开源', '公司开始阻断 AI agent 访问'],
  );
  assert.equal(stories[0].summary, '开源 AI-Scientist-v3。');
  assert.ok(!stories[0].body.includes('公司开始阻断'), 'a story ends where the next one starts');
});

test('numbered headings and headings followed by an author line are stories', () => {
  const numbered = storiesFor(grokReport('### 01. 第一条\n发生了什么：一。\n\n### 02、第二条\n发生了什么：二。'));
  assert.deepEqual(numbered.map((s) => [s.title, s.summary]), [['第一条', '一。'], ['第二条', '二。']]);
  const authored = storiesFor(grokReport('### AI\n\n### 某个标题\n- **作者**：某人\n发生了什么：三。'));
  assert.deepEqual(authored.map((s) => s.title), ['某个标题']);
});

test('security classification is evidence-based and multi-label', () => {
  assert.ok(tagsFor('Binder UAF Android内核漏洞').includes('二进制安全'));
  assert.ok(tagsFor('OAuth Deep Link会话劫持').includes('Web 安全'));
  assert.deepEqual(tagsFor('今天天气不错'), ['互联网资讯']);
});

test('invalid dates rejected', () => {
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('2026-10-16'), true);
  assert.equal(isValidDate(20261016), false);
});

test('import validation preserves every raw character', () => {
  const raw = seeds[0].raw;
  assert.equal(validateImport({ raw, date: '2026-10-16' }).raw, raw);
});

test('bad dates, incomplete bodies and oversized documents are rejected with ValidationError', () => {
  assert.throws(() => validateImport({ raw: 'test', date: '2026-10-16' }), ValidationError);
  assert.throws(() => validateImport({ raw: 'A'.repeat(120), date: '2026-02-30' }), ValidationError);
  assert.throws(() => validateImport({ raw: '测'.repeat(170000), date: '2026-10-16' }), ValidationError);
  assert.throws(() => validateImport(null), ValidationError);
});

test('Drive record identity is stable and bad ids are rejected', () => {
  const raw = seeds[0].raw;
  const data = validateImport({ raw, date: '2026-10-16', sourceFileId: '1AA9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsX' });
  assert.equal(data.id, 'drive-1AA9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsX');
  assert.equal(data.source, 'Google Drive 导入');
  assert.throws(() => validateImport({ raw, date: '2026-10-16', sourceFileId: 'bad id!' }), ValidationError);
});

test('manual import ids derive from date and topic', () => {
  const raw = seeds[0].raw;
  assert.equal(validateImport({ raw, date: '2026-10-16' }).id, '2026-10-16_global');
  assert.equal(validateImport({ raw, date: '2026-10-16', topic: '安全专题' }).id, '2026-10-16_security');
});

test('topic defaults when omitted but unknown topics are rejected', () => {
  const raw = seeds[0].raw;
  assert.equal(validateImport({ raw, date: '2026-10-16', topic: null }).topic, '全球技术社区');
  assert.throws(() => validateImport({ raw, date: '2026-10-16', topic: 'security' }), ValidationError);
  assert.throws(() => validateImport({ raw, date: '2026-10-16', topic: '' }), ValidationError);
});

test('program sync can require a Drive file id; arrays are not import bodies', () => {
  const raw = seeds[0].raw;
  assert.throws(() => validateImport({ raw, date: '2026-10-16' }, { requireSourceFileId: true }), /Drive 文件 ID/);
  assert.throws(() => validateImport([raw]), ValidationError);
});

test('sync run receipts default missing counts and drop unparseable timestamps', () => {
  assert.deepEqual(validateSyncRun({ triggerInstalled: true, created: 2, checkedAt: 'nope' }), {
    triggerInstalled: true,
    checkedAt: null,
    created: 2,
    updated: 0,
    unchanged: 0,
    failed: 0,
    failures: [],
  });
  assert.throws(() => validateSyncRun([]), ValidationError);
  assert.throws(() => validateSyncRun({ triggerInstalled: true, failed: 10_001 }), ValidationError);
});

test('countLinks counts raw URLs', () => {
  assert.equal(countLinks('a https://x.com/1 b http://y.org'), 2);
});

test('digest and summary derive counts and drop raw text and bodies', async () => {
  const { digestFor, reportSummary, storyMatches } = await import('#shared');
  const report = seeds[0];
  const digest = digestFor(report);
  assert.equal(digest.chars, report.raw.length);
  assert.equal(digest.links, countLinks(report.raw));
  assert.deepEqual(digest.stories, storiesFor(report));
  const summary = reportSummary(report, digest);
  assert.ok(!('raw' in summary));
  assert.equal(summary.stories.length, digest.stories.length);
  assert.ok(summary.stories.every((s) => !('body' in s)));
  assert.equal(summary.title, report.title);
  assert.ok(storyMatches('Hello 漏洞', '  hello '));
  assert.ok(!storyMatches('abc', 'abd'));
});

test('parser tolerates common LLM Markdown drifts without corrupting summaries or dropping stories', async () => {
  const { digestFor, inspectReportWarnings, isTenMinHeading } = await import('#shared');
  const drifted = grokReport([
    '1、**第一条带顿号与列表符字段**',
    '   - **作者：** Steve @sweis',
    '   - **发生了什么：** 真实摘要不会混入作者或标题残字。',
    '   - **原始帖：** https://x.com/sweis/status/1',
    '',
    '2) **第二条省略发生了什么标签**',
    '   **作者**：Alice @alice',
    '   直接写出核心事实叙述，无发生了什么前缀。',
    '   **原始帖**：https://x.com/alice/status/2',
  ].join('\n'));

  const digest = digestFor(drifted);
  assert.equal(digest.stories.length, 2);
  assert.equal(digest.stories[0].title, '第一条带顿号与列表符字段');
  assert.equal(digest.stories[0].summary, '真实摘要不会混入作者或标题残字。');
  assert.equal(digest.stories[1].title, '第二条省略发生了什么标签');
  assert.equal(digest.stories[1].summary, '直接写出核心事实叙述，无发生了什么前缀。');
  assert.deepEqual(inspectReportWarnings(drifted.raw, digest), []);

  assert.equal(isTenMinHeading('只有 10 分钟，最值得看的 X 原帖'), true);
  assert.equal(isTenMinHeading('⑥ 只有 10 分钟，最值得看的 X 原帖'), true);
  assert.equal(isTenMinHeading('⑦ 如果我今天只有 10 分钟'), true);

  const emptyStoriesRaw = '---\ndate: 2026-10-18\n---\n# 2026-10-18 日报\n\n纯散文没有章节也没有条目。';
  const emptyDigest = digestFor({ id: 'e', date: '2026-10-18', topic: '全球技术社区', raw: emptyStoriesRaw });
  const warnings = inspectReportWarnings(emptyStoriesRaw, emptyDigest);
  assert.equal(warnings.length, 3);
});
