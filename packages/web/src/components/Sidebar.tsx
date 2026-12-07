'use client';

import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  Layers,
  LayoutGrid,
  Pin,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { CATEGORIES, FEED_PRESETS } from '#shared';
import type { Category, FeedChannelStatus, FeedPreset, ReportSummary, SyncState } from '#shared';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import type { FeedFilters } from '../hooks/useFeed.ts';
import { CATEGORY_LABELS, FEED_PRESET_LABELS, SYNC_LABELS, categoryColor, topicLabel } from '../lib/labels.ts';
import type { View } from '../state/browse.ts';
import BrandMark from './BrandMark.tsx';

interface SidebarProps {
  view: View;
  reading: boolean;
  category: Category;
  counts: Record<Category, number>;
  recent: ReportSummary[];
  latestReport?: ReportSummary;
  sync: SyncState | null;
  onNavigate: (view: View) => void;
  onCategory: (category: Category) => void;
  onOpenReport?: (id: string) => void;
  onOpenSync: () => void;
  onCloseMobile?: () => void;
  feedFilters?: FeedFilters;
  feedChannels?: readonly FeedChannelStatus[];
  pinnedChannels?: ReadonlySet<string>;
  onFeedPreset?: (preset: FeedPreset) => void;
  onFeedChannel?: (channelId: string) => void;
  onQuickCritical?: () => void;
}

const BROWSE_ITEMS: readonly { view: View; label: string; Icon: typeof LayoutGrid }[] = [
  { view: 'feed', label: '发现信号', Icon: LayoutGrid },
  { view: 'today', label: '每日观察', Icon: Compass },
  { view: 'archive', label: '日报归档', Icon: Layers },
  { view: 'sources', label: '信息源库', Icon: Code2 },
  { view: 'saved', label: '稍后阅读', Icon: Bookmark },
];

