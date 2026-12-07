'use client';

import { ArrowUpRight, Bookmark, Check, Copy, Layers, MessageSquare, Pin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { toast } from 'sonner';
import type { FeedCluster, FeedItem, StorySummary } from '#shared';
import { cn } from '@/lib/utils';
import { formatCount, timeAgo } from '../../lib/format.ts';
import { SEVERITY_LABELS, topicLabel } from '../../lib/labels.ts';
import { SIGNAL_SPECIES_META } from '../../lib/specimen.ts';
import type { SignalSpecies, SpecimenGenome, SpecimenResonanceItem } from '../../lib/specimen.ts';

/* ============================================================================
 * 信号卡片：一套骨架 + 按“物种”换一条真实数据的识别行。
 *   头部   物种标签 · 频道 · 相对时间
 *   识别行 漏洞=编号+风险灯条 / 仓库=坐标+复制 / 论文=arXiv 编号 / 讨论=作者+热度
 *   标题   15px，最多 3 行
 *   摘要   13px，最多 2 行
 *   底部   技术标签 · 热度 · 讨论 · 跨源印证
 * 物种只决定一个图标、一种强调色和那一条识别行；不再有装饰性网格、灯带、徽章等占位图形。
 * ========================================================================== */

export function scoreLabel(item: Pick<FeedItem, 'score' | 'source'>): string | null {
  if (item.score === null) return null;
  if (item.source === 'github') return `★ +${formatCount(item.score)} 今日`;
  return item.source === 'papers' ? `♥ ${formatCount(item.score)}` : `▲ ${formatCount(item.score)}`;
}

const SPECIES_DOT: Record<SignalSpecies, string> = {
  advisory: 'bg-red-500/80',
  repo: 'bg-emerald-600/80',
  paper: 'bg-violet-500/80',
  discussion: 'bg-amber-600/80',
  essay: 'bg-zinc-500/75',
};

function SpeciesTag({ species }: { species: SignalSpecies }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
      <span className={cn('size-[5px] rounded-full', SPECIES_DOT[species])} aria-hidden="true" />
      {SIGNAL_SPECIES_META[species].shortLabel}
    </span>
  );
}

export function SpeciesDot({ species, className }: { species: SignalSpecies; className?: string }) {
  return <span className={cn('inline-block size-1.5 shrink-0 rounded-full', SPECIES_DOT[species], className)} title={SIGNAL_SPECIES_META[species].shortLabel} aria-hidden="true" />;
}

/** 右上角悬停浮现的圆形收藏按钮（键盘聚焦时也会显示）。 */
export function TileSaveButton({ item, saved, onToggleSave }: { item: FeedItem; saved: boolean; onToggleSave?: (item: FeedItem) => void }) {
  if (!onToggleSave) return null;
  return (
    <button
      type="button"
      className={cn(
        'absolute top-3 right-3 z-20 grid size-7 place-items-center rounded-full transition-all duration-200 hover:scale-105 active:scale-95',
        saved
          ? 'bg-[var(--signal)] text-white opacity-100'
          : 'bg-background/90 text-muted-foreground opacity-0 shadow-xs ring-1 ring-border group-hover/tile:opacity-100 hover:text-foreground focus-visible:opacity-100',
      )}
      onClick={(e) => {
        e.stopPropagation();
        onToggleSave(item);
      }}
      aria-label={saved ? `取消收藏：${item.title}` : `收藏：${item.title}`}
      aria-pressed={saved}
    >
      <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  );
}

/** 一键复制开源仓库坐标。 */
export function CopyRepoButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    navigator.clipboard?.writeText(slug).then(
      () => {
        setCopied(true);
        toast(`已复制仓库坐标：${slug}`);
        setTimeout(() => setCopied(false), 1600);
      },
      () => toast(slug),
    );
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`复制仓库坐标 ${slug}`}
      aria-label={`复制仓库坐标 ${slug}`}
      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-[var(--wash)] hover:text-foreground"
    >
      {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
      <span>{copied ? '已复制' : '复制'}</span>
    </button>
  );
}

