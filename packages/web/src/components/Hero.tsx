import { ArrowRight } from 'lucide-react';
import type { ReportSummary, SyncState } from '#shared';
import { cn } from '@/lib/utils';
import { formatCount, monthDay, readMinutes } from '../lib/format.ts';
import { SYNC_LABELS, topicLabel } from '../lib/labels.ts';

interface HeroProps {
  report: ReportSummary | undefined;
  hasDrive: boolean;
  storyCount: number;
  linkCount: number;
  sync: SyncState | null;
  onRead: () => void;
  onOpenSync: () => void;
}

/** 每日观察刊头：以真实当期日报标题、刊期编号与全文阅读入口替代空泛口号，呈现期刊封面秩序。 */
export function Hero({ report, hasDrive, storyCount, linkCount, sync, onRead, onOpenSync }: HeroProps) {
  const latest = report?.date ?? '—';
  const [month, day] = monthDay(report?.date);
  const leadPreview = report?.stories
    .slice(0, 3)
    .map((s) => s.title)
    .join(' · ');

  return (
    <section className="layer-card relative overflow-hidden rounded-[18px] p-6 sm:px-7 sm:py-6">
      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-[0.04em] text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="size-1.5 rounded-full bg-[var(--signal)]" aria-hidden="true" />
              DAILY BRIEFING
            </span>
            <span aria-hidden="true">·</span>
            <span>{latest.replace(/-/g, '.')}</span>
            {report && (
              <>
                <span aria-hidden="true">·</span>
                <span>{topicLabel(report.topic)}</span>
                <span aria-hidden="true">·</span>
                <span>约 {readMinutes(report.chars)} 分钟阅读</span>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <h1 className="font-[family-name:var(--display)] text-[22px] leading-[1.3] font-bold tracking-[-0.024em] text-pretty text-foreground sm:text-[26px]">
              {report ? report.title : '个人 Agent 技术简报归档'}
            </h1>
            <p className="line-clamp-2 max-w-2xl text-[13.25px] leading-[1.68] text-muted-foreground">
              {leadPreview
                ? `本期收录：${leadPreview}`
                : '原样归档个人 Agent 巡检产出的技术与安全简报，保留完整出处与版本记录。'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              onClick={onRead}
              disabled={!report}
              className="surface surface-primary inline-flex h-[34px] items-center gap-1.5 rounded-full px-4.5 text-[12.5px] font-medium disabled:opacity-45"
            >
              <span>阅读本期完整长卷</span>
              <ArrowRight className="size-3.5" />
            </button>
            <button
              className="surface surface-outline inline-flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={onOpenSync}
              aria-label="查看程序同步状态"
            >
              {sync?.state === 'active' || sync?.state === 'attention' ? (
                <>
                  <span
                    className={cn('size-1.5 rounded-full', sync.state === 'active' ? 'bg-emerald-500' : 'bg-destructive')}
                  />
                  <span>{SYNC_LABELS[sync.state]}</span>
                </>
              ) : (
                <span>来源 · {report?.source ?? '原文归档'}</span>
              )}
            </button>
          </div>
        </div>

        <div
          className="flex flex-row items-baseline justify-between gap-4 border-t border-dashed border-[var(--line-strong)] pt-4 md:min-w-44 md:flex-col md:items-end md:justify-center md:border-t-0 md:border-l md:pt-0 md:pl-7"
          aria-label={`本期内容日期 ${latest}`}
        >
          <div className="text-left md:text-right">
            <span className="block font-mono text-[10px] tracking-[0.16em] text-muted-foreground/70 uppercase">ISSUE NO.</span>
            <strong className="mt-0.5 block font-mono text-[32px] leading-none font-bold tracking-[-0.035em] text-foreground tabular-nums md:text-[38px]">
              {month}.{day}
            </strong>
          </div>
          <div className="text-right font-mono text-[11px] leading-relaxed text-muted-foreground tabular-nums">
            <div>
              {storyCount} 则动态 · {linkCount} 链接
            </div>
            <div className="text-muted-foreground/70">
              {report ? `${formatCount(report.chars)} 字` : '—'} · {hasDrive ? 'Drive 投递' : '原文归档'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
