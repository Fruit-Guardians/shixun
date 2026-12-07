'use client';

import { ArrowUpRight, Bookmark, Layers, MessageSquare } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { FeedCluster, FeedItem, StorySummary } from '#shared';
import { cn } from '@/lib/utils';
import { timeAgo } from '../../lib/format.ts';
import { topicLabel } from '../../lib/labels.ts';
import { SIGNAL_SPECIES_META } from '../../lib/specimen.ts';
import type { SpecimenGenome } from '../../lib/specimen.ts';
import {
  ChannelLabel,
  CopyRepoButton,
  CvssLedGauge,
  IdentityLine,
  NewBadge,
  ResonanceDeck,
  ResonanceStrip,
  SeverityBadge,
  SignalContextMenu,
  SpeciesDot,
  SpeciesTag,
  TileSaveButton,
  UrgentAccentBar,
  scoreLabel,
} from './SignalPrimitives.tsx';

export { CopyRepoButton, CvssLedGauge, SpeciesDot, scoreLabel };

function cardClass(isSelected: boolean, clickable: boolean) {
  return cn(
    'specimen-tile layer-card group/tile relative flex h-full flex-col justify-between gap-3.5 p-5 text-card-foreground hover:shadow-[inset_0_0_0_1px_rgba(22,22,21,0.16),0_12px_28px_-12px_rgba(22,22,21,0.1)] dark:hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18),0_14px_30px_-12px_rgba(0,0,0,0.6)]',
    clickable && 'cursor-pointer',
    isSelected && 'ring-1.5 ring-[var(--signal)] ring-inset',
  );
}

export interface FeedSignalCardProps {
  item: FeedCluster;
  genome: SpecimenGenome;
  now: number;
  isNew: boolean;
  isPinned: boolean;
  isMuted?: boolean;
  isSelected: boolean;
  saved: boolean;
  onSelect?: (id: string) => void;
  onToggleSave?: (item: FeedItem) => void;
  onSelectChannel?: (channelId: string) => void;
  onTogglePinChannel?: (channelId: string) => void;
  onToggleMuteChannel?: (channelId: string) => void;
}

/** 实时信源卡片（网格模式）。每张卡片只有 1 个主链接 target="_blank"，外加可选讨论链接与跨源链接。 */
export function FeedSignalCard({
  item,
  genome,
  now,
  isNew,
  isPinned,
  isMuted = false,
  isSelected,
  saved,
  onSelect,
  onToggleSave,
  onSelectChannel,
  onTogglePinChannel,
  onToggleMuteChannel,
}: FeedSignalCardProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isSelected) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [isSelected]);

  const score = scoreLabel(item);
  const tags = genome.chips.slice(0, 3);
  return (
    <ResonanceDeck resonanceCount={genome.resonance.length}>
      <SignalContextMenu
        item={item}
        genome={genome}
        saved={saved}
        isPinned={isPinned}
        isMuted={isMuted}
        onSelect={onSelect}
        onToggleSave={onToggleSave}
        onSelectChannel={onSelectChannel}
        onTogglePinChannel={onTogglePinChannel}
        onToggleMuteChannel={onToggleMuteChannel}
      >
        <article
          ref={ref}
          data-species={genome.species}
          onClick={onSelect ? () => onSelect(item.id) : undefined}
          className={cardClass(isSelected, Boolean(onSelect))}
        >
          <UrgentAccentBar show={genome.inTheWild || item.severity === 'critical'} />
          <TileSaveButton item={item} saved={saved} onToggleSave={onToggleSave} />

          <div className="space-y-2.5">
            <header className="flex min-w-0 items-center gap-2 pr-7 text-[11.5px] text-muted-foreground">
              <SpeciesTag species={genome.species} />
              <span className="text-foreground/18" aria-hidden="true">
                /
              </span>
              <ChannelLabel item={item} isPinned={isPinned} onSelectChannel={onSelectChannel} />
              <time className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground/75 tabular-nums" dateTime={item.publishedAt} title={item.publishedAt}>
                {timeAgo(item.publishedAt, now)}
              </time>
            </header>

            <h3 className="line-clamp-3 text-pretty text-[15.5px] leading-[1.46] font-semibold tracking-[-0.016em] text-foreground">
              <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="transition-colors">
                {isNew && <NewBadge />}
                {item.title}
              </a>
            </h3>

            {item.summary && <p className="line-clamp-2 text-pretty text-[13px] leading-[1.68] text-muted-foreground">{item.summary}</p>}
          </div>

          <div className="mt-auto space-y-2 border-t border-black/[0.05] pt-3 dark:border-white/[0.06]">
            <IdentityLine genome={genome} author={item.author} score={genome.species === 'discussion' ? score : null} />

            {(tags.length > 0 || item.severity || (score && genome.species !== 'discussion') || item.discussionUrl) && (
              <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground/75">
                <SeverityBadge severity={item.severity} />
                {tags.length > 0 && <span className="truncate">{tags.join(' · ')}</span>}
                <span className="ml-auto flex items-center gap-2.5 tabular-nums">
                  {score && genome.species !== 'discussion' && <span className="font-semibold text-foreground/85">{score}</span>}
                  {item.discussionUrl && (
                    <a
                      href={item.discussionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-sans text-[11.5px] hover:text-[var(--signal)] hover:underline"
                    >
                      <MessageSquare className="size-3" aria-hidden="true" />
                      讨论
                    </a>
                  )}
                </span>
              </footer>
            )}

            <ResonanceStrip resonance={genome.resonance} />
          </div>
        </article>
      </SignalContextMenu>
    </ResonanceDeck>
  );
}

