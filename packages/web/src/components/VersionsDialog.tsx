'use client';

import { AlertCircle, Download, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { IngestResult, ReportSummary, ReportVersionsResponse } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '../api/client.ts';
import type { ApiClient } from '../api/client.ts';
import { formatCount } from '../lib/format.ts';
import ModalFrame from './ModalFrame.tsx';

interface VersionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  api: ApiClient;
  report: ReportSummary;
  canManage: boolean;
  onRestored: (result: IngestResult) => Promise<void>;
  onDeleted: () => Promise<void>;
}

export default function VersionsDialog({ open, onOpenChange, report, ...rest }: VersionsDialogProps) {
  return (
    <ModalFrame open={open} onOpenChange={onOpenChange}>
      {open && <VersionsPanel report={report} {...rest} />}
    </ModalFrame>
  );
}

type Load = { status: 'loading' } | { status: 'ready'; data: ReportVersionsResponse } | { status: 'error'; message: string };
type Pending = { kind: 'restore'; versionId: string } | { kind: 'delete' } | null;

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('zh-CN', { hour12: false }) : '随站点发布');
const shortHash = (hash: string) => hash.slice(0, 8);

function VersionsPanel({ api, report, canManage, onRestored, onDeleted }: Omit<VersionsDialogProps, 'open' | 'onOpenChange'>) {
  const [attempt, setAttempt] = useState(0);
  const key = `${report.id}@${report.revision ?? ''}@${attempt}`;
  const [result, setResult] = useState<{ key: string; load: Load } | null>(null);
  const load: Load = result?.key === key ? result.load : { status: 'loading' };
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.listVersions(report.id, controller.signal).then(
      (data) => setResult({ key, load: { status: 'ready', data } }),
      (error) => !controller.signal.aborted && setResult({ key, load: { status: 'error', message: errorMessage(error, '版本历史暂时读取失败。') } }),
    );
    return () => controller.abort();
  }, [api, report.id, key]);

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      setPending(null);
    } catch (error) {
      setMessage(errorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }

  const restore = (versionId: string) =>
    run(async () => {
      await onRestored(await api.restoreVersion(report.id, versionId));
    }, '恢复未完成，当前版本保持不变。');

  const remove = () =>
    run(async () => {
      await api.deleteReport(report.id);
      await onDeleted();
    }, '删除未完成，日报保持不变。');

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-[-0.02em]">版本历史</DialogTitle>
        <DialogDescription>
          {canManage
            ? '每次内容变化都会保留被替换的原文。恢复会把所选版本写成新的一版，当前内容同样留在历史里。'
            : '每次内容变化都会保留被替换的原文，可以下载任意一版对照阅读。'}
        </DialogDescription>
      </DialogHeader>

      {load.status === 'loading' && (
        <div className="space-y-2" role="status" aria-label="正在读取版本…">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      )}

      {load.status === 'error' && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription className="flex items-center justify-between gap-2">
            <span>{load.message}</span>
            <Button variant="outline" size="xs" onClick={() => setAttempt((n) => n + 1)}>
              重试
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {load.status === 'ready' && (
        <Card className="overflow-hidden rounded-2xl py-0">
          <ol className="divide-y divide-dashed divide-[var(--line-strong)] text-xs" aria-label="版本列表">
            <li className="flex flex-col gap-0.5 bg-[var(--signal-soft)] px-4 py-3">
              <span className="font-semibold text-foreground">当前 · 第 {load.data.current.revision} 版</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {when(load.data.current.importedAt)} · {formatCount(load.data.current.chars)} 字 · {shortHash(load.data.current.hash)}
              </span>
            </li>
            {load.data.versions.map((version) => (
              <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="space-y-0.5">
                  <span className="block font-medium text-foreground">替换于 {when(version.savedAt)}</span>
                  <span className="block font-mono text-[11px] text-muted-foreground">
                    {formatCount(version.chars)} 字 · {shortHash(version.hash)}
                    {version.hash === load.data.current.hash && ' · 与当前相同'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="ghost" size="xs">
                    <a href={api.versionUrl(report.id, version.id)} aria-label={`下载 ${when(version.savedAt)} 的版本`}>
                      <Download className="size-3.5" />
                      下载
                    </a>
                  </Button>
                  {!canManage ? null : pending?.kind === 'restore' && pending.versionId === version.id ? (
                    <>
                      <Button variant="destructive" size="xs" disabled={busy} onClick={() => restore(version.id)}>
                        {busy ? '正在恢复…' : '确认恢复'}
                      </Button>
                      <Button variant="ghost" size="xs" disabled={busy} onClick={() => setPending(null)}>
                        取消
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={busy || version.hash === load.data.current.hash}
                      onClick={() => setPending({ kind: 'restore', versionId: version.id })}
                    >
                      <RotateCcw className="size-3" />
                      恢复
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {load.data.versions.length === 0 && (
              <li className="px-4 py-3 text-muted-foreground">还没有历史版本：这一期导入后内容没有变过。</li>
            )}
            {load.data.truncated && (
              <li className="px-4 py-3 text-muted-foreground">只列出最近 {load.data.versions.length} 个历史版本。</li>
            )}
          </ol>
        </Card>
      )}

      {canManage && load.status === 'ready' && load.data.stored && (
        <Card className="rounded-2xl bg-destructive/[0.04] py-3.5 ring-1 ring-destructive/25">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4">
            <div className="space-y-0.5 text-xs">
              <strong className="block text-sm font-semibold text-destructive">删除这一期</strong>
              <p className="text-muted-foreground">
                从归档中移除 {report.title}。原文保留在库内版本历史里。
                {report.sourceFileId && ' 来自 Google Drive：源文件再次修改后会被重新同步回来。'}
              </p>
            </div>
            {pending?.kind === 'delete' ? (
              <div className="flex items-center gap-2">
                <Button variant="destructive" size="xs" disabled={busy} onClick={remove}>
                  <Trash2 className="size-3.5" />
                  {busy ? '正在删除…' : '确认删除'}
                </Button>
                <Button variant="ghost" size="xs" disabled={busy} onClick={() => setPending(null)}>
                  取消
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="xs" className="border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => setPending({ kind: 'delete' })}>
                <Trash2 className="size-3.5" />
                删除
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {message && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{message}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
