import { useEffect, useRef } from 'react';
import { buildUrlSearch, parseUrlState } from '../lib/url-state.ts';
import type { View } from '../state/browse.ts';
import { DEFAULT_FEED_FILTERS } from './useFeed.ts';
import type { FeedFilters } from './useFeed.ts';

/**
 * 客户端首次挂载与浏览器前进/后退时从 URL query 恢复视图与筛选，
 * 并在用户变更视图或筛选后静默同步回地址栏（保留 `#report=` 阅读锚点且不干扰 SSR 水合）。
 */
export function useUrlStateSync(
  view: View,
  feedFilters: FeedFilters,
  onHydrateView: (view: View) => void,
  onHydrateFilters: (filters: FeedFilters) => void,
): void {
  const readyRef = useRef(false);

  useEffect(() => {
    const applyLocation = (fromPopState: boolean) => {
      const parsed = parseUrlState(location.search);
      if (parsed.view && (fromPopState || parsed.view !== 'feed')) {
        onHydrateView(parsed.view);
      } else if (fromPopState && !parsed.view) {
        onHydrateView('feed');
      }
      const f = parsed.feedFilters;
      const nonDefault =
        f.preset !== DEFAULT_FEED_FILTERS.preset ||
        f.source !== null ||
        f.channel !== null ||
        f.range !== DEFAULT_FEED_FILTERS.range ||
        f.severity !== null ||
        f.query !== '';
      if (fromPopState || nonDefault) onHydrateFilters(f);
      readyRef.current = true;
    };
    const timer = setTimeout(() => applyLocation(false), 0);
    const onPop = () => applyLocation(true);
    addEventListener('popstate', onPop);
    return () => {
      clearTimeout(timer);
      removeEventListener('popstate', onPop);
    };
  }, [onHydrateView, onHydrateFilters]);

  useEffect(() => {
    if (!readyRef.current) return;
    const nextSearch = buildUrlSearch(view, feedFilters);
    if (location.search !== nextSearch) {
      history.replaceState(null, '', `${location.pathname}${nextSearch}${location.hash}`);
    }
  }, [view, feedFilters]);
}