/** 实时信源紧凑行（列表模式）：一屏能扫 15–20 条。 */
export function FeedSignalRow({
  item,
  genome,
  now,
  isNew,
  isPinned,
  isMuted = false,
  isSelected,
  saved,
  onSelect,
  onToggleSave,
  onSelectChannel,
  onTogglePinChannel,
  onToggleMuteChannel,
}: FeedSignalCardProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isSelected) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [isSelected]);

  const score = scoreLabel(item);
  return (
    <SignalContextMenu
      item={item}
      genome={genome}
      saved={saved}
      isPinned={isPinned}
      isMuted={isMuted}
      onSelect={onSelect}
      onToggleSave={onToggleSave}
      onSelectChannel={onSelectChannel}
      onTogglePinChannel={onTogglePinChannel}
      onToggleMuteChannel={onToggleMuteChannel}
    >
      <article
        ref={ref}
        data-species={genome.species}
        onClick={onSelect ? () => onSelect(item.id) : undefined}
        className={cn(
          'group/tile relative grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 border-b border-dashed border-[var(--line-strong)] px-4 py-3 transition-colors last:border-b-0 hover:bg-[var(--wash)] sm:grid-cols-[auto_minmax(0,1fr)_auto]',
          onSelect && 'cursor-pointer',
          isSelected && 'bg-[var(--signal-soft)]',
          (genome.inTheWild || item.severity === 'critical') && 'shadow-[inset_3px_0_0_0_rgb(239_68_68)]',
        )}
      >
        <SpeciesDot species={genome.species} className="translate-y-[-1px]" />
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[14px] leading-[1.5] font-medium text-foreground sm:line-clamp-1">
            <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="hover:text-[var(--signal)]">
              {isNew && <NewBadge />}
              {item.title}
            </a>
          </h3>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
            <ChannelLabel item={item} isPinned={isPinned} onSelectChannel={onSelectChannel} />
            <SeverityBadge severity={item.severity} />
            {/^(CVE|GHSA)-/i.test(genome.serialCode) && <span className="font-mono text-[11px]">{genome.serialCode}</span>}
            {genome.repoSlug && genome.species === 'repo' && <span className="truncate font-mono text-[11px]">{genome.repoSlug}</span>}
            {genome.resonance.length > 0 && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-foreground/80">
                <Layers className="size-3" aria-hidden="true" />+{genome.resonance.length} 源
              </span>
            )}
            {item.discussionUrl && (
              <a
                href={item.discussionUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 hover:text-[var(--signal)] hover:underline"
              >
                <MessageSquare className="size-3" aria-hidden="true" />
                讨论
              </a>
            )}
            <span className="font-mono text-[11px] sm:hidden">{timeAgo(item.publishedAt, now)}</span>
          </div>
        </div>
        <div className="hidden items-center gap-3 font-mono text-[11.5px] text-muted-foreground sm:flex">
          {score && <span className="font-semibold text-foreground/85">{score}</span>}
          <time dateTime={item.publishedAt} title={item.publishedAt}>
            {timeAgo(item.publishedAt, now)}
          </time>
          {onToggleSave && (
            <button
              type="button"
              className={cn(
                'grid size-7 place-items-center rounded-full transition-colors hover:bg-background',
                saved ? 'text-[var(--signal)]' : 'text-muted-foreground/60 hover:text-foreground',
              )}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(item);
              }}
              aria-label={saved ? `取消收藏：${item.title}` : `收藏：${item.title}`}
              aria-pressed={saved}
            >
              <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </article>
    </SignalContextMenu>
  );
}

