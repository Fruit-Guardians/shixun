'use client';

import { AlertCircle, ArrowDown, ArrowLeft, ArrowRight, Check, Copy } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CATEGORIES, sectionsFor } from '#shared';
import type { Category, ReportSummary } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLocalStore } from '../hooks/useLocalStore.ts';
import type { ReportText } from '../hooks/useReportText.ts';
import { useReadingProgress } from '../hooks/useScroll.ts';
import { formatCount, readMinutes, tocLabel } from '../lib/format.ts';
import { topicLabel } from '../lib/labels.ts';
import { parseMarkdown } from '../lib/markdown.ts';
import { inlinePlainText } from '../lib/markdown-briefing.ts';
import { readerPrefsStore } from '../lib/preferences.ts';
import { ReaderSkeleton } from './EmptyState.tsx';
import Markdown from './Markdown.tsx';
import { ReaderMobileToc, ReaderSpineToc } from './reader/ReaderSpineToc.tsx';
import { READER_QUIET_BTN, ReaderToolbar } from './reader/ReaderToolbar.tsx';
import type { ReaderMode } from './reader/ReaderToolbar.tsx';

interface ReaderViewProps {
  report: ReportSummary;
  text: ReportText;
  downloadUrl: string;
  onBack: () => void;
  onCopyLink: (id: string) => void;
  onOpenVersions: () => void;
  prevReport?: ReportSummary;
  nextReport?: ReportSummary;
  onSelectReport?: (id: string) => void;
  savedStoryIds?: ReadonlySet<string>;
  onToggleSaveStory?: (storyId: string) => void;
}

