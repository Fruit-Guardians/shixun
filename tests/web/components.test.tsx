import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { digestFor, reportSummary, sectionsFor, storiesFor } from '#shared';
import type { FeedChannelStatus, Report, StorySummary } from '#shared';
import BrandMark from '#web/components/BrandMark.tsx';
import { FeedSkeleton, ReaderSkeleton } from '#web/components/EmptyState.tsx';
import FeedView from '#web/components/FeedView.tsx';
import Markdown from '#web/components/Markdown.tsx';
import ReaderView from '#web/components/ReaderView.tsx';
import SourcesView, { cadenceLabel } from '#web/components/SourcesView.tsx';
import StoryCard from '#web/components/StoryCard.tsx';
import Topbar from '#web/components/Topbar.tsx';
import type { FeedState } from '#web/hooks/useFeed.ts';
import type { FeedChannelsState } from '#web/hooks/useFeedChannels.ts';
import type { ReportText } from '#web/hooks/useReportText.ts';

/** 组件渲染测试：服务端渲染成 HTML 再检查结构，不需要 DOM。交互由各自的纯函数与 reducer 测试覆盖。 */

const seeds: Report[] = JSON.parse(fs.readFileSync(new URL('../../data/seed-reports.json', import.meta.url), 'utf8'));

const ids = (html: string, prefix: string) => [...html.matchAll(new RegExp(`id="(${prefix}-\\d+)"`, 'g'))].map((m) => m[1]);
const noop = () => {};

test('rendered anchors match the ids the TOC and story links scroll to, for every report', () => {
  for (const report of seeds) {
    const html = renderToStaticMarkup(<Markdown raw={report.raw} />);
    assert.deepEqual(ids(html, 'section'), sectionsFor(report.raw).map((s) => s.id), `${report.id} sections`);
    assert.deepEqual(ids(html, 'story'), storiesFor(report).map((s) => `story-${s.index}`), `${report.id} stories`);
  }
});

test('links are http(s) only, open in a new tab without opener, and raw HTML stays text', () => {
  const html = renderToStaticMarkup(
    <Markdown raw={'看 [坏链接](javascript:alert(1)) 和 [好链接](https://a.test/x) 以及 https://b.test/very/long/path\n\n<script>alert(1)</script> @someone'} />,
  );
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('<script>'));
  assert.match(html, /&lt;script&gt;/);
  const anchors = [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0]);
  assert.equal(anchors.length, 3);
  for (const a of anchors) {
    assert.match(a, /href="https:\/\//);
    assert.match(a, /target="_blank"/);
    assert.match(a, /rel="noopener noreferrer"/);
  }
  assert.match(html, /class="md-mention"[^>]*>@someone</);
  assert.match(html, /title="https:\/\/b.test\/very\/long\/path"/);
});

test('tables are keyboard-scrollable regions and code blocks keep their language', () => {
  const html = renderToStaticMarkup(<Markdown raw={'| 名称 | 数 |\n|:--|--:|\n| a \\| b | 1 |\n\n```ts\nconst x = 1 < 2;\n```'} />);
  assert.match(html, /<div class="md-table" role="region" aria-label="表格" tabindex="0"><table>/);
  assert.match(html, /<td style="text-align:left">a \| b<\/td>/);
  assert.match(html, /text-align:right/);
  assert.match(html, /<pre class="md-code" data-lang="ts"><code>const x = 1 &lt; 2;<\/code><\/pre>/);
});

function reader(text: ReportText, report: Report = seeds[0]) {
  return renderToStaticMarkup(
    <ReaderView report={reportSummary(report)} text={text} downloadUrl="/dl" onBack={noop} onCopyLink={noop} onOpenVersions={noop} />,
  );
}

test('reader shows loading, error with retry, and the full text with one TOC entry per section', () => {
  const loading = reader({ status: 'loading' });
  assert.match(loading, /role="status"/);
  assert.ok(!loading.includes('class="markdown"'));

  const error = reader({ status: 'error', message: '原文暂时读取失败', retry: noop });
  assert.match(error, /role="alert"[\s\S]*原文暂时读取失败[\s\S]*<button[^>]*>重试<\/button>/);

  const report = seeds[0];
  const ready = reader({ status: 'ready', raw: report.raw });
  assert.match(ready, /class="markdown"/);
  assert.match(ready, /全文完/);
  const toc = ready.slice(ready.indexOf('class="toc window'));
  assert.equal((toc.match(/<a /g) ?? []).length, sectionsFor(report.raw).length);
  assert.match(ready, /<a href="\/dl"/);
  assert.match(ready, />版本<\/span>/);
  assert.match(ready, new RegExp(`${digestFor(report).chars.toLocaleString('en-US')} chars`));
});

