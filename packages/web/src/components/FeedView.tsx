'use client';

import { AlertCircle, CheckCheck, Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { RefObject } from 'react';
import { clusterFeedItems } from '#shared';
import type { FeedCluster, FeedItem, FeedSource, StorySummary } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { FeedFilters, FeedState } from '../hooks/useFeed.ts';
import { DEFAULT_FEED_FILTERS } from '../hooks/useFeed.ts';
import type { Density } from '../lib/preferences.ts';
import { matchesQuery } from '../lib/selectors.ts';
import { analyzeFeedSpecimen, analyzeStorySpecimen } from '../lib/specimen.ts';
import type { SpecimenGenome } from '../lib/specimen.ts';
import { FeedSkeleton } from './EmptyState.tsx';
import Masonry from './Masonry.tsx';
import FeedFilterBar from './feed/FeedFilterBar.tsx';
import type { SpeciesFilter } from './feed/FeedFilterBar.tsx';
import FeedFooter from './feed/FeedFooter.tsx';
import { QuickPeekBody } from './feed/QuickPeek.tsx';
import { FeedSignalCard, FeedSignalRow, StorySignalCard, StorySignalRow } from './feed/SignalCard.tsx';

interface FeedViewProps {
  feed: FeedState;
  source: FeedSource | null;
  onSource: (source: FeedSource | null) => void;
  onLoadMore: () => void;
  onReload: () => void;
  onRefreshAll?: () => void;
  refreshingAll?: boolean;
  filters?: FeedFilters;
  onFilters?: (patch: Partial<FeedFilters>) => void;
  searchRef?: RefObject<HTMLInputElement | null>;
  savedIds?: ReadonlySet<string>;
  onToggleSave?: (item: FeedItem) => void;
  lastVisitAt?: string | null;
  onMarkAllRead?: () => void;
  pinnedChannels?: ReadonlySet<string>;
  mutedChannels?: ReadonlySet<string>;
  onClearMuted?: () => void;
  exportMdUrl?: string;
  exportJsonUrl?: string;
  rssUrl?: string;
  onCopyRss?: () => void;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onClosePeekDrawer?: () => void;
  /** 本地尚未抓取实时信源时，用于填充 3 栏策展画廊的种子精选条目。 */
  fallbackStories?: readonly StorySummary[];
  onOpenStory?: (reportId: string, storyIndex: number) => void;
  /** 网格卡片或紧凑列表（与日报页共用本机偏好）。 */
  density?: Density;
  onDensity?: (next: Density) => void;
}

type DateBucket = '今天' | '昨天' | '本周' | '更早';

function dateBucketFor(iso: string, now: number): DateBucket {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts) || now <= 0) return '今天';
  const diffDays = Math.floor((now - ts) / 86_400_000);
  if (diffDays <= 0) return '今天';
  if (diffDays === 1) return '昨天';
  if (diffDays < 7) return '本周';
  return '更早';
}

