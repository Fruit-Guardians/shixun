'use client';

import { ArrowUpRight, Check, Copy, Layers } from 'lucide-react';
import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { FEED_SOURCE_CODES, SEVERITY_LABELS } from '../../lib/labels.ts';
import type { InlineNode, Line } from '../../lib/markdown.ts';
import {
  classifyFieldLabel,
  formatSmartCitation,
  splitEntityTokens,
  toneClass,
} from '../../lib/markdown-briefing.ts';
import type { ProjectRating } from '../../lib/markdown-briefing.ts';
import { normalizeLookupUrl, useReaderLookup } from './ReaderLookupContext.tsx';

function advisoryReferenceUrl(code: string): string {
  const upper = code.toUpperCase();
  if (upper.startsWith('GHSA-')) return `https://github.com/advisories/${code}`;
  return `https://nvd.nist.gov/vuln/detail/${upper}`;
}

function CveToken({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const { byIdentifier } = useReaderLookup();
  const matches = byIdentifier.get(code.toUpperCase()) ?? [];

  const copyCode = () => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      toast(`已复制编号 ${code}`);
      setTimeout(() => setCopied(false), 1400);
    });
  };

  return (
    <HoverCard openDelay={260} closeDelay={120}>
      <HoverCardTrigger asChild>
        <button type="button" className="md-token-cve" title={`点击复制 ${code}`} onClick={copyCode}>
          <span className="md-token-cve-dot" aria-hidden="true" />
          <span>{code}</span>
          {copied && <Check className="ml-0.5 inline size-2.5" aria-hidden="true" />}
        </button>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="w-80 space-y-2.5 rounded-xl p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[12.5px] font-semibold text-foreground">{code}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground"
            >
              <Copy className="size-3" />
              <span>复制</span>
            </button>
            <a
              href={advisoryReferenceUrl(code)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--signal)] hover:underline"
            >
              <span>官方库</span>
              <ArrowUpRight className="size-3" />
            </a>
          </div>
        </div>

        {matches.length > 0 ? (
          <div className="space-y-1.5 border-t border-dashed border-[var(--line-strong)] pt-2">
            <div className="flex items-center gap-1 font-mono text-[10.5px] text-muted-foreground">
              <Layers className="size-3" />
              <span>138 频道一手信源印证 ({matches.length})</span>
            </div>
            {matches.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg bg-[var(--wash)] px-2.5 py-1.5 transition-colors hover:bg-[var(--well)]"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
                  <span>
                    {FEED_SOURCE_CODES[item.source]} · {item.channelName}
                  </span>
                  {item.severity && <span className="font-semibold text-destructive">{SEVERITY_LABELS[item.severity]}</span>}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug font-medium text-foreground">{item.title}</div>
              </a>
            ))}
          </div>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            当前本地已加载的一手信源页中暂无同编号条目，可直达官方漏洞库核对原始记录。
          </p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}

function CitationUrlLink({ href, label }: { href: string; label: string }) {
  const cite = formatSmartCitation(href, label);
  const { byUrl } = useReaderLookup();
  const matchedFeed = byUrl.get(normalizeLookupUrl(href));

  return (
    <HoverCard openDelay={340} closeDelay={100}>
      <HoverCardTrigger asChild>
        <a href={href} target="_blank" rel="noopener noreferrer" className="md-url" title={href}>
          {cite.prefix && <span className="md-cite-prefix">{cite.prefix}</span>}
          <span>{cite.text}</span>
          <ArrowUpRight className="md-cite-arrow" aria-hidden="true" />
        </a>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="w-80 space-y-2 rounded-xl p-3 text-xs">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 break-all font-mono text-[11px] leading-relaxed text-muted-foreground">{href}</span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(href).then(() => toast('原始链接已复制'));
            }}
            className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground"
          >
            复制
          </button>
        </div>
        {matchedFeed && (
          <div className="rounded-lg border border-dashed border-[var(--line-strong)] bg-[var(--wash)] px-2.5 py-2">
            <div className="font-mono text-[10px] text-muted-foreground">
              一手信源已收录 · {matchedFeed.channelName}
              {matchedFeed.score !== null ? ` · 热度 ${matchedFeed.score}` : ''}
            </div>
            <div className="mt-0.5 line-clamp-2 text-[11.5px] font-medium text-foreground">{matchedFeed.title}</div>
          </div>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}

function EnrichedText({ text, enrich }: { text: string; enrich: boolean }): ReactNode {
  if (!enrich || !text) return text;
  const tokens = splitEntityTokens(text);
  if (tokens.length === 1 && tokens[0].kind === 'text') return text;

  return tokens.map((token, idx) => {
    if (token.kind === 'cve') return <CveToken key={idx} code={token.value} />;
    if (token.kind === 'metric') {
      return (
        <span key={idx} className="md-token-metric">
          {token.value}
        </span>
      );
    }
    return <Fragment key={idx}>{token.value}</Fragment>;
  });
}

export function Inline({ nodes, enrich = false }: { nodes: InlineNode[]; enrich?: boolean }): ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'link': {
        if (node.kind === 'url') {
          return <CitationUrlLink key={i} href={node.href} label={node.label} />;
        }
        return (
          <a
            key={i}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className={node.kind ? `md-${node.kind}` : undefined}
          >
            {node.label}
          </a>
        );
      }
      case 'strong':
        return (
          <strong key={i}>
            <Inline nodes={node.children} enrich={enrich} />
          </strong>
        );
      case 'em':
        return (
          <em key={i}>
            <Inline nodes={node.children} enrich={enrich} />
          </em>
        );
      case 'del':
        return (
          <del key={i}>
            <Inline nodes={node.children} enrich={enrich} />
          </del>
        );
      case 'code':
        return <code key={i}>{node.text}</code>;
      case 'br':
        return <br key={i} />;
      case 'text':
        return <EnrichedText key={i} text={node.text} enrich={enrich} />;
    }
  });
}

/** 固定宽度基线对齐的键值表：议题核心句与编辑判定拥有专属排印层次。 */
export function Lines({ lines, apparatus = false }: { lines: Line[]; apparatus?: boolean }) {
  return (
    <div className={apparatus ? 'md-fields md-apparatus' : 'md-fields'}>
      {lines.map((line, i) => {
        if (!line.label) {
          return (
            <p key={i} className={`md-line ${toneClass(line.tone) ?? ''}`.trim()}>
              <Inline nodes={line.nodes} enrich={!apparatus} />
            </p>
          );
        }
        const { emphasized, thesis } = classifyFieldLabel(line.label, apparatus);
        const cls = [
          'md-field',
          toneClass(line.tone),
          emphasized ? 'md-field-strong' : undefined,
          thesis ? 'md-field-thesis' : undefined,
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div key={i} className={cls}>
            <span className="md-label">{line.label}</span>
            <span className="md-value">
              <Inline nodes={line.nodes} enrich={!apparatus} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ProjectRatingStamp({ rating }: { rating: ProjectRating }) {
  return (
    <span className="md-project-rating" title={rating.label}>
      <span className="md-rating-stars" aria-hidden="true">
        {rating.stars}
      </span>
      <span>{rating.label}</span>
    </span>
  );
}
