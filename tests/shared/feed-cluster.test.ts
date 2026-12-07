import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clusterFeedItems, extractArxivIds, extractCveIds, extractGithubRepo, normalizeFeedUrl } from '#shared';
import type { FeedItem } from '#shared';

const item = (over: Partial<FeedItem> & Pick<FeedItem, 'id' | 'source' | 'channel' | 'channelName' | 'title' | 'url'>): FeedItem => ({
  discussionUrl: null,
  summary: '',
  author: null,
  score: null,
  severity: null,
  tags: [],
  publishedAt: '2026-10-19T10:00:00.000Z',
  ...over,
});

test('extractCveIds returns unique uppercased CVE identifiers', () => {
  assert.deepEqual(extractCveIds('Fix cve-2026-12345 and CVE-2026-12345 plus CVE-2025-0001'), ['CVE-2026-12345', 'CVE-2025-0001']);
  assert.deepEqual(extractCveIds('no cve here'), []);
});

test('normalizeFeedUrl strips www, tracking params, trailing slashes and fragments', () => {
  assert.equal(
    normalizeFeedUrl('https://WWW.Example.com/post/1/?utm_source=hn&b=2&a=1&fbclid=xyz#top'),
    'example.com/post/1?a=1&b=2',
  );
  assert.equal(normalizeFeedUrl('http://example.com/post/1'), 'example.com/post/1');
  assert.equal(normalizeFeedUrl('javascript:alert(1)'), null);
});

test('clusterFeedItems merges cross-source items sharing a URL or a single CVE and promotes higher-signal primary', () => {
  const input: FeedItem[] = [
    item({
      id: 'nvd:CVE-2026-9999',
      source: 'nvd',
      channel: 'nvd',
      channelName: 'NVD 高危漏洞',
      title: 'CVE-2026-9999 · Gateway RCE',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-9999',
      severity: 'critical',
      tags: ['CVSS 9.8'],
      publishedAt: '2026-10-19T08:00:00.000Z',
    }),
    item({
      id: 'kev:CVE-2026-9999',
      source: 'kev',
      channel: 'kev',
      channelName: 'CISA KEV',
      title: 'CVE-2026-9999 · Exploited in the wild',
      url: 'https://www.cisa.gov/kev/CVE-2026-9999',
      tags: ['处置期限 2026-11-01'],
      publishedAt: '2026-10-19T11:00:00.000Z',
    }),
    item({
      id: 'hackernews:1',
      source: 'hackernews',
      channel: 'hackernews',
      channelName: 'Hacker News',
      title: 'New Rust compiler backend',
      url: 'https://blog.example.com/rust-backend/?utm_source=hn',
      discussionUrl: 'https://news.ycombinator.com/item?id=1',
      score: 420,
      tags: ['80 条评论'],
      publishedAt: '2026-10-19T09:00:00.000Z',
    }),
    item({
      id: 'lobsters:abc',
      source: 'lobsters',
      channel: 'lobsters',
      channelName: 'Lobsters',
      title: 'New Rust compiler backend',
      url: 'https://www.blog.example.com/rust-backend#comments',
      discussionUrl: 'https://lobste.rs/s/abc',
      score: 65,
      tags: ['rust'],
      publishedAt: '2026-10-19T09:30:00.000Z',
    }),
  ];

  const clusters = clusterFeedItems(input);
  assert.equal(clusters.length, 2);

  // KEV 成为 CVE 组的主卡片，同时继承 NVD 的 critical 严重度与 CVSS 标签。
  assert.equal(clusters[0].id, 'kev:CVE-2026-9999');
  assert.equal(clusters[0].severity, 'critical');
  assert.ok(clusters[0].tags.includes('CVSS 9.8'));
  assert.deepEqual(clusters[0].related.map((r) => r.channel), ['nvd']);

  // URL 聚合组：HN 得分更高作为主卡片，Lobsters 挂在 related 中，发布时间取组内最新。
  assert.equal(clusters[1].id, 'hackernews:1');
  assert.equal(clusters[1].publishedAt, '2026-10-19T09:30:00.000Z');
  assert.deepEqual(clusters[1].related.map((r) => r.channel), ['lobsters']);
  assert.ok(clusters[1].tags.includes('rust'));
});

test('clusterFeedItems merges cross-source arXiv papers and case-insensitive GitHub root repos without merging distinct issues', () => {
  assert.deepEqual(
    extractArxivIds('Read https://arxiv.org/abs/2610.18861v2 and https://huggingface.co/papers/2610.18861 plus arXiv:2501.00123'),
    ['2610.18861', '2501.00123'],
  );
  assert.equal(extractGithubRepo('https://github.com/TogetherComputer/HybridAgent.git', true), 'TogetherComputer/HybridAgent');
  assert.equal(extractGithubRepo('https://github.com/TogetherComputer/HybridAgent/issues/42', true), null);
  assert.equal(extractGithubRepo('https://github.com/TogetherComputer/HybridAgent/issues/42', false), 'TogetherComputer/HybridAgent');
  assert.equal(extractGithubRepo('https://github.com/advisories/GHSA-1234-5678-9012', false), null);

  const clusters = clusterFeedItems([
    item({
      id: 'papers:2610.18861',
      source: 'papers',
      channel: 'hf-papers',
      channelName: 'HF Daily Papers',
      title: 'Hybrid Reasoning Agents',
      url: 'https://huggingface.co/papers/2610.18861',
      score: 92,
      tags: ['arXiv 2610.18861'],
      publishedAt: '2026-10-19T08:00:00.000Z',
    }),
    item({
      id: 'hackernews:77',
      source: 'hackernews',
      channel: 'hackernews',
      channelName: 'Hacker News',
      title: 'Hybrid Reasoning Agents (arXiv)',
      url: 'https://arxiv.org/abs/2610.18861v1',
      discussionUrl: 'https://news.ycombinator.com/item?id=77',
      score: 340,
      publishedAt: '2026-10-19T10:00:00.000Z',
    }),
    item({
      id: 'github:hybrid',
      source: 'github',
      channel: 'github-trending',
      channelName: 'GitHub Trending',
      title: 'TogetherComputer / HybridAgent',
      url: 'https://github.com/TogetherComputer/HybridAgent',
      score: 650,
      tags: ['Python'],
      publishedAt: '2026-10-19T09:00:00.000Z',
    }),
    item({
      id: 'lobsters:hybrid',
      source: 'lobsters',
      channel: 'lobsters',
      channelName: 'Lobsters',
      title: 'HybridAgent repo',
      url: 'https://github.com/togethercomputer/hybridagent/',
      discussionUrl: 'https://lobste.rs/s/hyb',
      score: 48,
      publishedAt: '2026-10-19T09:30:00.000Z',
    }),
  ]);

  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].id, 'hackernews:77');
  assert.deepEqual(clusters[0].related.map((r) => r.channel), ['hf-papers']);
  assert.equal(clusters[1].id, 'github:hybrid');
  assert.deepEqual(clusters[1].related.map((r) => r.channel), ['lobsters']);
});
