'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import type { Category, FeedItem, FeedPreset, FeedSource, ImportRequest, IngestResult } from '#shared';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createApiClient, errorMessage } from './api/client.ts';
import type { ApiClient } from './api/client.ts';
import BrowseView from './components/BrowseView.tsx';
import CommandPalette from './components/CommandPalette.tsx';
import { LoadingState } from './components/EmptyState.tsx';
import FeedView from './components/FeedView.tsx';
import ImportDialog from './components/ImportDialog.tsx';
import ReaderView from './components/ReaderView.tsx';
import Sidebar from './components/Sidebar.tsx';
import SourcesView from './components/SourcesView.tsx';
import SyncDialog from './components/SyncDialog.tsx';
import { BackToTop } from './components/Toast.tsx';
import Topbar from './components/Topbar.tsx';
import VersionsDialog from './components/VersionsDialog.tsx';
import { useArchive } from './hooks/useArchive.ts';
import { DEFAULT_FEED_FILTERS, toFeedQueryOptions, useFeed } from './hooks/useFeed.ts';
import type { FeedFilters, InitialFeed } from './hooks/useFeed.ts';
import { useFeedChannels } from './hooks/useFeedChannels.ts';
import { useLocalStore } from './hooks/useLocalStore.ts';
import { useReportRoute } from './hooks/useReportRoute.ts';
import { useReportText } from './hooks/useReportText.ts';
import { useShowBackToTop } from './hooks/useScroll.ts';
import { useSearch } from './hooks/useSearch.ts';
import { useSession } from './hooks/useSession.ts';
import { useShortcuts } from './hooks/useShortcuts.ts';
import { usePalette, useTheme } from './hooks/useTheme.ts';
import { useUrlStateSync } from './hooks/useUrlStateSync.ts';
import {
  channelPrefsStore,
  clearAllMutedChannels,
  densityStore,
  feedVisitStore,
  markFeedVisited,
  removeSavedFeedItem,
  savedFeedStore,
  savedStore,
  toggleMutedChannel,
  togglePinnedChannel,
  toggleSavedFeedItem,
  toggleSavedStory,
} from './lib/preferences.ts';
import type { Density } from './lib/preferences.ts';
import { deriveBrowse } from './lib/selectors.ts';
import { syncThemeColor } from './lib/theme.ts';
import type { InitialArchive } from './state/archive.ts';
import { browseReducer, initialBrowse } from './state/browse.ts';
import type { View } from './state/browse.ts';
import './styles/surfaces.css';
import './styles/markdown.css';

const defaultApi = createApiClient();

export interface AppProps {
  /** 宿主预取的归档（服务端渲染用）。缺省时挂载后自行请求。 */
  initial?: InitialArchive;
  /** 宿主预取的信源速递第一页（服务端渲染用）。缺省时切到信源视图后自行请求。 */
  initialFeed?: InitialFeed;
  /** 后端客户端；默认同源 `/api/*`，可换成其他地址的后端。 */
  api?: ApiClient;
}

type Modal = 'import' | 'sync' | 'command' | 'versions' | null;

