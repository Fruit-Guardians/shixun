import { CATEGORIES, extractArxivIds, extractCveIds, extractGhsaIds, extractGithubRepo } from '#shared';
import type { Category, FeedCluster, FeedSeverity, StorySummary } from '#shared';
import { FEED_SOURCE_CODES, tagCode } from './labels.ts';

/** 拾讯五类由真实数据基因决定的信号物种。 */
export type SignalSpecies = 'advisory' | 'repo' | 'paper' | 'discussion' | 'essay';

export interface SpecimenResonanceItem {
  id: string;
  label: string;
  href?: string;
  channelId?: string;
}

export interface SpecimenGenome {
  species: SignalSpecies;
  /** 核心识别铭牌（如 `CVE-2026-102764`、`arXiv:2610.14162`、`reflection/beam`）。 */
  serialCode: string;
  /** 原文明确写出的 CVSS 评分（0..10）；没有时为 null，不做估算。仅 `advisory` 物种使用。 */
  cvss: number | null;
  /** 漏洞铭牌 10 格刻度点亮数（0..10，0 表示没有可靠风险信号，不显示刻度条）。 */
  dangerTicks: number;
  /** 是否属于 CISA KEV / 在野活跃利用。 */
  inTheWild: boolean;
  /** 开源项目仓库或模型坐标（供一键复制）。 */
  repoSlug: string | null;
  /** 预印本编号（如 `2610.14162`）。 */
  arxivId: string | null;
  /** 作者或原帖账号（如 `@sweis`）。 */
  authorHandle: string | null;
  /** 从标签与正文中提取的真实技术特征芯片（最多 3 枚）。 */
  chips: string[];
  /** 除主来源外的跨源印证列表（非空时触发物理叠纸效果）。 */
  resonance: SpecimenResonanceItem[];
}

export const SIGNAL_SPECIES_META: Record<SignalSpecies, { code: string; shortLabel: string; filterLabel: string }> = {
  advisory: { code: 'VULN', shortLabel: '漏洞情报', filterLabel: '漏洞情报' },
  repo: { code: 'REPO', shortLabel: '开源仓库', filterLabel: '开源项目' },
  paper: { code: 'PAPER', shortLabel: '研究论文', filterLabel: '研究论文' },
  discussion: { code: 'PULSE', shortLabel: '社区讨论', filterLabel: '社区讨论' },
  essay: { code: 'ESSAY', shortLabel: '深度长文', filterLabel: '深度长文' },
};

const BARE_ARXIV_PATTERN = /\b(2\d{3}\.\d{4,5})(?:v\d+)?\b/;
const CVSS_PATTERN = /\bCVSS[:\s]*(\d(?:\.\d)?|10(?:\.0)?)\b/i;
const HANDLE_PATTERN = /@([A-Za-z0-9_]{2,24})/;
const REPO_TITLE_PATTERN = /^([A-Za-z0-9_.-]{2,39})\s*\/\s*([A-Za-z0-9_.-]{2,60})(?:\b|$)/;

const VULN_KEYWORDS =
  /\b(0-?day|zero-day|exploit|LPE|RCE|UAF|use-after-free|KEV|bypass|overflow|underflow|sandbox escape|rootkit|privilege escalation|out-of-bounds|OOB)\b|漏洞|提权|绕过|逃逸|利用链|在野利用|投毒|劫持|逆向/i;
const PAPER_KEYWORDS =
  /\b(arXiv|preprint|VQ-VAE|diffusion|latent space|theorem|Quasi-Riemann|Lean)\b|预印本|论文|形式数学|并行生成|潜空间/i;
const REPO_KEYWORDS =
  /\b(Apache 2\.0|MIT License|GPL|open[- ]source|open weights|MoE|vLLM|SGLang|BF16|FP8|NVFP4|MCP|CLI|SDK)\b|开源权重|开源项目|正式开源|开源发布|开源替代/i;
const IN_WILD_POSITIVE = /\b(KEV|in[- ]the[- ]wild|actively exploited)\b|加入\s*KEV/i;
const IN_WILD_CN = /(?:^|[^无未没])(?:在野利用|活跃利用)/;
const IN_WILD_NEGATED = /(?:无|未|没有|尚无|未见|暂无)(?:已知)?(?:在野|活跃利用)/;

