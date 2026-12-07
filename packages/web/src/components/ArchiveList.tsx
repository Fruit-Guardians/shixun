import { ArrowRight } from 'lucide-react';
import type { ReportSummary } from '#shared';
import { topicEyebrow } from '../lib/labels.ts';
import { formatCount } from '../lib/format.ts';

interface ArchiveListProps {
  reports: ReportSummary[];
  storyCounts: ReadonlyMap<string, number>;
  onOpen: (id: string) => void;
}

/** 社论归档列表（designeer.xyz 圆角质感卡片）。 */
export default function ArchiveList({ reports, storyCounts, onOpen }: ArchiveListProps) {
  return (
    <div className="layer-well mt-4 space-y-1.5 rounded-[22px] p-2">
      {reports.map((report) => (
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
              {storyCounts.get(report.id) ?? 0} 条动态 · {formatCount(report.chars)} chars · {report.source}
            </p>
          </div>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
        </button>
      ))}
    </div>
  );
}
