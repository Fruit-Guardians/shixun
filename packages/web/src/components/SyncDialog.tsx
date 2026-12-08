'use client';

import { ArrowRight, ArrowUpRight, Check, Copy, Download, ExternalLink, FileCode2, Folder, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DRIVE_FOLDER_ID } from '#shared';
import type { SessionResponse, SyncState } from '#shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { errorMessage } from '../api/client.ts';
import type { ApiClient } from '../api/client.ts';
import { STANDARD_AGENT_PROMPT } from '../lib/agent-prompt.ts';
import { SYNC_LABELS } from '../lib/labels.ts';
import ModalFrame from './ModalFrame.tsx';

interface SyncDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  api: ApiClient;
  sync: SyncState | null;
  session: SessionResponse;
  onRefresh: () => void;
}

export default function SyncDialog({ open, onOpenChange, ...rest }: SyncDialogProps) {
  return (
    <ModalFrame open={open} onOpenChange={onOpenChange}>
      <SyncPanel {...rest} />
    </ModalFrame>
  );
}

function SyncPanel({ api, sync, session, onRefresh }: Omit<SyncDialogProps, 'open' | 'onOpenChange'>) {
  const owner = session.owner;
  const [copying, setCopying] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [message, setMessage] = useState('');

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(STANDARD_AGENT_PROMPT);
      setPromptCopied(true);
      toast('已复制标准 Agent 联动提示词');
      setTimeout(() => setPromptCopied(false), 1800);
    } catch {
      setMessage('提示词复制失败，请查看仓库根目录 REPORT_FORMAT.md。');
    }
  }

  async function copyCredential() {
    setCopying(true);
    setMessage('');
    try {
      await navigator.clipboard.writeText(await api.setupCredential());
      setMessage('已复制。请粘贴到脚本属性 SITE_SERVICE_TOKEN，不要粘贴到代码或聊天中。');
    } catch (error) {
      setMessage(errorMessage(error, '复制未完成，请重试。'));
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-[-0.02em]">投递通道与同步状态</DialogTitle>
        <DialogDescription>个人 Agent 产出简报，API 直连或 Drive 脚本搬运原文，拾讯负责确定性归档与专著阅读。</DialogDescription>
      </DialogHeader>

      <div className="layer-well space-y-2 rounded-xl px-4 py-2.5">
        <div className="flex items-center justify-between font-mono text-xs font-medium text-muted-foreground">
          <span>个人 Agent · Markdown</span>
          <ArrowRight className="size-3.5" />
          <span>Drive / API</span>
          <ArrowRight className="size-3.5" />
          <span className="text-foreground">拾讯归档</span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-dashed border-[var(--line-strong)] pt-2 text-[11.5px] text-muted-foreground">
          <span>与平台卡片及专著 AST 节点 1:1 对齐的定时任务提示词</span>
          <Button variant="outline" size="xs" className="shrink-0" onClick={copyPrompt}>
            {promptCopied ? <Check className="size-3.5" /> : <FileCode2 className="size-3.5" />}
            {promptCopied ? '已复制提示词' : '复制标准 Agent 提示词'}
          </Button>
        </div>
      </div>

      <Card className="rounded-2xl py-3.5">
        <CardContent className="space-y-2.5 px-4 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <span className={cn('size-2 rounded-full', sync?.state === 'active' ? 'bg-emerald-500' : 'bg-amber-500')} />
            <span>{sync ? SYNC_LABELS[sync.state] : '同步状态暂未读取'}</span>
          </div>
          <p className="leading-relaxed text-muted-foreground">
            {sync?.lastCheckedAt
              ? `最近回执：${new Date(sync.lastCheckedAt).toLocaleString('zh-CN')} · 新增 ${sync.created} / 更新 ${sync.updated} / 未变 ${sync.unchanged} / 失败 ${sync.failed}`
              : owner
                ? '接收端已就绪；尚未收到 Google 脚本的真实运行回执。完成下面的一次性设置后，才会显示运行中。'
                : '尚未收到 Google 脚本的真实运行回执。'}
          </p>
          {owner && sync && sync.failures.length > 0 && (
            <ul className="space-y-1.5 border-t border-destructive/20 pt-2" aria-label="最近一轮失败的文件">
              {sync.failures.map((f) => (
                <li key={f.fileId} className="space-y-0.5">
                  <a
                    className="font-mono font-semibold text-destructive hover:underline"
                    href={`https://drive.google.com/file/d/${encodeURIComponent(f.fileId)}/view`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {f.name || f.fileId}
                  </a>
                  <p className="text-muted-foreground">{f.reason}</p>
                </li>
              ))}
              {sync.failed > sync.failures.length && (
                <li className="text-muted-foreground">另有 {sync.failed - sync.failures.length} 个文件失败，详见 Apps Script 执行日志。</li>
              )}
            </ul>
          )}
          <Button variant="ghost" size="xs" className="px-0 text-[var(--signal)] hover:bg-transparent hover:underline" onClick={onRefresh}>
            <RefreshCw className="size-3.5" />
            刷新状态
          </Button>
        </CardContent>
      </Card>

      {owner ? (
        <>
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">一次设置，以后只管阅读。</h3>
            <span className="text-xs text-muted-foreground">每 15 分钟检查更新</span>
          </div>

          <ol className="space-y-4">
            <li className="flex gap-3">
              <Badge variant="outline" className="mt-0.5 h-6 w-7 shrink-0 justify-center font-mono text-[11px]">
                01
              </Badge>
              <div className="space-y-1.5 text-xs">
                <strong className="text-sm font-medium text-foreground">创建 Google 脚本</strong>
                <p className="leading-relaxed text-muted-foreground">
                  下载同步器，新建 Apps Script 项目。将 Code.gs 与 appsscript.json 分别粘贴到对应文件。
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button asChild variant="outline" size="xs">
                    <a href="/downloads/shixun-drive-sync.zip" download>
                      <Download className="size-3.5" />
                      下载同步器
                    </a>
                  </Button>
                  <Button asChild variant="link" size="xs" className="px-1">
                    <a href="https://script.google.com/home/start" target="_blank" rel="noopener noreferrer">
                      打开 Apps Script
                      <ExternalLink className="size-3" />
                    </a>
                  </Button>
                </div>
              </div>
            </li>

            <li className="flex gap-3">
              <Badge variant="outline" className="mt-0.5 h-6 w-7 shrink-0 justify-center font-mono text-[11px]">
                02
              </Badge>
              <div className="space-y-1.5 text-xs">
                <strong className="text-sm font-medium text-foreground">设置私密连接凭证</strong>
                <p className="leading-relaxed text-muted-foreground">
                  项目设置 → 脚本属性 → 添加 <code className="rounded bg-muted px-1 py-0.5 font-mono">SITE_SERVICE_TOKEN</code>
                  。部署在 Cloudflare Access 后面时，改为保存服务令牌的 <code className="rounded bg-muted px-1 py-0.5 font-mono">CF_ACCESS_CLIENT_ID</code>、
                  <code className="rounded bg-muted px-1 py-0.5 font-mono">CF_ACCESS_CLIENT_SECRET</code> 和{' '}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono">SITE_URL</code>。
                </p>
                <Button variant="outline" size="xs" disabled={copying} onClick={copyCredential}>
                  <Copy className="size-3.5" />
                  {copying ? '正在复制…' : '复制站点连接凭证'}
                </Button>
              </div>
            </li>

            <li className="flex gap-3">
              <Badge variant="outline" className="mt-0.5 h-6 w-7 shrink-0 justify-center font-mono text-[11px]">
                03
              </Badge>
              <div className="space-y-1.5 text-xs">
                <strong className="text-sm font-medium text-foreground">运行 installSync，完成 Google 授权</strong>
                <p className="leading-relaxed text-muted-foreground">
                  选择 installSync 后点击运行。脚本先同步并逐字回读，再安装一个定时触发器。返回这里刷新，确认真实回执。
                </p>
                <Button asChild variant="link" size="xs" className="px-0">
                  <a href="/sync-instructions.md" target="_blank" rel="noopener noreferrer">
                    查看完整安装与停用说明
                    <ArrowUpRight className="size-3" />
                  </a>
                </Button>
              </div>
            </li>
          </ol>

          {message && (
            <Alert role="status">
              <AlertDescription className="text-xs">{message}</AlertDescription>
            </Alert>
          )}

          <Separator />

          <a
            className="layer-well flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-[var(--wash-hover)]"
            href={`https://drive.google.com/drive/folders/${DRIVE_FOLDER_ID}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Folder className="size-5 shrink-0 text-[var(--signal)]" />
            <div className="min-w-0 flex-1">
              <strong className="block text-sm font-medium text-foreground">日报源文件夹</strong>
              <span className="text-xs text-muted-foreground">仅读取 Markdown · 去重 · 全文回读校验</span>
            </div>
            <ExternalLink className="size-4 text-muted-foreground" />
          </a>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Check className="size-3.5" />
            旧 AI 写入协议已停用；无需再建 Codex 定时任务。
          </p>
        </>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check className="size-3.5" />
          日报由站点所有者的 Google 脚本自动同步；这里只显示运行状态。
        </p>
      )}

      <AccountLinks session={session} />
    </div>
  );
}

function AccountLinks({ session }: { session: SessionResponse }) {
  if (session.signedIn && session.logoutPath) {
    return (
      <Button asChild variant="link" size="xs" className="px-0">
        <a href={session.logoutPath}>
          <LogOut className="size-3.5" />
          退出登录{session.email ? `（${session.email}）` : ''}
        </a>
      </Button>
    );
  }
  if (!session.signedIn && session.loginPath) {
    return (
      <Button asChild variant="link" size="xs" className="px-0">
        <a href={session.loginPath}>
          <LogIn className="size-3.5" />
          所有者登录
        </a>
      </Button>
    );
  }
  return null;
}
