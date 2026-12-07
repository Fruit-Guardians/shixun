'use client';

import { ArrowUpRight, Bookmark, ChevronDown, ChevronUp, MessageSquare, X } from 'lucide-react';
import type { FeedCluster, FeedItem } from '#shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { timeAgo } from '../../lib/format.ts';
import { FEED_SOURCE_CODES, FEED_SOURCE_COLORS, SEVERITY_LABELS } from '../../lib/labels.ts';
import { SIGNAL_SPECIES_META } from '../../lib/specimen.ts';
import type { SpecimenGenome } from '../../lib/specimen.ts';
import { CopyRepoButton, CvssLedGauge, scoreLabel } from './SignalCard.tsx';

/** 快速预览：点击卡片或按 j/k 后在桌面分栏或移动底抽屉里展示条目详情。 */
export function QuickPeekBody({
  item,
  genome,
  now,
  saved,
  onToggleSave,
  onSelectChannel,
  onStep,
  onClose,
}: {
  item: FeedCluster;
  genome: SpecimenGenome;
  now: number;
  saved: boolean;
  onToggleSave?: (item: FeedItem) => void;
  onSelectChannel?: (channelId: string) => void;
  onStep?: (delta: 1 | -1) => void;
  onClose?: () => void;
}) {
  const score = scoreLabel(item);
  const speciesMeta = SIGNAL_SPECIES_META[genome.species];
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span
            className="inline-flex h-5 items-center rounded-full px-2 font-mono text-[10.5px] font-semibold"
            style={{
              color: FEED_SOURCE_COLORS[item.source],
              backgroundColor: `color-mix(in srgb, ${FEED_SOURCE_COLORS[item.source]} 12%, transparent)`,
            }}
          >
            {FEED_SOURCE_CODES[item.source]}
          </span>
          <span className="rounded-full bg-[var(--wash)] px-2 py-0.5 font-mono text-[10px] font-medium text-foreground/80">
            {speciesMeta.code} · {speciesMeta.shortLabel}
          </span>
          {onSelectChannel ? (
            <button className="font-medium text-foreground/85 hover:text-[var(--signal)] hover:underline" onClick={() => onSelectChannel(item.channel)}>
              {item.channelName}
            </button>
          ) : (
            <span className="font-medium text-foreground/85">{item.channelName}</span>
          )}
        </div>

        {(onStep || onClose) && (
          <div className="flex shrink-0 items-center gap-1">
            {onStep && (
              <>
                <button
                  type="button"
                  onClick={() => onStep(-1)}
                  aria-label="上一条信号 (k)"
                  title="上一条信号 (k)"
                  className="surface surface-outline grid size-6 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStep(1)}
                  aria-label="下一条信号 (j)"
                  title="下一条信号 (j)"
                  className="surface surface-outline grid size-6 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                >
                  <ChevronDown className="size-3.5" />
                </button>
              </>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="收起预览栏"
                title="收起预览栏 (Esc)"
                className="surface surface-outline grid size-6 place-items-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <h3 className="feed-peek-title text-[17.5px] leading-[1.45] font-bold tracking-[-0.02em] text-foreground">{item.title}</h3>

      {(genome.repoSlug || /^(CVE|GHSA)-/i.test(genome.serialCode) || genome.arxivId) && (
        <div className="layer-well flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
          {genome.repoSlug ? (
            <>
              <span className="truncate font-mono font-medium text-foreground">{genome.repoSlug}</span>
              <CopyRepoButton slug={genome.repoSlug} />
            </>
          ) : /^(CVE|GHSA)-/i.test(genome.serialCode) ? (
            <>
              <span className="font-mono font-semibold text-foreground">{genome.serialCode}</span>
              <CvssLedGauge ticks={genome.dangerTicks} cvss={genome.cvss} inTheWild={genome.inTheWild} />
            </>
          ) : (
            <span className="font-mono font-medium text-violet-700 dark:text-violet-400">arXiv:{genome.arxivId}</span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {item.severity && (
          <Badge variant={item.severity === 'critical' ? 'destructive' : 'secondary'} className="h-5 rounded-full px-2 text-[11px]">
            {SEVERITY_LABELS[item.severity]}
          </Badge>
        )}
        <time className="font-mono" dateTime={item.publishedAt} title={item.publishedAt}>
          {timeAgo(item.publishedAt, now)}
        </time>
        {item.author && <span>@{item.author}</span>}
        {score && <span className="font-mono font-semibold text-foreground">{score}</span>}
      </div>

      <Separator />

      {item.summary ? (
        <p className="text-sm leading-7 text-foreground/85">{item.summary}</p>
      ) : (
        <p className="text-sm leading-7 text-muted-foreground">该信源仅提供标题与原文链接，点击下方按钮直达原站阅读。</p>
      )}

      {(item.tags.length > 0 || genome.chips.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {[...new Set([...item.tags, ...genome.chips])].map((tag, i) => (
            <Badge variant="secondary" className="rounded-full text-xs font-normal" key={`${i}-${tag}`}>
              {tag}
            </Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <Button asChild size="sm" className="flex-1">
          <a href={item.url} target="_blank" rel="noopener noreferrer">
            打开原文
            <ArrowUpRight className="size-3.5" />
          </a>
        </Button>
        {item.discussionUrl && (
          <Button asChild variant="outline" size="sm" className="flex-1">
            <a href={item.discussionUrl} target="_blank" rel="noopener noreferrer">
              <MessageSquare className="size-3.5" />
              参与讨论
            </a>
          </Button>
        )}
        {onToggleSave && (
          <Button variant={saved ? 'default' : 'outline'} size="sm" onClick={() => onToggleSave(item)} aria-pressed={saved}>
            <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} />
            {saved ? '已收藏' : '收藏'}
          </Button>
        )}
      </div>

      {item.related.length > 0 && (
        <>
          <Separator />
          <div className="space-y-2">
            <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">同主题跨源报道 ({item.related.length})</h4>
            <div className="space-y-1.5">
              {item.related.map((rel) => (
                <a
                  key={rel.id}
                  href={rel.discussionUrl ?? rel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs text-[var(--signal)] hover:underline"
                >
                  <ArrowUpRight className="size-3 shrink-0" />
                  <span>{rel.channelName}</span>
                </a>
              ))}
            </div>
          </div>
        </>
      )}

      <div
        className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-dashed border-[var(--line-strong)] pt-3 font-mono text-[11px] text-muted-foreground"
        aria-hidden="true"
      >
        <span className="inline-flex items-center gap-1">
          <Kbd>j</Kbd>/<Kbd>k</Kbd> 切换
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>o</Kbd> 原文
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>s</Kbd> 收藏
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>Esc</Kbd> 收起
        </span>
      </div>
    </div>
  );
}
