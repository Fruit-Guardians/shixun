import { useCallback, useEffect, useRef, useState } from 'react';
import { FEED_PRESET_SOURCES } from '#shared';
import type { FeedChannelStatus, FeedItem, FeedPreset, FeedRange, FeedResponse, FeedSeverity, FeedSource } from '#shared';
import { errorMessage } from '../api/client.ts';
import type { ApiClient, FeedQueryOptions } from '../api/client.ts';

export interface InitialFeed {
  data: FeedResponse | null;
  error: string | null;
}

export interface FeedFilters {
  preset: FeedPreset;
  source: FeedSource | null;
  channel: string | null;
  severity: FeedSeverity | null;
  range: FeedRange;
  query: string;
}

export const DEFAULT_FEED_FILTERS: FeedFilters = {
  preset: 'all',
  source: null,
  channel: null,
  severity: null,
  range: '30d',
  query: '',
};

export interface FeedState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  items: FeedItem[];
  channels: FeedChannelStatus[];
  nextCursor: string | null;
  error: string | null;
  loadingMore: boolean;
  /** 最近一次读取的时间，用来显示相对时间（不在渲染时读时钟）。 */
  loadedAt: number;
}

interface LoadedFeed {
  key: string;
  filterSig: string;
  status: 'ready' | 'error';
  items: FeedItem[];
  channels: FeedChannelStatus[];
  nextCursor: string | null;
  error: string | null;
  loadingMore: boolean;
  loadedAt: number;
}

export const FEED_SEARCH_DEBOUNCE_MS = 250;

export function toFeedQueryOptions(filters: FeedFilters, debouncedQuery = filters.query): Omit<FeedQueryOptions, 'cursor' | 'limit'> {
  const sources = !filters.source && !filters.channel && filters.preset !== 'all' ? FEED_PRESET_SOURCES[filters.preset] : null;
  return {
    source: filters.source,
    sources,
    channel: filters.channel,
    severity: filters.severity,
    range: filters.range === '30d' ? null : filters.range,
    q: debouncedQuery.trim() || null,
  };
}

function signatureOf(filters: FeedFilters, debouncedQuery: string): string {
  return [filters.preset, filters.source ?? '', filters.channel ?? '', filters.severity ?? '', filters.range, debouncedQuery.trim()].join('|');
}

const DEFAULT_SIG = signatureOf(DEFAULT_FEED_FILTERS, '');

function initialLoaded(initial: InitialFeed | undefined): LoadedFeed {
  if (initial?.data) {
    return {
      key: `${DEFAULT_SIG}@0`,
      filterSig: DEFAULT_SIG,
      status: 'ready',
      items: initial.data.items,
      channels: initial.data.channels,
      nextCursor: initial.data.nextCursor,
      error: null,
      loadingMore: false,
      // 使用最新条目时间或 0，保证服务端渲染与水合一致。
      loadedAt: initial.data.items[0] ? Date.parse(initial.data.items[0].publishedAt) || 0 : 0,
    };
  }
  if (initial?.error) {
    return {
      key: `${DEFAULT_SIG}@0`,
      filterSig: DEFAULT_SIG,
      status: 'error',
      items: [],
      channels: [],
      nextCursor: null,
      error: initial.error,
      loadingMore: false,
      loadedAt: 0,
    };
  }
  return {
    key: '',
    filterSig: '',
    status: 'ready',
    items: [],
    channels: [],
    nextCursor: null,
    error: null,
    loadingMore: false,
    loadedAt: 0,
  };
}

