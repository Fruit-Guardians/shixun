import {
  FEED_PAGE_SIZE,
  FEED_RANGES,
  FEED_RANGE_MS,
  FEED_SEVERITIES,
  FEED_SOURCES,
  MAX_FEED_EXPORT_ITEMS,
  MAX_FEED_PAGE_SIZE,
  MAX_SEARCH_CHARS,
  clusterFeedItems,
} from '#shared';
import type { FeedExportResponse, FeedRange, FeedRefreshResponse, FeedSeverity, FeedSource } from '#shared';
import { hasBearerToken, isSameOrigin, loginHint } from '../auth.ts';
import { requireDb } from '../database.ts';
import { findChannel } from '../feeds/channels.ts';
import { renderFeedMarkdown, renderFeedRss } from '../feeds/export.ts';
import { HttpError, SAFE_HEADERS, json, readJsonBody } from '../http.ts';
import type { Handler } from '../router.ts';
import { decodeCursor, readFeed, readFeedBatch, readFeedChannels, refreshFeed } from '../services/feed.ts';
import type { FeedFilterQuery } from '../services/feed.ts';
import { requireOwner } from './owner.ts';
import { mapServiceErrors } from './service-errors.ts';

interface ParsedFeedFilters {
  filter: FeedFilterQuery;
  range: FeedRange | null;
  filterSummary: string;
}

function parseFeedFilters(url: URL, now: Date, defaultRange: FeedRange | null = null): ParsedFeedFilters {
  const sourceParam = url.searchParams.get('source');
  if (sourceParam !== null && !(FEED_SOURCES as readonly string[]).includes(sourceParam)) {
    throw new HttpError(400, '未知的来源。');
  }
  const sourcesParam = url.searchParams.get('sources');
  let sources: FeedSource[] | null = null;
  if (sourcesParam !== null && sourcesParam.trim() !== '') {
    const parts = sourcesParam.split(',').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      if (!(FEED_SOURCES as readonly string[]).includes(part)) throw new HttpError(400, '未知的来源列表。');
    }
    sources = [...new Set(parts)] as FeedSource[];
  }

  const channelParam = url.searchParams.get('channel');
  if (channelParam !== null && !findChannel(channelParam)) {
    throw new HttpError(400, '未知的频道。');
  }

  const severityParam = url.searchParams.get('severity');
  if (severityParam !== null && !(FEED_SEVERITIES as readonly string[]).includes(severityParam)) {
    throw new HttpError(400, '未知的严重程度。');
  }

  const rangeParam = url.searchParams.get('range');
  if (rangeParam !== null && !(FEED_RANGES as readonly string[]).includes(rangeParam)) {
    throw new HttpError(400, '未知的时间范围。');
  }
  const range = (rangeParam as FeedRange | null) ?? defaultRange;
  const since = range ? new Date(now.getTime() - FEED_RANGE_MS[range]).toISOString() : null;

  const qRaw = url.searchParams.get('q');
  if (qRaw !== null && qRaw.length > MAX_SEARCH_CHARS) {
    throw new HttpError(400, `搜索词不能超过 ${MAX_SEARCH_CHARS} 个字符。`);
  }
  const trimmedQ = qRaw?.trim() ?? '';
  const query = trimmedQ ? trimmedQ.toLowerCase() : null;

  const summaryParts: string[] = [];
  if (channelParam) summaryParts.push(`频道=${findChannel(channelParam)?.name ?? channelParam}`);
  else if (sourceParam) summaryParts.push(`来源=${sourceParam}`);
  else if (sources?.length) summaryParts.push(`来源=${sources.join(',')}`);
  if (severityParam) summaryParts.push(`级别=${severityParam}`);
  if (trimmedQ) summaryParts.push(`关键词="${trimmedQ}"`);

  return {
    filter: {
      source: sourceParam as FeedSource | null,
      sources,
      channel: channelParam,
      severity: severityParam as FeedSeverity | null,
      since,
      query,
    },
    range,
    filterSummary: summaryParts.join(' · '),
  };
}

/** GET /api/feed?source=&sources=&channel=&severity=&range=&q=&limit=&cursor= — 信源速递，按发布时间倒序分页。 */
export const feedRoute: Handler = async ({ url, env, now }) => {
  const { filter } = parseFeedFilters(url, now);
  const limitParam = url.searchParams.get('limit');
  const limit = limitParam === null ? FEED_PAGE_SIZE : Number(limitParam);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_FEED_PAGE_SIZE) {
    throw new HttpError(400, `limit 必须是 1 到 ${MAX_FEED_PAGE_SIZE} 之间的整数。`);
  }
  const cursorParam = url.searchParams.get('cursor');
  const cursor = cursorParam === null ? null : decodeCursor(cursorParam);
  if (cursorParam !== null && !cursor) throw new HttpError(400, '分页游标无效。');
  return json(await mapServiceErrors('feed.list', '信源暂时读取失败，请稍后刷新。', () => readFeed(requireDb(env), { ...filter, limit, cursor })));
};

