import { isTenMinHeading } from '#shared';
import type { InlineNode, Line, MarkdownBlock } from './markdown.ts';

const SECTION_NUM_MAP: Record<string, string> = {
  '①': '01',
  '②': '02',
  '③': '03',
  '④': '04',
  '⑤': '05',
  '⑥': '06',
  '⑦': '07',
};

const TRAILING_ATTRIBUTION = /^以上内容基于/;
const BYLINE_LABEL = /^(?:作者|作者与账号|发布者)$/;
const NARRATIVE_LABEL = /^发生了什么$/;
const INSIGHT_LABEL = /^(?:为什么值得关注|核心价值|意义|点评)$/;
const EMPHASIS_FIELD_LABEL = /^(?:分析|推荐|推荐程度|理由)$/;
const THESIS_FIELD_LABEL = /^(?:核心|核心问题|核心功能)$/;
const RATING_FIELD_LABEL = /^(?:推荐|推荐程度)$/;

/** 正文里的硬核技术指标与编号：CVE/GHSA、arXiv 编号、模型参数量、倍数与百分比涨跌、赏金金额。 */
const ENTITY_TOKEN =
  /(\b(?:CVE-\d{4}-\d{4,7}|GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})\b|\b\d{4}\.\d{4,5}(?:v\d+)?\b|[+-]?\d+(?:\.\d+)?(?:–|-|~)\d+(?:\.\d+)?(?:%|×|x|B)\b|[+-]\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?(?:–|-)\d+(?:\.\d+)?×|\b\d+(?:\.\d+)?×|\$\d+(?:\.\d+)?[kKmMbB]?\b|\b\d{1,4}(?:\.\d+)?[BMK]\s*(?:MoE|active|context)\b)/g;

export interface SmartCitation {
  prefix: string | null;
  text: string;
}

export type EntityToken =
  | { kind: 'text'; value: string }
  | { kind: 'cve'; value: string }
  | { kind: 'metric'; value: string };

export interface HeatSignal {
  level: 1 | 2 | 3;
  summary: string;
}

export interface ProjectRating {
  stars: string;
  label: string;
}

export type ParsedChapterHeading =
  | { kind: 'plain' }
  | { kind: 'chapter'; num: string; title: string; note: string | null; isDigest: boolean };

export interface StorySections {
  bylines: Line[];
  narratives: Line[];
  insights: Line[];
  otherFields: Line[];
  footers: Line[];
}

export interface EntryBlock {
  type: 'entry';
  heading: InlineNode[];
  note: InlineNode[] | null;
  lines: Line[];
  rating: ProjectRating | null;
}

export interface TearSheetBlock {
  type: 'tearsheet';
  id: string;
  headingNodes: InlineNode[];
  children: BriefingBlock[];
}

export type BriefingBlock = MarkdownBlock | EntryBlock | TearSheetBlock;

export const toneClass = (tone: Line['tone']): string | undefined => (tone ? `tone-${tone}` : undefined);

export function inlinePlainText(nodes: readonly InlineNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text' || n.type === 'code') return n.text;
      if (n.type === 'link') return n.label;
      if (n.type === 'br') return ' ';
      return inlinePlainText(n.children);
    })
    .join('')
    .trim();
}

/** 把冗长的裸 URL（尤其是 X status、GitHub 仓库、arXiv 预印本）提炼为高辨识度信源引文。 */
export function formatSmartCitation(href: string, fallback: string): SmartCitation {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, '');
    const parts = u.pathname.split('/').filter(Boolean);

    if ((host === 'x.com' || host === 'twitter.com') && parts[0]) {
      return { prefix: '𝕏', text: `@${parts[0]}` };
    }
    if (host === 'github.com' && parts.length >= 2) {
      const suffix = parts[2] === 'releases' ? ' · release' : parts[2] === 'security' ? ' · advisory' : '';
      return { prefix: 'GH', text: `${parts[0]}/${parts[1]}${suffix}` };
    }
    if (host === 'arxiv.org' && parts.length >= 2) {
      return { prefix: 'arXiv', text: parts.slice(1).join('/').replace(/\.pdf$/, '') };
    }
    if (host === 'huggingface.co' && parts.length >= 1) {
      return { prefix: 'HF', text: parts.slice(0, 2).join('/') };
    }
    if (host === 'openwall.com' && u.pathname.includes('oss-security')) {
      return { prefix: 'oss-sec', text: parts.slice(-3).join('/') };
    }
    if (host === 'nvd.nist.gov' && parts.at(-1)?.startsWith('CVE-')) {
      return { prefix: 'NVD', text: parts.at(-1)! };
    }
  } catch {
    // 非标准 URL 保持回退文字
  }
  return { prefix: null, text: fallback };
}