function detectInTheWild(text: string): boolean {
  if (IN_WILD_POSITIVE.test(text)) return true;
  if (IN_WILD_NEGATED.test(text)) return false;
  return IN_WILD_CN.test(text);
}

const TECH_TOKEN_PATTERNS: readonly [RegExp, string][] = [
  [/\bApache\s*2\.0\b/i, 'Apache 2.0'],
  [/\bMIT\b/, 'MIT'],
  [/\b\d+B\s*MoE\b/i, 'MoE'],
  [/\b1M\s*context\b/i, '1M ctx'],
  [/\bvLLM\b/i, 'vLLM'],
  [/\bSGLang\b/i, 'SGLang'],
  [/\bBF16\/FP8(?:\/NVFP4)?\b/i, 'FP8/NVFP4'],
  [/\bNIST\s*P-256\b/i, 'NIST P-256'],
  [/\bECDSA\b/i, 'ECDSA'],
  [/\blrand48\b/i, 'lrand48'],
  [/\bLLL\b/, 'LLL'],
  [/\bOpenBSD(?:\s*\d+\.\d+)?\b/i, 'OpenBSD'],
  [/\bLinux\b|内核/i, 'Linux Kernel'],
  [/\bAndroid\b|安卓/i, 'Android'],
  [/\bBinder\b/i, 'Binder'],
  [/\buse-after-free\b|\bUAF\b/i, 'UAF'],
  [/\bKARL\b|\bSMAP\b|\bSMEP\b/i, 'SMAP/SMEP'],
  [/\bLPE\b|本地提权/i, 'LPE'],
  [/\bRCE\b|远程代码执行/i, 'RCE'],
  [/\b0-?day\b|零日/i, '0-day'],
  [/\bCISA\b|\bKEV\b/i, 'CISA KEV'],
  [/\bBeyondTrust\b/i, 'BeyondTrust'],
  [/\bIvanti\b/i, 'Ivanti'],
  [/\bFortinet\b/i, 'Fortinet'],
  [/认证绕过|\bauth(?:entication)?\s*bypass\b/i, 'Auth Bypass'],
  [/沙箱|sandbox/i, 'Sandbox'],
  [/\bVQ-VAE\b/i, 'VQ-VAE'],
  [/\bMCP\b/, 'MCP'],
  [/\bFrida\b/i, 'Frida'],
  [/\bJADX\b/i, 'JADX'],
  [/\bRust\b/i, 'Rust'],
  [/\bTypeScript\b/i, 'TypeScript'],
  [/\bPython\b/i, 'Python'],
  [/\bGo\b|\bGolang\b/i, 'Go'],
];

const BROAD_CATEGORY_SET: ReadonlySet<string> = new Set<Category>(CATEGORIES);
const VERBATIM_TERM_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were', 'not', 'but',
  'via', 'into', 'over', 'than', 'more', 'already', 'clean', 'next', 'new', 'old', 'bug',
  'root', 'exploit', 'agents', 'agent', 'token', 'coding', 'reasoning', 'active', 'context',
  'https', 'http', 'com', 'org', 'net', 'www', 'github', 'arxiv', 'cve', 'ghsa',
]);
const HIGH_SIGNAL_TERM_PATTERN =
  /\b(?:[A-Z][A-Za-z0-9]*(?:[-./][A-Za-z0-9]+)+|[A-Z]{2,}[0-9]*|[A-Z][a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z]{2,}\s+\d+(?:\.\d+)?|[a-z]{4,}(?:-[a-z]{3,})+|lrand48|polysemantic|diffusion|latent\s+space)\b/g;
const PROPER_NOUN_PATTERN = /\b[A-Z][a-z]{3,}\b/g;

