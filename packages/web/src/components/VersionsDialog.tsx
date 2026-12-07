'use client';

import { AlertCircle, ChevronDown, Download, GitCompareArrows, RotateCcw, Trash2, X } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import type { IngestResult, ReportSummary, ReportVersionsResponse } from '#shared';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { errorMessage } from '../api/client.ts';
import type { ApiClient } from '../api/client.ts';
import { formatCount } from '../lib/format.ts';
import { computeVersionDiff } from '../lib/version-diff.ts';
import type { DiffLineItem, VersionDiffModel } from '../lib/version-diff.ts';
import ModalFrame from './ModalFrame.tsx';

interface VersionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  api: ApiClient;
  report: ReportSummary;
  /** 阅读器已加载的当前版原文，对比时可直接复用免去重复请求。 */
  currentRaw?: string;
  canManage: boolean;
  onRestored: (result: IngestResult) => Promise<void>;
  onDeleted: () => Promise<void>;
}

export default function VersionsDialog({ open, onOpenChange, report, ...rest }: VersionsDialogProps) {
  const [expandedWide, setExpandedWide] = useState(false);
  return (
    <ModalFrame
      open={open}
      onOpenChange={(next) => {
        if (!next) setExpandedWide(false);
        onOpenChange(next);
      }}
      className={expandedWide ? 'sm:max-w-3xl' : undefined}
    >
      {open && <VersionsPanel report={report} onDiffActiveChange={setExpandedWide} {...rest} />}
    </ModalFrame>
  );
}

type Load = { status: 'loading' } | { status: 'ready'; data: ReportVersionsResponse } | { status: 'error'; message: string };
type ConfirmIntent = { kind: 'restore'; versionId: string; savedAt: string | null } | { kind: 'delete' } | null;
type DiffLoad =
  | { status: 'idle' }
  | { status: 'loading'; versionId: string; label: string }
  | { status: 'ready'; versionId: string; label: string; model: VersionDiffModel }
  | { status: 'error'; versionId: string; label: string; message: string };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('zh-CN', { hour12: false }) : '随站点发布');
const shortHash = (hash: string) => hash.slice(0, 8);

function DiffLineRow({ line }: { line: DiffLineItem }) {
  return (
    <div
      className={cn(
        'grid grid-cols-[2.25rem_2.25rem_1rem_minmax(0,1fr)] items-baseline gap-2 px-2.5 py-0.5 font-mono text-[11.5px] leading-[1.68]',
        line.op === 'add' && 'bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
        line.op === 'remove' && 'bg-rose-500/10 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
        line.op === 'context' && 'text-foreground/78',
      )}
    >
      <span className="text-right text-[10.5px] text-muted-foreground/50 tabular-nums select-none">{line.oldNo ?? ''}</span>
      <span className="text-right text-[10.5px] text-muted-foreground/50 tabular-nums select-none">{line.newNo ?? ''}</span>
      <span className="font-semibold select-none">{line.op === 'add' ? '+' : line.op === 'remove' ? '−' : ' '}</span>
      <span className="whitespace-pre-wrap break-words">{line.text || '\u00A0'}</span>
    </div>
  );
}

