import { clusterFeedItems } from '#shared';
import type { FeedCluster, FeedItem, FeedSeverity, FeedSource } from '#shared';

const SECTION_ORDER: readonly { title: string; sources: readonly FeedSource[] }[] = [
  { title: '漏洞情报', sources: ['kev', 'nvd', 'ghsa', 'osv'] },
  { title: '安全研究与资讯', sources: ['secnews', 'security'] },
  { title: 'AI 与论文', sources: ['ai', 'papers'] },
  { title: 'GitHub 与版本发布', sources: ['github', 'releases'] },
  { title: '社区与工程博客', sources: ['hackernews', 'lobsters', 'engineering', 'rss'] },
  { title: '中文精选', sources: ['v2ex', 'zh'] },
];

const SEVERITY_TEXT: Record<FeedSeverity, string> = {
  critical: '严重',
  high: '高危',
  medium: '中危',
  low: '低危',
};

function toClusters(items: readonly FeedItem[], cluster: boolean): FeedCluster[] {
  return cluster ? clusterFeedItems(items) : items.map((item) => ({ ...item, related: [] }));
}

/** 把信源条目渲染为结构化 Markdown，可直接作为日报素材或归档笔记使用。 */
export function renderFeedMarkdown(
  items: readonly FeedItem[],
  options: { now: Date; rangeLabel: string; cluster: boolean; filterSummary?: string },
): string {
  const clusters = toClusters(items, options.cluster);
  const date = options.now.toISOString().slice(0, 10);
  const lines: string[] = [
    `# ${date} 拾讯信源素材（${options.rangeLabel}）`,
    '',
    `- **生成时间**：${options.now.toISOString()}`,
    `- **收录条数**：${clusters.length} 条${options.cluster && clusters.length !== items.length ? `（原始 ${items.length} 条，已跨源聚合去重）` : ''}`,
  ];
  if (options.filterSummary) lines.push(`- **筛选条件**：${options.filterSummary}`);
  lines.push('');

  if (clusters.length === 0) {
    lines.push('（当前时间窗与筛选条件下暂无条目。）', '');
    return lines.join('\n');
  }

  for (const section of SECTION_ORDER) {
    const group = clusters.filter((item) => section.sources.includes(item.source));
    if (group.length === 0) continue;
    lines.push(`## ${section.title}（${group.length}）`, '');
    for (let i = 0; i < group.length; i++) {
      const item = group[i];
      const badges = [
        item.severity ? `[${SEVERITY_TEXT[item.severity]}]` : null,
        item.score !== null ? `热度 ${item.score}` : null,
        item.related.length > 0 ? `+${item.related.length} 源收录` : null,
      ].filter(Boolean);
      lines.push(`${i + 1}. **${item.title}**${badges.length ? ` ${badges.join(' · ')}` : ''}`);
      lines.push(`   - 来源：${item.channelName} · ${item.publishedAt}`);
      lines.push(`   - 链接：${item.url}`);
      if (item.discussionUrl && item.discussionUrl !== item.url) lines.push(`   - 讨论：${item.discussionUrl}`);
      if (item.related.length > 0) {
        lines.push(`   - 关联信源：${item.related.map((r) => `${r.channelName} (${r.discussionUrl ?? r.url})`).join('；')}`);
      }
      if (item.tags.length > 0) lines.push(`   - 标签：${item.tags.join(', ')}`);
      if (item.summary) lines.push(`   - 摘要：${item.summary}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

/** 清除 XML 1.0 非法控制字符并转义 XML 特殊字符。 */
export function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function rfc2822(iso: string, fallback: Date): string {
  const ms = Date.parse(iso);
  return (Number.isNaN(ms) ? fallback : new Date(ms)).toUTCString();
}

/** 生成标准 RSS 2.0 XML，供外部阅读器订阅（支持按来源/频道/严重度/关键词过滤）。 */
export function renderFeedRss(
  items: readonly FeedItem[],
  options: { siteOrigin: string; feedUrl: string; title: string; description: string; now: Date },
): string {
  const entries = items.map((item) => {
    const descParts = [
      item.severity ? `[${SEVERITY_TEXT[item.severity]}]` : '',
      item.summary,
      item.discussionUrl && item.discussionUrl !== item.url ? `讨论：${item.discussionUrl}` : '',
    ].filter(Boolean);
    const categories = [item.channelName, ...item.tags]
      .map((c) => `      <category>${escapeXml(c)}</category>`)
      .join('\n');
    const author = item.author ? `\n      <author>${escapeXml(item.author)}</author>` : '';
    return [
      '    <item>',
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(item.url)}</link>`,
      `      <guid isPermaLink="false">${escapeXml(item.id)}</guid>`,
      `      <pubDate>${rfc2822(item.publishedAt, options.now)}</pubDate>`,
      `      <description>${escapeXml(descParts.join(' — '))}</description>`,
      categories,
      author ? author.slice(1) : '',
      '    </item>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(options.title)}</title>`,
    `    <link>${escapeXml(options.siteOrigin)}</link>`,
    `    <description>${escapeXml(options.description)}</description>`,
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${options.now.toUTCString()}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(options.feedUrl)}" rel="self" type="application/rss+xml"/>`,
    ...entries,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
