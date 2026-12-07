'use client';

import { ArrowUpRight, Check } from 'lucide-react';
import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import type { InlineNode, Line } from '../../lib/markdown.ts';
import {
  classifyFieldLabel,
  formatSmartCitation,
  splitEntityTokens,
  toneClass,
} from '../../lib/markdown-briefing.ts';
import type { ProjectRating } from '../../lib/markdown-briefing.ts';

function CveToken({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="md-token-cve"
      title={`点击复制 ${code}`}
      onClick={() => {
        navigator.clipboard?.writeText(code).then(() => {
          setCopied(true);
          toast(`已复制编号 ${code}`);
          setTimeout(() => setCopied(false), 1400);
        });
      }}
    >
      <span className="md-token-cve-dot" aria-hidden="true" />
      <span>{code}</span>
      {copied && <Check className="ml-0.5 inline size-2.5" aria-hidden="true" />}
    </button>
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
          const cite = formatSmartCitation(node.href, node.label);
          return (
            <a
              key={i}
              href={node.href}
              target="_blank"
              rel="noopener noreferrer"
              className="md-url"
              title={node.href}
            >
              {cite.prefix && <span className="md-cite-prefix">{cite.prefix}</span>}
              <span>{cite.text}</span>
              <ArrowUpRight className="md-cite-arrow" aria-hidden="true" />
            </a>
          );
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