/** 信源速递：支持 SSR 预取、视角/来源/频道/严重度/时间窗/防抖搜索筛选、游标分页与翻页防竞态。 */
export function useFeed(api: ApiClient, active: boolean, filters: FeedFilters, initial?: InitialFeed) {
  const [debouncedQuery, setDebouncedQuery] = useState(filters.query);
  useEffect(() => {
    const trimmed = filters.query.trim();
    const delay = trimmed === '' ? 0 : FEED_SEARCH_DEBOUNCE_MS;
    const timer = setTimeout(() => setDebouncedQuery(filters.query), delay);
    return () => clearTimeout(timer);
  }, [filters.query]);

  const [loaded, setLoaded] = useState<LoadedFeed>(() => initialLoaded(initial));
  const [generation, setGeneration] = useState(0);
  const filterSig = signatureOf(filters, debouncedQuery);
  const reqKey = `${filterSig}@${generation}`;
  const activeKeyRef = useRef(reqKey);
  const moreControllerRef = useRef<AbortController | null>(null);
  const loadingMoreRef = useRef(false);
  const hydratedDefaultRef = useRef(Boolean(initial?.data));

  useEffect(() => {
    activeKeyRef.current = reqKey;
    if (!active) return;
    // 首屏 SSR 已预取默认筛选且尚未手动刷新时，直接复用预取结果并校正客户端时钟。
    if (hydratedDefaultRef.current && reqKey === `${DEFAULT_SIG}@0`) {
      hydratedDefaultRef.current = false;
      return;
    }
    hydratedDefaultRef.current = false;

    const controller = new AbortController();
    moreControllerRef.current?.abort();
    moreControllerRef.current = null;
    loadingMoreRef.current = false;

    const queryOptions = toFeedQueryOptions(filters, debouncedQuery);
    api.getFeed(queryOptions, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        setLoaded((prev) => ({
          key: reqKey,
          filterSig,
          status: 'ready',
          items: data.items,
          channels: data.channels.length > 0 ? data.channels : prev.channels,
          nextCursor: data.nextCursor,
          error: null,
          loadingMore: false,
          loadedAt: Date.now(),
        }));
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded((s) => ({
          ...(s.filterSig === filterSig ? s : { ...initialLoaded(undefined), channels: s.channels }),
          key: reqKey,
          filterSig,
          status: 'error',
          error: errorMessage(error, '信源暂时读取失败。'),
          loadingMore: false,
        }));
      },
    );
    return () => {
      controller.abort();
      moreControllerRef.current?.abort();
      moreControllerRef.current = null;
      loadingMoreRef.current = false;
    };
  }, [api, active, filters, debouncedQuery, filterSig, reqKey]);

  const sameFilter = loaded.filterSig === filterSig && loaded.key !== '';
  const status: FeedState['status'] = !active && loaded.key === '' ? 'idle' : loaded.key === reqKey ? loaded.status : 'loading';
  const items = sameFilter ? loaded.items : [];
  const nextCursor = sameFilter && status !== 'loading' ? loaded.nextCursor : null;

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMoreRef.current) return;
    const myKey = activeKeyRef.current;
    const controller = new AbortController();
    moreControllerRef.current?.abort();
    moreControllerRef.current = controller;
    loadingMoreRef.current = true;
    setLoaded((s) => (s.key === myKey ? { ...s, loadingMore: true, error: null } : s));
    try {
      const data = await api.getFeed({ ...toFeedQueryOptions(filters, debouncedQuery), cursor: nextCursor }, controller.signal);
      if (controller.signal.aborted || activeKeyRef.current !== myKey) return;
      setLoaded((s) => {
        if (s.key !== myKey) return s;
        const known = new Set(s.items.map((item) => item.id));
        return {
          ...s,
          items: [...s.items, ...data.items.filter((item) => !known.has(item.id))],
          nextCursor: data.nextCursor,
          loadingMore: false,
        };
      });
    } catch (error) {
      if (controller.signal.aborted || activeKeyRef.current !== myKey) return;
      setLoaded((s) => (s.key === myKey ? { ...s, loadingMore: false, error: errorMessage(error, '更早的条目读取失败。') } : s));
    } finally {
      if (moreControllerRef.current === controller) {
        moreControllerRef.current = null;
        loadingMoreRef.current = false;
      }
    }
  }, [api, filters, debouncedQuery, nextCursor]);

  const reload = useCallback(() => setGeneration((n) => n + 1), []);

  return {
    status,
    items,
    channels: loaded.channels,
    nextCursor,
    error: status === 'loading' ? null : loaded.error,
    loadingMore: sameFilter ? loaded.loadingMore : false,
    loadedAt: loaded.loadedAt,
    loadMore,
    reload,
  };
}
