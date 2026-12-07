import type { HighlighterCore } from 'shiki/core';

export interface HighlightToken {
  content: string;
  light?: string;
  dark?: string;
}

export type HighlightedLines = readonly (readonly HighlightToken[])[];

type LangId =
  | 'typescript'
  | 'tsx'
  | 'javascript'
  | 'python'
  | 'rust'
  | 'go'
  | 'c'
  | 'cpp'
  | 'bash'
  | 'json'
  | 'yaml'
  | 'sql'
  | 'html'
  | 'css'
  | 'diff'
  | 'markdown';

const LANG_ALIASES: Readonly<Record<string, LangId>> = {
  ts: 'typescript',
  typescript: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  javascript: 'javascript',
  py: 'python',
  python: 'python',
  rs: 'rust',
  rust: 'rust',
  go: 'go',
  golang: 'go',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  'c++': 'cpp',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  shell: 'bash',
  console: 'bash',
  json: 'json',
  jsonc: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  sql: 'sql',
  html: 'html',
  xml: 'html',
  css: 'css',
  diff: 'diff',
  patch: 'diff',
  md: 'markdown',
  markdown: 'markdown',
};

const LANG_LOADERS: Record<LangId, () => Promise<unknown>> = {
  typescript: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  bash: () => import('shiki/langs/bash.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
};

let corePromise: Promise<HighlighterCore> | null = null;
const loadedLangs = new Set<LangId>();

export function resolveHighlightLang(rawLang: string): LangId | null {
  const key = rawLang.trim().toLowerCase().split(/\s+/)[0] ?? '';
  return LANG_ALIASES[key] ?? null;
}

async function getHighlighter(lang: LangId): Promise<HighlighterCore> {
  if (!corePromise) {
    corePromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, minLight, minDark] = await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
        import('shiki/themes/min-light.mjs'),
        import('shiki/themes/min-dark.mjs'),
      ]);
      return createHighlighterCore({
        engine: createJavaScriptRegexEngine(),
        themes: [minLight.default, minDark.default],
        langs: [],
      });
    })();
  }
  const highlighter = await corePromise;
  if (!loadedLangs.has(lang)) {
    const grammar = (await LANG_LOADERS[lang]()) as { default: Parameters<HighlighterCore['loadLanguage']>[0] };
    await highlighter.loadLanguage(grammar.default);
    loadedLangs.add(lang);
  }
  return highlighter;
}

/**
 * 纯 JS 引擎（零 WASM）双主题语法分词。
 * 返回纯数据结构由 React 渲染为 <span>，杜绝 dangerouslySetInnerHTML 注入面。
 */
export async function highlightCodeTokens(rawLang: string, code: string): Promise<HighlightedLines | null> {
  const lang = resolveHighlightLang(rawLang);
  if (!lang || !code) return null;
  const highlighter = await getHighlighter(lang);
  const { tokens } = highlighter.codeToTokens(code, {
    lang,
    themes: { light: 'min-light', dark: 'min-dark' },
  });
  return tokens.map((line) =>
    line.map((tok) => {
      const style = tok.htmlStyle as Record<string, string> | undefined;
      return {
        content: tok.content,
        light: style?.color,
        dark: style?.['--shiki-dark'],
      };
    }),
  );
}