/** 在纯文本节点中切分出 CVE/GHSA 编号与硬核量化指标，供视图层渲染精工等宽印记。 */
export function splitEntityTokens(text: string): EntityToken[] {
  if (!text) return [];
  const parts = text.split(ENTITY_TOKEN);
  if (parts.length === 1) return [{ kind: 'text', value: text }];

  const tokens: EntityToken[] = [];
  for (let idx = 0; idx < parts.length; idx++) {
    const part = parts[idx];
    if (!part) continue;
    if (idx % 2 === 1) {
      tokens.push(/^(?:CVE-|GHSA-)/i.test(part) ? { kind: 'cve', value: part } : { kind: 'metric', value: part });
    } else {
      tokens.push({ kind: 'text', value: part });
    }
  }
  return tokens;
}

export function classifyFieldLabel(label: string, apparatus = false): { emphasized: boolean; thesis: boolean } {
  return {
    emphasized: EMPHASIS_FIELD_LABEL.test(label),
    thesis: !apparatus && THESIS_FIELD_LABEL.test(label),
  };
}

/** 从「热度 / 互动量」文本中推断 1–3 格信号强度刻度（仅映射原文量级描述，无虚构分值）。 */
export function inferHeatLevel(lines: readonly Line[]): HeatSignal | null {
  const heatLine = lines.find((l) => l.tone === 'meta' || (l.label && /热度|互动/.test(l.label)));
  const sourceText = lines.map((l) => inlinePlainText(l.nodes)).join(' ');
  const text = heatLine ? inlinePlainText(heatLine.nodes) : '';
  const combined = `${text} ${sourceText}`;

  if (/极高|百万|\d+(?:\.\d+)?M\s*views|[5-9]\d{2,}\s*likes|\d+k\+?\s*likes/i.test(combined)) {
    return { level: 3, summary: text || '高热信号' };
  }
  if (/中高|较高|广泛|\d+\s*万|[1-4]\d{2}\s*likes|高互动/i.test(combined)) {
    return { level: 2, summary: text || '中高讨论' };
  }
  if (heatLine) {
    return { level: 1, summary: text || '常规信号' };
  }
  return null;
}

/** 从开源项目「推荐 / 推荐程度」字段提取星级印记（★★★ / ★★☆ / ★☆☆）。 */
export function extractProjectRating(lines: readonly Line[]): ProjectRating | null {
  const line = lines.find((l) => l.label && RATING_FIELD_LABEL.test(l.label));
  if (!line) return null;
  const val = inlinePlainText(line.nodes);
  if (/^高|^强烈/.test(val)) return { stars: '★★★', label: '重点推荐' };
  if (/^中高/.test(val)) return { stars: '★★☆', label: '值得跟进' };
  if (/^中/.test(val)) return { stars: '★☆☆', label: '持续观察' };
  return null;
}

export function parseVoiceItem(nodes: readonly InlineNode[]): { monogram: string | null; longTerm: boolean } {
  const plain = inlinePlainText(nodes);
  const handleMatch = plain.match(/^@([A-Za-z0-9_]{1,15})/);
  return {
    monogram: handleMatch ? handleMatch[1][0].toUpperCase() : null,
    longTerm: /长期关注[：:]\s*是|值得长期关注|长期关注（/.test(plain),
  };
}