/** GET /api/feed/channels — 信息源页面：全部频道的介绍、抓取频率与最近状态。 */
export const feedChannelsRoute: Handler = async ({ env }) =>
  json(await mapServiceErrors('feed.channels', '信息源列表暂时读取失败，请稍后刷新。', () => readFeedChannels(requireDb(env))));

/**
 * GET /api/feed/export?format=md|json&range=24h|3d|7d|30d&cluster=1|0&... — 导出结构化信源素材（可作日报底稿）。
 */
export const exportFeedRoute: Handler = async ({ url, env, now }) => {
  const formatParam = url.searchParams.get('format') ?? 'md';
  if (formatParam !== 'md' && formatParam !== 'json') throw new HttpError(400, 'format 必须是 md 或 json。');
  const clusterParam = url.searchParams.get('cluster');
  if (clusterParam !== null && clusterParam !== '0' && clusterParam !== '1') throw new HttpError(400, 'cluster 必须是 0 或 1。');
  const cluster = clusterParam !== '0';

  const { filter, range, filterSummary } = parseFeedFilters(url, now, '24h');
  const activeRange = range ?? '24h';
  const items = await mapServiceErrors('feed.export', '信源导出暂时失败，请稍后重试。', () => readFeedBatch(requireDb(env), filter, MAX_FEED_EXPORT_ITEMS));

  if (formatParam === 'json') {
    const clustered = cluster ? clusterFeedItems(items) : items.map((item) => ({ ...item, related: [] }));
    const body: FeedExportResponse = {
      generatedAt: now.toISOString(),
      range: activeRange,
      clustered: cluster,
      totalItems: clustered.length,
      items: clustered,
    };
    return json(body);
  }

  const md = renderFeedMarkdown(items, { now, rangeLabel: activeRange, cluster, filterSummary: filterSummary || undefined });
  const filename = `shixun-feed-${now.toISOString().slice(0, 10)}-${activeRange}.md`;
  return new Response(md, {
    headers: {
      ...SAFE_HEADERS,
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
};

/** GET /api/feed/rss（及根路径 /feed.xml）— 标准 RSS 2.0 订阅输出，支持按来源、频道、严重度与关键词过滤。 */
export const rssFeedRoute: Handler = async ({ url, env, now }) => {
  const { filter, filterSummary } = parseFeedFilters(url, now);
  const items = await mapServiceErrors('feed.rss', 'RSS 订阅暂时不可用，请稍后重试。', () => readFeedBatch(requireDb(env), filter, 60));
  const title = filterSummary ? `拾讯信源速递 · ${filterSummary}` : '拾讯 · 信源速递';
  const xml = renderFeedRss(items, {
    siteOrigin: url.origin,
    feedUrl: url.href,
    title,
    description: '来自开发者社区、GitHub、AI 与安全研究、漏洞库的公开一手信源（原样聚合，不经过模型）。',
    now,
  });
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

/**
 * POST /api/feed/refresh — 立即抓取。请求体可选 `{ "channel": "<频道 id>" }`，省略则依次抓取全部频道。
 * 身份与手动导入相同：持 INGEST_TOKEN 的程序，或站点所有者。
 */
export const refreshFeedRoute: Handler = async (context) => {
  const { request, env, now, caller, feedFetch } = context;
  if (!isSameOrigin(request, { allowMissing: true })) throw new HttpError(403, '请求来源不匹配。');
  if (!hasBearerToken(request, env.INGEST_TOKEN)) {
    const { user, access } = await caller();
    if (access) await requireOwner(context, '只有站点所有者可以刷新信源。');
    else if (!user) throw new HttpError(401, loginHint(false, '刷新信源'));
  }
  const body = await readJsonBody(request, { maxBytes: 1024, tooLarge: '请求体过大。', invalid: '提交格式无效。', allowEmpty: true });
  if (body !== undefined && (body === null || typeof body !== 'object' || Array.isArray(body))) {
    throw new HttpError(400, '提交格式无效。');
  }
  const channel = body && 'channel' in body ? (body as { channel: unknown }).channel : undefined;
  if (channel !== undefined && (typeof channel !== 'string' || !findChannel(channel))) throw new HttpError(400, '未知的频道。');
  const channels = await mapServiceErrors('feed.refresh', '信源刷新失败，请稍后重试。', () =>
    refreshFeed(requireDb(env), channel ?? null, { fetch: feedFetch, now, env }),
  );
  const result: FeedRefreshResponse = { channels };
  return json(result);
};