export default function FeedView({
  feed,
  source,
  onSource,
  onLoadMore,
  onReload,
  onRefreshAll,
  refreshingAll,
  filters,
  onFilters,
  searchRef,
  savedIds,
  onToggleSave,
  lastVisitAt = null,
  onMarkAllRead,
  pinnedChannels,
  mutedChannels,
  onClearMuted,
  exportMdUrl,
  exportJsonUrl,
  rssUrl,
  onCopyRss,
  selectedId = null,
  onSelect,
  onClosePeekDrawer,
  fallbackStories,
  onOpenStory,
  density = 'grid',
  onDensity,
}: FeedViewProps) {
  const activeFilters = filters ?? { ...DEFAULT_FEED_FILTERS, source };
  const [clusterOn, setClusterOn] = useState(true);
  const [onlyNew, setOnlyNew] = useState(false);
  const [showMuted, setShowMuted] = useState(false);
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>(null);

  const now = feed.loadedAt;
  const loaded = feed.status === 'ready' || (feed.status === 'loading' && feed.items.length > 0);
  const muted = mutedChannels;
  const pinned = pinnedChannels;

  const { visibleEntries, hiddenMutedCount, newCount } = useMemo(() => {
    let hidden = 0;
    const unmuted = feed.items.filter((item) => {
      if (!showMuted && muted?.has(item.channel) && activeFilters.channel !== item.channel) {
        hidden++;
        return false;
      }
      return true;
    });
    const clustered: FeedCluster[] = clusterOn ? clusterFeedItems(unmuted) : unmuted.map((item) => ({ ...item, related: [] }));
    const freshCount = lastVisitAt ? clustered.filter((item) => item.publishedAt > lastVisitAt).length : 0;
    const afterNew = onlyNew && lastVisitAt ? clustered.filter((item) => item.publishedAt > lastVisitAt) : clustered;
    const analyzed = afterNew.map((item) => ({ item, genome: analyzeFeedSpecimen(item) }));
    const afterSpecies = speciesFilter
      ? analyzed.filter(({ genome }) => (speciesFilter === 'resonance' ? genome.resonance.length > 0 : genome.species === speciesFilter))
      : analyzed;
    return { visibleEntries: afterSpecies, hiddenMutedCount: hidden, newCount: freshCount };
  }, [feed.items, showMuted, muted, activeFilters.channel, clusterOn, lastVisitAt, onlyNew, speciesFilter]);

  const fallbackEntries = useMemo(() => {
    if (!fallbackStories || fallbackStories.length === 0) return [];
    // 实时信源为空时，搜索框直接在日报条目里本地筛选，不然一输入就只剩空态。
    const pool = activeFilters.query.trim() ? fallbackStories.filter((story) => matchesQuery(story, activeFilters.query)) : fallbackStories.slice(0, 18);
    const analyzed = pool.map((story) => ({ story, genome: analyzeStorySpecimen(story) }));
    if (!speciesFilter) return analyzed.slice(0, 15);
    return analyzed
      .filter(({ genome }) => (speciesFilter === 'resonance' ? genome.resonance.length > 0 : genome.species === speciesFilter))
      .slice(0, 15);
  }, [fallbackStories, speciesFilter, activeFilters.query]);

  const grouped = useMemo(() => {
    const map = new Map<DateBucket, { item: FeedCluster; genome: SpecimenGenome }[]>();
    for (const entry of visibleEntries) {
      const bucket = dateBucketFor(entry.item.publishedAt, now);
      const list = map.get(bucket) ?? [];
      list.push(entry);
      map.set(bucket, list);
    }
    return [...map.entries()];
  }, [visibleEntries, now]);

  const selectedEntry = selectedId ? (visibleEntries.find(({ item }) => item.id === selectedId) ?? null) : null;
  const selectedItem = selectedEntry?.item ?? null;
  const activeChannelName = activeFilters.channel
    ? (feed.channels.find((c) => c.id === activeFilters.channel)?.name ?? activeFilters.channel)
    : null;

  const updateFilter = (patch: Partial<FeedFilters>) => {
    if (onFilters) onFilters(patch);
    else if ('source' in patch) onSource(patch.source ?? null);
  };

  const canShowFallback =
    Boolean(fallbackStories && fallbackStories.length > 0 && onOpenStory) &&
    !source &&
    !activeFilters.channel &&
    !activeFilters.severity &&
    feed.items.length === 0 &&
    // 只有信源确实还没抓取过才降级到日报条目；已有实时数据但搜不到时应如实显示空态。
    feed.channels.every((c) => c.lastRunAt === null);

  const cardProps = ({ item, genome }: { item: FeedCluster; genome: SpecimenGenome }) => ({
    item,
    genome,
    now,
    isNew: Boolean(lastVisitAt && item.publishedAt > lastVisitAt),
    isPinned: Boolean(pinned?.has(item.channel)),
    isSelected: selectedItem?.id === item.id,
    saved: Boolean(savedIds?.has(item.id)),
    onSelect,
    onToggleSave,
    onSelectChannel: onFilters ? (channelId: string) => updateFilter({ channel: channelId, source: null, preset: 'all' }) : undefined,
  });

  return (
    <div className={cn('feed-workspace space-y-4', selectedItem && 'has-peek')}>
      {/* 紧凑页头：一行标题 + 一行说明，把首屏让给内容。 */}
      <header className="pt-2">
        <h1 className="font-[family-name:var(--display)] text-[20px] leading-tight font-semibold tracking-[-0.02em] text-foreground">发现信号</h1>
        <p className="mt-1 text-[13px] leading-[1.6] text-muted-foreground">
          面向开发者与安全研究者的一手技术信号：安全研究、开源项目、前沿论文与社区讨论，每条保留原始出处。
        </p>
      </header>

      <FeedFilterBar
        source={source}
        filters={activeFilters}
        speciesFilter={speciesFilter}
        onSpeciesFilter={setSpeciesFilter}
        onFilter={updateFilter}
        canFilter={Boolean(onFilters)}
        activeChannelName={activeChannelName}
        searchRef={searchRef}
        density={density}
        onDensity={onDensity}
      />

      {/* 条目统计与常用操作：放在列表正上方，而不是页面最底部。 */}
      {feed.items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="mr-1">
            共 <strong className="font-semibold text-foreground">{visibleEntries.length}</strong> 条
            {lastVisitAt && newCount > 0 && (
              <>
                {' · '}
                <strong className="font-semibold text-[var(--signal)]">{newCount}</strong> 条新增
              </>
            )}
          </span>
          {onFilters && (
            <button
              className={cn(
                'surface inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium',
                clusterOn ? 'surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
              aria-pressed={clusterOn}
              onClick={() => setClusterOn((v) => !v)}
            >
              <Layers className="size-3" />
              聚合去重
            </button>
          )}
          {lastVisitAt && newCount > 0 && (
            <button
              className={cn(
                'surface inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium',
                onlyNew ? 'surface-primary text-white' : 'surface-outline text-muted-foreground hover:text-foreground',
              )}
              aria-pressed={onlyNew}
              onClick={() => setOnlyNew((v) => !v)}
            >
              仅看新增 ({newCount})
            </button>
          )}
          {onMarkAllRead && (
            <button
              className="surface surface-outline inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
              onClick={onMarkAllRead}
            >
              <CheckCheck className="size-3.5" />
              标为已读
            </button>
          )}

        </div>
      )}

      {hiddenMutedCount > 0 && (
        <Alert role="status" className="layer-well rounded-2xl border-0 py-2.5">
          <AlertDescription className="flex flex-wrap items-center gap-3 text-xs">
            <span>已隐藏 {hiddenMutedCount} 条来自本机静音频道的条目。</span>
            <button className="font-medium text-[var(--signal)] hover:underline" onClick={() => setShowMuted(true)}>
              临时显示
            </button>
            {onClearMuted && (
              <button className="font-medium text-[var(--signal)] hover:underline" onClick={onClearMuted}>
                取消全部静音
              </button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {feed.error && (
        <Alert variant="destructive" role="alert" className="rounded-2xl">
          <AlertCircle className="size-4" />
          <AlertDescription className="flex items-center justify-between gap-2">
            <span>{feed.error}</span>
            <Button variant="outline" size="xs" onClick={onReload}>
              重试
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {feed.status === 'loading' && feed.items.length === 0 && <FeedSkeleton />}

      {/* Empty live feed handling: render Species Specimen Gallery from fallbackStories when available */}
      {loaded && visibleEntries.length === 0 && (
        <>
          {canShowFallback && fallbackEntries.length > 0 && onOpenStory ? (
            density === 'list' ? (
              <div className="layer-card overflow-hidden rounded-[20px]">
                {fallbackEntries.map(({ story, genome }) => (
                  <StorySignalRow key={story.id} story={story} genome={genome} onOpen={onOpenStory} />
                ))}
              </div>
            ) : (
              <Masonry
                items={fallbackEntries}
                renderItem={({ story, genome }) => <StorySignalCard key={story.id} story={story} genome={genome} onOpen={onOpenStory} />}
              />
            )
          ) : (
            <div className="layer-well rounded-[20px] py-16 text-center">
              <h2 className="text-base font-semibold text-foreground">
                {activeFilters.query || source || activeFilters.channel || activeFilters.severity || speciesFilter || onlyNew
                  ? '当前筛选条件下没有条目'
                  : '信源还没有抓取过'}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                定时任务每 5 分钟抓取最该更新的四个频道，部署后几个小时内全部频道都会抓取一遍。
              </p>
              {(activeFilters.query ||
                source ||
                activeFilters.channel ||
                activeFilters.severity ||
                activeFilters.preset !== 'all' ||
                speciesFilter ||
                onlyNew) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setOnlyNew(false);
                    setSpeciesFilter(null);
                    updateFilter(DEFAULT_FEED_FILTERS);
                  }}
                >
                  重置筛选
                </Button>
              )}
            </div>
          )}
        </>
      )}

      {/* 3-Column Masonry Species Specimen Gallery */}
      {grouped.length > 0 && (
        <div className="space-y-7">
          {grouped.map(([bucket, entries], groupIdx) => (
            <section key={bucket} className="space-y-3.5">
              {(grouped.length > 1 || groupIdx > 0 || bucket === '今天') && (
                <div className="sr-only">
                  <h2>{bucket}</h2>
                </div>
              )}
              {grouped.length > 1 && (
                <div className="flex items-center gap-2.5 pt-1">
                  <span className="text-xs font-medium text-muted-foreground">{bucket}</span>
                  <span className="font-mono text-[11px] text-muted-foreground/70">{entries.length}</span>
                  <div className="h-px flex-1 border-t border-dashed border-[var(--line-strong)]" />
                </div>
              )}
              {density === 'list' ? (
                <div className="layer-card overflow-hidden rounded-[20px]">
                  {entries.map((entry) => (
                    <FeedSignalRow key={entry.item.id} {...cardProps(entry)} />
                  ))}
                </div>
              ) : (
                <Masonry items={entries} renderItem={(entry) => <FeedSignalCard key={entry.item.id} {...cardProps(entry)} />} />
              )}
            </section>
          ))}
        </div>
      )}

      {feed.nextCursor && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" className="px-6" onClick={onLoadMore} disabled={feed.loadingMore}>
            {feed.loadingMore ? '读取中…' : '加载更早的条目'}
          </Button>
        </div>
      )}

      <FeedFooter
        hasLiveItems={feed.items.length > 0}
        loading={feed.status === 'loading'}
        channels={feed.channels}
        now={now}
        exportMdUrl={exportMdUrl}
        exportJsonUrl={exportJsonUrl}
        rssUrl={rssUrl}
        onCopyRss={onCopyRss}
        onReload={onReload}
        onRefreshAll={onRefreshAll}
        refreshingAll={refreshingAll}
      />

      {/* Quick Peek Sheet：由 selectedEntry 单一状态原子驱动，杜绝抽屉与选中态漂移 */}
      {onClosePeekDrawer ? (
        <Sheet open={Boolean(selectedEntry)} onOpenChange={(open) => !open && onClosePeekDrawer()}>
          {selectedEntry && (
            <SheetContent side="right" className="w-full sm:max-w-md">
              <SheetHeader className="sr-only">
                <SheetTitle>{selectedEntry.item.title}</SheetTitle>
                <SheetDescription>信源条目快速预览</SheetDescription>
              </SheetHeader>
              <ScrollArea className="h-full px-5 py-6">
                <QuickPeekBody
                  item={selectedEntry.item}
                  genome={selectedEntry.genome}
                  now={now}
                  saved={Boolean(savedIds?.has(selectedEntry.item.id))}
                  onToggleSave={onToggleSave}
                  onSelectChannel={
                    onFilters
                      ? (channelId) => {
                          updateFilter({ channel: channelId, source: null, preset: 'all' });
                          onClosePeekDrawer();
                        }
                      : undefined
                  }
                />
              </ScrollArea>
            </SheetContent>
          )}
        </Sheet>
      ) : (
        selectedEntry && (
          <aside aria-label="快速预览">
            <Card className="rounded-[20px]">
              <CardContent className="p-5">
                <QuickPeekBody
                  item={selectedEntry.item}
                  genome={selectedEntry.genome}
                  now={now}
                  saved={Boolean(savedIds?.has(selectedEntry.item.id))}
                  onToggleSave={onToggleSave}
                  onSelectChannel={onFilters ? (channelId) => updateFilter({ channel: channelId, source: null, preset: 'all' }) : undefined}
                />
              </CardContent>
            </Card>
          </aside>
        )
      )}
    </div>
  );
}
