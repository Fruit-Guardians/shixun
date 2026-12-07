'use client';

import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Eye,
  Filter,
  Layers,
  MessageSquare,
  Pin,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { toast } from 'sonner';
import type { FeedCluster, FeedItem } from '#shared';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { formatCount } from '../../lib/format.ts';
import { SEVERITY_LABELS } from '../../lib/labels.ts';
import { SIGNAL_SPECIES_META } from '../../lib/specimen.ts';
import type { SignalSpecies, SpecimenGenome, SpecimenResonanceItem } from '../../lib/specimen.ts';

export function scoreLabel(item: Pick<FeedItem, 'score' | 'source'>): string | null {
  if (item.score === null) return null;
  if (item.source === 'github') return `★ +${formatCount(item.score)} 今日`;
  return item.source === 'papers' ? `♥ ${formatCount(item.score)}` : `▲ ${formatCount(item.score)}`;
}

const SPECIES_DOT: Record<SignalSpecies, string> = {
  advisory: 'bg-[var(--signal)]',
  repo: 'bg-foreground/35',
  paper: 'bg-foreground/35',
  discussion: 'bg-foreground/35',
  essay: 'bg-foreground/35',
};

export function SpeciesTag({ species }: { species: SignalSpecies }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
      <span className={cn('size-[5px] rounded-full', SPECIES_DOT[species])} aria-hidden="true" />
      {SIGNAL_SPECIES_META[species].shortLabel}
    </span>
  );
}

export function SpeciesDot({ species, className }: { species: SignalSpecies; className?: string }) {
  return (
    <span
      className={cn('inline-block size-1.5 shrink-0 rounded-full', SPECIES_DOT[species], className)}
      title={SIGNAL_SPECIES_META[species].shortLabel}
      aria-hidden="true"
    />
  );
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
    <div className={cn('resonance-deck h-full', resonanceCount >= 2 ? 'pb-3' : 'pb-2')} data-resonance-count={resonanceCount}>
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
      <span className={cn('font-mono text-[11px] font-medium tabular-nums', critical ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
        {label}
      </span>
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: FeedItem['severity'] }) {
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

export function NewBadge() {
  return <span className="feed-new mr-1.5 inline-block rounded-full bg-[var(--signal)] px-1.5 py-px align-[2px] font-mono text-[10px] font-semibold text-white">NEW</span>;
}

/** 物种识别行：只放能从数据里拿到的东西，拿不到就不渲染。 */
export function IdentityLine({ genome, author, score, date }: { genome: SpecimenGenome; author?: string | null; score?: string | null; date?: string }) {
  switch (genome.species) {
    case 'advisory': {
      const hasSerial = /^(CVE|GHSA)-/i.test(genome.serialCode);
      if (!hasSerial && !genome.inTheWild && genome.dangerTicks === 0) return null;
      return (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          {hasSerial && <span className="font-mono text-[11.5px] font-semibold text-foreground/85">{genome.serialCode}</span>}
          {genome.inTheWild && (
            <span className="rounded-[4px] bg-[var(--signal-soft)] px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--signal)]">
              KEV
            </span>
          )}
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
      return <span className="font-mono text-[11.5px] font-medium text-muted-foreground">arXiv:{genome.arxivId}</span>;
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

export function UrgentAccentBar({ show }: { show: boolean }) {
  if (!show) return null;
  return <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--signal)]/80" aria-hidden="true" />;
}

export function ChannelLabel({
  item,
  isPinned,
  onSelectChannel,
}: {
  item: FeedCluster;
  isPinned: boolean;
  onSelectChannel?: (channelId: string) => void;
}) {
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

export interface SignalContextMenuProps {
  item: FeedCluster;
  genome: SpecimenGenome;
  saved: boolean;
  isPinned: boolean;
  isMuted?: boolean;
  onSelect?: (id: string) => void;
  onToggleSave?: (item: FeedItem) => void;
  onSelectChannel?: (channelId: string) => void;
  onTogglePinChannel?: (channelId: string) => void;
  onToggleMuteChannel?: (channelId: string) => void;
  children: ReactNode;
}

/** 标本右键菜单：保持卡片正面极简，同时提供复制 Markdown 引用、频道置顶/静音等高阶动作。 */
export function SignalContextMenu({
  item,
  genome,
  saved,
  isPinned,
  isMuted = false,
  onSelect,
  onToggleSave,
  onSelectChannel,
  onTogglePinChannel,
  onToggleMuteChannel,
  children,
}: SignalContextMenuProps) {
  const identifier =
    genome.repoSlug ?? (/^(CVE|GHSA)-/i.test(genome.serialCode) ? genome.serialCode : genome.arxivId ? `arXiv:${genome.arxivId}` : null);

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).then(
      () => toast(label),
      () => toast(value),
    );
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {onSelect && (
          <ContextMenuItem onSelect={() => onSelect(item.id)}>
            <Eye className="size-3.5" />
            <span>在预览栏检视</span>
          </ContextMenuItem>
        )}
        <ContextMenuItem onSelect={() => window.open(item.url, '_blank', 'noopener,noreferrer')}>
          <ArrowUpRight className="size-3.5" />
          <span>打开原文</span>
        </ContextMenuItem>
        {item.discussionUrl && (
          <ContextMenuItem onSelect={() => window.open(item.discussionUrl!, '_blank', 'noopener,noreferrer')}>
            <MessageSquare className="size-3.5" />
            <span>打开讨论区</span>
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => copyText(`[${item.title}](${item.url})`, '已复制 Markdown 引用')}>
          <Copy className="size-3.5" />
          <span>复制 Markdown 引用</span>
        </ContextMenuItem>
        {identifier && (
          <ContextMenuItem onSelect={() => copyText(identifier, `已复制标识：${identifier}`)}>
            <Copy className="size-3.5" />
            <span className="truncate font-mono text-xs">复制 {identifier}</span>
          </ContextMenuItem>
        )}
        {onToggleSave && (
          <ContextMenuItem onSelect={() => onToggleSave(item)}>
            <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} />
            <span>{saved ? '取消收藏' : '收藏到稍后阅读'}</span>
          </ContextMenuItem>
        )}
        {(onSelectChannel || onTogglePinChannel || onToggleMuteChannel) && <ContextMenuSeparator />}
        {onSelectChannel && (
          <ContextMenuItem onSelect={() => onSelectChannel(item.channel)}>
            <Filter className="size-3.5" />
            <span className="truncate">只看「{item.channelName}」</span>
          </ContextMenuItem>
        )}
        {onTogglePinChannel && (
          <ContextMenuItem onSelect={() => onTogglePinChannel(item.channel)}>
            <Pin className="size-3.5" />
            <span>{isPinned ? '取消置顶该频道' : '置顶该频道'}</span>
          </ContextMenuItem>
        )}
        {onToggleMuteChannel && (
          <ContextMenuItem variant={isMuted ? 'default' : 'destructive'} onSelect={() => onToggleMuteChannel(item.channel)}>
            <VolumeX className="size-3.5" />
            <span>{isMuted ? '取消静音该频道' : '静音该频道'}</span>
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
