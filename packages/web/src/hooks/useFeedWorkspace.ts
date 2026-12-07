import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { FeedItem, SavedFeedItem } from '#shared';
import { errorMessage } from '../api/client.ts';
import type { ApiClient } from '../api/client.ts';
import type { BatchChannelAction, ChannelPrefs } from '../lib/preferences.ts';
import {
  batchUpdateChannelPrefs,
  clearAllMutedChannels,
  markFeedVisited,
  removeSavedFeedItem,
  toggleMutedChannel,
  togglePinnedChannel,
  toggleSavedFeedItem,
} from '../lib/preferences.ts';
import type { View } from '../state/browse.ts';
import { DEFAULT_FEED_FILTERS, toFeedQueryOptions, useFeed } from './useFeed.ts';
import type { FeedFilters, InitialFeed } from './useFeed.ts';
import { useFeedChannels } from './useFeedChannels.ts';

interface UseFeedWorkspaceOptions {
  api: ApiClient;
  view: View;
  reading: boolean;
  initialFeed?: InitialFeed;
  savedFeeds: readonly SavedFeedItem[];
  channelPrefs: ChannelPrefs;
  onNavigate: (view: View) => void;
}

/** 抽离「发现信号」与「信息源库」的状态编排与动作，保持 App.tsx 聚焦于顶层布局路由。 */
export function useFeedWorkspace({
  api,
  view,
  reading,
  initialFeed,
  savedFeeds,
  channelPrefs,
  onNavigate,
}: UseFeedWorkspaceOptions) {
  const [feedFilters, setFeedFilters] = useState<FeedFilters>(DEFAULT_FEED_FILTERS);
  const inFeedView = view === 'feed' && !reading;
  const feed = useFeed(api, inFeedView, feedFilters, initialFeed);
  const sources = useFeedChannels(api, view === 'sources' && !reading);

  const [selectedFeedId, setSelectedFeedId] = useState<string | null>(null);
  const [feedRefreshing, setFeedRefreshing] = useState(false);
  const [refreshingChannelId, setRefreshingChannelId] = useState<string | null>(null);

  const effectiveSelectedFeedId = useMemo(() => {
    if (!selectedFeedId) return null;
    return feed.items.some((item) => item.id === selectedFeedId) ? selectedFeedId : null;
  }, [feed.items, selectedFeedId]);

  const selectFeedItem = useCallback((id: string | null) => {
    setSelectedFeedId(id || null);
  }, []);

  const toggleSaveFeed = useCallback(
    (item: FeedItem) => {
      const { added, persisted } = toggleSavedFeedItem(savedFeeds, item);
      toast(persisted ? (added ? '已收藏到本机稍后阅读' : '已从稍后阅读移除') : '当前浏览器未保存收藏，关闭页面后会丢失。');
    },
    [savedFeeds],
  );

  const removeSavedFeed = useCallback(
    (id: string) => {
      removeSavedFeedItem(savedFeeds, id);
      toast('已从稍后阅读移除');
    },
    [savedFeeds],
  );

  const stepFeedSelection = useCallback(
    (delta: 1 | -1) => {
      if (!inFeedView || feed.items.length === 0) return;
      const idx = feed.items.findIndex((item) => item.id === effectiveSelectedFeedId);
      const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(feed.items.length - 1, idx + delta));
      const nextItem = feed.items[nextIdx];
      if (nextItem) setSelectedFeedId(nextItem.id);
    },
    [inFeedView, feed.items, effectiveSelectedFeedId],
  );

  const openSelectedFeedItem = useCallback(() => {
    if (!inFeedView) return;
    const item = feed.items.find((x) => x.id === effectiveSelectedFeedId) ?? feed.items[0];
    if (item) window.open(item.url, '_blank', 'noopener,noreferrer');
  }, [inFeedView, effectiveSelectedFeedId, feed.items]);

  const toggleSaveSelectedFeedItem = useCallback(() => {
    if (!inFeedView) return;
    const item = feed.items.find((x) => x.id === effectiveSelectedFeedId) ?? feed.items[0];
    if (item) toggleSaveFeed(item);
  }, [inFeedView, effectiveSelectedFeedId, feed.items, toggleSaveFeed]);

  const markFeedRead = useCallback(() => {
    markFeedVisited(feed.items[0]?.publishedAt);
    toast('已将当前信源全部标为已读');
  }, [feed.items]);

  const togglePinChannel = useCallback(
    (channelId: string) => {
      const { pinnedNow } = togglePinnedChannel(channelPrefs, channelId);
      toast(pinnedNow ? '已在本机置顶该频道' : '已取消置顶该频道');
    },
    [channelPrefs],
  );

  const toggleMuteChannel = useCallback(
    (channelId: string) => {
      const { mutedNow } = toggleMutedChannel(channelPrefs, channelId);
      toast(mutedNow ? '已在本机静音该频道' : '已取消静音该频道');
    },
    [channelPrefs],
  );

  const clearMutedChannels = useCallback(() => {
    clearAllMutedChannels(channelPrefs);
    toast('已恢复全部静音频道');
  }, [channelPrefs]);

  const batchChannels = useCallback(
    (channelIds: readonly string[], action: BatchChannelAction) => {
      batchUpdateChannelPrefs(channelPrefs, channelIds, action);
      const label =
        action === 'pin' ? '置顶' : action === 'unpin' ? '取消置顶' : action === 'mute' ? '静音' : '解除静音';
      toast(`已批量${label} ${channelIds.length} 个频道`);
    },
    [channelPrefs],
  );

  const { reload: reloadFeed } = feed;
  const { reload: reloadSources } = sources;

  const refreshAllFeeds = useCallback(async () => {
    setFeedRefreshing(true);
    try {
      const { channels } = await api.refreshFeed();
      const failed = channels.filter((c) => !c.ok).length;
      toast(failed ? `已抓取 ${channels.length} 个频道，其中 ${failed} 个失败` : `已抓取 ${channels.length} 个频道`);
      reloadFeed();
    } catch (error) {
      toast(errorMessage(error, '信源刷新失败，请稍后重试。'));
    } finally {
      setFeedRefreshing(false);
    }
  }, [api, reloadFeed]);

  const refreshSingleChannel = useCallback(
    async (channelId: string) => {
      setRefreshingChannelId(channelId);
      try {
        const { channels } = await api.refreshFeed(channelId);
        const result = channels[0];
        if (result?.ok) toast(`${result.name} 已更新（${result.fetched} 条）`);
        else toast(`${result?.name ?? channelId} 抓取失败：${result?.error ?? '请稍后重试'}`);
        reloadSources();
      } catch (error) {
        toast(errorMessage(error, '单源刷新失败，请稍后重试。'));
      } finally {
        setRefreshingChannelId(null);
      }
    },
    [api, reloadSources],
  );

  const patchFeedFilters = useCallback((patch: Partial<FeedFilters>) => {
    setFeedFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const jumpToFeedWith = useCallback(
    (patch: Partial<FeedFilters>) => {
      setFeedFilters({ ...DEFAULT_FEED_FILTERS, ...patch });
      onNavigate('feed');
    },
    [onNavigate],
  );

  const feedQueryOptions = useMemo(() => toFeedQueryOptions(feedFilters), [feedFilters]);
  const exportMdUrl = useMemo(
    () => api.feedExportUrl({ ...feedQueryOptions, format: 'md', range: feedFilters.range }),
    [api, feedQueryOptions, feedFilters.range],
  );
  const exportJsonUrl = useMemo(
    () => api.feedExportUrl({ ...feedQueryOptions, format: 'json', range: feedFilters.range }),
    [api, feedQueryOptions, feedFilters.range],
  );
  const rssUrl = useMemo(() => api.feedRssUrl(feedQueryOptions), [api, feedQueryOptions]);

  const copyRssUrl = useCallback(() => {
    const absolute = rssUrl.startsWith('http') ? rssUrl : `${location.origin}${rssUrl}`;
    navigator.clipboard.writeText(absolute).then(
      () => toast('RSS 订阅地址已复制，可粘贴到阅读器'),
      () => toast(`RSS 地址：${absolute}`),
    );
  }, [rssUrl]);

  return {
    inFeedView,
    feedFilters,
    setFeedFilters,
    patchFeedFilters,
    jumpToFeedWith,
    feed,
    sources,
    effectiveSelectedFeedId,
    selectFeedItem,
    stepFeedSelection,
    openSelectedFeedItem,
    toggleSaveSelectedFeedItem,
    toggleSaveFeed,
    removeSavedFeed,
    markFeedRead,
    togglePinChannel,
    toggleMuteChannel,
    batchChannels,
    clearMutedChannels,
    feedRefreshing,
    refreshingChannelId,
    refreshAllFeeds,
    refreshSingleChannel,
    exportMdUrl,
    exportJsonUrl,
    rssUrl,
    copyRssUrl,
  };
}