/** 日报条目卡片：实时信源尚未抓取时的降级画廊。整张卡片点击后打开日报并定位到该条。 */
export function StorySignalCard({ story, genome, onOpen }: { story: StorySummary; genome: SpecimenGenome; onOpen: (reportId: string, storyIndex: number) => void }) {
  const open = () => onOpen(story.reportId, story.index);
  const tags = genome.chips.slice(0, 3);
  return (
    <ResonanceDeck resonanceCount={genome.resonance.length}>
      <div
        role="button"
        tabIndex={0}
        data-species={genome.species}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
          }
        }}
        className={cn(cardClass(false, true), 'text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--signal)] focus-visible:ring-inset')}
      >
        <UrgentAccentBar show={genome.inTheWild} />
        <div className="space-y-2.5">
          <header className="flex min-w-0 items-center gap-2 text-[11.5px] text-muted-foreground">
            <SpeciesTag species={genome.species} />
            <span className="text-foreground/18" aria-hidden="true">
              /
            </span>
            <span className="truncate">{topicLabel(story.topic)}</span>
            <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground/65 tabular-nums">
              {story.date.slice(5).replace('-', '.')}
            </span>
          </header>

          <h3 className="line-clamp-3 text-pretty text-[15.5px] leading-[1.46] font-semibold tracking-[-0.016em] text-foreground">
            {story.title}
          </h3>

          {story.summary && <p className="line-clamp-2 text-pretty text-[13px] leading-[1.68] text-muted-foreground">{story.summary}</p>}
        </div>

        <footer className="mt-auto flex items-center justify-between gap-2 border-t border-black/[0.05] pt-3 font-mono text-[11px] text-muted-foreground/75 dark:border-white/[0.06]">
          <span className="truncate">
            {/^(CVE|GHSA)-/i.test(genome.serialCode)
              ? `${genome.serialCode}${tags.length > 0 ? ` · ${tags.slice(0, 2).join(' · ')}` : ''}`
              : tags.length > 0
                ? tags.join(' · ')
                : SIGNAL_SPECIES_META[genome.species].shortLabel}
          </span>
          <ArrowUpRight
            className="size-3.5 shrink-0 text-muted-foreground/40 transition-all group-hover/tile:translate-x-0.5 group-hover/tile:-translate-y-0.5 group-hover/tile:text-foreground"
            aria-hidden="true"
          />
        </footer>
      </div>
    </ResonanceDeck>
  );
}

/** 日报条目紧凑行（列表模式下的降级画廊）。 */
export function StorySignalRow({ story, genome, onOpen }: { story: StorySummary; genome: SpecimenGenome; onOpen: (reportId: string, storyIndex: number) => void }) {
  const open = () => onOpen(story.reportId, story.index);
  return (
    <div
      role="button"
      tabIndex={0}
      data-species={genome.species}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
      className={cn(
        'group/tile grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 border-b border-dashed border-[var(--line-strong)] px-4 py-3 text-left outline-none last:border-b-0 hover:bg-[var(--wash)] focus-visible:bg-[var(--wash)] sm:grid-cols-[auto_minmax(0,1fr)_auto]',
        genome.inTheWild && 'shadow-[inset_3px_0_0_0_rgb(239_68_68)]',
      )}
    >
      <SpeciesDot species={genome.species} className="translate-y-[-1px]" />
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-[14px] leading-[1.5] font-medium text-foreground group-hover/tile:text-[var(--signal)] sm:line-clamp-1">
          {story.title}
        </h3>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
          <span>{SIGNAL_SPECIES_META[genome.species].shortLabel}</span>
          <span>{topicLabel(story.topic)}</span>
          {/^(CVE|GHSA)-/i.test(genome.serialCode) && <span className="font-mono text-[11px]">{genome.serialCode}</span>}
          <span className="font-mono text-[11px] sm:hidden">{story.date.slice(5).replace('-', '.')}</span>
        </div>
      </div>
      <span className="hidden font-mono text-[11.5px] text-muted-foreground sm:block">{story.date.slice(5).replace('-', '.')}</span>
    </div>
  );
}
