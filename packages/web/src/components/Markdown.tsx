'use client';

import { Check, Copy } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { toast } from 'sonner';
import type { Category, FeedItem } from '#shared';
import { highlightCodeTokens, resolveHighlightLang } from '../lib/code-highlight.ts';
import type { HighlightedLines } from '../lib/code-highlight.ts';
import { parseMarkdown } from '../lib/markdown.ts';
import type { InlineNode, ListBlock } from '../lib/markdown.ts';
import {
  composeBriefingBlocks,
  extractProjectRating,
  inlinePlainText,
  parseChapterHeading,
  parseVoiceItem,
  toneClass,
} from '../lib/markdown-briefing.ts';
import type { BriefingBlock } from '../lib/markdown-briefing.ts';
import type { ReaderFont, ReaderSize } from '../lib/preferences.ts';
import { Inline, Lines, ProjectRatingStamp } from './markdown/InlineNodes.tsx';
import { ReaderLookupProvider } from './markdown/ReaderLookupContext.tsx';
import { StoryArticle } from './markdown/StoryArticle.tsx';

export { inlinePlainText };

function VoiceBulletItem({ item }: { item: ListBlock['items'][number] }) {
  const { monogram, longTerm } = parseVoiceItem(item.nodes);
  return (
    <li>
      {monogram && (
        <span className="md-voice-monogram" aria-hidden="true">
          {monogram}
        </span>
      )}
      <span className="md-item-lead">
        <Inline nodes={item.nodes} enrich />
        {longTerm && <span className="md-voice-stamp">长期关注</span>}
      </span>
      {item.lines.length > 0 && <Lines lines={item.lines} />}
      {item.children && <List block={item.children} />}
    </li>
  );
}

function List({ block, inTearSheet = false }: { block: ListBlock; inTearSheet?: boolean }) {
  const structured = block.ordered && block.items.some((item) => item.lines.length > 0);
  const voiceList = !block.ordered && block.items.some((item) => /^@[A-Za-z0-9_]/.test(inlinePlainText(item.nodes)));
  const listClass = !block.ordered
    ? voiceList
      ? 'md-list md-list-voices'
      : 'md-list md-list-bullets'
    : structured
      ? 'md-list md-list-entries'
      : inTearSheet
        ? 'md-list md-list-tearsheet'
        : 'md-list md-list-ledger';

  if (!block.ordered && voiceList) {
    return (
      <ul className={listClass}>
        {block.items.map((item, i) => (
          <VoiceBulletItem key={i} item={item} />
        ))}
      </ul>
    );
  }

  const items = block.items.map((item, i) => {
    const idx = block.start + i;
    const rating = structured ? extractProjectRating(item.lines) : null;
    return (
      <li key={i}>
        {block.ordered ? (
          <div className="md-ledger-grid">
            <span className="md-hang-no">{String(idx).padStart(2, '0')}</span>
            <div className="md-ledger-main">
              <div className="md-item-lead-row">
                <span className="md-item-lead">
                  <Inline nodes={item.nodes} enrich />
                </span>
                {rating && <ProjectRatingStamp rating={rating} />}
              </div>
              {item.lines.length > 0 && <Lines lines={item.lines} />}
              {item.children && <List block={item.children} />}
            </div>
          </div>
        ) : (
          <>
            <span className="md-item-lead">
              <Inline nodes={item.nodes} enrich />
            </span>
            {item.lines.length > 0 && <Lines lines={item.lines} />}
            {item.children && <List block={item.children} />}
          </>
        )}
      </li>
    );
  });

  return block.ordered ? (
    <ol className={listClass} start={block.start === 1 ? undefined : block.start}>
      {items}
    </ol>
  ) : (
    <ul className={listClass}>{items}</ul>
  );
}

/** 章节大标题：瑞士悬挂网格（左侧等宽章节号 + 右侧纯墨标题）。 */
function SectionHeading({ id, nodes }: { id: string; nodes: InlineNode[] }) {
  const parsed = parseChapterHeading(nodes);
  if (parsed.kind === 'plain') {
    return (
      <h2 id={id}>
        <Inline nodes={nodes} />
      </h2>
    );
  }

  return (
    <h2 id={id} className={parsed.isDigest ? 'md-chapter md-chapter-digest' : 'md-chapter'}>
      <span className="md-chapter-no" aria-hidden="true">
        {parsed.num}
      </span>
      <span className="md-chapter-main">
        <span className="md-chapter-title">{parsed.title}</span>
        {parsed.note && <span className="md-chapter-note">{parsed.note}</span>}
      </span>
    </h2>
  );
}

