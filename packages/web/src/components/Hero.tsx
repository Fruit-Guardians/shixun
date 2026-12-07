import { ArrowRight } from 'lucide-react';
import type { ReportSummary, SyncState } from '#shared';
import { cn } from '@/lib/utils';
import { SYNC_LABELS } from '../lib/labels.ts';
import { monthDay } from '../lib/format.ts';

interface HeroProps {
  report: ReportSummary | undefined;
  hasDrive: boolean;
  storyCount: number;
  linkCount: number;
  sync: SyncState | null;
  onRead: () => void;
  onOpenSync: () => void;
}

/** 每日观察头图：designeer.xyz 极简留白 + 社论衬线主标 + 钴蓝胶囊 CTA。 */
export function Hero({ report, hasDrive, storyCount, linkCount, sync, onRead, onOpenSync }: HeroProps) {
  const latest = report?.date ?? '—';
  const [month, day] = monthDay(report?.date);

  return (
    <section className="layer-card rounded-[24px] p-6 sm:p-8">
      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-4">
          <span className="surface surface-outline inline-flex items-center rounded-full px-3 py-1 font-mono text-[11px] font-medium text-muted-foreground">
            每日技术观察 · {latest}
          </span>
          <div className="space-y-1.5">
            <h1 className="font-[family-name:var(--display)] text-2xl leading-[1.28] font-bold tracking-[-0.025em] text-foreground sm:text-[32px]">
              少一点噪音，
              <span className="mt-1 block font-normal text-muted-foreground">多一点真正的进展。</span>
            </h1>
            <p className="max-w-xl pt-1 text-[13.5px] leading-relaxed text-muted-foreground">
              跟进 AI、安全与开源社区的一手信号。原帖、代码和研究，每天认真读一遍。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              onClick={onRead}
              disabled={!report}
              className="surface surface-primary inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-[13px] font-medium text-white disabled:opacity-45"
            >
              阅读本期完整日报
              <ArrowRight className="size-3.5" />
            </button>
            <button
              className="surface surface-outline inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={onOpenSync}
              aria-label="查看程序同步状态"
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  sync?.state === 'active' ? 'bg-emerald-500' : sync?.state === 'attention' ? 'bg-destructive' : 'bg-amber-500',
                )}
              />
              {sync ? SYNC_LABELS[sync.state] : '同步设置'}
            </button>
          </div>
        </div>

        <div
          className="layer-well flex flex-row items-baseline justify-between gap-3 rounded-[18px] px-6 py-5 text-center md:min-w-44 md:flex-col md:items-center md:justify-center"
          aria-label={`本期内容日期 ${latest}`}
        >
          <span className="font-mono text-[10.5px] tracking-widest text-muted-foreground uppercase">EDITION</span>
          <strong className="font-mono text-3xl font-bold tracking-[-0.03em] text-foreground tabular-nums md:text-[42px]">
            {month}/{day}
          </strong>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {storyCount} 条动态 · {linkCount} 链接 · {hasDrive ? 'Drive' : '归档'}
          </span>
        </div>
      </div>
    </section>
  );
}
