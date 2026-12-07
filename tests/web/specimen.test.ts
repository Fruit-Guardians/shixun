import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FeedCluster, StorySummary } from '#shared';
import { analyzeFeedSpecimen, analyzeStorySpecimen } from '#web/lib/specimen.ts';

const cluster = (over: Partial<FeedCluster> & Pick<FeedCluster, 'id' | 'source' | 'channel' | 'channelName' | 'title' | 'url'>): FeedCluster => ({
  discussionUrl: null,
  summary: '',
  author: null,
  score: null,
  severity: null,
  tags: [],
  publishedAt: '2026-10-19T10:00:00Z',
  related: [],
  ...over,
});

test('analyzeFeedSpecimen classifies CVE/KEV advisories, extracts CVSS gauges, and maps multi-source resonance', () => {
  const vuln = analyzeFeedSpecimen(
    cluster({
      id: 'kev:CVE-2026-102764',
      source: 'kev',
      channel: 'kev',
      channelName: 'CISA KEV',
      title: 'BeyondTrust CVE-2026-102764 Authentication Bypass',
      url: 'https://www.cisa.gov/kev',
      severity: 'critical',
      tags: ['CVSS 9.8', 'BeyondTrust'],
      related: [
        {
          id: 'nvd:CVE-2026-102764',
          channel: 'nvd',
          channelName: 'NVD 高危漏洞',
          source: 'nvd',
          url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-102764',
          discussionUrl: null,
          score: null,
          severity: 'critical',
        },
      ],
    }),
  );

  assert.equal(vuln.species, 'advisory');
  assert.equal(vuln.serialCode, 'CVE-2026-102764');
  assert.equal(vuln.cvss, 9.8);
  assert.equal(vuln.dangerTicks, 10);
  assert.equal(vuln.inTheWild, true);
  assert.equal(vuln.resonance.length, 1);
  assert.equal(vuln.resonance[0]?.label, 'NVD 高危漏洞');
});

test('analyzeFeedSpecimen classifies GitHub repos, arXiv papers, and community threads from real metadata', () => {
  const repo = analyzeFeedSpecimen(
    cluster({
      id: 'github:beam',
      source: 'github',
      channel: 'github-trending',
      channelName: 'GitHub Trending',
      title: 'reflection-ai / beam',
      summary: '501B MoE open weights under Apache 2.0 with 1M context and vLLM support',
      url: 'https://github.com/reflection-ai/beam',
      score: 1420,
      tags: ['Python'],
    }),
  );
  assert.equal(repo.species, 'repo');
  assert.equal(repo.repoSlug, 'reflection-ai/beam');
  assert.ok(repo.chips.includes('Python'));

  const paper = analyzeFeedSpecimen(
    cluster({
      id: 'papers:2610.14162',
      source: 'papers',
      channel: 'hf-papers',
      channelName: 'HF Daily Papers',
      title: 'Stanford Next-Concept Modeling (NCM)',
      summary: '10–31× faster than diffusion baselines with VQ-VAE',
      url: 'https://arxiv.org/abs/2610.14162',
    }),
  );
  assert.equal(paper.species, 'paper');
  assert.equal(paper.arxivId, '2610.14162');
  assert.equal(paper.serialCode, 'arXiv:2610.14162');

  const thread = analyzeFeedSpecimen(
    cluster({
      id: 'hackernews:99',
      source: 'hackernews',
      channel: 'hackernews',
      channelName: 'Hacker News',
      title: 'Ask HN: Production experience with SQLite on NVMe?',
      url: 'https://news.ycombinator.com/item?id=99',
      discussionUrl: 'https://news.ycombinator.com/item?id=99',
      author: 'pg',
      score: 512,
    }),
  );
  assert.equal(thread.species, 'discussion');
  assert.equal(thread.authorHandle, '@pg');
});

test('analyzeStorySpecimen extracts real species without inventing repo slugs or corroborating sources', () => {
  const story: StorySummary = {
    id: '2026-10-16:2',
    reportId: '2026-10-16_global',
    date: '2026-10-16',
    topic: '全球技术社区',
    index: 2,
    title: 'Reflection AI 开源 Beam 权重（Apache 2.0）',
    summary: '发布 501B MoE（23B active）开源权重，支持 1M context，集成 vLLM 与 Hugging Face。',
    tags: ['人工智能', '开源'],
  };
  const g = analyzeStorySpecimen(story);
  assert.equal(g.species, 'repo');
  // 正文里没有仓库链接，就不猜一个出来。
  assert.equal(g.repoSlug, null);
  // 正文“提到” Hugging Face 不等于被它印证。
  assert.deepEqual(g.resonance, []);

  const linked = analyzeStorySpecimen({ ...story, summary: `${story.summary} 仓库 github.com/reflection-ai/beam` });
  assert.equal(linked.repoSlug, 'reflection-ai/beam');
});

test('advisory gauges only print a CVSS score that the source actually states', () => {
  const base = {
    id: 'nvd:CVE-2026-1',
    source: 'nvd' as const,
    channel: 'nvd',
    channelName: 'NVD',
    title: 'CVE-2026-1 heap overflow',
    url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-1',
  };
  const graded = analyzeFeedSpecimen(cluster({ ...base, severity: 'high' }));
  assert.equal(graded.cvss, null);
  assert.equal(graded.dangerTicks, 8);

  const unknown = analyzeFeedSpecimen(cluster({ ...base, source: 'security', title: 'New RCE exploit chain published' }));
  assert.equal(unknown.species, 'advisory');
  assert.equal(unknown.cvss, null);
  assert.equal(unknown.dangerTicks, 0);
});
