import { ArrowRight, Bookmark } from 'lucide-react';
import type { StorySummary } from '#shared';
import { cn } from '@/lib/utils';
import { categoryColor, tagCode, topicLabel } from '../lib/labels.ts';
import Highlight from './Highlight.tsx';

interface StoryCardProps {
  story: StorySummary;
  position: number;
  lead: boolean;
  query: string;
  saved: boolean;
  listMode?: boolean;
  onToggleSave: (id: string) => void;
  onOpen: (reportId: string, storyIndex: number) => void;
}

export default function StoryCard({ story, position, lead, query, saved, listMode = false, onToggleSave, onOpen }: StoryCardProps) {
  const open = () => onOpen(story.reportId, story.index);
  const spotlight = lead && !listMode;

  return (
    <article
      className={cn(
        'group relative flex flex-col justify-between gap-4 transition-all duration-200',
        listMode
          ? 'border-b border-dashed border-[var(--line-strong)] px-5 py-4 last:border-b-0 hover:bg-[var(--wash)]'
          : spotlight
            ? 'specimen-tile mb-4 break-inside-avoid bg-[#131316] p-6 text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_rgba(0,0,0,0.2)] hover:shadow-[0_18px_38px_rgba(0,0,0,0.28)]'
            : 'specimen-tile layer-card mb-4 break-inside-avoid p-5 text-card-foreground hover:shadow-[0_16px_34px_-8px_rgba(0,0,0,0.1)]',
      )}
    >
      <div className="space-y-3">
        <div className="relative z-10 flex items-center gap-2 pointer-events-none">
          <span className={cn('font-mono text-xs tabular-nums', spotlight ? 'text-zinc-400' : 'text-muted-foreground')}>
            #{String(position + 1).padStart(2, '0')}
          </span>
          {lead && (
            <span
              className={cn(
                'inline-flex h-5 items-center rounded-full px-2.5 font-mono text-[10px] font-semibold tracking-wider uppercase',
                spotlight ? 'bg-[var(--signal)] text-white' : 'bg-foreground text-background',
              )}
            >
              HEADLINE
            </span>
          )}
          <div className="flex flex-wrap gap-1.5">
            {story.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="inline-flex h-5 items-center rounded-full px-2 text-[10.5px] font-semibold"
                style={
                  spotlight
                    ? { color: '#93c5fd', backgroundColor: 'rgba(59, 130, 246, 0.18)' }
                    : {
                        color: categoryColor(tag),
                        backgroundColor: `color-mix(in srgb, ${categoryColor(tag)} 11%, transparent)`,
                      }
                }
                title={tag}
              >
                {tagCode(tag)}
              </span>
            ))}
          </div>
          <button
            className={cn(
              'pointer-events-auto ml-auto inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] transition-colors',
              spotlight
                ? saved
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                : saved
                  ? 'bg-[var(--signal-soft)] text-[var(--signal)]'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
            onClick={() => onToggleSave(story.id)}
            aria-label={saved ? `取消收藏：${story.title}` : `收藏：${story.title}`}
            aria-pressed={saved}
          >
            <Bookmark className="size-3.5" fill={saved ? 'currentColor' : 'none'} />
            {saved ? '已收藏' : '收藏'}
          </button>
        </div>

        <button className="block w-full text-left after:absolute after:inset-0" onClick={open}>
          <h2
            className={cn(
              'leading-[1.48] font-bold tracking-[-0.02em] transition-colors',
              spotlight
                ? 'text-xl text-white group-hover:text-blue-300'
                : listMode
                  ? 'text-[15px] text-foreground group-hover:text-[var(--signal)]'
                  : 'text-[16.5px] text-foreground group-hover:text-[var(--signal)]',
            )}
          >
            <Highlight text={story.title} query={query} />
          </h2>
          <p
            className={cn(
              'mt-2 leading-[1.64]',
              listMode ? 'line-clamp-1 text-xs' : 'line-clamp-3 text-[13px]',
              spotlight ? 'max-w-3xl text-[13.5px] text-zinc-300' : 'text-muted-foreground',
            )}
          >
            <Highlight text={story.summary} query={query} />
          </p>
        </button>
      </div>

      <div
        className={cn(
          'relative z-10 flex items-center justify-between border-t border-dashed pt-3 text-xs pointer-events-none',
          spotlight ? 'border-white/15 text-zinc-400' : 'border-[var(--line-strong)] text-muted-foreground',
        )}
      >
        <span>
          {story.date} · {topicLabel(story.topic)}
        </span>
        <button
          className={cn(
            'pointer-events-auto inline-flex items-center gap-1 font-medium transition-transform group-hover:translate-x-0.5',
            spotlight ? 'text-blue-300' : 'text-[var(--signal)]',
          )}
          onClick={open}
          aria-label={`阅读：${story.title}`}
        >
          阅读全文
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </article>
  );
}