function VersionDiffViewer({
  label,
  model,
  onClose,
}: {
  label: string;
  model: VersionDiffModel;
  onClose: () => void;
}) {
  const [expandedFolds, setExpandedFolds] = useState<ReadonlySet<string>>(() => new Set());

  const expandFold = (id: string) => {
    setExpandedFolds((prev) => new Set([...prev, id]));
  };

  return (
    <Card className="overflow-hidden rounded-2xl py-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[var(--line-strong)] bg-[var(--well)]/60 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">原文校样对比</span>
          <span className="font-mono text-[11px] text-muted-foreground">{label} → 当前版</span>
        </div>
        <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">+{model.added}</span>
          <span className="font-semibold text-rose-700 dark:text-rose-400">−{model.removed}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭版本对比"
            className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {model.identical ? (
        <div className="px-4 py-6 text-center text-xs text-muted-foreground">该历史版本与当前版全文逐字一致，无任何增删行。</div>
      ) : (
        <div className="max-h-[46dvh] overflow-y-auto py-1.5">
          {model.chunks.map((chunk, idx) => {
            if (chunk.kind === 'line') {
              return <DiffLineRow key={idx} line={chunk} />;
            }
            if (expandedFolds.has(chunk.id)) {
              return (
                <Fragment key={chunk.id}>
                  {chunk.lines.map((line, lIdx) => (
                    <DiffLineRow key={`${chunk.id}-${lIdx}`} line={line} />
                  ))}
                </Fragment>
              );
            }
            return (
              <button
                key={chunk.id}
                type="button"
                onClick={() => expandFold(chunk.id)}
                className="my-0.5 flex w-full items-center justify-center gap-1.5 border-y border-dashed border-[var(--line-strong)] bg-[var(--wash)]/70 py-1 font-mono text-[10.5px] text-muted-foreground transition-colors hover:bg-[var(--wash)] hover:text-foreground"
              >
                <ChevronDown className="size-3" />
                <span>展开未改动的 {chunk.count} 行</span>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function VersionsPanel({
  api,
  report,
  currentRaw,
  canManage,
  onRestored,
  onDeleted,
  onDiffActiveChange,
}: Omit<VersionsDialogProps, 'open' | 'onOpenChange'> & { onDiffActiveChange: (active: boolean) => void }) {
  const [attempt, setAttempt] = useState(0);
  const key = `${report.id}@${report.revision ?? ''}@${attempt}`;
  const [result, setResult] = useState<{ key: string; load: Load } | null>(null);
  const load: Load = result?.key === key ? result.load : { status: 'loading' };
  const [confirmIntent, setConfirmIntent] = useState<ConfirmIntent>(null);
  const [diffState, setDiffState] = useState<DiffLoad>({ status: 'idle' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.listVersions(report.id, controller.signal).then(
      (data) => setResult({ key, load: { status: 'ready', data } }),
      (error) =>
        !controller.signal.aborted &&
        setResult({ key, load: { status: 'error', message: errorMessage(error, '版本历史暂时读取失败。') } }),
    );
    return () => controller.abort();
  }, [api, report.id, key]);

  const closeDiff = () => {
    setDiffState({ status: 'idle' });
    onDiffActiveChange(false);
  };

  async function compareVersion(versionId: string, savedAt: string | null) {
    if (diffState.status !== 'idle' && diffState.versionId === versionId) {
      closeDiff();
      return;
    }
    const label = when(savedAt);
    setDiffState({ status: 'loading', versionId, label });
    onDiffActiveChange(true);
    try {
      const [historicalText, activeText] = await Promise.all([
        api.getVersionText(report.id, versionId),
        currentRaw !== undefined ? Promise.resolve(currentRaw) : api.getReportText(report.id),
      ]);
      const model = computeVersionDiff(historicalText, activeText);
      setDiffState({ status: 'ready', versionId, label, model });
    } catch (error) {
      setDiffState({
        status: 'error',
        versionId,
        label,
        message: errorMessage(error, '历史版本原文读取失败，无法生成对比。'),
      });
    }
  }

  async function runConfirmedAction() {
    if (!confirmIntent || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (confirmIntent.kind === 'restore') {
        await onRestored(await api.restoreVersion(report.id, confirmIntent.versionId));
      } else {
        await api.deleteReport(report.id);
        await onDeleted();
      }
      setConfirmIntent(null);
    } catch (error) {
      setMessage(
        errorMessage(
          error,
          confirmIntent.kind === 'restore' ? '恢复未完成，当前版本保持不变。' : '删除未完成，日报保持不变。',
        ),
      );
      setConfirmIntent(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-[-0.02em]">版本历史与原文校样</DialogTitle>
        <DialogDescription>
          {canManage
            ? '每次内容变化都会保留被替换的原文。可逐行对比任意历史版本与当前版的差异，或将其恢复为最新版。'
            : '每次内容变化都会保留被替换的原文，可在线逐行对比或下载任意一版对照阅读。'}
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
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {when(load.data.current.importedAt)} · {formatCount(load.data.current.chars)} 字 · {shortHash(load.data.current.hash)}
              </span>
            </li>
            {load.data.versions.map((version) => {
              const comparing = diffState.status !== 'idle' && diffState.versionId === version.id;
              return (
                <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="space-y-0.5">
                    <span className="block font-medium text-foreground">替换于 {when(version.savedAt)}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground tabular-nums">
                      {formatCount(version.chars)} 字 · {shortHash(version.hash)}
                      {version.hash === load.data.current.hash && ' · 与当前相同'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant={comparing ? 'secondary' : 'outline'}
                      size="xs"
                      onClick={() => void compareVersion(version.id, version.savedAt)}
                    >
                      <GitCompareArrows className="size-3.5" />
                      {comparing ? '收起对比' : '对比当前'}
                    </Button>
                    <Button asChild variant="ghost" size="xs">
                      <a href={api.versionUrl(report.id, version.id)} aria-label={`下载 ${when(version.savedAt)} 的版本`}>
                        <Download className="size-3.5" />
                        下载
                      </a>
                    </Button>
                    {canManage && (
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={busy || version.hash === load.data.current.hash}
                        onClick={() => setConfirmIntent({ kind: 'restore', versionId: version.id, savedAt: version.savedAt })}
                      >
                        <RotateCcw className="size-3" />
                        恢复
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
            {load.data.versions.length === 0 && (
              <li className="px-4 py-3 text-muted-foreground">还没有历史版本：这一期导入后内容没有变过。</li>
            )}
            {load.data.truncated && (
              <li className="px-4 py-3 text-muted-foreground">只列出最近 {load.data.versions.length} 个历史版本。</li>
            )}
          </ol>
        </Card>
      )}

      {diffState.status === 'loading' && (
        <div className="space-y-2" role="status" aria-label="正在生成版本对比…">
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      )}

      {diffState.status === 'error' && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{diffState.message}</AlertDescription>
        </Alert>
      )}

      {diffState.status === 'ready' && (
        <VersionDiffViewer label={diffState.label} model={diffState.model} onClose={closeDiff} />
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
            <Button
              variant="outline"
              size="xs"
              disabled={busy}
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
              onClick={() => setConfirmIntent({ kind: 'delete' })}
            >
              <Trash2 className="size-3.5" />
              删除
            </Button>
          </CardContent>
        </Card>
      )}

      {message && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{message}</AlertDescription>
        </Alert>
      )}

      <AlertDialog open={confirmIntent !== null} onOpenChange={(open) => !open && !busy && setConfirmIntent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmIntent?.kind === 'restore' ? '确认恢复该历史版本？' : '确认从归档中移除这一期？'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmIntent?.kind === 'restore'
                ? `系统会将替换于 ${when(confirmIntent.savedAt)} 的原文作为新版本写入，当前正在阅读的版本也会自动存入历史版本中，不会丢失任何原文。`
                : `将从公开归档目录中移除《${report.title}》。原文记录仍保留在数据库版本历史中。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void runConfirmedAction();
              }}
            >
              {busy ? '正在处理…' : confirmIntent?.kind === 'restore' ? '确认恢复' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