function extractTechChips(seedTags: readonly string[], text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val: string) => {
    const clean = val.trim();
    if (!clean || clean.length > 18) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    if (out.some((prev) => prev.toLowerCase().startsWith(`${key} `) || key.startsWith(`${prev.toLowerCase()} `))) {
      return;
    }
    seen.add(key);
    out.push(clean);
  };

  for (const t of seedTags) {
    if (!BROAD_CATEGORY_SET.has(t) && !/^CVSS/i.test(t) && !/^CVE-\d{4}-/i.test(t) && !/条评论$/.test(t)) {
      push(t);
    }
    if (out.length >= 3) return out;
  }

  for (const [pattern, label] of TECH_TOKEN_PATTERNS) {
    if (pattern.test(text)) push(label);
    if (out.length >= 3) return out;
  }

  for (const pattern of [HIGH_SIGNAL_TERM_PATTERN, PROPER_NOUN_PATTERN]) {
    if (out.length >= 3) break;
    for (const match of text.matchAll(pattern)) {
      const term = match[0].replace(/\s+/g, ' ');
      if (term.length < 3 || VERBATIM_TERM_STOPWORDS.has(term.toLowerCase())) continue;
      if (/^(?:CVE|GHSA)-/i.test(term)) continue;
      push(term);
      if (out.length >= 3) break;
    }
  }
  return out;
}

/** 只采信原文里明确写出的 CVSS 分数；没有就返回 null，绝不按严重度“估算”一个分数。 */
function explicitCvss(rawText: string): number | null {
  const explicit = rawText.match(CVSS_PATTERN);
  if (!explicit) return null;
  const parsed = Number.parseFloat(explicit[1]);
  return Number.isNaN(parsed) ? null : Math.min(10, Math.max(0, parsed));
}

/** 刻度格数：优先用真实 CVSS，其次用信源给出的严重度 / 在野标记；都没有时为 0（不显示刻度条）。 */
function riskTicks(cvss: number | null, severity: FeedSeverity | null, inTheWild: boolean): number {
  if (cvss !== null) return Math.min(10, Math.max(1, Math.round(cvss)));
  if (severity === 'critical') return 10;
  if (inTheWild) return 9;
  if (severity === 'high') return 8;
  if (severity === 'medium') return 5;
  if (severity === 'low') return 3;
  return 0;
}

function inferKnownRepoSlug(text: string, url?: string): string | null {
  if (url) {
    const gh = extractGithubRepo(url, false);
    if (gh) return gh;
    try {
      const parsed = new URL(url);
      if (parsed.hostname.endsWith('huggingface.co')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && parts[0] !== 'papers') return `${parts[0]}/${parts[1]}`;
      }
    } catch {
      // ignore invalid URL
    }
  }
  const urlInText = text.match(/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/);
  if (urlInText) return urlInText[1].replace(/\.git$/i, '');
  const titleMatch = text.match(REPO_TITLE_PATTERN);
  if (titleMatch) return `${titleMatch[1]}/${titleMatch[2]}`;
  return null;
}

interface ExtractedSignals {
  cves: string[];
  ghsa: string | null;
  arxivId: string | null;
  repoSlug: string | null;
  inTheWild: boolean;
  handle: string | null;
  chips: string[];
}

function extractCommonSignals(
  fullText: string,
  repoText: string,
  seedTags: readonly string[],
  options: { url?: string; author?: string | null; allowBareArxiv: boolean; forceInTheWild?: boolean },
): ExtractedSignals {
  const cves = extractCveIds(fullText);
  const ghsa = extractGhsaIds(fullText)[0] ?? null;
  const arxivs = extractArxivIds(fullText);
  const arxivId = arxivs[0] ?? (options.allowBareArxiv ? (fullText.match(BARE_ARXIV_PATTERN)?.[1] ?? null) : null);
  const repoSlug = inferKnownRepoSlug(repoText, options.url);
  const inTheWild = Boolean(options.forceInTheWild) || detectInTheWild(fullText);
  const handle = options.author
    ? options.author.startsWith('@')
      ? options.author
      : `@${options.author}`
    : (fullText.match(HANDLE_PATTERN)?.[0] ?? null);

  return {
    cves,
    ghsa,
    arxivId,
    repoSlug,
    inTheWild,
    handle,
    chips: extractTechChips(seedTags, fullText),
  };
}