/** 跨源叠纸：确有其他信源报道同一件事时，在卡片下方叠放 1–2 层纸张。 */
export function ResonanceDeck({ resonanceCount, children }: { resonanceCount: number; children: ReactNode }) {
  if (resonanceCount <= 0) return <>{children}</>;
  return (
    <div className={cn('resonance-deck', resonanceCount >= 2 ? 'pb-3' : 'pb-2')} data-resonance-count={resonanceCount}>
      {children}
      <div className="resonance-sheet-1" aria-hidden="true" />
      {resonanceCount >= 2 && <div className="resonance-sheet-2" aria-hidden="true" />}
    </div>
  );
}

/** 跨源印证条（`+N 源` + 各关联信源链接）。 */
export function ResonanceStrip({ resonance }: { resonance: readonly SpecimenResonanceItem[] }) {
  if (resonance.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="inline-flex h-5 items-center gap-1 rounded-full bg-foreground px-1.5 font-mono font-semibold text-background">
        <Layers className="size-3" aria-hidden="true" />+{resonance.length} 源
      </span>
      {resonance.map((rel) =>
        rel.href ? (
          <a
            key={rel.id}
            className="truncate text-[var(--signal)] hover:underline"
            href={rel.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            {rel.label}
          </a>
        ) : (
          <span key={rel.id} className="truncate text-muted-foreground">
            {rel.label}
          </span>
        ),
      )}
    </div>
  );
}

/** 10 格克制单色刻度条。仅用原文 CVSS 或在野标记点亮；告别红黄绿彩虹灯带。 */
export function CvssLedGauge({ ticks, cvss, inTheWild }: { ticks: number; cvss: number | null; inTheWild: boolean }) {
  if (ticks <= 0) return null;
  const label = cvss !== null ? `CVSS ${cvss.toFixed(1)}` : inTheWild ? '在野利用' : ticks >= 10 ? '严重' : ticks >= 8 ? '高危' : ticks >= 5 ? '中危' : '低危';
  const critical = inTheWild || ticks >= 9;
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      <div className="grid w-20 grid-cols-10 gap-[2px]">
        {Array.from({ length: 10 }, (_, idx) => (
          <span
            key={idx}
            className={cn('h-1 rounded-[1px]', idx >= ticks ? 'bg-foreground/10' : critical ? 'bg-red-500/80' : 'bg-foreground/60')}
          />
        ))}
      </div>
      <span className={cn('font-mono text-[11px] font-medium tabular-nums', critical ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>{label}</span>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: FeedItem['severity'] }) {
  if (!severity) return null;
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-full px-1.5 text-[11px] font-semibold',
        severity === 'critical' ? 'bg-destructive/12 text-destructive' : 'bg-[var(--warn-soft)] text-[var(--warn)]',
      )}
      data-severity={severity}
    >
      {SEVERITY_LABELS[severity]}
    </span>
  );
}

function NewBadge() {
  return <span className="feed-new mr-1.5 inline-block rounded-full bg-[var(--signal)] px-1.5 py-px align-[2px] font-mono text-[10px] font-semibold text-white">NEW</span>;
}

/** 物种识别行：只放能从数据里拿到的东西，拿不到就不渲染。 */
function IdentityLine({ genome, author, score, date }: { genome: SpecimenGenome; author?: string | null; score?: string | null; date?: string }) {
  switch (genome.species) {
    case 'advisory': {
      const hasSerial = /^(CVE|GHSA)-/i.test(genome.serialCode);
      if (!hasSerial && !genome.inTheWild && genome.dangerTicks === 0) return null;
      return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {hasSerial && <span className="font-mono text-[12px] font-semibold text-foreground">{genome.serialCode}</span>}
          {genome.inTheWild && <span className="rounded-full bg-red-500/12 px-1.5 py-px font-mono text-[10.5px] font-bold text-red-600 dark:text-red-400">KEV</span>}
          <CvssLedGauge ticks={genome.dangerTicks} cvss={genome.cvss} inTheWild={genome.inTheWild} />
        </div>
      );
    }
    case 'repo':
      if (!genome.repoSlug) return null;
      return (
        <div className="layer-well flex min-w-0 items-center justify-between gap-2 rounded-lg py-0.5 pr-1 pl-2.5">
          <span className="truncate font-mono text-[11.5px] font-medium text-foreground">{genome.repoSlug}</span>
          <CopyRepoButton slug={genome.repoSlug} />
        </div>
      );
    case 'paper':
      if (!genome.arxivId) return null;
      return <span className="font-mono text-[12px] font-medium text-violet-700 dark:text-violet-400">arXiv:{genome.arxivId}</span>;
    case 'discussion': {
      const handle = author ? (author.startsWith('@') ? author : `@${author}`) : genome.authorHandle;
      if (!handle && !score) return null;
      return (
        <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
          {handle && <span className="font-mono">{handle}</span>}
          {score && <span className="font-mono font-semibold text-foreground">{score}</span>}
          {date && <span className="font-mono">{date}</span>}
        </div>
      );
    }
    default:
      return null;
  }
}

