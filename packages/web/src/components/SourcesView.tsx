'use client';

import { AlertCircle, LayoutGrid, RefreshCw, Search, Table2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FEED_FAILURE_WARN_THRESHOLD, FEED_GROUPS } from '#shared';
import type { FeedChannelStatus, FeedSource } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import type { FeedChannelsState } from '../hooks/useFeedChannels.ts';
import { FEED_GROUP_LABELS } from '../lib/labels.ts';
import type { BatchChannelAction } from '../lib/preferences.ts';
import { FeedSkeleton } from './EmptyState.tsx';
import { SourceCard, cadenceLabel } from './sources/SourceCard.tsx';
import { SourcesTable } from './sources/SourcesTable.tsx';

export { cadenceLabel };

interface SourcesViewProps {
  sources: FeedChannelsState;
  onReload: () => void;
  onOpenSource: (source: FeedSource) => void;
  onOpenChannel?: (channelId: string) => void;
  onRefreshChannel?: (channelId: string) => Promise<void>;
  refreshingChannelId?: string | null;
  pinnedChannels?: ReadonlySet<string>;
  mutedChannels?: ReadonlySet<string>;
  onTogglePin?: (channelId: string) => void;
  onToggleMute?: (channelId: string) => void;
  onBatchChannels?: (channelIds: readonly string[], action: BatchChannelAction) => void;
}

type SourceFilter = 'all' | 'active24h' | 'error' | 'broken' | 'pinned' | 'muted';

function matchesSourceFilter(
  channel: FeedChannelStatus,
  filter: SourceFilter,
  now: number,
  pinnedChannels?: ReadonlySet<string>,
  mutedChannels?: ReadonlySet<string>,
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'active24h':
      return Boolean(channel.latestAt && now - Date.parse(channel.latestAt) <= 24 * 3600_000);
    case 'error':
      return channel.lastRunAt !== null && !channel.ok;
    case 'broken':
      return channel.consecutiveFailures >= FEED_FAILURE_WARN_THRESHOLD;
    case 'pinned':
      return Boolean(pinnedChannels?.has(channel.id));
    case 'muted':
      return Boolean(mutedChannels?.has(channel.id));
  }
}