export default function Sidebar({
  view,
  reading,
  category,
  counts,
  recent,
  latestReport,
  sync,
  onNavigate,
  onCategory,
  onOpenReport,
  onOpenSync,
  onCloseMobile,
  feedFilters,
  feedChannels = [],
  pinnedChannels,
  onFeedPreset,
  onFeedChannel,
  onQuickCritical,
}: SidebarProps) {
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  const isFeedContext = !reading && (view === 'feed' || view === 'sources');
  const pinnedList =
    pinnedChannels && pinnedChannels.size > 0
      ? [...pinnedChannels].map((id) => ({ id, name: feedChannels.find((c) => c.id === id)?.name ?? id }))
      : [];

  const slides = recent.length > 0 ? recent.slice(0, 4) : latestReport ? [latestReport] : [];
  const activeSlideIndex = slides.length > 0 ? slide % slides.length : 0;
  const featured = slides[activeSlideIndex];

  // Auto-advance bottom showcase card every 5.5s (pauses on hover, matching designeer.xyz)
  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const id = setInterval(() => {
      setSlide((s) => (s + 1) % slides.length);
    }, 5500);
    return () => clearInterval(id);
  }, [slides.length, paused]);

  const nav = (target: View) => {
    onNavigate(target);
    onCloseMobile?.();
  };

  const activeBrowseIdx = !reading ? BROWSE_ITEMS.findIndex((item) => item.view === view) : -1;

  const subItemClass = (active: boolean) =>
    cn(
      'flex h-[31px] w-full items-center gap-2.5 rounded-[9px] px-2.5 text-left text-[12.5px] transition-colors',
      active ? 'bg-[var(--wash)] font-medium text-foreground' : 'text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground',
    );

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Top Brand Cell — 52px matching Topbar with dreamy pixel-cloud orb */}
      <div className="flex h-[52px] shrink-0 items-center border-b border-dashed border-[var(--line-strong)] px-4">
        <button className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90" onClick={() => nav('feed')}>
          <BrandMark size={33} />
          <span className="font-[family-name:var(--display)] text-[17px] leading-none font-semibold tracking-[-0.01em] text-foreground">拾讯</span>
        </button>
      </div>

      <ScrollArea className="flex-1">
        {/* Borderless curated mission blurb */}
        <p className="px-4 pt-4 pb-2.5 text-[12px] leading-[1.58] text-muted-foreground">
          精选来自 <strong className="font-medium text-foreground">安全研究</strong>、
          <strong className="font-medium text-foreground">开源社区</strong>、AI 实验室与工程博客的一手技术信号目录。
        </p>

        <div className="space-y-4 px-2.5 pt-2 pb-4">
          {/* Browse with smooth sliding borderless background wash */}
          <section>
            <h3 className="px-2.5 pb-1.5 text-[11px] font-normal text-muted-foreground">浏览</h3>
            <div className="relative isolate flex flex-col gap-0.5">
              {activeBrowseIdx >= 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 left-0 -z-10 h-[31px] rounded-[9px] bg-[var(--wash)] transition-transform duration-200 ease-[var(--ease-surface)]"
                  style={{ transform: `translateY(${activeBrowseIdx * 33}px)` }}
                />
              )}
              {BROWSE_ITEMS.map(({ view: targetView, label, Icon }) => {
                const active = !reading && view === targetView;
                return (
                  <button
                    key={targetView}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group/nav flex h-[31px] w-full items-center gap-2.5 rounded-[9px] px-2.5 text-left text-[12.5px] transition-colors',
                      active ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                    onClick={() => nav(targetView)}
                  >
                    <Icon
                      className={cn(
                        'size-[15px] shrink-0 stroke-[1.55] transition-colors',
                        active ? 'text-foreground' : 'text-muted-foreground group-hover/nav:text-foreground',
                      )}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Folders / Collections */}
          <section className="space-y-0.5 pt-1">
            <button
              className="flex min-h-[30px] w-full items-center justify-between rounded-[9px] px-2.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              onClick={() => setFoldersOpen((v) => !v)}
            >
              <span>{isFeedContext ? '专题夹' : '关注领域'}</span>
              {foldersOpen ? <ChevronDown className="size-3.5 opacity-65" /> : <ChevronRight className="size-3.5 opacity-65" />}
            </button>

            {isFeedContext ? (
              <>
                {foldersOpen && onFeedPreset && (
                  <div className="space-y-0.5 pb-1">
                    {FEED_PRESETS.filter((p) => p !== 'all').map((preset) => {
                      const active =
                        view === 'feed' &&
                        feedFilters?.preset === preset &&
                        !feedFilters.source &&
                        !feedFilters.channel &&
                        !feedFilters.severity;
                      return (
                        <button
                          key={preset}
                          className={subItemClass(active)}
                          onClick={() => {
                            onFeedPreset(preset);
                            onCloseMobile?.();
                          }}
                        >
                          <span className="size-1.5 shrink-0 rounded-full bg-foreground/35" aria-hidden="true" />
                          <span className="truncate">{FEED_PRESET_LABELS[preset]}</span>
                        </button>
                      );
                    })}
                    {onQuickCritical && (
                      <button
                        className={subItemClass(view === 'feed' && feedFilters?.severity === 'critical' && feedFilters.range === '24h')}
                        onClick={() => {
                          onQuickCritical();
                          onCloseMobile?.();
                        }}
                      >
                        <ShieldAlert className="size-3.5 shrink-0 text-destructive" />
                        <span className="truncate">24h 严重 / KEV</span>
                      </button>
                    )}
                  </div>
                )}

                {pinnedList.map((ch) => (
                  <button
                    key={ch.id}
                    className={subItemClass(view === 'feed' && feedFilters?.channel === ch.id)}
                    onClick={() => {
                      onFeedChannel?.(ch.id);
                      onCloseMobile?.();
                    }}
                  >
                    <Pin className="size-3.5 shrink-0 text-[var(--signal)]" />
                    <span className="truncate">{ch.name}</span>
                  </button>
                ))}

                <button
                  className="flex h-[31px] w-full items-center gap-2.5 rounded-[9px] px-2.5 text-[12.5px] text-muted-foreground transition-colors hover:bg-[var(--wash)] hover:text-foreground"
                  onClick={() => nav('sources')}
                >
                  <Plus className="size-[15px] stroke-[1.5]" />
                  <span>管理频道夹</span>
                </button>
              </>
            ) : (
              <div className="space-y-0.5">
                {CATEGORIES.slice(1, foldersOpen ? undefined : 5).map((c) => (
                  <button
                    key={c}
                    className={subItemClass(!reading && category === c)}
                    onClick={() => {
                      onCategory(c);
                      onCloseMobile?.();
                    }}
                  >
                    <span className="tag-dot" style={{ '--tc': categoryColor(c) } as CSSProperties} />
                    <span className="flex-1 truncate">{CATEGORY_LABELS[c]}</span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">{counts[c] ?? 0}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </ScrollArea>

      {/* Bottom Auto-Rotating Showcase Card — 1:1 designeer.xyz */}
      <div
        className="mt-auto px-3 pt-2 pb-2.5"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="rounded-[14px] border border-black/[0.05] bg-black/[0.02] p-3.5 transition-colors hover:border-black/[0.085] hover:bg-black/[0.032] dark:border-white/[0.06] dark:bg-white/[0.025]">
          <div className="flex items-center gap-2.5">
            <span className="layer-card grid size-7 shrink-0 place-items-center rounded-[8px] font-mono text-[11.5px] font-semibold text-foreground tabular-nums">
              {featured ? featured.date.slice(8) : '日'}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12.5px] font-medium text-foreground">每日观察</p>
              <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                {featured ? `${featured.date} · ${topicLabel(featured.topic)}` : '每日观察'}
              </p>
            </div>
          </div>

          <p className="mt-2.5 line-clamp-3 min-h-[50px] text-[11.5px] leading-[1.55] text-muted-foreground">
            {featured?.stories[0]?.title
              ? `${featured.stories[0].title} 等 ${featured.stories.length} 则一手技术记录。`
              : '汇聚 AI、安全与开源社区每日高密度技术讨论，全文原样保留。'}
          </p>

          <button
            className="surface surface-outline mt-3 flex h-[29px] w-full items-center justify-center gap-1 rounded-full px-3 text-[11.5px] font-medium text-foreground"
            onClick={() => {
              if (featured && onOpenReport) onOpenReport(featured.id);
              else nav('today');
              onCloseMobile?.();
            }}
          >
            <span>阅读本期观察</span>
            <ArrowUpRight className="size-3 stroke-[1.6] text-muted-foreground" />
          </button>
        </div>

        {/* Carousel Pagination Dots (• ▬ • •) */}
        {slides.length > 1 && (
          <div className="mt-1.5 flex items-center justify-center" role="tablist" aria-label="近期日报切换">
            {slides.map((item, idx) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={idx === activeSlideIndex}
                aria-label={`切换到 ${item.date} ${topicLabel(item.topic)}`}
                onClick={() => setSlide(idx)}
                className="grid size-5 place-items-center"
              >
                <span
                  className={cn(
                    'block h-[5px] rounded-full transition-all duration-300',
                    idx === activeSlideIndex ? 'w-3.5 bg-foreground' : 'w-[5px] bg-muted-foreground/35 hover:bg-muted-foreground/60',
                  )}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Colophon with dashed drafting divider & crisp JetBrains Mono credit */}
      <div className="border-t border-dashed border-[var(--line-strong)] px-4 py-2.5 font-mono text-[10.5px] leading-[1.45] text-muted-foreground">
        <div className="text-foreground/75">拾讯 · DAILY SIGNAL</div>
        <div className="mt-0.5 flex items-center justify-between gap-2 whitespace-nowrap">
          <span>© 2026 SHIXUN</span>
          <button
            className="inline-flex shrink-0 items-center gap-1 text-[10px] underline-offset-2 hover:text-foreground hover:underline"
            title={sync ? SYNC_LABELS[sync.state] : '同步设置'}
            onClick={() => {
              onOpenSync();
              onCloseMobile?.();
            }}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                sync?.state === 'active' ? 'bg-emerald-500' : sync?.state === 'attention' ? 'bg-destructive' : 'bg-amber-500',
              )}
              aria-hidden="true"
            />
            <span>同步</span>
          </button>
        </div>
      </div>
    </div>
  );
}
