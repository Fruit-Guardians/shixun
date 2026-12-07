'use client';

import { ArrowUpRight, Bookmark, Copy, FileText } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import type { StorySummary } from '#shared';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { topicLabel } from '../lib/labels.ts';
import { analyzeStorySpecimen } from '../lib/specimen.ts';
import Highlight from './Highlight.tsx';

interface StoryCardProps {
  story: StorySummary;
  position: number;
  lead: boolean;
  query: string;
  saved: boolean;
  listMode?: boolean;
  showEditionMeta?: boolean;
  onToggleSave: (id: string) => void;
  onOpen: (reportId: string, storyIndex: number) => void;
}

export default function StoryCard({
  story,
  position,
  lead,
  query,
  saved,
  listMode = false,
  showEditionMeta = false,
  onToggleSave,
  onOpen,
}: StoryCardProps) {
  const open = () => onOpen(story.reportId, story.index);
  const spotlight = lead && !listMode;
  const genome = useMemo(() => analyzeStorySpecimen(story), [story]);

  const domainText = story.tags
    .slice(0, 2)
    .map((t) => (t === 'AI 与 Agent' ? 'AI' : t === '网络安全' ? '安全' : t))
    .join(' · ');

  const primarySerial =
    /^(CVE|GHSA)-/i.test(genome.serialCode)
      ? genome.serialCode
      : genome.arxivId
        ? `arXiv:${genome.arxivId}`
        : genome.repoSlug;

  const techNotes = genome.chips.filter((chip) => !story.tags.includes(chip)).slice(0, 3);
  const footerMeta = showEditionMeta
    ? `${story.date.slice(5).replace('-', '.')} · ${topicLabel(story.topic)}`
    : primarySerial
      ? null
      : techNotes.length > 0
        ? techNotes.join(' · ')
        : topicLabel(story.topic);

  const copyMarkdownSnippet = () => {
    const snippet = story.summary ? `### ${story.title}\n\n${story.summary}` : `### ${story.title}`;
    navigator.clipboard?.writeText(snippet).then(
      () => toast('已复制动态 Markdown 摘录'),
      () => toast(story.title),
    );
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <article
          className={cn(
            'group relative flex flex-col justify-between transition-all duration-200',
            listMode
              ? 'gap-1.5 border-b border-dashed border-[var(--line-strong)] px-5 py-3.5 last:border-b-0 hover:bg-[var(--wash)]'
              : cn(
                  'specimen-tile layer-card h-full gap-3.5 p-5 text-card-foreground hover:shadow-[inset_0_0_0_1px_rgba(22,22,21,0.16),0_12px_28px_-12px_rgba(22,22,21,0.1)] dark:hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18),0_14px_30px_-12px_rgba(0,0,0,0.6)]',
                  spotlight &&
                    'md:col-span-2 p-6 bg-gradient-to-br from-card via-card to-[var(--well)]/45',
                ),
          )}
        >
          <div className={cn('space-y-2.5', spotlight && 'space-y-3')}>
            {/* 统一克制的单色档案天头：无五颜六色圆点、无黑块贴纸 */}
            <div className="pointer-events-none relative z-10 flex min-h-6 items-center gap-2 text-[12px] text-muted-foreground">
              <span className="font-mono text-[11.5px] font-medium text-foreground/40 tabular-nums">
                #{String(position + 1).padStart(2, '0')}
              </span>

              {lead && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold tracking-[0.12em] text-[var(--signal)] uppercase">
                  <span className="size-1.5 rounded-full bg-[var(--signal)]" aria-hidden="true" />
                  HEADLINE
                </span>
              )}

              {domainText && (
                <>
                  <span className="text-foreground/18" aria-hidden="true">
                    /
                  </span>
                  <span className="truncate text-[12px] text-muted-foreground">{domainText}</span>
                </>
              )}

              <button
                type="button"
                className={cn(
                  'pointer-events-auto ml-auto grid size-6.5 shrink-0 place-items-center rounded-full transition-all',
                  saved
                    ? 'bg-[var(--signal-soft)] text-[var(--signal)] opacity-100'
                    : 'text-muted-foreground/60 opacity-0 group-hover:opacity-100 hover:bg-[var(--wash)] hover:text-foreground focus-visible:opacity-100',
                )}
                onClick={() => onToggleSave(story.id)}
                aria-label={saved ? `取消收藏：${story.title}` : `收藏：${story.title}`}
                aria-pressed={saved}
                title={saved ? '取消收藏' : '加入稍后阅读'}
              >
                <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} />
              </button>
            </div>

            {/* 标题与摘要：同一行所有卡片标题严格水平对齐，悬停保持深墨色不闪刺眼蓝 */}
            <button type="button" className="block w-full text-left after:absolute after:inset-0" onClick={open}>
              <h2
                className={cn(
                  'text-pretty font-semibold tracking-[-0.018em] text-foreground transition-colors',
                  listMode
                    ? 'text-[14.5px] leading-[1.48]'
                    : spotlight
                      ? 'max-w-2xl text-[20px] leading-[1.38] sm:text-[21px]'
                      : 'text-[15.5px] leading-[1.46]',
                )}
              >
                <Highlight text={story.title} query={query} />
              </h2>
              {story.summary && (
                <p
                  className={cn(
                    'mt-2 text-pretty text-muted-foreground',
                    listMode
                      ? 'line-clamp-1 text-[12.5px] leading-[1.6]'
                      : spotlight
                        ? 'max-w-2xl line-clamp-3 text-[13.75px] leading-[1.72]'
                        : 'line-clamp-2 text-[13px] leading-[1.68]',
                  )}
                >
                  <Highlight text={story.summary} query={query} />
                </p>
              )}
            </button>
          </div>

          {/* 严格对齐的底部细线标本栏：把 CVE / 技术词统一收拢到底栏，保证全行卡片底边与标题基线齐整 */}
          {!listMode ? (
            <div className="pointer-events-none relative z-10 mt-auto flex items-center justify-between gap-3 border-t border-black/[0.05] pt-3 font-mono text-[11px] text-muted-foreground/75 dark:border-white/[0.06]">
              <div className="flex min-w-0 items-center gap-2 truncate">
                {primarySerial ? (
                  <>
                    <span className="truncate font-semibold text-foreground/85">{primarySerial}</span>
                    {genome.inTheWild && (
                      <span className="shrink-0 rounded-[4px] bg-[var(--signal-soft)] px-1.5 py-px text-[10px] font-semibold text-[var(--signal)]">
                        KEV
                      </span>
                    )}
                    {techNotes.length > 0 && (
                      <span className="truncate text-muted-foreground/65">· {techNotes.slice(0, 2).join(' · ')}</span>
                    )}
                  </>
                ) : (
                  <span className="truncate tabular-nums">{footerMeta}</span>
                )}
              </div>
              <button
                type="button"
                className="pointer-events-auto inline-flex size-5 shrink-0 items-center justify-end text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                onClick={open}
                aria-label={`阅读：${story.title}`}
              >
                <ArrowUpRight className="size-3.5" />
              </button>
            </div>
          ) : (
            <button type="button" className="sr-only" onClick={open} aria-label={`阅读：${story.title}`}>
              阅读
            </button>
          )}
        </article>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuItem onSelect={open}>
          <FileText className="size-3.5" />
          <span>打开原文并定位</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={copyMarkdownSnippet}>
          <Copy className="size-3.5" />
          <span>复制 Markdown 摘录</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => onToggleSave(story.id)}>
          <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} />
          <span>{saved ? '取消收藏' : '加入稍后阅读'}</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
