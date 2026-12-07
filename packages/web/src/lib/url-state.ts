import { FEED_PRESETS, FEED_RANGES, FEED_SEVERITIES, FEED_SOURCES, MAX_SEARCH_CHARS } from '#shared';
import type { FeedPreset, FeedRange, FeedSeverity, FeedSource } from '#shared';
import type { FeedFilters } from '../hooks/useFeed.ts';
import { DEFAULT_FEED_FILTERS } from '../hooks/useFeed.ts';
import type { View } from '../state/browse.ts';

const VALID_VIEWS: readonly View[] = ['feed', 'today', 'archive', 'saved', 'sources'];
const VIEW_SET = new Set<string>(VALID_VIEWS);
const PRESET_SET = new Set<string>(FEED_PRESETS);
const SOURCE_SET = new Set<string>(FEED_SOURCES);
const RANGE_SET = new Set<string>(FEED_RANGES);
const SEVERITY_SET = new Set<string>(FEED_SEVERITIES);

export interface UrlAppState {
  view?: View;
  feedFilters: FeedFilters;
}

/** 从 URL query string 解析视图与信源筛选状态（不干扰 #report= hash 路由）。 */
export function parseUrlState(search: string): UrlAppState {
  const params = new URLSearchParams(search);
  const rawView = params.get('view');
  const view = rawView && VIEW_SET.has(rawView) ? (rawView as View) : undefined;

  const rawPreset = params.get('preset');
  const preset: FeedPreset = rawPreset && PRESET_SET.has(rawPreset) ? (rawPreset as FeedPreset) : DEFAULT_FEED_FILTERS.preset;

  const rawSource = params.get('source');
  const source: FeedSource | null = rawSource && SOURCE_SET.has(rawSource) ? (rawSource as FeedSource) : null;

  const rawChannel = params.get('channel')?.trim() || null;

  const rawRange = params.get('range');
  const range: FeedRange = rawRange && RANGE_SET.has(rawRange) ? (rawRange as FeedRange) : DEFAULT_FEED_FILTERS.range;

  const rawSeverity = params.get('severity');
  const severity: FeedSeverity | null = rawSeverity && SEVERITY_SET.has(rawSeverity) ? (rawSeverity as FeedSeverity) : null;

  const rawQuery = params.get('q') ?? '';
  const query = rawQuery.slice(0, MAX_SEARCH_CHARS);

  return {
    view,
    feedFilters: {
      preset: source || rawChannel ? 'all' : preset,
      source,
      channel: rawChannel,
      range,
      severity,
      query,
    },
  };
}

/** 把当前视图与信源筛选序列化为紧凑的 query string（默认值省略，返回 '' 或 '?...'）。 */
export function buildUrlSearch(view: View, filters: FeedFilters): string {
  const params = new URLSearchParams();
  if (view !== 'feed') params.set('view', view);
  if (view === 'feed') {
    if (filters.channel) {
      params.set('channel', filters.channel);
    } else if (filters.source) {
      params.set('source', filters.source);
    } else if (filters.preset !== DEFAULT_FEED_FILTERS.preset) {
      params.set('preset', filters.preset);
    }
    if (filters.range !== DEFAULT_FEED_FILTERS.range) params.set('range', filters.range);
    if (filters.severity) params.set('severity', filters.severity);
    const trimmed = filters.query.trim();
    if (trimmed) params.set('q', trimmed.slice(0, MAX_SEARCH_CHARS));
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}