/** 信息源目录（designeer.xyz 风格）：居中极简导语、单行胶囊筛选栏与三栏圆角卡片 / TanStack 多维排序表格视图。 */
export default function SourcesView({
  sources,
  onReload,
  onOpenSource,
  onOpenChannel,
  onRefreshChannel,
  refreshingChannelId,
  pinnedChannels,
  mutedChannels,
  onTogglePin,
  onToggleMute,
  onBatchChannels,
}: SourcesViewProps) {
  const { channels } = sources;
  const now = sources.loadedAt;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SourceFilter>('all');
  const [layout, setLayout] = useState<'cards' | 'table'>('cards');

  const healthy = channels.filter((c) => c.ok).length;
  const security = channels.filter((c) => c.source === 'security').length;
  const brokenCount = channels.filter((c) => c.consecutiveFailures >= FEED_FAILURE_WARN_THRESHOLD).length;
  const errorCount = channels.filter((c) => c.lastRunAt !== null && !c.ok).length;

  const filteredChannels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter((c) => {
      if (!matchesSourceFilter(c, filter, now, pinnedChannels, mutedChannels)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.homepage.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        FEED_GROUP_LABELS[c.group].toLowerCase().includes(q)
      );
    });
  }, [channels, filter, query, now, pinnedChannels, mutedChannels]);

  const groups = FEED_GROUPS.map((group) => ({ group, channels: filteredChannels.filter((c) => c.group === group) })).filter(
    (g) => g.channels.length > 0,
  );

  const filterPill = (id: SourceFilter, label: string) => (
    <button
      key={id}
      className={cn(
        'surface inline-flex h-[29px] items-center rounded-full px-3.5 text-[12.5px] font-medium',
        filter === id ? 'surface-primary' : 'surface-outline text-muted-foreground hover:text-foreground',
      )}
      aria-pressed={filter === id}
      onClick={() => setFilter(id)}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <header className="pt-2">
        <h1 className="font-[family-name:var(--display)] text-[20px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
          公开信息源目录
        </h1>
        <p className="mt-1 text-[13px] leading-[1.6] text-muted-foreground">
          {channels.length > 0 ? (
            <>
              已接入 <strong className="font-mono font-semibold text-foreground">{channels.length}</strong> 个频道（其中安全研究博客{' '}
              <strong className="font-mono font-semibold text-foreground">{security}</strong> 个），当前{' '}
              <strong className="font-mono font-semibold text-foreground">{healthy}</strong> 个抓取正常。
            </>
          ) : (
            '来自官方接口、RSS / Atom 或公开页面，零模型原样抓取，保留 30 天。'
          )}
        </p>
      </header>

      {sources.error && (
        <Alert variant="destructive" role="alert" className="rounded-2xl">
          <AlertCircle className="size-4" />
          <AlertDescription className="flex items-center justify-between gap-2">
            <span>{sources.error}</span>
            <Button variant="outline" size="xs" onClick={onReload}>
              重试
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {sources.status === 'loading' && channels.length === 0 && <FeedSkeleton />}

      {channels.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按健康状态筛选频道">
              {filterPill('all', `全部 (${channels.length})`)}
              {filterPill('active24h', '24h 有更新')}
              {filterPill('error', `抓取异常 (${errorCount})`)}
              {brokenCount > 0 && filterPill('broken', `持续故障 (${brokenCount})`)}
              {(pinnedChannels?.size ?? 0) > 0 && filterPill('pinned', `已置顶 (${pinnedChannels!.size})`)}
              {(mutedChannels?.size ?? 0) > 0 && filterPill('muted', `已静音 (${mutedChannels!.size})`)}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48 sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索频道或域名…"
                  aria-label="搜索信息源"
                  className="h-8 rounded-full pr-8 pl-8 text-xs"
                />
                {query && (
                  <button
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setQuery('')}
                    aria-label="清除搜索"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <ToggleGroup
                type="single"
                value={layout}
                onValueChange={(next) => next && setLayout(next as 'cards' | 'table')}
                aria-label="信息源视图"
                spacing={1}
                className="layer-well h-8 rounded-full p-1"
              >
                <ToggleGroupItem
                  value="cards"
                  aria-pressed={layout === 'cards'}
                  aria-label="卡片视图"
                  className={cn(
                    'inline-flex !size-6.5 items-center justify-center !rounded-full !px-0 transition-colors',
                    layout === 'cards'
                      ? 'surface surface-outline !bg-transparent text-foreground'
                      : '!bg-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <LayoutGrid className="size-3.5" />
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="table"
                  aria-pressed={layout === 'table'}
                  aria-label="表格视图"
                  className={cn(
                    'inline-flex !size-6.5 items-center justify-center !rounded-full !px-0 transition-colors',
                    layout === 'table'
                      ? 'surface surface-outline !bg-transparent text-foreground'
                      : '!bg-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Table2 className="size-3.5" />
                </ToggleGroupItem>
              </ToggleGroup>

              <button
                className="surface surface-outline inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-45"
                onClick={onReload}
                disabled={sources.status === 'loading'}
              >
                <RefreshCw className={cn('size-3', sources.status === 'loading' && 'animate-spin')} />
                刷新
              </button>
            </div>
          </div>

          {layout === 'cards' && (
            <nav className="flex flex-wrap gap-1.5" aria-label="信息源分组">
              {groups.map(({ group, channels: list }) => (
                <button
                  key={group}
                  className="surface surface-outline inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => document.getElementById(`sources-${group}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                >
                  {FEED_GROUP_LABELS[group]}
                  <span className="font-mono text-[10.5px] opacity-70">{list.length}</span>
                </button>
              ))}
            </nav>
          )}

          {groups.length === 0 ? (
            <div className="layer-well rounded-[20px] py-14 text-center">
              <h2 className="text-base font-semibold">没有匹配的频道</h2>
              <p className="mt-1 text-sm text-muted-foreground">试试换个关键词或重置状态筛选。</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 rounded-full"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
              >
                查看全部频道
              </Button>
            </div>
          ) : layout === 'table' ? (
            <SourcesTable
              channels={filteredChannels}
              now={now}
              pinnedChannels={pinnedChannels}
              mutedChannels={mutedChannels}
              refreshingChannelId={refreshingChannelId}
              onOpenChannel={onOpenChannel}
              onTogglePin={onTogglePin}
              onToggleMute={onToggleMute}
              onBatchChannels={onBatchChannels}
              onRefreshChannel={onRefreshChannel}
            />
          ) : (
            <div className="space-y-8">
              {groups.map(({ group, channels: list }) => (
                <section className="scroll-mt-20 space-y-3.5" key={group} id={`sources-${group}`} aria-labelledby={`sources-${group}-title`}>
                  <div className="flex items-center gap-2.5">
                    <h2 id={`sources-${group}-title`} className="text-sm font-semibold tracking-tight text-foreground">
                      {FEED_GROUP_LABELS[group]}
                    </h2>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">{list.length}</span>
                    <div className="h-px flex-1 border-t border-dashed border-[var(--line-strong)]" />
                  </div>
                  <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                    {list.map((channel) => (
                      <SourceCard
                        key={channel.id}
                        channel={channel}
                        now={now}
                        onOpenSource={onOpenSource}
                        onOpenChannel={onOpenChannel}
                        onRefreshChannel={onRefreshChannel}
                        refreshing={refreshingChannelId === channel.id}
                        pinned={Boolean(pinnedChannels?.has(channel.id))}
                        muted={Boolean(mutedChannels?.has(channel.id))}
                        onTogglePin={onTogglePin}
                        onToggleMute={onToggleMute}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[var(--line-strong)] pt-5 pb-8 text-xs text-muted-foreground">
        <span>拾讯 · 共接入 {channels.length} 个公开频道</span>
        <span>想加新的来源？在仓库提 issue 或改 packages/api/src/feeds/channels.ts</span>
      </footer>
    </div>
  );
}