test('story cards highlight the query and label their buttons for screen readers', () => {
  const story: StorySummary = reportSummary(seeds[0]).stories[0];
  const query = story.title.slice(1, 3);
  const html = renderToStaticMarkup(
    <StoryCard story={story} position={0} lead query={query} saved onToggleSave={noop} onOpen={noop} />,
  );
  assert.match(html, new RegExp(`<mark>${query}</mark>`));
  assert.match(html, /HEADLINE/);
  assert.match(html, /aria-pressed="true"/);
  assert.ok(html.includes(`aria-label="阅读：${story.title}"`));
  assert.match(html, /#01/);
});

test('visitors get no import button; the owner does', () => {
  const topbar = (onImport?: () => void) =>
    renderToStaticMarkup(
      <Topbar view="today" reading={false} savedCount={0} theme="light" onNavigate={noop} onToggleTheme={noop} onToggleMobileNav={noop} onImport={onImport} />,
    );
  assert.ok(!topbar().includes('导入 Markdown'));
  assert.ok(topbar(noop).includes('导入 Markdown'));
});

const feedState = (over: Partial<FeedState> = {}): FeedState => ({
  status: 'ready',
  items: [],
  channels: [],
  nextCursor: null,
  error: null,
  loadingMore: false,
  loadedAt: Date.parse('2026-10-19T12:00:00Z'),
  ...over,
});

const channel = (over: Partial<FeedChannelStatus> & Pick<FeedChannelStatus, 'id' | 'source' | 'name'>): FeedChannelStatus => ({
  group: 'blogs',
  description: '一句话介绍。',
  homepage: 'https://example.test/',
  everyMinutes: 60,
  lastRunAt: null,
  ok: false,
  fetched: 0,
  error: null,
  latestAt: null,
  consecutiveFailures: 0,
  ...over,
});

test('the feed links out safely, shows severity and score, and hides the refresh button from visitors', () => {
  const state = feedState({
    items: [
      { id: 'nvd:CVE-2026-1', source: 'nvd', channel: 'nvd', channelName: 'NVD 高危漏洞', title: 'CVE-2026-1 · bug', url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-1', discussionUrl: null, summary: 's', author: null, score: null, severity: 'critical', tags: ['CVSS 9.8'], publishedAt: '2026-10-19T11:00:00Z' },
      { id: 'hackernews:1', source: 'hackernews', channel: 'hackernews', channelName: 'Hacker News', title: 'Show HN', url: 'https://a.test/', discussionUrl: 'https://news.ycombinator.com/item?id=1', summary: '', author: 'pg', score: 1234, severity: null, tags: [], publishedAt: '2026-10-19T09:00:00Z' },
    ],
    channels: [
      channel({ id: 'nvd', source: 'nvd', name: 'NVD 高危漏洞', lastRunAt: '2026-10-19T11:30:00Z', ok: true, fetched: 1 }),
      channel({ id: 'ghsa', source: 'ghsa', name: 'GitHub Advisory', lastRunAt: '2026-10-19T11:00:00Z', ok: false, error: 'HTTP 403' }),
    ],
    nextCursor: 'c',
  });
  const visitor = renderToStaticMarkup(<FeedView feed={state} source={null} onSource={noop} onLoadMore={noop} onReload={noop} />);
  assert.equal([...visitor.matchAll(/target="_blank" rel="noopener noreferrer"/g)].length, 3);
  assert.match(visitor, /data-severity="critical">严重</);
  assert.match(visitor, /▲ 1,234/);
  assert.match(visitor, /1 小时前/);
  assert.match(visitor, /1\/2 个频道正常/);
  assert.match(visitor, /HTTP 403/);
  assert.match(visitor, /加载更早的条目/);
  assert.doesNotMatch(visitor, /立即抓取/);
  const owner = renderToStaticMarkup(<FeedView feed={state} source="nvd" onSource={noop} onLoadMore={noop} onReload={noop} onRefreshAll={noop} />);
  assert.match(owner, /立即抓取/);
  assert.match(owner, /aria-pressed="true"[^>]*><span class="tag-dot"[^>]*><\/span>NVD 漏洞/);
});

test('an empty feed explains when items will appear', () => {
  const html = renderToStaticMarkup(<FeedView feed={feedState()} source={null} onSource={noop} onLoadMore={noop} onReload={noop} />);
  assert.match(html, /信源还没有抓取过/);
});

test('the sources page groups channels, links homepages safely and shows cadence and status', () => {
  const sources: FeedChannelsState = {
    status: 'ready',
    error: null,
    loadedAt: Date.parse('2026-10-19T12:00:00Z'),
    channels: [
      channel({ id: 'hackernews', source: 'hackernews', group: 'community', name: 'Hacker News', homepage: 'https://news.ycombinator.com/', everyMinutes: 30, lastRunAt: '2026-10-19T11:50:00Z', ok: true, fetched: 30, latestAt: '2026-10-19T11:00:00Z' }),
      channel({ id: 'sec-portswigger', source: 'security', group: 'sec-web', name: 'PortSwigger Research', homepage: 'https://portswigger.net/research', everyMinutes: 360, lastRunAt: '2026-10-19T10:00:00Z', ok: false, error: 'HTTP 503' }),
      channel({ id: 'sec-limitedresults', source: 'security', group: 'sec-archive', name: 'LimitedResults', homepage: 'https://limitedresults.com/', everyMinutes: 1440, latestAt: '2021-06-01T00:00:00.000Z' }),
    ],
  };
  const html = renderToStaticMarkup(<SourcesView sources={sources} onReload={noop} onOpenSource={noop} />);
  assert.equal([...html.matchAll(/target="_blank" rel="noopener noreferrer"/g)].length, 3);
  // 分组按 FEED_GROUPS 的顺序。
  const headings = [...html.matchAll(/<h2 id="sources-([\w-]+)-title"/g)].map((m) => m[1]);
  assert.deepEqual(headings, ['community', 'sec-web', 'sec-archive']);
  assert.match(html, /<strong[^>]*>3<\/strong> 个频道/);
  assert.match(html, /安全研究博客 <strong[^>]*>2<\/strong> 个/);
  assert.match(html, /每 30 分钟/);
  assert.match(html, /每 6 小时/);
  assert.match(html, /每天/);
  assert.match(html, /HTTP 503/);
  assert.match(html, /尚未抓取/);
  assert.match(html, /最新一篇 <time[^>]*>2021-06-01</);
  assert.match(html, /10 分钟前<\/time>抓取 · 30 条/);
});

test('cadence labels', () => {
  assert.deepEqual([30, 60, 90, 180, 1440, 2880].map(cadenceLabel), ['每 30 分钟', '每 1 小时', '每 90 分钟', '每 3 小时', '每天', '每 2 天']);
});

test('v1-v3 FeedView renders date groups, NEW badges, cross-source clusters, bookmarks and export/RSS links', () => {
  const state = feedState({
    items: [
      { id: 'kev:CVE-2026-1001', source: 'kev', channel: 'kev', channelName: 'CISA KEV', title: 'CVE-2026-1001 · KEV alert', url: 'https://cisa.gov/CVE-2026-1001', discussionUrl: null, summary: 'Exploited', author: null, score: null, severity: 'critical', tags: ['CVE-2026-1001'], publishedAt: '2026-10-19T11:30:00Z' },
      { id: 'nvd:CVE-2026-1001', source: 'nvd', channel: 'nvd', channelName: 'NVD 高危漏洞', title: 'CVE-2026-1001 · NVD detail', url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-1001', discussionUrl: null, summary: 'Details', author: null, score: null, severity: 'critical', tags: ['CVSS 9.8'], publishedAt: '2026-10-19T10:00:00Z' },
    ],
    channels: [channel({ id: 'kev', source: 'kev', name: 'CISA KEV', lastRunAt: '2026-10-19T11:50:00Z', ok: true, fetched: 1 })],
  });
  const html = renderToStaticMarkup(
    <FeedView
      feed={state}
      source={null}
      onSource={noop}
      onLoadMore={noop}
      onReload={noop}
      onFilters={noop}
      savedIds={new Set(['kev:CVE-2026-1001'])}
      onToggleSave={noop}
      lastVisitAt="2026-10-19T09:00:00Z"
      exportMdUrl="/api/feed/export?format=md"
      rssUrl="/feed.xml"
    />,
  );
  assert.match(html, /今天/);
  assert.match(html, /feed-new[^>]*>NEW</);
  assert.match(html, /\+1 源/);
  assert.match(html, /NVD 高危漏洞/);
  assert.match(html, /导出 \.md/);
  assert.match(html, /href="\/feed\.xml"/);
  assert.match(html, /aria-label="取消收藏：CVE-2026-1001 · KEV alert" aria-pressed="true"/);
});

test('v1-v3 SourcesView shows consecutive failure badges and owner single-channel refresh', () => {
  const sources: FeedChannelsState = {
    status: 'ready',
    error: null,
    loadedAt: Date.parse('2026-10-19T12:00:00Z'),
    channels: [
      channel({ id: 'sec-portswigger', source: 'security', group: 'sec-web', name: 'PortSwigger Research', lastRunAt: '2026-10-19T10:00:00Z', ok: false, error: 'HTTP 503', consecutiveFailures: 4 }),
    ],
  };
  const html = renderToStaticMarkup(
    <SourcesView
      sources={sources}
      onReload={noop}
      onOpenSource={noop}
      onOpenChannel={noop}
      onRefreshChannel={async () => {}}
      pinnedChannels={new Set(['sec-portswigger'])}
      onTogglePin={noop}
      onToggleMute={noop}
    />,
  );
  assert.match(html, /连续失败 4 次/);
  assert.match(html, /单源刷新/);
  assert.match(html, /已置顶/);
});

test('BrandMark renders the Pulse Aperture SVG and skeletons expose status roles', () => {
  const logo = renderToStaticMarkup(<BrandMark size={28} />);
  assert.match(logo, /viewBox="0 0 32 32"/);
  assert.match(logo, /class="brand-mark"/);
  assert.match(logo, /<circle cx="23\.2" cy="10\.2" r="2"/);

  const feedSk = renderToStaticMarkup(<FeedSkeleton />);
  assert.match(feedSk, /role="status"/);
  assert.match(feedSk, /data-slot="skeleton"/);

  const readerSk = renderToStaticMarkup(<ReaderSkeleton />);
  assert.match(readerSk, /role="status"/);
  assert.match(readerSk, /data-slot="skeleton"/);
});

test('FeedView renders the Quick Peek inspector when selectedId matches an item', () => {
  const state = feedState({
    items: [
      { id: 'nvd:CVE-2026-2002', source: 'nvd', channel: 'nvd', channelName: 'NVD 高危漏洞', title: 'CVE-2026-2002 · Kernel RCE', url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-2002', discussionUrl: 'https://news.ycombinator.com/item?id=2', summary: 'Critical kernel bug.', author: null, score: null, severity: 'critical', tags: ['CVSS 9.8'], publishedAt: '2026-10-19T11:00:00Z' },
    ],
  });
  const html = renderToStaticMarkup(
    <FeedView
      feed={state}
      source={null}
      onSource={noop}
      onLoadMore={noop}
      onReload={noop}
      selectedId="nvd:CVE-2026-2002"
      onSelect={noop}
      onToggleSave={noop}
    />,
  );
  assert.match(html, /class="[^"]*feed-workspace[^"]*has-peek[^"]*"/);
  assert.match(html, /aria-label="快速预览"/);
  assert.match(html, /data-slot="card"/);
  assert.match(html, /class="[^"]*feed-peek-title[^"]*">CVE-2026-2002 · Kernel RCE</);
  assert.match(html, /打开原文/);
  assert.match(html, /参与讨论/);
});

test('FeedView renders data-driven species specimen cards and physical multi-source resonance decks', () => {
  const state = feedState({
    items: [
      {
        id: 'kev:CVE-2026-8888',
        source: 'kev',
        channel: 'kev',
        channelName: 'CISA KEV',
        title: 'CVE-2026-8888 · Gateway Auth Bypass',
        url: 'https://www.cisa.gov/kev/CVE-2026-8888',
        discussionUrl: null,
        summary: 'Actively exploited in the wild',
        author: null,
        score: null,
        severity: 'critical',
        tags: ['CVSS 9.8', 'Gateway'],
        publishedAt: '2026-10-19T11:30:00Z',
      },
      {
        id: 'nvd:CVE-2026-8888',
        source: 'nvd',
        channel: 'nvd',
        channelName: 'NVD 高危漏洞',
        title: 'CVE-2026-8888 · NVD Advisory',
        url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-8888',
        discussionUrl: null,
        summary: 'NVD detail',
        author: null,
        score: null,
        severity: 'critical',
        tags: [],
        publishedAt: '2026-10-19T10:00:00Z',
      },
      {
        id: 'github:beam',
        source: 'github',
        channel: 'github-trending',
        channelName: 'GitHub Trending',
        title: 'reflection-ai / beam',
        url: 'https://github.com/reflection-ai/beam',
        discussionUrl: null,
        summary: '501B MoE open weights under Apache 2.0',
        author: null,
        score: 1500,
        severity: null,
        tags: ['Python'],
        publishedAt: '2026-10-19T11:00:00Z',
      },
      {
        id: 'papers:2610.14162',
        source: 'papers',
        channel: 'hf-papers',
        channelName: 'HF Daily Papers',
        title: 'Stanford Next-Concept Modeling',
        url: 'https://arxiv.org/abs/2610.14162',
        discussionUrl: null,
        summary: '10–31× faster generation',
        author: null,
        score: 88,
        severity: null,
        tags: [],
        publishedAt: '2026-10-19T09:00:00Z',
      },
    ],
  });
  const html = renderToStaticMarkup(<FeedView feed={state} source={null} onSource={noop} onLoadMore={noop} onReload={noop} />);
  assert.match(html, /data-species="advisory"/);
  assert.match(html, /CVSS 9\.8/);
  assert.match(html, /data-resonance-count="1"/);
  assert.match(html, /resonance-sheet-1/);
  assert.match(html, /data-species="repo"/);
  assert.match(html, /reflection-ai\/beam/);
  assert.match(html, /复制仓库坐标 reflection-ai\/beam/);
  assert.match(html, /data-species="paper"/);
  assert.match(html, /arXiv:2610\.14162/);
});

test('FeedView list density renders compact rows with a working view toggle', () => {
  const state = feedState({
    items: [
      { id: 'nvd:CVE-2026-7', source: 'nvd', channel: 'nvd', channelName: 'NVD 高危漏洞', title: 'CVE-2026-7 · heap overflow', url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-7', discussionUrl: null, summary: 'details', author: null, score: null, severity: 'high', tags: [], publishedAt: '2026-10-19T11:00:00Z' },
      { id: 'hackernews:7', source: 'hackernews', channel: 'hackernews', channelName: 'Hacker News', title: 'Show HN: tiny db', url: 'https://a.test/', discussionUrl: 'https://news.ycombinator.com/item?id=7', summary: '', author: 'pg', score: 88, severity: null, tags: [], publishedAt: '2026-10-19T10:00:00Z' },
    ],
  });
  const html = renderToStaticMarkup(
    <FeedView feed={state} source={null} onSource={noop} onLoadMore={noop} onReload={noop} onFilters={noop} density="list" onDensity={noop} />,
  );
  assert.match(html, /role="radio" aria-checked="true"[^>]*aria-label="列表视图"/);
  assert.match(html, /role="radio" aria-checked="false"[^>]*aria-label="卡片视图"/);
  assert.equal([...html.matchAll(/data-species=/g)].length, 2);
  assert.match(html, /CVE-2026-7/);
  assert.match(html, /▲ 88/);
  // 没有原文 CVSS 时不显示估算分数。
  assert.doesNotMatch(html, /CVSS \d/);
});

test('FeedView keeps search visible and puts feed actions above the list', () => {
  const state = feedState({
    items: [
      { id: 'hackernews:9', source: 'hackernews', channel: 'hackernews', channelName: 'Hacker News', title: 'Show HN: x', url: 'https://a.test/', discussionUrl: null, summary: '', author: null, score: 3, severity: null, tags: [], publishedAt: '2026-10-19T11:00:00Z' },
    ],
  });
  const html = renderToStaticMarkup(
    <FeedView feed={state} source={null} onSource={noop} onLoadMore={noop} onReload={noop} onFilters={noop} onMarkAllRead={noop} lastVisitAt="2026-10-19T09:00:00Z" />,
  );
  assert.match(html, /<h1[^>]*>发现信号<\/h1>/);
  // 搜索框常驻，不再藏在 sr-only 里。
  assert.match(html, /aria-label="搜索信源条目"/);
  assert.doesNotMatch(html, /sr-only focus-within:not-sr-only/);
  // 统计与“标为已读”出现在第一张卡片之前。
  assert.match(html, /共 <strong[^>]*>1<\/strong> 条/);
  assert.ok(html.indexOf('标为已读') < html.indexOf('data-species='));
});

test('ReaderView renders editorial masthead, semantic story insight blocks, 2-level story TOC, and edition switcher across all seed formats', () => {
  const html0 = renderToStaticMarkup(
    <ReaderView
      report={reportSummary(seeds[0])}
      text={{ status: 'ready', raw: seeds[0].raw }}
      downloadUrl="/dl"
      onBack={noop}
      onCopyLink={noop}
      onOpenVersions={noop}
      nextReport={reportSummary(seeds[1])}
      onSelectReport={noop}
    />,
  );
  // 统一专著刊头补齐首篇缺失的一级标题，渲染墨线批注与悬挂编号条目。
  assert.match(html0, /<h1[^>]*>2026-10-16 全球技术社区日报<\/h1>/);
  assert.match(html0, /md-story-marginalia/);
  assert.match(html0, /md-chapter/);
  assert.match(html0, /md-list-entries/);
  assert.match(html0, /下一期 · 2026-10-16/);
  assert.match(html0, /aria-label="字号与字体设置"/);
  // 资讯场景专属精工渲染：智能信源引文、CVE 令牌、量化指标、3格热度仪、领域分诊透镜、人物活字印章、开源星级与十字准星速览笺。
  assert.match(html0, /md-cite-prefix[^>]*>𝕏</);
  assert.match(html0, /md-token-cve[\s\S]*CVE-2026-102764/);
  assert.match(html0, /md-token-metric/);
  assert.match(html0, /md-heat-meter/);
  assert.match(html0, /aria-label="按领域聚焦本期记录"/);
  assert.match(html0, /10m 速览/);
  assert.match(html0, /md-voice-monogram/);
  assert.match(html0, /md-project-rating[\s\S]*★★★/);
  assert.match(html0, /md-tearsheet/);
  // 右侧无边框书脊目录仍严格只保留章节数量的 <a 锚点，重点动态使用 <button 直达。
  const toc0 = html0.slice(html0.indexOf('class="toc window'));
  assert.equal((toc0.match(/<a /g) ?? []).length, sectionsFor(seeds[0].raw).length);
  assert.ok(toc0.includes(reportSummary(seeds[0]).stories[0].title));

  // 第三篇无序号日报（2026-10-14_global）同样聚合出对齐主轴的无框条目。
  const html2 = renderToStaticMarkup(<Markdown raw={seeds[2].raw} hideLeadingH1 />);
  assert.match(html2, /md-unnumbered-entry/);
  assert.doesNotMatch(html2, /<h1/);
});

test('FeedView exposes 138-channel Combobox trigger and SourcesTable renders sortable headers with batch checkboxes', async () => {
  const { default: ArchiveList } = await import('#web/components/ArchiveList.tsx');
  const { SourcesTable } = await import('#web/components/sources/SourcesTable.tsx');

  const chList = [
    channel({ id: 'nvd', source: 'nvd', group: 'vulns', name: 'NVD 高危漏洞', lastRunAt: '2026-10-19T11:30:00Z', ok: true, fetched: 5 }),
    channel({ id: 'hn', source: 'hackernews', group: 'community', name: 'Hacker News', lastRunAt: '2026-10-19T11:50:00Z', ok: true, fetched: 30 }),
  ];
  const feedHtml = renderToStaticMarkup(
    <FeedView feed={feedState({ channels: chList })} source={null} onSource={noop} onLoadMore={noop} onReload={noop} onFilters={noop} />,
  );
  assert.match(feedHtml, /按具体频道检索与筛选/);
  assert.match(feedHtml, /频道 \(2\)/);

  const tableHtml = renderToStaticMarkup(
    <SourcesTable channels={chList} now={Date.parse('2026-10-19T12:00:00Z')} onBatchChannels={noop} onTogglePin={noop} onToggleMute={noop} />,
  );
  assert.match(tableHtml, /全选当前列表频道/);
  assert.match(tableHtml, /最新内容/);
  assert.match(tableHtml, /最近抓取/);

  const summaries = seeds.map((r) => reportSummary(r));
  const counts = new Map(summaries.map((r) => [r.id, r.stories.length]));
  const archiveHtml = renderToStaticMarkup(<ArchiveList reports={summaries} storyCounts={counts} onOpen={noop} />);
  assert.match(archiveHtml, /按日历跳选刊期/);
  assert.match(archiveHtml, /全部专题/);
});
