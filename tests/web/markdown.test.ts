import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sectionsFor, storiesFor } from '#shared';
import type { Report } from '#shared';
import { parseInline, parseMarkdown, safeHref, shortUrl, toLine } from '#web/lib/markdown.ts';
import type { MarkdownBlock } from '#web/lib/markdown.ts';
import {
  composeBriefingBlocks,
  extractProjectRating,
  formatSmartCitation,
  inferHeatLevel,
  parseChapterHeading,
  splitEntityTokens,
} from '#web/lib/markdown-briefing.ts';

const seeds: Report[] = JSON.parse(fs.readFileSync(new URL('../../data/seed-reports.json', import.meta.url), 'utf8'));

test('safeHref only allows http(s)', () => {
  assert.equal(safeHref('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('data:text/html,<script>'), null);
  assert.equal(safeHref('not a url'), null);
});

test('inline parser handles links, bare urls, bold and code', () => {
  assert.deepEqual(parseInline('看 [文档](https://a.test/x) 与 **重点** 以及 `code`'), [
    { type: 'text', text: '看 ' },
    { type: 'link', label: '文档', href: 'https://a.test/x' },
    { type: 'text', text: ' 与 ' },
    { type: 'strong', children: [{ type: 'text', text: '重点' }] },
    { type: 'text', text: ' 以及 ' },
    { type: 'code', text: 'code' },
  ]);
  assert.deepEqual(parseInline('见 https://a.test/y，完'), [
    { type: 'text', text: '见 ' },
    { type: 'link', label: 'a.test/y', href: 'https://a.test/y', kind: 'url' },
    { type: 'text', text: '，完' },
  ]);
});

test('dangerous markdown links degrade to plain text and never become anchors', () => {
  const nodes = parseInline('[点我](javascript:alert(1))');
  assert.ok(nodes.every((n) => n.type !== 'link'));
  assert.equal(nodes[0].type === 'text' && nodes[0].text, '点我');
});

test('front matter is dropped and the first line becomes the title', () => {
  const blocks = parseMarkdown('---\ntitle: x\n---\n# 2026-10-16 日报\n\n① 昨日重要动态\n');
  assert.equal(blocks[0].type, 'h1');
  assert.equal(blocks[1].type, 'h2');
});

test('rendered anchors line up with the parser for every seed report', () => {
  for (const report of seeds) {
    const blocks = parseMarkdown(report.raw);
    const sectionIds = blocks.flatMap((b) => (b.type === 'h2' ? [b.id] : []));
    assert.deepEqual(sectionIds, sectionsFor(report.raw).map((s) => s.id), `${report.id}: section ids`);

    const storyIds = blocks.flatMap((b) => (b.type === 'story' ? [b.id] : []));
    assert.deepEqual(storyIds, storiesFor(report).map((s) => `story-${s.index}`), `${report.id}: story ids`);
  }
});

test('field, source and aside lines are tagged and grouped', () => {
  const blocks = parseMarkdown('# 标题\n\n原始链接：https://a.test\n**热度**：约 100 likes\n（补充说明）\n普通段落\n第二行');
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['h1', 'fields', 'p', 'p'],
  );
  const fields = blocks[1].type === 'fields' ? blocks[1].lines : [];
  assert.deepEqual(fields.map((l) => [l.label, l.tone]), [['原始链接', 'source'], ['热度', 'meta']]);
  assert.equal(blocks[2].type === 'p' && blocks[2].tone, 'aside');
  assert.deepEqual(blocks[3].type === 'p' && blocks[3].nodes, [{ type: 'text', text: '普通段落' }, { type: 'br' }, { type: 'text', text: '第二行' }]);
});

const STORY_REPORT = `# 2026-10-16 全球技术社区日报

**时间窗口**：UTC-8 全天。
**实际检索时间**：约 03:47 UTC。

## ① 昨日重要动态

1. **标题：第一条**  
   作者与账号：@alice（个人）  
   发生了什么：发布了 \`tool\`。  
   原始 X：https://x.com/alice/status/1 。  
   互动量：likes ~10

2. **第二条**  
   **作者**：Bob  

   **发生了什么**：空行之后的字段仍属于这一条。

（其他信号：不属于任何一条。）

## ② 核心博主追踪

**AI 方向**  
- @AnthropicAI（机构）：观点。代表性：https://x.com/AnthropicAI/status/2  
- 第二位
  - 嵌套一项

## ③ 热门技术讨论

1. **讨论一**  
   说明文字

2. **讨论二**
`;

test('stories become cards with number, unwrapped title and labelled fields', () => {
  const blocks = parseMarkdown(STORY_REPORT);
  const stories = blocks.filter((b): b is Extract<MarkdownBlock, { type: 'story' }> => b.type === 'story');
  assert.deepEqual(stories.map((s) => [s.id, s.number]), [['story-0', 1], ['story-1', 2]]);
  assert.deepEqual(stories[0].nodes, [{ type: 'text', text: '第一条' }]);
  assert.deepEqual(stories[0].lines.map((l) => [l.label, l.tone]), [
    ['作者与账号', undefined],
    ['发生了什么', undefined],
    ['原始 X', 'source'],
    ['互动量', 'meta'],
  ]);
  assert.deepEqual(stories[1].lines.map((l) => l.label), ['作者', '发生了什么']);
  const aside = blocks.find((b) => b.type === 'p' && b.tone === 'aside');
  assert.ok(aside, 'aside after the stories stays a paragraph');
  assert.equal(blocks[1].type, 'fields');
});

test('bold-only lines become subheadings and bullets nest', () => {
  const blocks = parseMarkdown(STORY_REPORT);
  const start = blocks.findIndex((b) => b.type === 'h2' && b.id === 'section-1');
  assert.equal(blocks[start + 1].type, 'h4');
  const list = blocks[start + 2];
  assert.ok(list.type === 'list' && !list.ordered);
  assert.equal(list.items.length, 2);
  assert.equal(list.items[1].children?.items.length, 1);
  assert.deepEqual(list.items[0].nodes[0], { type: 'link', label: '@AnthropicAI', href: 'https://x.com/AnthropicAI', kind: 'mention' });
});

test('numbered items outside ① are an ordered list, not headings', () => {
  const blocks = parseMarkdown(STORY_REPORT);
  const list = blocks.at(-1);
  assert.ok(list?.type === 'list' && list.ordered);
  assert.equal(list.items.length, 2);
  assert.deepEqual(list.items[0].lines.map((l) => l.nodes), [[{ type: 'text', text: '说明文字' }]]);
  assert.equal(blocks.filter((b) => b.type === 'h3').length, 0);
});

test('tables, fenced code, quotes and rules', () => {
  const blocks = parseMarkdown('标题\n\n| 名称 | 数量 |\n|:--|--:|\n| a \\| b | **3** |\n\n```ts\nconst x = 1;\n  # 不是标题\n```\n\n> 引用 **粗体**\n> 第二行\n\n---\n');
  assert.deepEqual(blocks.map((b) => b.type), ['h1', 'table', 'code', 'quote', 'hr']);
  const table = blocks[1];
  assert.ok(table.type === 'table');
  assert.deepEqual(table.align, ['left', 'right']);
  assert.deepEqual(table.rows[0][0], [{ type: 'text', text: 'a | b' }]);
  const code = blocks[2];
  assert.deepEqual(code.type === 'code' && [code.lang, code.text], ['ts', 'const x = 1;\n  # 不是标题']);
  const quote = blocks[3];
  assert.ok(quote.type === 'quote' && quote.blocks[0].type === 'p');
});

test('inline: italics, strikethrough, mentions and url punctuation', () => {
  assert.deepEqual(parseInline('*斜体* 与 ~~删除~~'), [
    { type: 'em', children: [{ type: 'text', text: '斜体' }] },
    { type: 'text', text: ' 与 ' },
    { type: 'del', children: [{ type: 'text', text: '删除' }] },
  ]);
  assert.deepEqual(parseInline('见 https://a.test/x. 和 (https://a.test/wiki/A_(b))'), [
    { type: 'text', text: '见 ' },
    { type: 'link', label: 'a.test/x', href: 'https://a.test/x', kind: 'url' },
    { type: 'text', text: '. 和 (' },
    { type: 'link', label: 'a.test/wiki/A_(b)', href: 'https://a.test/wiki/A_(b)', kind: 'url' },
    { type: 'text', text: ')' },
  ]);
  // 邮箱与网址里的 @ 不是账号；乘号不是斜体。
  assert.ok(parseInline('mail a@b.com 2 * 3 * 4').every((n) => n.type === 'text'));
  assert.equal(shortUrl('https://www.example.com/'), 'example.com');
  assert.equal(shortUrl('https://x.com/' + 'a'.repeat(80)).length, 48);
});

test('field detection ignores urls, times and long sentences', () => {
  assert.equal(toLine('https://a.test/x').label, undefined);
  assert.equal(toLine('时间 03:47 UTC').label, undefined);
  assert.equal(toLine('这是一个很长的句子，里面有冒号：但不是字段').label, undefined);
  assert.equal(toLine('**Why it matters**: impact').label, 'Why it matters');
  assert.equal(toLine('Why: plain ascii colon').label, undefined);
});

test('a document that opens with a block is not given a title', () => {
  const types = (raw: string) => parseMarkdown(raw).map((b) => b.type);
  assert.deepEqual(types('| a | b |\n|--|--|\n| 1 | 2 |'), ['table']);
  assert.deepEqual(types('```\ncode\n```'), ['code']);
  assert.deepEqual(types('> 引用'), ['quote']);
  assert.deepEqual(types('- 一\n- 二'), ['list']);
  assert.deepEqual(types('日报标题\n\n这是一段正文，带有标点。'), ['h1', 'p']);
});

test('numbered heading stories (### 01. / ### 02、) strip hashes and keep their numbers', () => {
  const blocks = parseMarkdown('# 日报\n\n## ① 昨日重要动态\n\n### 01. 第一条动态\n作者：Alice\n\n### 02、第二条动态\n作者：Bob\n');
  const stories = blocks.filter((b): b is Extract<MarkdownBlock, { type: 'story' }> => b.type === 'story');
  assert.deepEqual(stories.map((s) => [s.id, s.number, s.nodes]), [
    ['story-0', 1, [{ type: 'text', text: '第一条动态' }]],
    ['story-1', 2, [{ type: 'text', text: '第二条动态' }]],
  ]);
});

test('unbulleted @handle lines become list items and unnumbered entry titles before known fields become h4', () => {
  const raw = [
    '# 日报',
    '',
    '② 核心博主动态追踪',
    '@omarsar0（dair.ai）：重点解读混合推理论文。',
    '@levelsio：继续观察开发者生产力变化。',
    '',
    '③ 昨日热门技术讨论',
    'Agent 推理效率：latent vs text',
    '核心问题：是否必须把所有思考写成 token？',
    'Agent 沙箱隔离与逃逸',
    '核心问题：云沙箱能否隔离越权 Agent？',
  ].join('\n');
  const blocks = parseMarkdown(raw);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['h1', 'h2', 'list', 'h2', 'h4', 'fields', 'h4', 'fields'],
  );
  const list = blocks[2];
  assert.ok(list.type === 'list' && !list.ordered && list.items.length === 2);
});

