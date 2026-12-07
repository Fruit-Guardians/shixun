'use client';

import { ArrowLeft } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { readerPrefsStore } from '../../lib/preferences.ts';
import type { ReaderFont, ReaderPrefs, ReaderSize } from '../../lib/preferences.ts';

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
  downloadUrl,
  onBack,
  onCopyLink,
  onOpenVersions,
}: ReaderToolbarProps) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[var(--line-strong)] pb-3.5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex h-7 items-center gap-1.5 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        <span>返回</span>
      </button>

      <div className="flex flex-wrap items-center gap-1">
        {ready && (
          <div className="mr-1 inline-flex items-center rounded-md bg-[var(--wash)] p-0.5 text-[11.5px]" role="group" aria-label="阅读模式">
            <button
              type="button"
              aria-pressed={mode === 'formatted'}
              onClick={() => onModeChange('formatted')}
              className={cn(
                'h-6 rounded-[5px] px-2.5 transition-colors',
                mode === 'formatted' ? 'bg-background font-medium text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              正文
            </button>
            <button
              type="button"
              aria-pressed={mode === 'raw'}
              onClick={() => onModeChange('raw')}
              className={cn(
                'h-6 rounded-[5px] px-2.5 font-mono transition-colors',
                mode === 'raw' ? 'bg-background font-medium text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              .md
            </button>
          </div>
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
                <div className="layer-well grid grid-cols-3 gap-0.5 rounded-full p-1" role="radiogroup" aria-label="正文字体">
                  {FONT_OPTIONS.map((opt) => {
                    const active = prefs.font === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => readerPrefsStore.set({ ...prefs, font: opt.id })}
                        className={cn(
                          'h-6.5 rounded-full text-[11.5px] font-medium transition-colors',
                          active ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-muted-foreground">字号</span>
                <div className="layer-well grid grid-cols-3 gap-0.5 rounded-full p-1" role="radiogroup" aria-label="阅读字号">
                  {SIZE_OPTIONS.map((opt) => {
                    const active = prefs.size === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => readerPrefsStore.set({ ...prefs, size: opt.id })}
                        className={cn(
                          'h-6.5 rounded-full text-[11.5px] font-medium transition-colors',
                          active ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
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