function CodeFrame({ lang, text }: { lang: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const key = `${lang}::${text}`;
  const [highlighted, setHighlighted] = useState<{ key: string; lines: HighlightedLines } | null>(null);
  const tokens = highlighted?.key === key ? highlighted.lines : null;

  useEffect(() => {
    if (!resolveHighlightLang(lang) || !text) return;
    let cancelled = false;
    highlightCodeTokens(lang, text)
      .then((lines) => {
        if (!cancelled && lines) setHighlighted({ key, lines });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang, text, key]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      toast('代码已复制');
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="md-code-frame">
      <div className="md-code-bar">
        <span className="md-code-lang">{lang || 'plain'}</span>
        <button type="button" className="md-code-copy" onClick={handleCopy} aria-label="复制代码">
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
      </div>
      <pre className="md-code" data-lang={lang || undefined}>
        <code>
          {tokens
            ? tokens.map((line, lineIdx) => (
                <Fragment key={lineIdx}>
                  {lineIdx > 0 && '\n'}
                  {line.map((tok, tokIdx) =>
                    tok.light || tok.dark ? (
                      <span
                        key={tokIdx}
                        className="shiki-token"
                        style={
                          {
                            '--shiki-light': tok.light,
                            '--shiki-dark': tok.dark,
                          } as CSSProperties
                        }
                      >
                        {tok.content}
                      </span>
                    ) : (
                      <Fragment key={tokIdx}>{tok.content}</Fragment>
                    ),
                  )}
                </Fragment>
              ))
            : text}
        </code>
      </pre>
    </div>
  );
}

interface BlockProps {
  block: BriefingBlock;
  reportId?: string;
  savedIds?: ReadonlySet<string>;
  focusCategory?: Category | null;
  storyTagsByIndex?: ReadonlyMap<number, readonly string[]>;
  onToggleSave?: (storyId: string) => void;
  inTearSheet?: boolean;
}

function Block({
  block,
  reportId,
  savedIds,
  focusCategory,
  storyTagsByIndex,
  onToggleSave,
  inTearSheet = false,
}: BlockProps): ReactNode {
  switch (block.type) {
    case 'h1':
      return (
        <h1>
          <Inline nodes={block.nodes} />
        </h1>
      );
    case 'h2':
      return <SectionHeading id={block.id} nodes={block.nodes} />;
    case 'h3':
      return (
        <h3>
          <Inline nodes={block.nodes} />
        </h3>
      );
    case 'h4':
      return (
        <h4>
          <Inline nodes={block.nodes} />
        </h4>
      );
    case 'entry':
      return (
        <div className="md-unnumbered-entry">
          <div className="md-item-lead-row">
            <h4 className="md-entry-heading">
              <Inline nodes={block.heading} enrich />
            </h4>
            {block.rating && <ProjectRatingStamp rating={block.rating} />}
          </div>
          {block.note && (
            <p className="md-entry-subnote">
              <Inline nodes={block.note} />
            </p>
          )}
          <Lines lines={block.lines} />
        </div>
      );
    case 'tearsheet':
      return (
        <section className="md-tearsheet" aria-labelledby={block.id}>
          <span className="md-tearsheet-corner is-tl" aria-hidden="true" />
          <span className="md-tearsheet-corner is-tr" aria-hidden="true" />
          <span className="md-tearsheet-corner is-bl" aria-hidden="true" />
          <span className="md-tearsheet-corner is-br" aria-hidden="true" />
          <SectionHeading id={block.id} nodes={block.headingNodes} />
          {block.children.map((inner, idx) => (
            <Block key={idx} block={inner} inTearSheet />
          ))}
        </section>
      );
    case 'story': {
      const idx = Number(block.id.replace('story-', ''));
      const uid = reportId && !Number.isNaN(idx) ? `${reportId}--${idx}` : '';
      const tags = storyTagsByIndex?.get(idx);
      const dimmed = Boolean(focusCategory && focusCategory !== '全部' && tags && !tags.includes(focusCategory));
      return (
        <StoryArticle
          block={block}
          reportId={reportId}
          saved={Boolean(uid && savedIds?.has(uid))}
          dimmed={dimmed}
          onToggleSave={onToggleSave}
        />
      );
    }
    case 'p':
      return (
        <p className={toneClass(block.tone)}>
          <Inline nodes={block.nodes} enrich />
        </p>
      );
    case 'fields':
      return <Lines lines={block.lines} />;
    case 'list':
      return <List block={block} inTearSheet={inTearSheet} />;
    case 'quote':
      return (
        <blockquote>
          {block.blocks.map((inner, i) => (
            <Block key={i} block={inner} />
          ))}
        </blockquote>
      );
    case 'code':
      return <CodeFrame lang={block.lang} text={block.text} />;
    case 'table':
      return (
        <div className="md-table" role="region" aria-label="表格" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {block.head.map((cell, c) => (
                  <th key={c} style={block.align[c] ? { textAlign: block.align[c] } : undefined}>
                    <Inline nodes={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} style={block.align[c] ? { textAlign: block.align[c] } : undefined}>
                      <Inline nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'hr':
      return <hr />;
  }
}

export interface MarkdownProps {
  raw: string;
  /** 外层刊头已承载主标题时隐藏首块 h1。 */
  hideLeadingH1?: boolean;
  font?: ReaderFont;
  size?: ReaderSize;
  /** 可选资讯增强：关联日报 ID 后支持单条动态收藏与领域透镜聚焦。 */
  reportId?: string;
  savedStoryIds?: ReadonlySet<string>;
  onToggleSaveStory?: (storyId: string) => void;
  focusCategory?: Category | null;
  storyTagsByIndex?: ReadonlyMap<number, readonly string[]>;
  /** 可选一手信源上下文：悬停 CVE 令牌与外链时与 138 频道实时记录互相对照。 */
  feedItems?: readonly FeedItem[];
}

/** 纸本专著 × 情报精工 Markdown 渲染：通过纯函数 AST 编排将五大资讯板块映射为声明式视图块。 */
export default function Markdown({
  raw,
  hideLeadingH1 = false,
  font,
  size,
  reportId,
  savedStoryIds,
  onToggleSaveStory,
  focusCategory = null,
  storyTagsByIndex,
  feedItems,
}: MarkdownProps) {
  const blocks = useMemo(() => composeBriefingBlocks(parseMarkdown(raw), { hideLeadingH1 }), [raw, hideLeadingH1]);

  return (
    <ReaderLookupProvider items={feedItems}>
      <div className="markdown" data-reader-font={font} data-reader-size={size}>
        {blocks.map((block, i) => (
          <Block
            key={i}
            block={block}
            reportId={reportId}
            savedIds={savedStoryIds}
            focusCategory={focusCategory}
            storyTagsByIndex={storyTagsByIndex}
            onToggleSave={onToggleSaveStory}
          />
        ))}
      </div>
    </ReaderLookupProvider>
  );
}