test('briefing composer merges unnumbered entries and wraps 10-minute tear-sheet excluding trailing attribution', () => {
  const raw = [
    '# 标题',
    '',
    '④ 值得关注的新开源项目',
    'FigCraft',
    'GitHub：https://github.com/acme/figcraft',
    '推荐程度：高（可本地部署与实验）',
    '',
    '如果我今天只有 10 分钟',
    '1. 第一条速览',
    '2. 第二条速览',
    '',
    '以上内容基于公开社区讨论整理。',
  ].join('\n');
  const composed = composeBriefingBlocks(parseMarkdown(raw), { hideLeadingH1: true });
  assert.deepEqual(
    composed.map((b) => b.type),
    ['h2', 'entry', 'tearsheet', 'p'],
  );
  const entry = composed[1];
  assert.ok(entry.type === 'entry');
  assert.deepEqual(entry.rating, { stars: '★★★', label: '重点推荐' });

  const sheet = composed[2];
  assert.ok(sheet.type === 'tearsheet');
  assert.equal(sheet.children.length, 1);
  assert.equal(sheet.children[0].type, 'list');
});

test('smart citations, entity token splitting, heat levels and chapter headings stay pure and deterministic', () => {
  assert.deepEqual(formatSmartCitation('https://x.com/sweis/status/1978812345', 'x.com'), {
    prefix: '𝕏',
    text: '@sweis',
  });
  assert.deepEqual(formatSmartCitation('https://github.com/V4bel/InfinityCore/releases/tag/v1.0', 'gh'), {
    prefix: 'GH',
    text: 'V4bel/InfinityCore · release',
  });
  assert.deepEqual(formatSmartCitation('https://arxiv.org/abs/2610.18861.pdf', 'arxiv'), {
    prefix: 'arXiv',
    text: '2610.18861',
  });

  assert.deepEqual(splitEntityTokens('修复 CVE-2026-41032，吞吐提升 10–31×，赏金 $242k'), [
    { kind: 'text', value: '修复 ' },
    { kind: 'cve', value: 'CVE-2026-41032' },
    { kind: 'text', value: '，吞吐提升 ' },
    { kind: 'metric', value: '10–31×' },
    { kind: 'text', value: '，赏金 ' },
    { kind: 'metric', value: '$242k' },
  ]);

  assert.equal(inferHeatLevel([toLine('**热度**：极高（1.2M views）')])?.level, 3);
  assert.equal(inferHeatLevel([toLine('**热度**：中高讨论（约 260 likes）')])?.level, 2);
  assert.equal(inferHeatLevel([toLine('**热度**：约 20 likes')])?.level, 1);
  assert.deepEqual(extractProjectRating([toLine('**推荐**：中高')]), { stars: '★★☆', label: '值得跟进' });

  assert.deepEqual(parseChapterHeading(parseInline('① 昨日重要动态（过去 24 小时）')), {
    kind: 'chapter',
    num: '01',
    title: '昨日重要动态',
    note: '过去 24 小时',
    isDigest: false,
  });
});

