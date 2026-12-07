'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { Check, Copy } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatCount } from '../../lib/format.ts';
import { READER_QUIET_BTN } from './ReaderToolbar.tsx';

interface RawMarkdownViewerProps {
  date: string;
  chars: number;
  raw: string;
}

const LINE_HEIGHT_ESTIMATE = 23;
const VIRTUAL_THRESHOLD = 160;

/** 原文（.md）检视器：超过阈值自动启用 @tanstack/react-virtual 窗口虚拟化，千行长卷保持满帧滚动。 */
export default function RawMarkdownViewer({ date, chars, raw }: RawMarkdownViewerProps) {
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => (raw ? raw.replace(/\r\n/g, '\n').split('\n') : []), [raw]);
  const virtualize = lines.length > VIRTUAL_THRESHOLD;

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: virtualize ? lines.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => LINE_HEIGHT_ESTIMATE,
    overscan: 18,
  });

  const copyRawMarkdown = () => {
    if (!raw) return;
    navigator.clipboard?.writeText(raw).then(() => {
      setCopied(true);
      toast('原文已复制');
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between border-b border-dashed border-[var(--line-strong)] pb-2.5">
        <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
          {date}.md · {lines.length} 行 · {formatCount(chars)} 字符
        </span>
        <button type="button" onClick={copyRawMarkdown} className={READER_QUIET_BTN}>
          {copied ? <Check className="size-3 text-foreground" /> : <Copy className="size-3" />}
          <span>{copied ? '已复制' : '复制原文'}</span>
        </button>
      </div>

      {virtualize ? (
        <div
          ref={scrollRef}
          tabIndex={0}
          aria-label="Markdown 源码视图"
          className="max-h-[74dvh] overflow-auto rounded-xl bg-[var(--well)]/45 px-2 py-2.5 font-mono text-[12.5px] leading-[1.78]"
        >
          <ol
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((vRow) => {
              const line = lines[vRow.index] ?? '';
              return (
                <li
                  key={vRow.index}
                  data-index={vRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${vRow.start}px)`,
                  }}
                  className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-4 py-px"
                >
                  <span className="text-right text-[11px] text-muted-foreground/45 tabular-nums select-none">{vRow.index + 1}</span>
                  <span className="whitespace-pre-wrap break-words text-foreground/88">{line || '\u00A0'}</span>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <div className="overflow-x-auto py-2 font-mono text-[12.5px] leading-[1.78]">
          <ol className="space-y-0.5">
            {lines.map((line, idx) => (
              <li key={idx} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4">
                <span className="text-right text-[11px] text-muted-foreground/45 tabular-nums select-none">{idx + 1}</span>
                <span className="whitespace-pre-wrap break-words text-foreground/88">{line || '\u00A0'}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
