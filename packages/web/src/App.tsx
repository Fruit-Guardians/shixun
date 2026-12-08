'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import type { Category, FeedPreset, FeedSource, ImportRequest, IngestResult } from '#shared';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createApiClient } from './api/client.ts';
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
import type { InitialFeed } from './hooks/useFeed.ts';
import { useFeedWorkspace } from './hooks/useFeedWorkspace.ts';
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
  densityStore,
  feedVisitStore,
  savedFeedStore,
  savedStore,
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
import './styles/markdown-blocks.css';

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
  const readingText = useReportText(api, reading);

  const leaveReader = useCallback(() => {
    closeReport();
    setMobileNav(false);
    scrollTo({ top: 0, behavior: 'smooth' });
  }, [closeReport]);

  const navigate = useCallback(
    (view: View) => {
      dispatch({ type: 'navigate', view });
      leaveReader();
    },
    [leaveReader],
  );

  const feedWs = useFeedWorkspace({
    api,
    view: browse.view,
    reading: Boolean(reading),
    initialFeed,
    savedFeeds,
    channelPrefs,
    onNavigate: navigate,
  });

  const hydrateView = useCallback((view: View) => dispatch({ type: 'navigate', view }), []);
  useUrlStateSync(browse.view, feedWs.feedFilters, hydrateView, feedWs.setFeedFilters);
  useEffect(syncThemeColor, [theme, palette]);

  const { selectFeedItem } = feedWs;
  const handleNavigate = useCallback(
    (view: View) => {
      selectFeedItem(null);
      navigate(view);
    },
    [selectFeedItem, navigate],
  );

  useShortcuts({
    onCommand: useCallback(() => setModal((m) => (m === 'command' ? null : 'command')), []),
    onSearch: useCallback(() => {
      const target = feedWs.inFeedView ? feedSearchRef : searchRef;
      setTimeout(() => target.current?.focus(), 0);
    }, [feedWs.inFeedView]),
    onView: handleNavigate,
    onEscape: useCallback(() => {
      setMobileNav(false);
      selectFeedItem(null);
    }, [selectFeedItem]),
    onNextItem: feedWs.inFeedView ? () => feedWs.stepFeedSelection(1) : undefined,
    onPrevItem: feedWs.inFeedView ? () => feedWs.stepFeedSelection(-1) : undefined,
    onOpenItem: feedWs.inFeedView ? feedWs.openSelectedFeedItem : undefined,
    onSaveItem: feedWs.inFeedView ? feedWs.toggleSaveSelectedFeedItem : undefined,
    onReloadFeed: feedWs.inFeedView ? feedWs.feed.reload : undefined,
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
      selectFeedItem(null);
      openRoute(id, storyIndex);
    },
    [openRoute, selectFeedItem],
  );

  const toggleSave = useCallback(
    (id: string) => {
      const { added, persisted } = toggleSavedStory(saved, id);
      toast(persisted ? (added ? '已加入本机稍后阅读' : '已从稍后阅读移除') : '当前浏览器未保存收藏，关闭页面后会丢失。');
    },
    [saved],
  );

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
      if (result.warnings?.length) toast.warning(result.warnings[0]);
      else toast(result.status === 'unchanged' ? '内容相同，已复用现有日报' : `日报已保存（解析 ${result.storiesCount ?? 0} 则动态），并通过全文回读校验`);
    },
    [importReport, closeReport],
  );

  const handleBatchImport = useCallback(
    async (inputs: readonly ImportRequest[]) => {
      let lastId = '';
      let savedCount = 0;
      let unchangedCount = 0;
      let warningCount = 0;
      for (const input of inputs) {
        const result = await importReport(input);
        lastId = result.id;
        if (result.status === 'unchanged') unchangedCount++;
        else savedCount++;
        if (result.warnings?.length) warningCount++;
      }
      if (lastId) dispatch({ type: 'show-edition', id: lastId });
      closeReport();
      setModal(null);
      const msg =
        inputs.length === 1
          ? unchangedCount === 1 ? '内容相同，已复用现有日报' : '日报已保存，并通过全文回读校验'
          : `批量导入完成：新增/更新 ${savedCount} 份，复用相同内容 ${unchangedCount} 份`;
      if (warningCount > 0) toast.warning(`${msg}（其中 ${warningCount} 份未拆出动态卡片，请检查 ① 章节格式）`);
      else toast(msg);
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
    handleNavigate('today');
    toast('已删除；原文仍保留在库内版本历史里');
    await refresh();
  }, [handleNavigate, refresh]);

  const missingFailureDetails = (archive.sync?.failed ?? 0) > 0 && (archive.sync?.failures.length ?? 0) === 0;
  const failureStamp = archive.sync?.lastCheckedAt ?? null;
  const fetchedFailureStampRef = useRef<string | null>(null);
  useEffect(() => {
    if (!owner || !missingFailureDetails) return;
    if (failureStamp !== null && fetchedFailureStampRef.current === failureStamp) return;
    fetchedFailureStampRef.current = failureStamp;
    void refresh();
  }, [owner, missingFailureDetails, failureStamp, refresh]);

  const changeDensity = useCallback((next: Density) => densityStore.set(next), []);
  const sidebarChannels = feedWs.feed.channels.length > 0 ? feedWs.feed.channels : feedWs.sources.channels;

  const sidebarProps = {
    view: browse.view,
    reading: Boolean(reading),
    category: browse.category,
    counts: model.counts,
    recent: archive.reports.slice(0, 4),
    latestReport: archive.reports[0],
    sync: archive.sync,
    reportCount: archive.reports.length,
    savedCount: saved.length + savedFeeds.length,
    onNavigate: handleNavigate,
    onCategory: focusCategory,
    onOpenReport: openReport,
    onOpenSync: () => setModal('sync'),
    feedFilters: feedWs.feedFilters,
    feedChannels: sidebarChannels,
    pinnedChannels,
    onFeedPreset: (preset: FeedPreset) => feedWs.jumpToFeedWith({ preset }),
    onFeedChannel: (channel: string) => feedWs.jumpToFeedWith({ channel }),
    onQuickCritical: () => feedWs.jumpToFeedWith({ range: '24h', severity: 'critical' }),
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
        <div className="mx-auto min-h-dvh max-w-[1380px] bg-background lg:grid lg:grid-cols-[12px_224px_minmax(0,1fr)_12px]">
          <div className="hatched-rail hidden border-x border-[var(--line-strong)] lg:block" aria-hidden="true" />

          <aside className="sticky top-0 hidden h-dvh w-[224px] border-r border-[var(--line-strong)] lg:block">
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
              readingLabel={reading ? `${reading.date.replace(/-/g, '.')} · ${reading.topic}` : undefined}
              savedCount={saved.length + savedFeeds.length}
              theme={theme}
              palette={palette}
              onPalette={setPalette}
              onNavigate={handleNavigate}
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
                  allReports={archive.reports}
                  feedItems={feedWs.feed.items}
                  text={readingText}
                  downloadUrl={api.reportUrl(reading.id)}
                  onBack={() => handleNavigate('today')}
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
                  feed={feedWs.feed}
                  source={feedWs.feedFilters.source}
                  onSource={(source) => feedWs.patchFeedFilters({ source, channel: null, preset: 'all' })}
                  onLoadMore={feedWs.feed.loadMore}
                  onReload={feedWs.feed.reload}
                  onRefreshAll={owner ? feedWs.refreshAllFeeds : undefined}
                  refreshingAll={feedWs.feedRefreshing}
                  filters={feedWs.feedFilters}
                  onFilters={feedWs.patchFeedFilters}
                  searchRef={feedSearchRef}
                  savedIds={savedFeedIds}
                  onToggleSave={feedWs.toggleSaveFeed}
                  lastVisitAt={lastFeedVisit}
                  onMarkAllRead={feedWs.markFeedRead}
                  pinnedChannels={pinnedChannels}
                  mutedChannels={mutedChannels}
                  onTogglePinChannel={feedWs.togglePinChannel}
                  onToggleMuteChannel={feedWs.toggleMuteChannel}
                  onClearMuted={feedWs.clearMutedChannels}
                  exportMdUrl={feedWs.exportMdUrl}
                  exportJsonUrl={feedWs.exportJsonUrl}
                  rssUrl={feedWs.rssUrl}
                  onCopyRss={feedWs.copyRssUrl}
                  selectedId={feedWs.effectiveSelectedFeedId}
                  onSelect={feedWs.selectFeedItem}
                  onStepSelection={feedWs.stepFeedSelection}
                  onClosePeekDrawer={() => feedWs.selectFeedItem(null)}
                  fallbackStories={model.stories}
                  onOpenStory={openReport}
                  density={density}
                  onDensity={changeDensity}
                />
              ) : browse.view === 'sources' ? (
                <SourcesView
                  sources={feedWs.sources}
                  onReload={feedWs.sources.reload}
                  onOpenSource={(source: FeedSource) => feedWs.jumpToFeedWith({ source })}
                  onOpenChannel={(channel: string) => feedWs.jumpToFeedWith({ channel })}
                  onRefreshChannel={owner ? feedWs.refreshSingleChannel : undefined}
                  refreshingChannelId={feedWs.refreshingChannelId}
                  pinnedChannels={pinnedChannels}
                  mutedChannels={mutedChannels}
                  onTogglePin={feedWs.togglePinChannel}
                  onToggleMute={feedWs.toggleMuteChannel}
                  onBatchChannels={feedWs.batchChannels}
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
                  onRemoveSavedFeed={feedWs.removeSavedFeed}
                  searchRef={searchRef}
                  onQuery={(query) => dispatch({ type: 'set-query', query })}
                  onCategory={(category) => dispatch({ type: 'set-category', category })}
                  onEdition={(id) => dispatch({ type: 'set-edition', id })}
                  onDensity={changeDensity}
                  onRefresh={handleRefresh}
                  onClearFilters={() => dispatch({ type: 'clear-filters' })}
                  onNavigateToday={() => handleNavigate('feed')}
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
          onSubmitBatch={handleBatchImport}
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
          currentRaw={readingText.status === 'ready' ? readingText.raw : undefined}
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
        onNavigate={handleNavigate}
        onOpenReport={openReport}
        onCategory={focusCategory}
        onSearch={search}
        onPalette={setPalette}
        onToggleTheme={toggleTheme}
        onImport={owner ? () => setModal('import') : undefined}
        onOpenSync={() => setModal('sync')}
        onRefresh={handleRefresh}
        onFeedPreset={(preset: FeedPreset) => feedWs.jumpToFeedWith({ preset })}
        onCopyRss={feedWs.copyRssUrl}
        exportMdUrl={feedWs.exportMdUrl}
      />
      <BackToTop show={showBackToTop} />
    </TooltipProvider>
  );
}