function cardClass(isSelected: boolean, clickable: boolean) {
  return cn(
    'specimen-tile layer-card group/tile relative flex flex-col gap-2.5 p-4 text-card-foreground hover:shadow-[var(--layer-1-shadow),0_14px_30px_-10px_rgba(0,0,0,0.1)]',
    clickable && 'cursor-pointer',
    isSelected && 'ring-2 ring-[var(--signal)] ring-inset',
  );
}

function UrgentAccentBar({ show }: { show: boolean }) {
  if (!show) return null;
  return <span className="pointer-events-none absolute top-4 bottom-4 left-0 w-[2px] rounded-r-full bg-red-500/75" aria-hidden="true" />;
}

export interface FeedSignalCardProps {
  item: FeedCluster;
  genome: SpecimenGenome;
  now: number;
  isNew: boolean;
  isPinned: boolean;
  isSelected: boolean;
  saved: boolean;
  onSelect?: (id: string) => void;
  onToggleSave?: (item: FeedItem) => void;
  onSelectChannel?: (channelId: string) => void;
}

function ChannelLabel({ item, isPinned, onSelectChannel }: Pick<FeedSignalCardProps, 'item' | 'isPinned' | 'onSelectChannel'>) {
  const inner = (
    <>
      {isPinned && <Pin className="size-3 shrink-0 text-[var(--signal)]" aria-hidden="true" />}
      <span className="truncate">{item.channelName}</span>
    </>
  );
  if (!onSelectChannel) return <span className="inline-flex min-w-0 items-center gap-1">{inner}</span>;
  return (
    <button
      type="button"
      className="inline-flex min-w-0 items-center gap-1 hover:text-foreground hover:underline"
      onClick={(e) => {
        e.stopPropagation();
        onSelectChannel(item.channel);
      }}
      title={`只看「${item.channelName}」`}
    >
      {inner}
    </button>
  );
}

/** 实时信源卡片（网格模式）。每张卡片只有 1 个主链接 target="_blank"，外加可选讨论链接与跨源链接。 */
export function FeedSignalCard({ item, genome, now, isNew, isPinned, isSelected, saved, onSelect, onToggleSave, onSelectChannel }: FeedSignalCardProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isSelected) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [isSelected]);

  const score = scoreLabel(item);
  const tags = genome.chips.slice(0, 3);
  return (
    <ResonanceDeck resonanceCount={genome.resonance.length}>
      <article
        ref={ref}
        data-species={genome.species}
        onClick={onSelect ? () => onSelect(item.id) : undefined}
        className={cardClass(isSelected, Boolean(onSelect))}
      >
        <UrgentAccentBar show={genome.inTheWild || item.severity === 'critical'} />
        <TileSaveButton item={item} saved={saved} onToggleSave={onToggleSave} />

        <header className="flex min-w-0 items-center gap-2 pr-8 text-[11.5px] text-muted-foreground">
          <SpeciesTag species={genome.species} />
          <span className="text-foreground/20" aria-hidden="true">
            ·
          </span>
          <ChannelLabel item={item} isPinned={isPinned} onSelectChannel={onSelectChannel} />
          <time className="ml-auto shrink-0 font-mono text-[11px] tabular-nums" dateTime={item.publishedAt} title={item.publishedAt}>
            {timeAgo(item.publishedAt, now)}
          </time>
        </header>

        <IdentityLine genome={genome} author={item.author} score={genome.species === 'discussion' ? score : null} />

        <h3 className="line-clamp-3 text-[14.5px] leading-[1.54] font-semibold tracking-[-0.018em] text-foreground">
          <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="transition-colors hover:text-[var(--signal)]">
            {isNew && <NewBadge />}
            {item.title}
          </a>
        </h3>

        {item.summary && <p className="line-clamp-2 text-[12.5px] leading-[1.64] text-muted-foreground">{item.summary}</p>}

        {(tags.length > 0 || item.severity || (score && genome.species !== 'discussion') || item.discussionUrl) && (
          <footer className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-0.5 text-[11px] text-muted-foreground">
            <SeverityBadge severity={item.severity} />
            {tags.map((tag) => (
              <span key={tag} className="rounded-md bg-[var(--wash)] px-1.5 py-0.5 font-mono text-[10.5px]">
                {tag}
              </span>
            ))}
            <span className="ml-auto flex items-center gap-2.5 tabular-nums">
              {score && genome.species !== 'discussion' && <span className="font-mono font-semibold text-foreground/85">{score}</span>}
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
            </span>
          </footer>
        )}

        <ResonanceStrip resonance={genome.resonance} />
      </article>
    </ResonanceDeck>
  );
}

