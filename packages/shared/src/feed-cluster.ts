import { FEED_SEVERITIES } from './constants.ts';
import type { FeedCluster, FeedItem, FeedRelatedSource, FeedSeverity } from './types.ts';

const CVE_PATTERN = /\bCVE-\d{4}-\d{4,}\b/gi;
const GHSA_PATTERN = /\bGHSA-[23456789cfghjmpqrvwx]{4}-[23456789cfghjmpqrvwx]{4}-[23456789cfghjmpqrvwx]{4}\b/gi;
const ARXIV_URL_OR_TAG_PATTERN =
  /(?:arxiv\.org\/(?:abs|pdf|html)\/|huggingface\.co\/papers\/|\barXiv[:\s]+)(\d{4}\.\d{4,5})(?:v\d+)?\b/gi;
const TRACKING_PARAM = /^(utm_[a-z0-9_]+|ref|ref_src|ref_url|fbclid|gclid|mc_cid|mc_eid|spm|from|source|igshid)$/i;
const GITHUB_RESERVED_OWNER = new Set([
  'about',
  'advisories',
  'blog',
  'collections',
  'Customer-Stories',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'gist',
  'login',
  'marketplace',
  'notifications',
  'orgs',
  'pricing',
  'pulls',
  'readme',
  'search',
  'security',
  'settings',
  'sponsors',
  'topics',
  'trending',
  'users',
]);

/** 从文本中提取规范化的大写 CVE 编号（去重、保序）。 */
export function extractCveIds(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of text.matchAll(CVE_PATTERN)) {
    const id = match[0].toUpperCase();
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** 从文本中提取规范化的大写 GHSA 编号（去重、保序）。 */
export function extractGhsaIds(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of text.matchAll(GHSA_PATTERN)) {
    const id = match[0].toUpperCase();
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** 从链接或文本中提取规范化的 arXiv 编号（如 `2610.18861`，去掉末尾 `vN` 版本号，去重保序）。 */
export function extractArxivIds(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of text.matchAll(ARXIV_URL_OR_TAG_PATTERN)) {
    const id = match[1];
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * 从 GitHub 链接中提取仓库坐标 `owner/repo`（保留原始大小写供 UI 展示）。
 * 若 `rootOnly` 为 true，则仅匹配仓库根路径（避免合并同仓库下不同的 issue / commit / PR）。
 */
export function extractGithubRepo(rawUrl: string, rootOnly = false): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'github.com') return null;
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;
    if (rootOnly && segments.length > 2) return null;
    const owner = segments[0];
    const repo = segments[1].replace(/\.git$/i, '');
    if (!owner || !repo || GITHUB_RESERVED_OWNER.has(owner) || GITHUB_RESERVED_OWNER.has(owner.toLowerCase())) {
      return null;
    }
    return `${owner}/${repo}`;
  } catch {
    return null;
  }
}

/** 规范化 http(s) URL，用于跨源去重：小写 host、去 www.、清追踪参数、去末尾斜杠与 hash。 */
export function normalizeFeedUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const kept = [...url.searchParams.entries()]
      .filter(([key]) => !TRACKING_PARAM.test(key))
      .sort(([aKey, aVal], [bKey, bVal]) => aKey.localeCompare(bKey) || aVal.localeCompare(bVal));
    const query = kept.length ? `?${new URLSearchParams(kept).toString()}` : '';
    return `${host}${pathname}${query}`;
  } catch {
    return null;
  }
}

function severityRank(severity: FeedSeverity | null): number {
  if (!severity) return 0;
  const idx = FEED_SEVERITIES.indexOf(severity);
  return idx < 0 ? 0 : FEED_SEVERITIES.length - idx;
}

/** 计算条目的主卡片优先级：KEV > 高严重度 > 更高社区分 > 有更完整摘要 > 更早发布。 */
function primaryWeight(item: FeedItem): number {
  let weight = 0;
  if (item.source === 'kev') weight += 1000;
  weight += severityRank(item.severity) * 100;
  if (item.score !== null) weight += Math.min(80, Math.log10(Math.max(1, item.score)) * 20);
  if (item.summary.length > 0) weight += Math.min(40, item.summary.length / 10);
  if (item.discussionUrl) weight += 10;
  return weight;
}

function clusterKeyFor(item: FeedItem): string | null {
  const combined = `${item.title} ${item.tags.join(' ')} ${item.url}`;
  const cves = extractCveIds(combined);
  // 只有当条目聚焦于单一明确 CVE 时才按 CVE 聚合，避免把包含多个 CVE 的月度汇总误合并。
  if (cves.length === 1) return `cve:${cves[0]}`;
  const arxivs = extractArxivIds(combined);
  if (arxivs.length === 1) return `arxiv:${arxivs[0]}`;
  const ghRoot = extractGithubRepo(item.url, true);
  if (ghRoot) return `gh:${ghRoot.toLowerCase()}`;
  const norm = normalizeFeedUrl(item.url);
  return norm ? `url:${norm}` : null;
}

function toRelated(item: FeedItem): FeedRelatedSource {
  return {
    id: item.id,
    channel: item.channel,
    channelName: item.channelName,
    source: item.source,
    url: item.url,
    discussionUrl: item.discussionUrl,
    score: item.score,
    severity: item.severity,
  };
}

/**
 * 跨源聚合：把指向同一规范化链接或同一 CVE 的多源条目合并为一条主卡片 + related 来源列表。
 * 保留组内最高严重度、合并去重标签，并按组内最新 publishedAt 倒序输出。
 */
export function clusterFeedItems(items: readonly FeedItem[]): FeedCluster[] {
  const groups: FeedItem[][] = [];
  const byKey = new Map<string, FeedItem[]>();

  for (const item of items) {
    const key = clusterKeyFor(item);
    if (!key) {
      groups.push([item]);
      continue;
    }
    const existing = byKey.get(key);
    if (existing) {
      existing.push(item);
    } else {
      const group = [item];
      byKey.set(key, group);
      groups.push(group);
    }
  }

  const clusters = groups.map((group): FeedCluster => {
    if (group.length === 1) return { ...group[0], related: [] };

    const sorted = [...group].sort((a, b) => primaryWeight(b) - primaryWeight(a) || b.publishedAt.localeCompare(a.publishedAt));
    const primary = sorted[0];

    let bestSeverity: FeedSeverity | null = primary.severity;
    let latestPublished = primary.publishedAt;
    const mergedTags = new Set<string>(primary.tags);
    const seenChannels = new Set<string>([primary.channel]);
    const related: FeedRelatedSource[] = [];

    for (const item of sorted.slice(1)) {
      if (severityRank(item.severity) > severityRank(bestSeverity)) bestSeverity = item.severity;
      if (item.publishedAt > latestPublished) latestPublished = item.publishedAt;
      for (const tag of item.tags) mergedTags.add(tag);
      if (!seenChannels.has(item.channel)) {
        seenChannels.add(item.channel);
        related.push(toRelated(item));
      }
    }

    return {
      ...primary,
      severity: bestSeverity,
      publishedAt: latestPublished,
      tags: [...mergedTags].slice(0, 6),
      related,
    };
  });

  return clusters.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id));
}
