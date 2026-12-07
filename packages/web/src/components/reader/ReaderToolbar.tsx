'use client';

import { ArrowLeft } from 'lucide-react';
import type { ReportSummary } from '#shared';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { readerPrefsStore } from '../../lib/preferences.ts';
import type { ReaderFont, ReaderPrefs, ReaderSize } from '../../lib/preferences.ts';
import ArchiveCalendar from '../ArchiveCalendar.tsx';

export type ReaderMode = 'formatted' | 'raw';

export const READER_QUIET_BTN =
  'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted-foreground transition-colors hover:bg-[var(--wash)] hover:text-foreground';

const FONT_OPTIONS: readonly { id: ReaderFont; label: string }[] = [
  { id: 'sans', label: '无衬线' },
  { id: 'serif', label: '书宋' },
  { id: 'mono', label: '等宽' },
];

const SIZE_OPTIONS: readonly { id: ReaderSize; label: string }[] = [
  { id: 'sm', label: '小' },
  { id: 'md', label: '中' },
  { id: 'lg', label: '大' },
];

interface ReaderToolbarProps {
  ready: boolean;
  mode: ReaderMode;
  onModeChange: (mode: ReaderMode) => void;
  prefs: ReaderPrefs;
  reportId: string;
  allReports?: readonly ReportSummary[];
  onSelectReport?: (id: string) => void;
  downloadUrl: string;
  onBack: () => void;
  onCopyLink: (id: string) => void;
  onOpenVersions: () => void;
}

export function ReaderToolbar({
  ready,
  mode,
  onModeChange,
  prefs,
  reportId,
  allReports,
  onSelectReport,
  downloadUrl,
  onBack,
  onCopyLink,
  onOpenVersions,
}: ReaderToolbarProps) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[var(--line-strong)] pb-3.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-7 items-center gap-1.5 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span>返回</span>
        </button>

        {allReports && allReports.length > 1 && onSelectReport && (
          <ArchiveCalendar
            reports={allReports}
            activeReportId={reportId}
            onSelectReport={onSelectReport}
            label="跳选刊期"
            className="h-7 px-2.5 text-[11.5px]"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {ready && (
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(next) => next && onModeChange(next as ReaderMode)}
            aria-label="阅读模式"
            spacing={1}
            className="mr-1 rounded-md bg-[var(--wash)] p-0.5 text-[11.5px]"
          >
            <ToggleGroupItem
              value="formatted"
              aria-pressed={mode === 'formatted'}
              className={cn(
                '!h-6 !rounded-[5px] !px-2.5 text-[11.5px] transition-colors',
                mode === 'formatted'
                  ? '!bg-background font-medium text-foreground shadow-2xs'
                  : '!bg-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              正文
            </ToggleGroupItem>
            <ToggleGroupItem
              value="raw"
              aria-pressed={mode === 'raw'}
              className={cn(
                '!h-6 !rounded-[5px] !px-2.5 font-mono text-[11.5px] transition-colors',
                mode === 'raw'
                  ? '!bg-background font-medium text-foreground shadow-2xs'
                  : '!bg-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              .md
            </ToggleGroupItem>
          </ToggleGroup>
        )}

        {mode === 'formatted' && (
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={READER_QUIET_BTN} aria-label="字号与字体设置">
                <span className="font-serif text-[13px] leading-none">Aa</span>
                <span>字号</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[232px] space-y-3 p-3">
              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted-foreground">字体</span>
                <ToggleGroup
                  type="single"
                  value={prefs.font}
                  onValueChange={(next) => next && readerPrefsStore.set({ ...prefs, font: next as ReaderFont })}
                  aria-label="正文字体"
                  spacing={1}
                  className="layer-well grid w-full grid-cols-3 rounded-full p-1"
                >
                  {FONT_OPTIONS.map((opt) => {
                    const active = prefs.font === opt.id;
                    return (
                      <ToggleGroupItem
                        key={opt.id}
                        value={opt.id}
                        className={cn(
                          '!h-6.5 !w-full !rounded-full !px-0 text-[11.5px] font-medium transition-colors',
                          active
                            ? 'surface surface-outline !bg-transparent text-foreground'
                            : '!bg-transparent text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </ToggleGroupItem>
                    );
                  })}
                </ToggleGroup>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted-foreground">字号</span>
                <ToggleGroup
                  type="single"
                  value={prefs.size}
                  onValueChange={(next) => next && readerPrefsStore.set({ ...prefs, size: next as ReaderSize })}
                  aria-label="阅读字号"
                  spacing={1}
                  className="layer-well grid w-full grid-cols-3 rounded-full p-1"
                >
                  {SIZE_OPTIONS.map((opt) => {
                    const active = prefs.size === opt.id;
                    return (
                      <ToggleGroupItem
                        key={opt.id}
                        value={opt.id}
                        className={cn(
                          '!h-6.5 !w-full !rounded-full !px-0 text-[11.5px] font-medium transition-colors',
                          active
                            ? 'surface surface-outline !bg-transparent text-foreground'
                            : '!bg-transparent text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </ToggleGroupItem>
                    );
                  })}
                </ToggleGroup>
              </div>
            </PopoverContent>
          </Popover>
        )}

        <button type="button" className={READER_QUIET_BTN} onClick={() => onCopyLink(reportId)}>
          <span>复制链接</span>
        </button>
        <a href={downloadUrl} className={READER_QUIET_BTN}>
          <span>下载</span>
        </a>
        <button type="button" className={READER_QUIET_BTN} onClick={onOpenVersions}>
          <span>版本</span>
        </button>
      </div>
    </div>
  );
}
