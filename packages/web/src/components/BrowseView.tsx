'use client';

import { AlertCircle, ArrowRight, ArrowUpRight, Bookmark, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import type { RefObject } from 'react';
import type { Category, ReportSummary, SavedFeedItem, SyncState } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FEED_SOURCE_CODES, FEED_SOURCE_LABELS, SEVERITY_LABELS } from '../lib/labels.ts';
import type { Density } from '../lib/preferences.ts';
import type { BrowseModel } from '../lib/selectors.ts';
import type { BrowseState } from '../state/browse.ts';
import ArchiveList from './ArchiveList.tsx';
import { EmptyResults } from './EmptyState.tsx';
import { Hero } from './Hero.tsx';
import StoryCard from './StoryCard.tsx';
import { FilterRow, Toolbar } from './Toolbar.tsx';

interface BrowseViewProps {
  browse: BrowseState;
  model: BrowseModel;
  reports: ReportSummary[];
  sync: SyncState | null;
  hasDriveImports: boolean;
  error: string | null;
  searchDegraded: boolean;
  refreshing: boolean;
  density: Density;
  saved: ReadonlySet<string>;
  savedFeeds?: readonly SavedFeedItem[];
  onRemoveSavedFeed?: (id: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  onQuery: (query: string) => void;
  onCategory: (category: Category) => void;
  onEdition: (id: string) => void;
  onDensity: (density: Density) => void;
  onRefresh: () => void;
  onClearFilters: () => void;
  onNavigateToday?: () => void;
  onToggleSave: (storyId: string) => void;
  onOpenReport: (reportId: string, storyIndex?: number) => void;
  onOpenSync: () => void;
}

export default function BrowseView({
  browse,
  model,
  reports,
  sync,
  hasDriveImports,
  error,
  searchDegraded,
  refreshing,
  density,
  saved,
  savedFeeds = [],
  onRemoveSavedFeed,
  searchRef,
  onQuery,
  onCategory,
  onEdition,
  onDensity,
  onRefresh,
  onClearFilters,
  onNavigateToday,
  onToggleSave,
  onOpenReport,
  onOpenSync,
}: BrowseViewProps) {
  const { view, category, query } = browse;
  const { activeReport, filtered } = model;
  const [savedTab, setSavedTab] = useState<'feed' | 'stories'>('feed');
  const searching = query.trim() !== '';
  const showToday = view === 'today' && !searching;
  const showArchiveList = view === 'archive' && !searching;
  const showSavedFeeds = view === 'saved' && !searching && (savedTab === 'feed' || (saved.size === 0 && savedFeeds.length > 0));
  const totalSaved = saved.size + savedFeeds.length;

  const sectionTitle = searching ? '搜索结果' : view === 'archive' ? '全部日报' : view === 'saved' ? '稍后阅读' : '本期动态';

  const renderStory = (story: (typeof filtered)[number], i: number) => (
    <StoryCard
      key={story.id}
      story={story}
      position={i}
      lead={i === 0 && category === '全部' && !searching}
      query={query}
      saved={saved.has(story.id)}
      listMode={density === 'list'}
      showEditionMeta={searching || view === 'saved'}
      onToggleSave={onToggleSave}
      onOpen={onOpenReport}
    />
  );

  return (
    <div className="space-y-5">
      {showToday && (
        <Hero
          report={activeReport}
          hasDrive={hasDriveImports}
          storyCount={activeReport ? (model.storyCounts.get(activeReport.id) ?? 0) : 0}
          linkCount={activeReport?.links ?? 0}
          sync={sync}
          onRead={() => activeReport && onOpenReport(activeReport.id)}
          onOpenSync={onOpenSync}
        />
      )}

      {view === 'archive' && (
        <header className="pt-2">
          <h1 className="font-[family-name:var(--display)] text-[20px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
            日报归档
          </h1>
          <p className="mt-1 text-[13px] leading-[1.6] text-muted-foreground">
            共收录 <strong className="font-mono font-semibold text-foreground">{reports.length}</strong> 份简报，按内容日期与专题原样归档，支持历史版本逐行回溯。
          </p>
        </header>
      )}

      {view === 'saved' && (
        <header className="pt-2">
          <h1 className="font-[family-name:var(--display)] text-[20px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
            稍后阅读
          </h1>
          <p className="mt-1 text-[13px] leading-[1.6] text-muted-foreground">
            已在本机保存 <strong className="font-mono font-semibold text-foreground">{totalSaved}</strong> 条（一手信源 {savedFeeds.length} · 简报动态 {saved.size}），离线留存在当前浏览器。
          </p>
        </header>
      )}

      {view === 'saved' && !searching && (
        <Tabs value={showSavedFeeds ? 'feed' : 'stories'} onValueChange={(v) => setSavedTab(v as 'feed' | 'stories')}>
          <TabsList className="h-9">
            <TabsTrigger value="feed" className="px-3.5 text-xs">
              信源收藏 ({savedFeeds.length})
            </TabsTrigger>
            <TabsTrigger value="stories" className="px-3.5 text-xs">
              日报动态 ({saved.size})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="space-y-2.5">
        <Toolbar
          title={sectionTitle}
          count={showArchiveList ? reports.length : filtered.length}
          density={density}
          query={query}
          refreshing={refreshing}
          searchRef={searchRef}
          onDensity={onDensity}
          onQuery={onQuery}
          onRefresh={onRefresh}
        />

        {view !== 'archive' && !showSavedFeeds && (
          <FilterRow
            category={category}
            counts={model.counts}
            onCategory={onCategory}
            editions={showToday ? { reports, activeId: activeReport?.id ?? '', onChange: onEdition } : undefined}
          />
        )}
      </div>

      {searching && searchDegraded && (
        <Alert role="status">
          <AlertCircle className="size-4" />
          <AlertDescription>全文搜索暂时不可用，当前只匹配标题与摘要。</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription className="flex items-center justify-between gap-2">
            <span>{error}</span>
            <Button variant="outline" size="xs" onClick={onRefresh}>
              重试
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {showArchiveList ? (
        <ArchiveList reports={reports} storyCounts={model.storyCounts} onOpen={onOpenReport} />
      ) : showSavedFeeds ? (
        savedFeeds.length === 0 ? (
          <EmptyResults saved emptySaved onReset={onNavigateToday ?? onClearFilters} />
        ) : (
          <Card className="overflow-hidden rounded-[16px] py-0">
            <div className="divide-y divide-dashed divide-[var(--line-strong)]">
              {savedFeeds.map((item) => (
                <article className="flex items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-[var(--wash)]" key={item.id}>
                  <span
                    className="mt-0.5 inline-flex h-5 min-w-11 shrink-0 items-center justify-center rounded-[4px] bg-[var(--wash)] px-2 font-mono text-[10px] font-medium text-muted-foreground"
                    title={FEED_SOURCE_LABELS[item.source]}
                  >
                    {FEED_SOURCE_CODES[item.source]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <a
                        className="min-w-0 flex-1 text-[14px] leading-snug font-semibold text-foreground transition-colors hover:text-[var(--signal)]"
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {item.title}
                        <ArrowUpRight className="ml-1 inline size-3.5 align-[-2px] text-muted-foreground" aria-hidden="true" />
                      </a>
                      {onRemoveSavedFeed && (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="h-6 gap-1 rounded-full bg-[var(--signal-soft)] px-2.5 text-[11px] text-[var(--signal)] hover:bg-[var(--signal)]/15"
                          aria-pressed
                          onClick={() => onRemoveSavedFeed(item.id)}
                        >
                          <Bookmark className="size-3" fill="currentColor" />
                          已收藏
                        </Button>
                      )}
                    </div>
                    {item.summary && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      {item.severity && (
                        <Badge variant={item.severity === 'critical' ? 'destructive' : 'secondary'} data-severity={item.severity} className="h-4.5 px-1.5 text-[10.5px]">
                          {SEVERITY_LABELS[item.severity]}
                        </Badge>
                      )}
                      <span className="font-medium text-foreground/80">{item.channelName}</span>
                      {item.tags.map((tag, idx) => (
                        <Badge variant="outline" className="h-4.5 px-1.5 text-[10.5px] font-normal" key={`${idx}-${tag}`}>
                          {tag}
                        </Badge>
                      ))}
                      <time className="font-mono text-[11px] tabular-nums" dateTime={item.publishedAt}>
                        {item.publishedAt.slice(0, 10)}
                      </time>
                      {item.discussionUrl && (
                        <a className="inline-flex items-center gap-1 hover:text-[var(--signal)] hover:underline" href={item.discussionUrl} target="_blank" rel="noopener noreferrer">
                          <MessageSquare className="size-3" aria-hidden="true" />
                          讨论
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Card>
        )
      ) : (
        <>
          {density === 'list' ? (
            <div className="layer-card overflow-hidden rounded-[16px]">
              {filtered.map((story, i) => renderStory(story, i))}
            </div>
          ) : (
            <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((story, i) => renderStory(story, i))}
            </div>
          )}
          {filtered.length === 0 && (
            <EmptyResults
              saved={view === 'saved'}
              emptySaved={view === 'saved' && category === '全部' && !searching}
              onReset={view === 'saved' && category === '全部' && !searching && onNavigateToday ? onNavigateToday : onClearFilters}
            />
          )}
        </>
      )}

      {showToday && activeReport && (
        <Card className="py-0">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="space-y-0.5">
              <strong className="block text-sm font-semibold">不止这些动态，还有完整的观察与讨论。</strong>
              <span className="text-xs text-muted-foreground">博主追踪、开源项目、技术讨论与 10 分钟精选，都在原文里。</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => onOpenReport(activeReport.id)}>
              阅读完整原文
              <ArrowRight className="size-3.5" />
            </Button>
          </CardContent>
        </Card>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[var(--line-strong)] pt-5 pb-8 text-xs text-muted-foreground">
        <span>拾讯 · Daily Signal</span>
        <span>原文保留 · 技术判断以一手资料为准</span>
        <button className="inline-flex items-center gap-1 hover:text-foreground" onClick={onOpenSync}>
          数据与同步
          <ArrowUpRight className="size-3" />
        </button>
      </footer>
    </div>
  );
}
