'use client';

import { ArrowRight, CalendarDays } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReportSummary } from '#shared';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { parseLocalIsoDate, toLocalIsoDate } from '../lib/calendar-date.ts';
import { topicLabel } from '../lib/labels.ts';

export { parseLocalIsoDate, toLocalIsoDate };

interface ArchiveCalendarProps {
  reports: readonly ReportSummary[];
  activeReportId?: string;
  onSelectReport: (reportId: string) => void;
  label?: string;
  className?: string;
}

/** 瑞士排版刊期日历跳选器：仅高亮真实有刊日期，同一天有多专题时展开专题子项供直达。 */
export default function ArchiveCalendar({
  reports,
  activeReportId,
  onSelectReport,
  label,
  className,
}: ArchiveCalendarProps) {
  const [open, setOpen] = useState(false);

  const { byDate, publishedDays, initialDate } = useMemo(() => {
    const map = new Map<string, ReportSummary[]>();
    const days: Date[] = [];
    for (const r of reports) {
      const list = map.get(r.date);
      if (list) {
        list.push(r);
      } else {
        map.set(r.date, [r]);
        const parsed = parseLocalIsoDate(r.date);
        if (parsed) days.push(parsed);
      }
    }
    const active = activeReportId ? reports.find((r) => r.id === activeReportId) : reports[0];
    const start = (active && parseLocalIsoDate(active.date)) ?? days[0] ?? new Date();
    return { byDate: map, publishedDays: days, initialDate: start };
  }, [reports, activeReportId]);

  const [selectedDay, setSelectedDay] = useState<Date | undefined>(initialDate);
  const selectedIso = selectedDay ? toLocalIsoDate(selectedDay) : '';
  const matchingReports = byDate.get(selectedIso) ?? [];

  if (reports.length === 0) return null;

  const handleDaySelect = (day: Date | undefined) => {
    if (!day) return;
    setSelectedDay(day);
    const iso = toLocalIsoDate(day);
    const matches = byDate.get(iso) ?? [];
    if (matches.length === 1) {
      onSelectReport(matches[0].id);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="按日历跳选刊期"
          className={cn(
            'surface surface-outline inline-flex h-[31px] items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground hover:text-foreground',
            className,
          )}
        >
          <CalendarDays className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span>{label ?? `刊期日历 · ${byDate.size} 天`}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto rounded-2xl p-2">
        <Calendar
          mode="single"
          defaultMonth={initialDate}
          selected={selectedDay}
          onSelect={handleDaySelect}
          disabled={(day) => !byDate.has(toLocalIsoDate(day))}
          modifiers={{ published: publishedDays }}
          modifiersClassNames={{
            published: 'font-mono font-semibold underline decoration-[var(--signal)] decoration-2 underline-offset-4',
          }}
          className="font-mono text-xs"
        />

        {matchingReports.length > 0 && (
          <div className="space-y-1 border-t border-dashed border-[var(--line-strong)] px-2 pt-2 pb-1">
            <div className="font-mono text-[10.5px] text-muted-foreground">{selectedIso} 当日刊期</div>
            {matchingReports.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onSelectReport(r.id);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--wash)]',
                  r.id === activeReportId && 'bg-[var(--signal-soft)] font-semibold text-foreground',
                )}
              >
                <span className="truncate">{topicLabel(r.topic)}</span>
                <ArrowRight className="size-3 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
