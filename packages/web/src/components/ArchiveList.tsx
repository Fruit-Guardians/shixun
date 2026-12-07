'use client';

import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TOPICS } from '#shared';
import type { ReportSummary, ReportTopic } from '#shared';
import { cn } from '@/lib/utils';
import { formatCount, readMinutes } from '../lib/format.ts';
import { topicEyebrow, topicLabel } from '../lib/labels.ts';
import ArchiveCalendar from './ArchiveCalendar.tsx';

interface ArchiveListProps {
  reports: ReportSummary[];
  storyCounts: ReadonlyMap<string, number>;
  onOpen: (id: string) => void;
}

/** 社论归档列表：支持专题筛选、瑞士刊期日历跳选与跨月分组索引。 */
export default function ArchiveList({ reports, storyCounts, onOpen }: ArchiveListProps) {
  const [topicFilter, setTopicFilter] = useState<ReportTopic | 'all'>('all');

  const topicCounts = useMemo(() => {
    const counts = new Map<ReportTopic, number>();
    for (const r of reports) {
      counts.set(r.topic, (counts.get(r.topic) ?? 0) + 1);
    }
    return counts;
  }, [reports]);

  const filtered = useMemo(
    () => (topicFilter === 'all' ? reports : reports.filter((r) => r.topic === topicFilter)),
    [reports, topicFilter],
  );

  const monthGroups = useMemo(() => {
    const groups: { month: string; items: ReportSummary[] }[] = [];
    for (const r of filtered) {
      const month = r.date.slice(0, 7).replace('-', '.');
      const last = groups[groups.length - 1];
      if (last && last.month === month) last.items.push(r);
      else groups.push({ month, items: [r] });
    }
    return groups;
  }, [filtered]);

  const hasMultipleTopics = topicCounts.size > 1;
  const hasMultipleMonths = monthGroups.length > 1;

  const renderRow = (report: ReportSummary) => (
    <button
      key={report.id}
      className="layer-card group flex w-full items-center gap-5 rounded-[14px] px-5 py-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(0,0,0,0.1)]"
      onClick={() => onOpen(report.id)}
    >
      <div className="min-w-16 border-r border-dashed border-[var(--line-strong)] pr-4 text-center font-mono text-xl leading-none font-bold text-foreground tabular-nums">
        {report.date.slice(5).replace('-', '.')}
        <span className="mt-1.5 block font-mono text-[10.5px] font-normal text-muted-foreground">{report.date.slice(0, 4)}</span>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <span className="surface surface-outline inline-flex h-5 items-center rounded-full px-2.5 font-mono text-[10.5px] text-muted-foreground">
          {topicEyebrow(report.topic)}
        </span>
        <h2 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-[var(--signal)]">
          {report.title}
        </h2>
        <p className="font-mono text-xs text-muted-foreground tabular-nums">
          {storyCounts.get(report.id) ?? 0} 条动态 · 约 {readMinutes(report.chars)} 分钟 · {formatCount(report.chars)} chars · {report.source}
        </p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
    </button>
  );

  return (
    <div className="mt-4 space-y-3">
      {reports.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {hasMultipleTopics ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按专题筛选归档">
              <button
                type="button"
                aria-pressed={topicFilter === 'all'}
                onClick={() => setTopicFilter('all')}
                className={cn(
                  'surface inline-flex h-[30px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium',
                  topicFilter === 'all' ? 'surface-primary' : 'surface-outline text-muted-foreground hover:text-foreground',
                )}
              >
                <span>全部专题</span>
                <span className="font-mono text-[10.5px] opacity-75">{reports.length}</span>
              </button>
              {TOPICS.filter((t) => (topicCounts.get(t) ?? 0) > 0).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={topicFilter === t}
                  onClick={() => setTopicFilter(t)}
                  className={cn(
                    'surface inline-flex h-[30px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium',
                    topicFilter === t ? 'surface-primary' : 'surface-outline text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{topicLabel(t)}</span>
                  <span className="font-mono text-[10.5px] opacity-75">{topicCounts.get(t) ?? 0}</span>
                </button>
              ))}
            </div>
          ) : (
            <span />
          )}

          <ArchiveCalendar reports={filtered} onSelectReport={onOpen} />
        </div>
      )}

      {hasMultipleMonths ? (
        <div className="space-y-5">
          {monthGroups.map(({ month, items }) => (
            <section key={month} className="space-y-2">
              <div className="flex items-center gap-2.5 px-1">
                <span className="font-mono text-xs font-semibold text-foreground tabular-nums">{month}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{items.length} 期</span>
                <div className="h-px flex-1 border-t border-dashed border-[var(--line-strong)]" />
              </div>
              <div className="layer-well space-y-1.5 rounded-[22px] p-2">{items.map(renderRow)}</div>
            </section>
          ))}
        </div>
      ) : (
        <div className="layer-well space-y-1.5 rounded-[22px] p-2">{filtered.map(renderRow)}</div>
      )}
    </div>
  );
}
