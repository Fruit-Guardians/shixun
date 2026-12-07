import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FEED_FILTERS } from '#web/hooks/useFeed.ts';
import { buildUrlSearch, parseUrlState } from '#web/lib/url-state.ts';

test('parseUrlState parses valid view and feed filter parameters and ignores invalid ones', () => {
  const parsed = parseUrlState('?view=sources&preset=security&range=24h&severity=critical&q=CVE-2026');
  assert.equal(parsed.view, 'sources');
  assert.deepEqual(parsed.feedFilters, {
    preset: 'security',
    source: null,
    channel: null,
    range: '24h',
    severity: 'critical',
    query: 'CVE-2026',
  });

  const invalid = parseUrlState('?view=unknown&preset=bogus&source=nope&range=99d&severity=extreme');
  assert.equal(invalid.view, undefined);
  assert.deepEqual(invalid.feedFilters, DEFAULT_FEED_FILTERS);
});

test('parseUrlState resets preset to all when source or channel is specified', () => {
  const withSource = parseUrlState('?preset=security&source=nvd');
  assert.equal(withSource.feedFilters.source, 'nvd');
  assert.equal(withSource.feedFilters.preset, 'all');

  const withChannel = parseUrlState('?preset=ai&channel=sec-portswigger');
  assert.equal(withChannel.feedFilters.channel, 'sec-portswigger');
  assert.equal(withChannel.feedFilters.preset, 'all');
});

test('buildUrlSearch omits defaults and round-trips cleanly', () => {
  assert.equal(buildUrlSearch('feed', DEFAULT_FEED_FILTERS), '');
  assert.equal(buildUrlSearch('today', DEFAULT_FEED_FILTERS), '?view=today');

  const search = buildUrlSearch('feed', {
    preset: 'security',
    source: null,
    channel: null,
    range: '24h',
    severity: 'high',
    query: '  kernel  ',
  });
  assert.equal(search, '?preset=security&range=24h&severity=high&q=kernel');

  const parsed = parseUrlState(search);
  assert.equal(parsed.view, undefined);
  assert.equal(parsed.feedFilters.preset, 'security');
  assert.equal(parsed.feedFilters.range, '24h');
  assert.equal(parsed.feedFilters.severity, 'high');
  assert.equal(parsed.feedFilters.query, 'kernel');
});
