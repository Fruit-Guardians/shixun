'use client';

import { Bookmark } from 'lucide-react';
import { useMemo } from 'react';
import { tagsFor } from '#shared';
import type { MarkdownBlock } from '../../lib/markdown.ts';
import {
  inferHeatLevel,
  inlinePlainText,
  partitionStoryLines,
  toneClass,
} from '../../lib/markdown-briefing.ts';
import { Inline, Lines } from './InlineNodes.tsx';

function SignalStrengthBars({ level, title }: { level: 1 | 2 | 3; title: string }) {
  return (
    <span className="md-heat-meter" data-heat={level} title={`社区讨论热度：${title}`} aria-label={`信号热度 ${level} 级`}>
      <span className={level >= 1 ? 'is-on' : undefined} />
      <span className={level >= 2 ? 'is-on' : undefined} />
      <span className={level >= 3 ? 'is-on' : undefined} />
    </span>
  );
}

export interface StoryArticleProps {
  block: Extract<MarkdownBlock, { type: 'story' }>;
  reportId?: string;
  saved?: boolean;
  dimmed?: boolean;
  onToggleSave?: (storyId: string) => void;
}

/** 重点动态情报条目：左侧编号+3格热度仪 · 领域标签与页内收藏 · 指标高光正文 · 墨线批注 · 智能信源引文。 */
export function StoryArticle({ block, reportId, saved = false, dimmed = false, onToggleSave }: StoryArticleProps) {
  const { bylines, narratives, insights, otherFields, footers } = useMemo(
    () => partitionStoryLines(block.lines),
    [block.lines],
  );
  const titleText = useMemo(() => inlinePlainText(block.nodes), [block.nodes]);
  const domainTags = useMemo(() => {
    const summaryText = narratives.map((l) => inlinePlainText(l.nodes)).join(' ');
    return tagsFor(`${titleText}\n${summaryText}`).slice(0, 2);
  }, [titleText, narratives]);
  const heat = useMemo(() => inferHeatLevel(block.lines), [block.lines]);

  const storyIndex = Number(block.id.replace('story-', ''));
  const storyUid = reportId && !Number.isNaN(storyIndex) ? `${reportId}--${storyIndex}` : null;

  return (
    <article className={dimmed ? 'md-story is-dimmed' : 'md-story'} aria-labelledby={block.id}>
      <div className="md-story-gutter">
        {block.number !== null && <span className="md-story-no">{String(block.number).padStart(2, '0')}</span>}
        {heat && <SignalStrengthBars level={heat.level} title={heat.summary} />}
      </div>

      <div className="md-story-col">
        <div className="md-story-topline">
          <div className="md-story-domains">
            {domainTags.map((tag) => (
              <span key={tag} className="md-domain-tag">
                {tag}
              </span>
            ))}
          </div>
          {onToggleSave && storyUid && (
            <button
              type="button"
              onClick={() => onToggleSave(storyUid)}
              aria-pressed={saved}
              aria-label={saved ? `取消收藏：${titleText}` : `收藏到稍后阅读：${titleText}`}
              className={saved ? 'md-story-save is-saved' : 'md-story-save'}
            >
              <Bookmark className="size-3" fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
              <span>{saved ? '已收藏' : '收藏'}</span>
            </button>
          )}
        </div>

        <h3 id={block.id}>
          <Inline nodes={block.nodes} enrich />
        </h3>

        {bylines.length > 0 && (
          <div className="md-story-byline">
            {bylines.map((line, idx) => (
              <span key={idx}>
                {line.label && <span className="sr-only">{line.label}：</span>}
                <Inline nodes={line.nodes} />
              </span>
            ))}
          </div>
        )}

        {narratives.length > 0 && (
          <div className="md-story-body">
            {narratives.map((line, idx) => (
              <p key={idx} className={toneClass(line.tone)}>
                <Inline nodes={line.nodes} enrich />
              </p>
            ))}
          </div>
        )}

        {otherFields.length > 0 && <Lines lines={otherFields} />}

        {insights.length > 0 && (
          <div className="md-story-marginalia">
            {insights.map((line, idx) => (
              <p key={idx} className="md-marginalia-text">
                <span className="md-marginalia-lead">关注点 — </span>
                <Inline nodes={line.nodes} enrich />
              </p>
            ))}
          </div>
        )}

        {footers.length > 0 && (
          <footer className="md-story-apparatus">
            <Lines lines={footers} apparatus />
          </footer>
        )}
      </div>
    </article>
  );
}
