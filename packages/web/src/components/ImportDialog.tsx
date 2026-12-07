'use client';

import { AlertCircle, ArrowRight, Upload } from 'lucide-react';
import { useState } from 'react';
import type { DragEvent } from 'react';
import { DEFAULT_TOPIC, SIGN_IN_PATH, TOPICS } from '#shared';
import type { ImportRequest, ReportTopic } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiError, errorMessage } from '../api/client.ts';
import { formatCount } from '../lib/format.ts';
import { fileProblem, guessMetadata } from '../lib/import-file.ts';
import ModalFrame from './ModalFrame.tsx';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loginPath?: string | null;
  onSubmit: (input: ImportRequest) => Promise<void>;
}

interface Problem {
  message: string;
  needsLogin: boolean;
}

export default function ImportDialog({ open, onOpenChange, loginPath, onSubmit }: ImportDialogProps) {
  const [raw, setRaw] = useState('');
  const [date, setDate] = useState('');
  const [topic, setTopic] = useState<ReportTopic>(DEFAULT_TOPIC);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  function fail(message: string) {
    setProblem({ message, needsLogin: false });
  }

  async function loadFile(file: File) {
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
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) void loadFile(file);
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await onSubmit({ raw, date, topic });
      setRaw('');
    } catch (error) {
      setProblem({ message: errorMessage(error, '导入失败。'), needsLogin: error instanceof ApiError && error.status === 401 });
    } finally {
      setBusy(false);
    }
  }

  function handleOpenChange(next: boolean) {
    if (!next) setProblem(null);
    onOpenChange(next);
  }

  return (
    <ModalFrame open={open} onOpenChange={handleOpenChange}>
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-[-0.02em]">导入一份完整日报</DialogTitle>
        <DialogDescription>文件原文完整保存；重复内容自动复用，更新保留历史版本。</DialogDescription>
      </DialogHeader>

      <div className="space-y-4 pt-1">
        <label
          className="layer-well relative flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--line-strong)] px-4 py-6 text-center transition-colors hover:border-[var(--signal)]"
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
        >
          <Upload className="size-5 text-[var(--signal)]" />
          <strong className="text-sm font-medium text-foreground">选择文件，或将 Markdown 拖到这里</strong>
          <span className="text-xs text-muted-foreground">.md / .markdown / .txt · 最大 500 KB</span>
          <input
            type="file"
            accept=".md,.markdown,.txt"
            aria-label="选择 Markdown 文件"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void loadFile(file);
            }}
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="import-date" className="text-xs">
              内容日期（UTC−8）
            </Label>
            <Input id="import-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-topic" className="text-xs">
              日报主题
            </Label>
            <Select value={topic} onValueChange={(v) => setTopic(v as ReportTopic)}>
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
              或直接粘贴完整 Markdown
            </Label>
            <span className="font-mono text-xs text-muted-foreground">{formatCount(raw.length)} 字符</span>
          </div>
          <Textarea
            id="import-raw"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="# YYYY-MM-DD 全球技术社区日报…"
            rows={7}
            className="font-mono text-xs"
          />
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

        <Button disabled={busy || !raw.trim() || !date} className="w-full" onClick={submit}>
          {busy ? '正在保存并回读校验…' : '保存至阅读归档'}
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </ModalFrame>
  );
}