/** 分析实时聚合信源条目（FeedCluster）的真实信号基因。 */
export function analyzeFeedSpecimen(item: FeedCluster): SpecimenGenome {
  const fullText = `${item.title} ${item.summary} ${item.tags.join(' ')} ${item.url}`;
  const sig = extractCommonSignals(fullText, `${item.title}\n${item.summary}`, item.tags, {
    url: item.url,
    author: item.author,
    allowBareArxiv: item.source === 'papers',
    forceInTheWild: item.source === 'kev',
  });

  let species: SignalSpecies;
  if (
    item.source === 'kev' ||
    item.source === 'nvd' ||
    item.source === 'ghsa' ||
    item.source === 'osv' ||
    item.severity !== null ||
    sig.cves.length > 0 ||
    sig.ghsa !== null ||
    (item.source === 'security' && VULN_KEYWORDS.test(fullText))
  ) {
    species = 'advisory';
  } else if (item.source === 'papers' || sig.arxivId !== null) {
    species = 'paper';
  } else if (item.source === 'github' || item.source === 'releases' || (sig.repoSlug !== null && REPO_KEYWORDS.test(fullText))) {
    species = 'repo';
  } else if (item.source === 'hackernews' || item.source === 'lobsters' || item.source === 'v2ex') {
    species = sig.repoSlug && item.score && item.score >= 200 ? 'repo' : 'discussion';
  } else if (PAPER_KEYWORDS.test(fullText)) {
    species = 'paper';
  } else if (VULN_KEYWORDS.test(fullText)) {
    species = 'advisory';
  } else if (REPO_KEYWORDS.test(fullText) && sig.repoSlug) {
    species = 'repo';
  } else {
    species = 'essay';
  }

  const cvss = species === 'advisory' ? explicitCvss(fullText) : null;
  const dangerTicks = species === 'advisory' ? riskTicks(cvss, item.severity, sig.inTheWild) : 0;
  const serialCode =
    sig.cves[0] ??
    sig.ghsa ??
    (sig.arxivId ? `arXiv:${sig.arxivId}` : null) ??
    sig.repoSlug ??
    (species === 'advisory' ? (sig.inTheWild ? 'KEV · ACTIVE' : 'SEC · ADVISORY') : FEED_SOURCE_CODES[item.source]);

  return {
    species,
    serialCode,
    cvss,
    dangerTicks,
    inTheWild: sig.inTheWild,
    repoSlug: sig.repoSlug,
    arxivId: sig.arxivId,
    authorHandle: sig.handle,
    chips: sig.chips,
    resonance: item.related.map((rel) => ({
      id: rel.id,
      label: rel.channelName,
      href: rel.discussionUrl ?? rel.url,
      channelId: rel.channel,
    })),
  };
}

/** 分析种子/日报故事条目（StorySummary）的真实信号基因。 */
export function analyzeStorySpecimen(story: StorySummary): SpecimenGenome {
  const fullText = `${story.title} ${story.summary} ${story.tags.join(' ')}`;
  const sig = extractCommonSignals(fullText, fullText, story.tags, { allowBareArxiv: true });

  let species: SignalSpecies;
  if (sig.cves.length > 0 || sig.inTheWild || /\b(exploit|LPE|RCE|UAF|0day)\b|漏洞|提权|绕过|逃逸|利用链|投毒/i.test(story.title)) {
    species = 'advisory';
  } else if (REPO_KEYWORDS.test(story.title) || (sig.repoSlug !== null && REPO_KEYWORDS.test(fullText))) {
    species = 'repo';
  } else if (sig.arxivId !== null || PAPER_KEYWORDS.test(fullText)) {
    species = 'paper';
  } else if (sig.handle !== null || /评论|回应|讨论|批评|观点/i.test(story.title)) {
    species = 'discussion';
  } else {
    species = 'essay';
  }

  const cvss = species === 'advisory' ? explicitCvss(fullText) : null;
  const dangerTicks = species === 'advisory' ? riskTicks(cvss, null, sig.inTheWild) : 0;
  const fallbackBadge = story.tags[0] ? tagCode(story.tags[0]) : 'SIG';
  const serialCode =
    sig.cves[0] ??
    (sig.arxivId ? `arXiv:${sig.arxivId}` : null) ??
    sig.repoSlug ??
    (species === 'advisory' ? (sig.inTheWild ? 'KEV · IN-WILD' : 'EXPLOIT · CHAIN') : fallbackBadge);

  return {
    species,
    serialCode,
    cvss,
    dangerTicks,
    inTheWild: sig.inTheWild,
    repoSlug: sig.repoSlug,
    arxivId: sig.arxivId,
    authorHandle: sig.handle,
    chips: sig.chips,
    resonance: [],
  };
}