export function parseChapterHeading(nodes: readonly InlineNode[]): ParsedChapterHeading {
  const fullText = inlinePlainText(nodes);
  const tenMin = isTenMinHeading(fullText);
  const circled = !tenMin ? fullText.match(/^([①②③④⑤⑥⑦])\s*(.*)$/) : null;
  if (!circled && !tenMin) return { kind: 'plain' };

  const num = tenMin ? '10m' : SECTION_NUM_MAP[circled![1]];
  const rest = tenMin ? fullText.replace(/^[①②③④⑤⑥⑦]\s*/, '') : circled![2];
  const parenMatch = rest.match(/^([^（(]+?)[（(]([^）)]+)[）)](.*)$/);
  return {
    kind: 'chapter',
    num,
    title: parenMatch ? `${parenMatch[1].trim()}${parenMatch[3]}` : rest,
    note: parenMatch ? parenMatch[2] : null,
    isDigest: tenMin,
  };
}

/** 将「重点动态」的字段按情报阅读语义分流为署名、叙事正文、批注、键值与底注。 */
export function partitionStoryLines(lines: readonly Line[]): StorySections {
  const sections: StorySections = {
    bylines: [],
    narratives: [],
    insights: [],
    otherFields: [],
    footers: [],
  };
  for (const line of lines) {
    if (line.label && BYLINE_LABEL.test(line.label)) sections.bylines.push(line);
    else if (line.label && NARRATIVE_LABEL.test(line.label)) sections.narratives.push(line);
    else if (line.label && INSIGHT_LABEL.test(line.label)) sections.insights.push(line);
    else if (line.tone === 'source' || line.tone === 'meta') sections.footers.push(line);
    else if (!line.label) sections.narratives.push(line);
    else sections.otherFields.push(line);
  }
  return sections;
}

function tryConsumeEntry(
  blocks: readonly MarkdownBlock[],
  index: number,
): { entry: EntryBlock; nextIndex: number } | null {
  const head = blocks[index];
  if (head?.type !== 'h4') return null;

  const next = blocks[index + 1];
  const afterNext = blocks[index + 2];
  if (next?.type === 'fields') {
    return {
      entry: {
        type: 'entry',
        heading: head.nodes,
        note: null,
        lines: next.lines,
        rating: extractProjectRating(next.lines),
      },
      nextIndex: index + 2,
    };
  }
  if (next?.type === 'p' && next.tone === 'source' && afterNext?.type === 'fields') {
    return {
      entry: {
        type: 'entry',
        heading: head.nodes,
        note: next.nodes,
        lines: afterNext.lines,
        rating: extractProjectRating(afterNext.lines),
      },
      nextIndex: index + 3,
    };
  }
  return null;
}

/**
 * 将平铺的 Markdown AST 归并为情报专著块：
 * 1. 「10 分钟必看」章节自动聚拢为带四角十字准星的 Tear-Sheet（保留文末出处说明在笺外）；
 * 2. 未编号条目（`h4 + fields` 或 `h4 + 来源行 + fields`）合并为带星级评定的 EntryBlock。
 */
export function composeBriefingBlocks(
  blocks: readonly MarkdownBlock[],
  options: { hideLeadingH1?: boolean } = {},
): BriefingBlock[] {
  const result: BriefingBlock[] = [];
  let i = options.hideLeadingH1 && blocks[0]?.type === 'h1' ? 1 : 0;

  while (i < blocks.length) {
    const block = blocks[i];

    if (block.type === 'h2' && isTenMinHeading(inlinePlainText(block.nodes))) {
      const children: BriefingBlock[] = [];
      let k = i + 1;
      while (k < blocks.length && blocks[k].type !== 'h2') {
        const inner = blocks[k];
        if (inner.type === 'p' && k === blocks.length - 1 && TRAILING_ATTRIBUTION.test(inlinePlainText(inner.nodes))) {
          break;
        }
        const entry = tryConsumeEntry(blocks, k);
        if (entry) {
          children.push(entry.entry);
          k = entry.nextIndex;
          continue;
        }
        children.push(inner);
        k++;
      }
      result.push({ type: 'tearsheet', id: block.id, headingNodes: block.nodes, children });
      i = k;
      continue;
    }

    const entry = tryConsumeEntry(blocks, i);
    if (entry) {
      result.push(entry.entry);
      i = entry.nextIndex;
      continue;
    }

    result.push(block);
    i++;
  }

  return result;
}
