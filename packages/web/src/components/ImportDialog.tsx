'use client';

import { AlertCircle, ArrowRight, CheckCircle2, FileText, Trash2, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { DEFAULT_TOPIC, SIGN_IN_PATH, TOPICS, digestFor, inspectReportWarnings, sectionsFor } from '#shared';
import type { ImportRequest, ReportTopic } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ApiError, errorMessage } from '../api/client.ts';
import { formatCount } from '../lib/format.ts';
import { buildQueuedImportDraft, fileProblem, guessMetadata } from '../lib/import-file.ts';
import type { QueuedImportDraft } from '../lib/import-file.ts';
import ModalFrame from './ModalFrame.tsx';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loginPath?: string | null;
  onSubmit: (input: ImportRequest) => Promise<void>;
  onSubmitBatch?: (inputs: readonly ImportRequest[]) => Promise<void>;
}

interface Problem {
  message: string;
  needsLogin: boolean;
}

export default function ImportDialog({ open, onOpenChange, loginPath, onSubmit, onSubmitBatch }: ImportDialogProps) {
  const [raw, setRaw] = useState('');
  const [date, setDate] = useState('');
  const [topic, setTopic] = useState<ReportTopic>(DEFAULT_TOPIC);
  const [queue, setQueue] = useState<QueuedImportDraft[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  function fail(message: string) {
    setProblem({ message, needsLogin: false });
  }

  function syncDraftFields(draft: QueuedImportDraft) {
    setRaw(draft.raw);
    setDate(draft.date);
    setTopic(draft.topic ?? DEFAULT_TOPIC);
  }

  async function loadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    if (files.length === 1 && queue.length === 0) {
      const file = files[0];
      const rejected = fileProblem(file);
      if (rejected) return fail(rejected);
      try {
        const text = await file.text();
        const guess = guessMetadata(file.name, text);
        setRaw(text);
        setDate(guess.date);
        setTopic(guess.topic);
        setProblem(null);
      } catch {
        fail('文件读取失败，请重试。');
      }
      return;
    }

    try {
      const drafts = await Promise.all(
        files.map(async (file) => {
          const rejected = fileProblem(file);
          if (rejected) return buildQueuedImportDraft(file, '');
          const text = await file.text();
          return buildQueuedImportDraft(file, text);
        }),
      );
      setQueue((prev) => {
        const merged = [...prev, ...drafts];
        const first = merged[0];
        if (prev.length === 0 && first) syncDraftFields(first);
        return merged;
      });
      if (queue.length === 0) setActiveIdx(0);
      setProblem(null);
    } catch {
      fail('部分文件读取失败，请重试。');
    }
  }

  function updateActiveQueueField(patch: Partial<Pick<QueuedImportDraft, 'date' | 'topic' | 'raw'>>) {
    if (queue.length === 0) return;
    setQueue((prev) =>
      prev.map((item, idx) => {
        if (idx !== activeIdx) return item;
        const next = { ...item, ...patch };
        const nextProblem = !next.date ? '请填写日期（YYYY-MM-DD）。' : next.raw.trim().length < 100 ? '正文不足 100 字符。' : null;
        return { ...next, problem: nextProblem };
      }),
    );
  }

  function removeQueueItem(idx: number) {
    setQueue((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        setRaw('');
        setDate('');
        setActiveIdx(0);
      } else {
        const nextIdx = Math.min(activeIdx, next.length - 1);
        setActiveIdx(nextIdx);
        syncDraftFields(next[nextIdx]);
      }
      return next;
    });
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 0) {
      void loadFiles(event.dataTransfer.files);
    }
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      if (queue.length > 0) {
        const invalid = queue.find((item) => item.problem || !item.date || !item.raw.trim());
        if (invalid) {
          fail(`${invalid.fileName}：${invalid.problem ?? '信息不完整'}`);
          return;
        }
        const payloads: ImportRequest[] = queue.map(({ date: d, topic: t, raw: r }) => ({ date: d, topic: t, raw: r }));
        if (onSubmitBatch) {
          await onSubmitBatch(payloads);
        } else {
          for (const payload of payloads) await onSubmit(payload);
        }
        setQueue([]);
        setRaw('');
      } else {
        await onSubmit({ raw, date, topic });
        setRaw('');
      }
    } catch (error) {
      setProblem({ message: errorMessage(error, '导入失败。'), needsLogin: error instanceof ApiError && error.status === 401 });
    } finally {
      setBusy(false);
    }
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      setProblem(null);
      setDragging(false);
    }
    onOpenChange(next);
  }

  const batchMode = queue.length > 0;
  const readyQueueCount = queue.filter((q) => !q.problem && q.date && q.raw.trim().length >= 100).length;
  const canSubmit = batchMode ? readyQueueCount === queue.length && queue.length > 0 : Boolean(raw.trim() && date);

  const precheck = useMemo(() => {
    const trimmed = raw.trim();
    if (trimmed.length < 100) return null;
    const digest = digestFor({ id: 'preview', date: date || '2026-01-01', topic, raw });
    const sections = sectionsFor(raw);
    const warnings = inspectReportWarnings(raw, digest);
    return { storiesCount: digest.stories.length, sectionsCount: sections.length, warnings };
  }, [raw, date, topic]);

  return (
    <ModalFrame open={open} onOpenChange={handleOpenChange}>
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-[-0.02em]">导入日报归档</DialogTitle>
        <DialogDescription>支持单份粘贴或多份 Markdown 批量拖入；重复内容自动去重复用，更新自动转存历史版本。</DialogDescription>
      </DialogHeader>

      <div className="space-y-4 pt-1">
        <label
          className={cn(
            'layer-well relative flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-4 py-5 text-center transition-colors',
            dragging ? 'border-[var(--signal)] bg-[var(--signal-soft)]' : 'border-[var(--line-strong)] hover:border-[var(--signal)]',
          )}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Upload className="size-5 text-[var(--signal)]" />
          <strong className="text-sm font-medium text-foreground">选择或拖入一份 / 多份 Markdown 文件</strong>
          <span className="font-mono text-[11.5px] text-muted-foreground">.md / .markdown / .txt · 单文件最大 500 KB · 自动识别日期与专题</span>
          <input
            type="file"
            multiple
            accept=".md,.markdown,.txt"
            aria-label="选择 Markdown 文件"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={(e) => {
              const files = e.target.files;
              if (files && files.length > 0) void loadFiles(Array.from(files));
              e.target.value = '';
            }}
          />
        </label>

        {batchMode && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                待导入队列（<span className="font-mono">{readyQueueCount}/{queue.length}</span> 份就绪）
              </span>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setQueue([]);
                  setRaw('');
                  setDate('');
                }}
              >
                清空队列
              </button>
            </div>
            <ul className="layer-well max-h-36 divide-y divide-dashed divide-[var(--line-strong)] overflow-y-auto rounded-xl p-1">
              {queue.map((item, idx) => {
                const selected = idx === activeIdx;
                return (
                  <li key={`${item.fileName}-${idx}`} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIdx(idx);
                        syncDraftFields(item);
                      }}
                      className={cn(
                        'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                        selected ? 'bg-background font-medium text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {item.problem ? (
                        <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                      ) : (
                        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <FileText className="size-3 shrink-0 opacity-65" />
                      <span className="truncate">{item.fileName}</span>
                      <span className="ml-auto shrink-0 font-mono text-[10.5px] tabular-nums">
                        {item.date || '缺日期'} · {item.topic} · {formatCount(item.raw.length)}字
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`移除 ${item.fileName}`}
                      onClick={() => removeQueueItem(idx)}
                      className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="import-date" className="text-xs">
              {batchMode ? `当前选中项日期（#${activeIdx + 1}）` : '内容日期（UTC−8）'}
            </Label>
            <Input
              id="import-date"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                updateActiveQueueField({ date: e.target.value });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-topic" className="text-xs">
              日报主题
            </Label>
            <Select
              value={topic}
              onValueChange={(v) => {
                const nextTopic = v as ReportTopic;
                setTopic(nextTopic);
                updateActiveQueueField({ topic: nextTopic });
              }}
            >
              <SelectTrigger id="import-topic" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TOPICS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="import-raw" className="text-xs">
              {batchMode ? `预览与校对原文（${queue[activeIdx]?.fileName ?? ''}）` : '或直接粘贴完整 Markdown'}
            </Label>
            <span className="font-mono text-xs text-muted-foreground">{formatCount(raw.length)} 字符</span>
          </div>
          <Textarea
            id="import-raw"
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              updateActiveQueueField({ raw: e.target.value });
            }}
            placeholder="# YYYY-MM-DD 全球技术社区日报…"
            rows={batchMode ? 5 : 7}
            className="font-mono text-xs"
          />
          {precheck && (
            <div
              className={cn(
                'flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 font-mono text-[11px]',
                precheck.warnings.length > 0
                  ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'bg-[var(--wash)] text-muted-foreground',
              )}
            >
              <span>
                结构预检：{precheck.storiesCount} 则动态卡片 · {precheck.sectionsCount} 个章节
                {precheck.warnings.length > 0 ? ` · ${precheck.warnings[0]}` : ''}
              </span>
            </div>
          )}
        </div>

        {problem && (
          <Alert variant="destructive" role="alert">
            <AlertCircle className="size-4" />
            <AlertDescription>
              {problem.message}
              {problem.needsLogin && (
                <a className="ml-2 underline" href={loginPath ?? `${SIGN_IN_PATH}?return_to=/`} target="_top">
                  登录后导入 →
                </a>
              )}
            </AlertDescription>
          </Alert>
        )}

        <Button disabled={busy || !canSubmit} className="w-full" onClick={submit}>
          {busy
            ? '正在保存并回读校验…'
            : batchMode
              ? `批量保存并回读校验（${queue.length} 份）`
              : '保存至阅读归档'}
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </ModalFrame>
  );
}