export default function App({ initial, initialFeed, api = defaultApi }: AppProps) {
  const archive = useArchive(api, initial);
  const session = useSession(api);
  const owner = session.owner;
  const [browse, dispatch] = useReducer(
    browseReducer,
    initial?.data?.reports[0]?.id ?? '',
    (edition) => initialBrowse(edition, 'feed'),
  );
  const { reportId, open: openRoute, close: closeReport, linkTo } = useReportRoute();
  const [theme, toggleTheme] = useTheme();
  const [palette, setPalette] = usePalette();
  const saved = useLocalStore(savedStore);
  const savedFeeds = useLocalStore(savedFeedStore);
  const lastFeedVisit = useLocalStore(feedVisitStore);
  const channelPrefs = useLocalStore(channelPrefsStore);
  const density = useLocalStore(densityStore);
  const savedIds = useMemo(() => new Set(saved), [saved]);
  const savedFeedIds = useMemo(() => new Set(savedFeeds.map((item) => item.id)), [savedFeeds]);
  const pinnedChannels = useMemo(() => new Set(channelPrefs.pinned), [channelPrefs.pinned]);
  const mutedChannels = useMemo(() => new Set(channelPrefs.muted), [channelPrefs.muted]);

  const [modal, setModal] = useState<Modal>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const showBackToTop = useShowBackToTop();
  const searchRef = useRef<HTMLInputElement>(null);
  const feedSearchRef = useRef<HTMLInputElement>(null);

  const fullText = useSearch(api, browse.query);
  const model = useMemo(
    () => deriveBrowse(archive.reports, browse, savedIds, fullText.hits),
    [archive.reports, browse, savedIds, fullText.hits],
  );
  const readingIdx = archive.reports.findIndex((r) => r.id === reportId);
  const reading = readingIdx >= 0 ? archive.reports[readingIdx] : undefined;
  const prevReport = readingIdx > 0 ? archive.reports[readingIdx - 1] : undefined;
  const nextReport = readingIdx >= 0 ? archive.reports[readingIdx + 1] : undefined;

  const [feedFilters, setFeedFilters] = useState<FeedFilters>(DEFAULT_FEED_FILTERS);
  const inFeedView = browse.view === 'feed' && !reading;
  const feed = useFeed(api, inFeedView, feedFilters, initialFeed);
  const [selectedFeedId, setSelectedFeedId] = useState<string | null>(null);
  const [feedRefreshing, setFeedRefreshing] = useState(false);
  const [refreshingChannelId, setRefreshingChannelId] = useState<string | null>(null);
  const sources = useFeedChannels(api, browse.view === 'sources' && !reading);
  const readingText = useReportText(api, reading);

  const hydrateView = useCallback((view: View) => dispatch({ type: 'navigate', view }), []);
  useUrlStateSync(browse.view, feedFilters, hydrateView, setFeedFilters);

  useEffect(syncThemeColor, [theme, palette]);

  const effectiveSelectedFeedId = useMemo(() => {
    if (!selectedFeedId) return null;
    return feed.items.some((item) => item.id === selectedFeedId) ? selectedFeedId : null;
  }, [feed.items, selectedFeedId]);

  const leaveReader = useCallback(() => {
    closeReport();
    setMobileNav(false);
    setSelectedFeedId(null);
    scrollTo({ top: 0, behavior: 'smooth' });
  }, [closeReport]);

  const navigate = useCallback(
    (view: View) => {
      dispatch({ type: 'navigate', view });
      leaveReader();
    },
    [leaveReader],
  );

  const toggleSaveFeed = useCallback(
    (item: FeedItem) => {
      const { added, persisted } = toggleSavedFeedItem(savedFeeds, item);
      toast(persisted ? (added ? '已收藏到本机稍后阅读' : '已从稍后阅读移除') : '当前浏览器未保存收藏，关闭页面后会丢失。');
    },
    [savedFeeds],
  );

  const { reload: reloadFeed } = feed;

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

  useShortcuts({
    onCommand: useCallback(() => setModal((m) => (m === 'command' ? null : 'command')), []),
    onSearch: useCallback(() => {
      const target = inFeedView ? feedSearchRef : searchRef;
      setTimeout(() => target.current?.focus(), 0);
    }, [inFeedView]),
    onView: navigate,
    onEscape: useCallback(() => {
      setMobileNav(false);
      setSelectedFeedId(null);
    }, []),
    onNextItem: inFeedView ? () => stepFeedSelection(1) : undefined,
    onPrevItem: inFeedView ? () => stepFeedSelection(-1) : undefined,
    onOpenItem: inFeedView ? openSelectedFeedItem : undefined,
    onSaveItem: inFeedView ? toggleSaveSelectedFeedItem : undefined,
    onReloadFeed: inFeedView ? reloadFeed : undefined,
  });

  const search = useCallback(
    (query: string) => {
      dispatch({ type: 'set-query', query });
      if (reading) leaveReader();
      else scrollTo({ top: 0, behavior: 'smooth' });
    },
    [reading, leaveReader],
  );

  const focusCategory = useCallback(
    (category: Category) => {
      dispatch({ type: 'focus-category', category, fromReader: Boolean(reading) });
      if (reading || (browse.view !== 'today' && browse.view !== 'saved')) leaveReader();
      setMobileNav(false);
    },
    [reading, browse.view, leaveReader],
  );

  const openReport = useCallback(
    (id: string, storyIndex?: number) => {
      setMobileNav(false);
      openRoute(id, storyIndex);
    },
    [openRoute],
  );

  const toggleSave = useCallback(
    (id: string) => {
      const { added, persisted } = toggleSavedStory(saved, id);
      toast(persisted ? (added ? '已加入本机稍后阅读' : '已从稍后阅读移除') : '当前浏览器未保存收藏，关闭页面后会丢失。');
    },
    [saved],
  );

  const removeSavedFeed = useCallback(
    (id: string) => {
      removeSavedFeedItem(savedFeeds, id);
      toast('已从稍后阅读移除');
    },
    [savedFeeds],
  );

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

  const copyLink = useCallback(
    (id: string) => {
      navigator.clipboard.writeText(linkTo(id)).then(
        () => toast('阅读链接已复制'),
        () => toast('复制未完成，请手动复制地址栏链接。'),
      );
    },
    [linkTo],
  );

  const { refresh, importReport } = archive;
  const handleRefresh = useCallback(async () => {
    if (await refresh()) toast('归档已刷新');
  }, [refresh]);

  const handleImport = useCallback(
    async (input: ImportRequest) => {
      const result = await importReport(input);
      dispatch({ type: 'show-edition', id: result.id });
      closeReport();
      setModal(null);
      toast(result.status === 'unchanged' ? '内容相同，已复用现有日报' : '日报已保存，并通过全文回读校验');
    },
    [importReport, closeReport],
  );

  const handleRestored = useCallback(
    async (result: IngestResult) => {
      setModal(null);
      toast(result.status === 'unchanged' ? '所选版本与当前内容相同' : `已恢复为第 ${result.revision} 版`);
      await refresh();
    },
    [refresh],
  );

  const handleDeleted = useCallback(async () => {
    setModal(null);
    navigate('today');
    toast('已删除；原文仍保留在库内版本历史里');
    await refresh();
  }, [navigate, refresh]);

  const missingFailureDetails = (archive.sync?.failed ?? 0) > 0 && (archive.sync?.failures.length ?? 0) === 0;
  const failureStamp = archive.sync?.lastCheckedAt ?? null;
  const fetchedFailureStampRef = useRef<string | null>(null);
  useEffect(() => {
    if (!owner || !missingFailureDetails) return;
    if (failureStamp !== null && fetchedFailureStampRef.current === failureStamp) return;
    fetchedFailureStampRef.current = failureStamp;
    void refresh();
  }, [owner, missingFailureDetails, failureStamp, refresh]);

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
      navigate('feed');
    },
    [navigate],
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

  const changeDensity = useCallback((next: Density) => densityStore.set(next), []);
  const sidebarChannels = feed.channels.length > 0 ? feed.channels : sources.channels;

  const sidebarProps = {
    view: browse.view,
    reading: Boolean(reading),
    category: browse.category,
    counts: model.counts,
    recent: archive.reports.slice(0, 4),
    latestReport: archive.reports[0],
    sync: archive.sync,
    onNavigate: navigate,
    onCategory: focusCategory,
    onOpenReport: openReport,
    onOpenSync: () => setModal('sync'),
    feedFilters,
    feedChannels: sidebarChannels,
    pinnedChannels,
    onFeedPreset: (preset: FeedPreset) => jumpToFeedWith({ preset }),
    onFeedChannel: (channel: string) => jumpToFeedWith({ channel }),
    onQuickCritical: () => jumpToFeedWith({ range: '24h', severity: 'critical' }),
  };

  return (
    <TooltipProvider delayDuration={250}>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
        href="#main"
      >
        跳到主要内容
      </a>

      <div className="min-h-dvh bg-background text-foreground">
        <div className="mx-auto min-h-dvh max-w-[1360px] bg-background lg:grid lg:grid-cols-[16px_208px_minmax(0,1fr)_16px]">
          <div className="hatched-rail hidden border-x border-[var(--line-strong)] lg:block" aria-hidden="true" />

          <aside className="sticky top-0 hidden h-dvh w-[208px] border-r border-dashed border-[var(--line-strong)] lg:block">
            <Sidebar {...sidebarProps} />
          </aside>

          <Sheet open={mobileNav} onOpenChange={setMobileNav}>
            <SheetContent side="left" className="w-[260px] p-0 lg:hidden" showCloseButton={false}>
              <SheetHeader className="sr-only">
                <SheetTitle>导航菜单</SheetTitle>
                <SheetDescription>切换工作空间与筛选视角</SheetDescription>
              </SheetHeader>
              <Sidebar {...sidebarProps} onCloseMobile={() => setMobileNav(false)} />
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar
              view={browse.view}
              reading={Boolean(reading)}
              savedCount={saved.length + savedFeeds.length}
              theme={theme}
              palette={palette}
              onPalette={setPalette}
              onNavigate={navigate}
              onToggleTheme={toggleTheme}
              onToggleMobileNav={() => setMobileNav((v) => !v)}
              onImport={owner ? () => setModal('import') : undefined}
              onCommand={() => setModal('command')}
              onOpenSync={() => setModal('sync')}
            />

            <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 pt-6 pb-20 sm:px-8 sm:pb-6 lg:px-9" id="main">
              {reading ? (
                <ReaderView
                  report={reading}
                  text={readingText}
                  downloadUrl={api.reportUrl(reading.id)}
                  onBack={() => navigate('today')}
                  onCopyLink={copyLink}
                  onOpenVersions={() => setModal('versions')}
                  prevReport={prevReport}
                  nextReport={nextReport}
                  onSelectReport={(id) => openReport(id)}
                  savedStoryIds={savedIds}
                  onToggleSaveStory={toggleSave}
                />
              ) : browse.view === 'feed' ? (
                <FeedView
                  feed={feed}
                  source={feedFilters.source}
                  onSource={(source) => patchFeedFilters({ source, channel: null, preset: 'all' })}
                  onLoadMore={feed.loadMore}
                  onReload={reloadFeed}
                  onRefreshAll={owner ? refreshAllFeeds : undefined}
                  refreshingAll={feedRefreshing}
                  filters={feedFilters}
                  onFilters={patchFeedFilters}
                  searchRef={feedSearchRef}
                  savedIds={savedFeedIds}
                  onToggleSave={toggleSaveFeed}
                  lastVisitAt={lastFeedVisit}
                  onMarkAllRead={markFeedRead}
                  pinnedChannels={pinnedChannels}
                  mutedChannels={mutedChannels}
                  onClearMuted={clearMutedChannels}
                  exportMdUrl={exportMdUrl}
                  exportJsonUrl={exportJsonUrl}
                  rssUrl={rssUrl}
                  onCopyRss={copyRssUrl}
                  selectedId={effectiveSelectedFeedId}
                  onSelect={setSelectedFeedId}
                  onClosePeekDrawer={() => setSelectedFeedId(null)}
                  fallbackStories={model.stories}
                  onOpenStory={openReport}
                  density={density}
                  onDensity={changeDensity}
                />
              ) : browse.view === 'sources' ? (
                <SourcesView
                  sources={sources}
                  onReload={sources.reload}
                  onOpenSource={(source: FeedSource) => jumpToFeedWith({ source })}
                  onOpenChannel={(channel: string) => jumpToFeedWith({ channel })}
                  onRefreshChannel={owner ? refreshSingleChannel : undefined}
                  refreshingChannelId={refreshingChannelId}
                  pinnedChannels={pinnedChannels}
                  mutedChannels={mutedChannels}
                  onTogglePin={togglePinChannel}
                  onToggleMute={toggleMuteChannel}
                />
              ) : archive.status === 'loading' ? (
                <LoadingState />
              ) : (
                <BrowseView
                  browse={browse}
                  model={model}
                  reports={archive.reports}
                  sync={archive.sync}
                  hasDriveImports={archive.hasDriveImports}
                  error={archive.error}
                  searchDegraded={fullText.failed}
                  refreshing={archive.refreshing}
                  density={density}
                  saved={savedIds}
                  savedFeeds={savedFeeds}
                  onRemoveSavedFeed={removeSavedFeed}
                  searchRef={searchRef}
                  onQuery={(query) => dispatch({ type: 'set-query', query })}
                  onCategory={(category) => dispatch({ type: 'set-category', category })}
                  onEdition={(id) => dispatch({ type: 'set-edition', id })}
                  onDensity={changeDensity}
                  onRefresh={handleRefresh}
                  onClearFilters={() => dispatch({ type: 'clear-filters' })}
                  onNavigateToday={() => navigate('feed')}
                  onToggleSave={toggleSave}
                  onOpenReport={openReport}
                  onOpenSync={() => setModal('sync')}
                />
              )}
            </main>
          </div>

          <div className="hatched-rail hidden border-x border-[var(--line-strong)] lg:block" aria-hidden="true" />
        </div>
      </div>

      <Toaster theme={theme} position="bottom-center" />

      {owner && (
        <ImportDialog
          open={modal === 'import'}
          onOpenChange={(open) => setModal(open ? 'import' : null)}
          loginPath={session.loginPath}
          onSubmit={handleImport}
        />
      )}
      <SyncDialog
        open={modal === 'sync'}
        onOpenChange={(open) => setModal(open ? 'sync' : null)}
        api={api}
        sync={archive.sync}
        session={session}
        onRefresh={handleRefresh}
      />
      {reading && (
        <VersionsDialog
          open={modal === 'versions'}
          onOpenChange={(open) => setModal(open ? 'versions' : null)}
          api={api}
          report={reading}
          canManage={owner}
          onRestored={handleRestored}
          onDeleted={handleDeleted}
        />
      )}
      <CommandPalette
        open={modal === 'command'}
        onOpenChange={(open) => setModal(open ? 'command' : null)}
        reports={archive.reports}
        theme={theme}
        palette={palette}
        onNavigate={navigate}
        onOpenReport={openReport}
        onCategory={focusCategory}
        onSearch={search}
        onPalette={setPalette}
        onToggleTheme={toggleTheme}
        onImport={owner ? () => setModal('import') : undefined}
        onOpenSync={() => setModal('sync')}
        onRefresh={handleRefresh}
        onFeedPreset={(preset: FeedPreset) => jumpToFeedWith({ preset })}
        onCopyRss={copyRssUrl}
        exportMdUrl={exportMdUrl}
      />
      <BackToTop show={showBackToTop} />
    </TooltipProvider>
  );
}