test('anti-drift AST compiler handles colon-inside-bold, unindented list fields, numbered tearsheets and standard prompt template', () => {
  assert.equal(toLine('**作者：** Steve @sweis').label, '作者');
  assert.equal(toLine('**热度：** 极高（1.5M views）').tone, 'meta');
  assert.equal(toLine('**原始帖：** https://x.com/sweis/status/1').tone, 'source');

  const raw = [
    '# 2026-10-18 全球技术社区日报',
    '',
    '（固定 UTC-8 时间窗口：2026-10-18 00:00–24:00）',
    '',
    '## ① 昨日重要动态',
    '1、**标题：** **第一条动态**',
    '   - **作者：** @sweis',
    '   - **发生了什么：** 摘要一。',
    '',
    '## ④ 开源项目',
    '1. **acme/agent**',
    '**GitHub：** https://github.com/acme/agent',
    '**核心功能：** 混合推理框架',
    '**推荐：** 高（值得实测）',
    '',
    '2. **acme/sandbox**',
    '**GitHub**：https://github.com/acme/sandbox',
    '**推荐**：中高（持续跟进）',
    '',
    '## ⑥ 只有 10 分钟，最值得看的 X 原帖',
    '1. **速览一**（@sweis）— 必看理由：https://x.com/sweis/status/1',
    '',
    '以上内容基于 2026-10-18（固定 UTC-8）检索整理。',
  ].join('\n');

  const ast = parseMarkdown(raw);
  const storyIds = ast.filter((b) => b.type === 'story').map((b) => b.id);
  assert.deepEqual(
    storyIds,
    storiesFor({ id: 'x', date: '2026-10-18', topic: '全球技术社区', raw }).map((s) => `story-${s.index}`),
  );

  const composed = composeBriefingBlocks(ast, { hideLeadingH1: true });
  assert.deepEqual(
    composed.map((b) => b.type),
    ['p', 'h2', 'story', 'h2', 'list', 'tearsheet', 'p'],
  );

  const projectList = composed[4];
  assert.ok(projectList.type === 'list' && projectList.ordered);
  assert.equal(projectList.items.length, 2);
  assert.deepEqual(extractProjectRating(projectList.items[0].lines), { stars: '★★★', label: '重点推荐' });
  assert.deepEqual(extractProjectRating(projectList.items[1].lines), { stars: '★★☆', label: '值得跟进' });

  const sheet = composed[5];
  assert.ok(sheet.type === 'tearsheet');
  assert.deepEqual(parseChapterHeading(sheet.headingNodes), {
    kind: 'chapter',
    num: '10m',
    title: '只有 10 分钟，最值得看的 X 原帖',
    note: null,
    isDigest: true,
  });
});