export default function ReaderView({
  report,
  text,
  downloadUrl,
  onBack,
  onCopyLink,
  onOpenVersions,
  prevReport,
  nextReport,
  onSelectReport,
  savedStoryIds,
  onToggleSaveStory,
}: ReaderViewProps) {
  const content = useRef<HTMLElement>(null);
  const raw = text.status === 'ready' ? text.raw : '';
  const { bar, activeSection, activeStory, progressPercent } = useReadingProgress(content, raw);
  const sections = useMemo(() => sectionsFor(raw), [raw]);
  const prefs = useLocalStore(readerPrefsStore);
  const [mode, setMode] = useState<ReaderMode>('formatted');
  const [rawCopied, setRawCopied] = useState(false);
  const [focusState, setFocusState] = useState<{ reportId: string; category: Category | null }>({
    reportId: report.id,
    category: null,
  });
  const focusCategory = focusState.reportId === report.id ? focusState.category : null;

  const { domainCounts, storyTagsByIndex } = useMemo(() => {
    const counts = new Map<Category, number>();
    const tagMap = new Map<number, readonly string[]>();
    for (const story of report.stories) {
      tagMap.set(story.index, story.tags);
      for (const tag of story.tags) {
        const cat = tag as Category;
        if (CATEGORIES.includes(cat) && cat !== '全部') {
          counts.set(cat, (counts.get(cat) ?? 0) + 1);
        }
      }
    }
    const ordered = CATEGORIES.slice(1)
      .filter((c) => (counts.get(c) ?? 0) > 0)
      .map((c) => ({ category: c, count: counts.get(c)! }));
    return { domainCounts: ordered, storyTagsByIndex: tagMap };
  }, [report.stories]);

  const tenMinSection = useMemo(
    () => sections.find((s) => /^(?:如果我今天只有|只有\s*10\s*分钟)/.test(tocLabel(s.label))),
    [sections],
  );

  const leadingH1Subtitle = useMemo(() => {
    if (!raw) return null;
    const first = parseMarkdown(raw)[0];
    if (first?.type !== 'h1') return null;
    const plainH1 = inlinePlainText(first.nodes);
    return plainH1 && plainH1 !== report.title ? plainH1 : null;
  }, [raw, report.title]);

  const rawLines = useMemo(() => (mode === 'raw' && raw ? raw.replace(/\r\n/g, '\n').split('\n') : []), [mode, raw]);

  const copyRawMarkdown = () => {
    if (!raw) return;
    navigator.clipboard?.writeText(raw).then(() => {
      setRawCopied(true);
      toast('原文已复制');
      setTimeout(() => setRawCopied(false), 1800);
    });
  };

  return (
    <div className="mx-auto max-w-[980px] pt-1 pb-16">
      <div className="reading-progress" ref={bar} aria-hidden="true" />

      <ReaderToolbar
        ready={text.status === 'ready'}
        mode={mode}
        onModeChange={setMode}
        prefs={prefs}
        reportId={report.id}
        downloadUrl={downloadUrl}
        onBack={onBack}
        onCopyLink={onCopyLink}
        onOpenVersions={onOpenVersions}
      />

      {text.status === 'ready' && mode === 'formatted' && sections.length > 0 && (
        <ReaderMobileToc sections={sections} activeSection={activeSection} />
      )}

      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,680px)_200px] lg:justify-between">
        <article ref={content} className="min-w-0">
          <header className="mb-10 border-b border-foreground/12 pb-7">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11.5px] tracking-[0.02em] text-muted-foreground tabular-nums">
              <span>{report.date.replace(/-/g, '.')}</span>
              <span aria-hidden="true">·</span>
              <span>{topicLabel(report.topic)}</span>
              <span aria-hidden="true">·</span>
              <span>{report.stories.length} 则记录</span>
              <span aria-hidden="true">·</span>
              <span>约 {readMinutes(report.chars)} 分钟</span>
            </div>

            <h1 className="mt-3.5 text-[26px] leading-[1.24] font-bold tracking-[-0.028em] text-foreground sm:text-[32px]">
              {report.title}
            </h1>

            {leadingH1Subtitle && (
              <p className="mt-2.5 text-[14.5px] leading-[1.7] text-muted-foreground">{leadingH1Subtitle}</p>
            )}

            <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground/75">
              原文直出，未作删改；链接与技术结论请以作者一手出处为准（{report.source}）。
            </p>

            {mode === 'formatted' && (domainCounts.length > 1 || tenMinSection) && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[var(--line-strong)] pt-3.5">
                {domainCounts.length > 1 ? (
                  <div className="flex flex-wrap items-center gap-1" role="group" aria-label="按领域聚焦本期记录">
                    <span className="mr-1 font-mono text-[10.5px] text-muted-foreground/65">聚焦</span>
                    <button
                      type="button"
                      aria-pressed={focusCategory === null}
                      onClick={() => setFocusState({ reportId: report.id, category: null })}
                      className={cn(
                        'h-6 rounded px-2 font-mono text-[11px] transition-colors',
                        focusCategory === null
                          ? 'bg-foreground font-medium text-background'
                          : 'text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground',
                      )}
                    >
                      全部 {report.stories.length}
                    </button>
                    {domainCounts.map(({ category, count }) => {
                      const active = focusCategory === category;
                      return (
                        <button
                          key={category}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setFocusState({
                              reportId: report.id,
                              category: active ? null : category,
                            })
                          }
                          className={cn(
                            'h-6 rounded px-2 font-mono text-[11px] tabular-nums transition-colors',
                            active
                              ? 'bg-foreground font-medium text-background'
                              : 'text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground',
                          )}
                        >
                          {category} {count}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span />
                )}

                {tenMinSection && (
                  <button
                    type="button"
                    onClick={() => document.getElementById(tenMinSection.id)?.scrollIntoView({ behavior: 'smooth' })}
                    className="inline-flex h-6 items-center gap-1 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <span>10m 速览</span>
                    <ArrowDown className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </header>

          {text.status === 'ready' ? (
            mode === 'raw' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-dashed border-[var(--line-strong)] pb-2.5">
                  <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
                    {report.date}.md · {rawLines.length} 行 · {formatCount(report.chars)} 字符
                  </span>
                  <button type="button" onClick={copyRawMarkdown} className={READER_QUIET_BTN}>
                    {rawCopied ? <Check className="size-3 text-foreground" /> : <Copy className="size-3" />}
                    <span>{rawCopied ? '已复制' : '复制原文'}</span>
                  </button>
                </div>
                <div className="overflow-x-auto py-2 font-mono text-[12.5px] leading-[1.78]">
                  <ol className="space-y-0.5">
                    {rawLines.map((line, idx) => (
                      <li key={idx} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4">
                        <span className="text-right text-[11px] text-muted-foreground/45 tabular-nums select-none">{idx + 1}</span>
                        <span className="whitespace-pre-wrap break-words text-foreground/88">{line || '\u00A0'}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              <>
                <Markdown
                  raw={text.raw}
                  hideLeadingH1
                  font={prefs.font}
                  size={prefs.size}
                  reportId={report.id}
                  savedStoryIds={savedStoryIds}
                  onToggleSaveStory={onToggleSaveStory}
                  focusCategory={focusCategory}
                  storyTagsByIndex={storyTagsByIndex}
                />
                <div className="mt-14 border-t border-foreground/12 pt-8 text-center font-mono text-[11px] tracking-[0.24em] text-muted-foreground/65">
                  — 全文完 —
                </div>
              </>
            )
          ) : text.status === 'error' ? (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="size-4" />
              <AlertDescription className="flex items-center justify-between gap-2">
                <span>{text.message}</span>
                <Button variant="outline" size="xs" onClick={text.retry}>
                  重试
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <ReaderSkeleton />
          )}

          {onSelectReport && (prevReport || nextReport) && (
            <div className="mt-10 grid grid-cols-1 gap-6 border-t border-dashed border-[var(--line-strong)] pt-6 sm:grid-cols-2">
              {prevReport ? (
                <button
                  type="button"
                  onClick={() => onSelectReport(prevReport.id)}
                  className="group flex flex-col items-start gap-1 text-left"
                >
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground/75">
                    <ArrowLeft className="size-3 transition-transform group-hover:-translate-x-0.5" />
                    上一期 · {prevReport.date}
                  </span>
                  <span className="line-clamp-1 text-[13.5px] font-medium text-foreground/85 transition-colors group-hover:text-foreground">
                    {prevReport.title}
                  </span>
                </button>
              ) : (
                <div className="hidden sm:block" aria-hidden="true" />
              )}
              {nextReport && (
                <button
                  type="button"
                  onClick={() => onSelectReport(nextReport.id)}
                  className="group flex flex-col items-end gap-1 text-right"
                >
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground/75">
                    下一期 · {nextReport.date}
                    <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="line-clamp-1 text-[13.5px] font-medium text-foreground/85 transition-colors group-hover:text-foreground">
                    {nextReport.title}
                  </span>
                </button>
              )}
            </div>
          )}
        </article>

        <ReaderSpineToc
          reportId={report.id}
          chars={report.chars}
          stories={report.stories}
          sections={sections}
          activeSection={activeSection}
          activeStory={activeStory}
          progressPercent={progressPercent}
          mode={mode}
          onEnsureFormatted={() => setMode('formatted')}
        />
      </div>
    </div>
  );
}
