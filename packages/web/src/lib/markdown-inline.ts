/** 只放行 http(s) 链接，其余协议（javascript:、data: 等）一律当作纯文字。 */
export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'link'; label: string; href: string; kind?: 'url' | 'mention' }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'del'; children: InlineNode[] }
  | { type: 'code'; text: string }
  | { type: 'br' };

/** 同一位置先匹配到的优先：代码 > 链接 > 裸网址 > 粗体 > 删除线 > 斜体 > @账号。 */
const INLINE_TOKENS = new RegExp(
  '(' +
    [
      '`[^`\\n]+`',
      '\\[[^\\]\\n]+\\]\\((?:[^()\\s]|\\([^()\\s]*\\))+\\)',
      'https?:\\/\\/[^\\s<>，；（）、。“”‘’【】「」《》！？]+',
      '\\*\\*(?:[^*\\n]|\\*(?!\\*))+?\\*\\*',
      '~~[^~\\n]+~~',
      '(?<![*\\w])\\*(?![\\s*])[^*\\n]*?[^\\s*]\\*(?![*\\w])',
      '(?<![\\w@./])@[A-Za-z0-9_]{1,15}(?![\\w@])',
    ].join('|') +
    ')',
  'g',
);

const count = (text: string, ch: string) => text.split(ch).length - 1;

/** 网址末尾的英文标点通常属于句子而不是网址；括号成对时保留。 */
function trimUrl(url: string): [url: string, rest: string] {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    const head = url.slice(0, end);
    if (ch === ')' && count(head, '(') >= count(head, ')')) break;
    if (!/[.,;:!?'")\]]/.test(ch)) break;
    end--;
  }
  return [url.slice(0, end), url.slice(end)];
}

/** 裸网址的显示文字：去掉协议与 www.，过长时保留首尾。完整地址放在 title 里。 */
export function shortUrl(href: string, max = 48): string {
  const text = href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return text.length > max ? `${text.slice(0, max - 13)}…${text.slice(-12)}` : text;
}

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = nodes.at(-1);
    if (last?.type === 'text') last.text += value;
    else nodes.push({ type: 'text', text: value });
  };

  for (const token of text.split(INLINE_TOKENS)) {
    if (!token) continue;

    if (token.length > 2 && token.startsWith('`') && token.endsWith('`')) {
      nodes.push({ type: 'code', text: token.slice(1, -1) });
      continue;
    }
    const link = token.match(/^\[([^\]]+)\]\((.+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      if (href) nodes.push({ type: 'link', label: link[1], href });
      else pushText(link[1]);
      continue;
    }
    if (/^https?:\/\//.test(token)) {
      const [url, rest] = trimUrl(token);
      const href = safeHref(url);
      if (href) nodes.push({ type: 'link', label: shortUrl(url), href, kind: 'url' });
      else pushText(url);
      pushText(rest);
      continue;
    }
    if (token.length > 4 && token.startsWith('**') && token.endsWith('**')) {
      nodes.push({ type: 'strong', children: parseInline(token.slice(2, -2)) });
      continue;
    }
    if (token.length > 4 && token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push({ type: 'del', children: parseInline(token.slice(2, -2)) });
      continue;
    }
    if (token.length > 2 && token.startsWith('*') && token.endsWith('*')) {
      nodes.push({ type: 'em', children: parseInline(token.slice(1, -1)) });
      continue;
    }
    if (/^@\w+$/.test(token)) {
      nodes.push({ type: 'link', label: token, href: `https://x.com/${token.slice(1)}`, kind: 'mention' });
      continue;
    }
    pushText(token);
  }
  return nodes;
}
