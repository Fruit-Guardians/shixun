'use client';

import { ChevronDown } from 'lucide-react';
import type { Section, StorySummary } from '#shared';
import { cn } from '@/lib/utils';
import { formatCount, readMinutes, tocLabel } from '../../lib/format.ts';
import { reportHash } from '../../lib/route.ts';
import type { ReaderMode } from './ReaderToolbar.tsx';

/** 侧边窄目录里收起括号内的冗长时间窗注释，title 保留完整文字。 */
function tocShortLabel(label: string): string {
  const base = tocLabel(label).replace(/[（(][^）)]{5,}[）)]/g, '').trim();
  return base || tocLabel(label);
}

export function ReaderMobileToc({
  sections,
  activeSection,
}: {
  sections: readonly Section[];
  activeSection: string;
}) {
  return (
    <details className="group mb-7 border-b border-dashed border-[var(--line-strong)] pb-3 text-xs lg:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between text-muted-foreground hover:text-foreground">
        <span className="font-mono text-[11.5px]">目录 · {sections.length} 节</span>
        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-2.5 flex flex-col gap-1 pt-1">
        {sections.map((section, idx) => (
          <button
            key={section.id}
            type="button"
            className={cn(
              'flex items-baseline gap-2.5 py-1 text-left text-[12.5px] transition-colors',
              activeSection === section.id ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth' })}
          >
            <span className="font-mono text-[11px] opacity-55 tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
            <span>{tocShortLabel(section.label)}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

interface ReaderSpineTocProps {
  reportId: string;
  chars: number;
  stories: readonly StorySummary[];
  sections: readonly Section[];
  activeSection: string;
  activeStory: string;
  progressPercent: number;
  mode: ReaderMode;
  onEnsureFormatted: () => void;
}

/** 无边框浮动书脊索引：仅用 1px 竖线与纯墨色深浅表达当前位置，仅在阅读第 ① 章时展开动态子索引。 */
export function ReaderSpineToc({
  reportId,
  chars,
  stories,
  sections,
  activeSection,
  activeStory,
  progressPercent,
  mode,
  onEnsureFormatted,
}: ReaderSpineTocProps) {
  return (
    <aside className="toc window sticky top-[84px] hidden lg:block">
      <div className="mb-3 flex items-baseline justify-between font-mono text-[11px] text-muted-foreground/65 tabular-nums">
        <span>目录</span>
        <span>{progressPercent}%</span>
      </div>

      <nav className="flex flex-col border-l border-[var(--line-strong)]">
        {sections.map((section, idx) => {
          const isSectionActive = activeSection ? activeSection === section.id : idx === 0;
          return (
            <div key={section.id}>
              <a
                title={tocLabel(section.label)}
                className={cn(
                  '-ml-px flex items-baseline gap-2 border-l-[1.5px] py-1.5 pl-3.5 text-[12px] leading-snug transition-colors',
                  isSectionActive
                    ? 'border-foreground font-medium text-foreground'
                    : 'border-transparent text-muted-foreground/65 hover:text-foreground',
                )}
                href={`#${reportHash(reportId)}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (mode !== 'formatted') onEnsureFormatted();
                  setTimeout(() => document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth' }), 0);
                }}
              >
                <span className="shrink-0 font-mono text-[10px] opacity-55 tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                <span className="line-clamp-2 min-w-0 flex-1">{tocShortLabel(section.label)}</span>
              </a>

              {idx === 0 && isSectionActive && stories.length > 0 && mode === 'formatted' && (
                <div className="my-1 space-y-0.5 pl-6">
                  {stories.map((story) => {
                    const storyAnchor = `story-${story.index}`;
                    const isStoryActive = activeStory === storyAnchor;
                    return (
                      <button
                        key={story.id}
                        type="button"
                        title={story.title}
                        onClick={() => document.getElementById(storyAnchor)?.scrollIntoView({ behavior: 'smooth' })}
                        className={cn(
                          'flex w-full min-w-0 items-baseline gap-1.5 py-0.5 text-left text-[11px] leading-relaxed transition-colors',
                          isStoryActive ? 'font-medium text-foreground' : 'text-muted-foreground/55 hover:text-muted-foreground',
                        )}
                      >
                        <span className="shrink-0 font-mono text-[9.5px] opacity-55 tabular-nums">
                          {String(story.index + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate">{story.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="mt-4 pt-3 font-mono text-[10.5px] text-muted-foreground/55 tabular-nums">
        {formatCount(chars)} chars · ~{readMinutes(chars)} min
      </div>
    </aside>
  );
}