/** 实时信源紧凑行（列表模式）：一屏能扫 15–20 条。 */
export function FeedSignalRow({ item, genome, now, isNew, isPinned, isSelected, saved, onSelect, onToggleSave, onSelectChannel }: FeedSignalCardProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isSelected) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [isSelected]);

  const score = scoreLabel(item);
  return (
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
          {/^(CVE|GHSA)-/i.test(genome.serialCode) && <span className="font-mono">{genome.serialCode}</span>}
          {genome.repoSlug && genome.species === 'repo' && <span className="truncate font-mono">{genome.repoSlug}</span>}
          {genome.resonance.length > 0 && (
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-foreground/80">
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
          <span className="font-mono sm:hidden">{timeAgo(item.publishedAt, now)}</span>
        </div>
      </div>
      <div className="hidden items-center gap-3 font-mono text-[12px] text-muted-foreground sm:flex">
        {score && <span className="font-semibold text-foreground/85">{score}</span>}
        <time dateTime={item.publishedAt} title={item.publishedAt}>
          {timeAgo(item.publishedAt, now)}
        </time>
        {onToggleSave && (
          <button
            type="button"
            className={cn('grid size-7 place-items-center rounded-full transition-colors hover:bg-background', saved ? 'text-[var(--signal)]' : 'text-muted-foreground/60 hover:text-foreground')}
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
        <header className="flex min-w-0 items-center gap-2 text-[11.5px] text-muted-foreground">
          <SpeciesTag species={genome.species} />
          <span className="text-foreground/20" aria-hidden="true">
            ·
          </span>
          <span className="truncate">{topicLabel(story.topic)}</span>
          <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums">{story.date.slice(5)}</span>
        </header>

        <IdentityLine genome={genome} />

        <h3 className="line-clamp-3 text-[14.5px] leading-[1.54] font-semibold tracking-[-0.018em] text-foreground transition-colors group-hover/tile:text-[var(--signal)]">{story.title}</h3>

        {story.summary && <p className="line-clamp-2 text-[12.5px] leading-[1.64] text-muted-foreground">{story.summary}</p>}

        <footer className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-0.5 text-[11px] text-muted-foreground">
          {tags.map((tag) => (
            <span key={tag} className="rounded-md bg-[var(--wash)] px-1.5 py-0.5 font-mono text-[10.5px]">
              {tag}
            </span>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 font-medium text-foreground/70 transition-colors group-hover/tile:text-[var(--signal)]">
            阅读日报
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </span>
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
        <h3 className="line-clamp-2 text-[14px] leading-[1.5] font-medium text-foreground group-hover/tile:text-[var(--signal)] sm:line-clamp-1">{story.title}</h3>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
          <span>{SIGNAL_SPECIES_META[genome.species].shortLabel}</span>
          <span>{topicLabel(story.topic)}</span>
          {/^(CVE|GHSA)-/i.test(genome.serialCode) && <span className="font-mono">{genome.serialCode}</span>}
          <span className="font-mono sm:hidden">{story.date.slice(5)}</span>
        </div>
      </div>
      <span className="hidden font-mono text-[12px] text-muted-foreground sm:block">{story.date.slice(5)}</span>
    </div>
  );
}
