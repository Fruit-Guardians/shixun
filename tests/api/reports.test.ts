import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORIGIN, PROGRAM_HEADERS, USER_HEADERS, createHarness, sampleRaw, seeds } from './helpers/harness.ts';
import type { Report, ReportsResponse } from '#shared';
import { compareReports } from '../../packages/api/src/services/reports.ts';

const body = { raw: sampleRaw, date: '2026-10-16', topic: '全球技术社区' as const };

test('GET /api/reports returns seeds plus real sync state, never cached', async () => {
  const h = createHarness();
  const res = await h.call('/api/reports');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  const data = (await res.json()) as ReportsResponse;
  assert.equal(data.reports.length, seeds.length);
  assert.equal(data.sync.state, 'awaiting_setup');
  assert.equal(data.drive.status, 'not_connected');
  assert.ok(data.reports.every((r) => !('hash' in r)));
});

test('GET /api/reports degrades to 503 JSON when the database is missing', async () => {
  const h = createHarness();
  const res = await h.callWithoutDb('/api/reports');
  assert.equal(res.status, 503);
  assert.match(((await res.json()) as { error: string }).error, /归档暂时读取失败/);
});

test('import requires a signed-in user or service token', async () => {
  const h = createHarness({ INGEST_TOKEN: 'secret-token' });
  assert.equal((await h.call('/api/reports', { method: 'POST', json: body })).status, 401);
  assert.equal((await h.call('/api/reports', { method: 'POST', json: body, headers: { authorization: 'Bearer wrong' } })).status, 401);
  assert.equal((await h.call('/api/reports', { method: 'POST', json: body, headers: { authorization: 'Bearer secret-token' } })).status, 200);
  assert.equal((await h.call('/api/reports', { method: 'POST', json: body, headers: USER_HEADERS })).status, 200);
});

test('import rejects cross-origin browsers (CSRF)', async () => {
  const h = createHarness();
  const res = await h.call('/api/reports', { method: 'POST', json: body, headers: { ...USER_HEADERS, origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
  const ok = await h.call('/api/reports', { method: 'POST', json: body, headers: { ...USER_HEADERS, origin: ORIGIN } });
  assert.equal(ok.status, 200);
});

test('import is idempotent, versions updates and reads back exact text', async () => {
  const h = createHarness({}, { withSeeds: false });
  const post = (raw: string) => h.call('/api/reports', { method: 'POST', json: { ...body, raw }, headers: USER_HEADERS });

  const created = (await (await post(sampleRaw)).json()) as { id: string; status: string; revision: number };
  assert.equal(created.status, 'created');
  assert.equal(created.revision, 1);

  const same = (await (await post(sampleRaw)).json()) as { status: string };
  assert.equal(same.status, 'unchanged');

  const changed = sampleRaw + '\n补充一行。';
  const updated = (await (await post(changed)).json()) as { status: string; revision: number };
  assert.equal(updated.status, 'updated');
  assert.equal(updated.revision, 2);

  const versions = h.DB.raw.prepare('SELECT raw, hash FROM report_versions WHERE report_id = ?').all(created.id) as { raw: string; hash: string }[];
  assert.equal(versions.length, 1);
  assert.equal(versions[0].raw, sampleRaw);
  assert.equal(versions[0].hash, (created as unknown as { hash: string }).hash);

  const download = await h.call(`/api/reports/${encodeURIComponent(created.id)}`);
  assert.equal(await download.text(), changed);
});

test('validation errors are 400 with a user-facing message', async () => {
  const h = createHarness();
  const res = await h.call('/api/reports', { method: 'POST', json: { raw: 'x', date: '2026-10-16' }, headers: USER_HEADERS });
  assert.equal(res.status, 400);
  assert.match(((await res.json()) as { error: string }).error, /正文过短/);
  const badJson = await h.call('/api/reports', { method: 'POST', body: '{nope', headers: USER_HEADERS });
  assert.equal(badJson.status, 400);
  const tooBig = await h.call('/api/reports', { method: 'POST', body: JSON.stringify({ raw: 'a'.repeat(700_000) }), headers: USER_HEADERS });
  assert.equal(tooBig.status, 413);
});

test('download serves seeds verbatim as an attachment and 404s unknown ids', async () => {
  const h = createHarness();
  const res = await h.call(`/api/reports/${encodeURIComponent(seeds[0].id)}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/markdown/);
  assert.match(res.headers.get('content-disposition') ?? '', /^attachment; filename\*=UTF-8''/);
  assert.equal(await res.text(), seeds[0].raw);
  assert.equal((await h.call('/api/reports/does-not-exist')).status, 404);
});

test('a stored report supersedes a legacy seed for the same date and topic', async () => {
  const legacy = seeds.find((s) => s.source === '用户提供的历史文案');
  assert.ok(legacy);
  const h = createHarness();
  await h.call('/api/reports', { method: 'POST', json: { raw: legacy.raw + '\n新版', date: legacy.date, topic: legacy.topic }, headers: USER_HEADERS });
  const data = (await (await h.call('/api/reports')).json()) as ReportsResponse;
  assert.equal(data.reports.filter((r) => r.date === legacy.date && r.topic === legacy.topic).length, 1);
});

test('a Drive import with a different id hides the legacy seed in the list and on download', async () => {
  const legacy = seeds.find((s) => s.source === '用户提供的历史文案');
  assert.ok(legacy);
  const h = createHarness();
  const payload = { raw: legacy.raw + '\nDrive 版', date: legacy.date, topic: legacy.topic, sourceFileId: '1AA9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsX' };
  assert.equal((await h.call('/api/sync', { method: 'POST', json: payload, headers: PROGRAM_HEADERS })).status, 200);

  const data = (await (await h.call('/api/reports')).json()) as ReportsResponse;
  const slot = data.reports.filter((r) => r.date === legacy.date && r.topic === legacy.topic);
  assert.deepEqual(slot.map((r) => r.id), ['drive-1AA9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsX']);
  assert.equal(data.drive.status, 'imported');
  assert.equal((await h.call(`/api/reports/${encodeURIComponent(legacy.id)}`)).status, 404);
});

test('download looks up one report instead of loading the whole archive', async () => {
  const h = createHarness();
  await h.call('/api/reports', { method: 'POST', json: body, headers: USER_HEADERS });
  const seen: string[] = [];
  const prepare = h.DB.prepare.bind(h.DB);
  h.DB.prepare = (sql: string) => {
    seen.push(sql);
    return prepare(sql);
  };
  assert.equal((await h.call('/api/reports/2026-10-16_global')).status, 200);
  assert.equal((await h.call(`/api/reports/${encodeURIComponent(seeds[2].id)}`)).status, 200);
  assert.ok(seen.length > 0);
  assert.ok(seen.every((sql) => /WHERE/.test(sql)), seen.join('\n'));
});

test('reports sort newest first, and the global edition leads within a day regardless of input order', () => {
  const r = (date: string, topic: Report['topic']) => ({ id: `${date}-${topic}`, date, topic }) as Report;
  const expected = ['2026-10-17-全球技术社区', '2026-10-17-安全专题', '2026-10-16-全球技术社区'];
  for (const input of [
    [r('2026-10-17', '安全专题'), r('2026-10-16', '全球技术社区'), r('2026-10-17', '全球技术社区')],
    [r('2026-10-17', '全球技术社区'), r('2026-10-17', '安全专题'), r('2026-10-16', '全球技术社区')],
  ]) {
    assert.deepEqual(input.sort(compareReports).map((x) => x.id), expected);
  }
});

test('unknown topics are rejected instead of silently becoming the global edition', async () => {
  const h = createHarness();
  const res = await h.call('/api/reports', { method: 'POST', json: { ...body, topic: '安全' }, headers: USER_HEADERS });
  assert.equal(res.status, 400);
  assert.match(((await res.json()) as { error: string }).error, /主题/);
});

test('storage failures during import are 503 and leave the archive unchanged', async () => {
  const h = createHarness({}, { withSeeds: false });
  h.DB.batch = async () => {
    throw new Error('D1 down');
  };
  const original = console.error;
  console.error = () => {};
  try {
    const res = await h.call('/api/reports', { method: 'POST', json: body, headers: USER_HEADERS });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: '导入暂时失败，原文件保持不变。' });
  } finally {
    console.error = original;
  }
  assert.equal((h.DB.raw.prepare('SELECT COUNT(*) AS n FROM reports').get() as { n: number }).n, 0);
});

test('a readback mismatch is reported as a retryable 503', async () => {
  const h = createHarness({}, { withSeeds: false });
  const prepare = h.DB.prepare.bind(h.DB);
  h.DB.prepare = (sql: string) => {
    const statement = prepare(sql);
    if (!sql.startsWith('SELECT raw, hash')) return statement;
    return Object.assign(statement, { first: async () => ({ raw: 'truncated', hash: 'x' }) });
  };
  const res = await h.call('/api/reports', { method: 'POST', json: body, headers: USER_HEADERS });
  assert.equal(res.status, 503);
  assert.match(((await res.json()) as { error: string }).error, /回读校验失败/);
});

test('download degrades to 503 JSON when the database is unavailable', async () => {
  const h = createHarness();
  const original = console.error;
  console.error = () => {};
  try {
    const missing = await h.callWithoutDb(`/api/reports/${encodeURIComponent(seeds[0].id)}`);
    assert.equal(missing.status, 503);
    assert.match(((await missing.json()) as { error: string }).error, /原文暂时读取失败/);
  } finally {
    console.error = original;
  }
});

test('streaming body limit rejects oversized chunked payloads without Content-Length', async () => {
  const h = createHarness();
  let chunksPulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunksPulled++;
      if (chunksPulled > 20) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(64_000).fill(97));
    },
  });
  const res = await h.call('/api/reports', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...USER_HEADERS },
    body: stream,
    // @ts-expect-error duplex is required by Node fetch for streaming Request bodies
    duplex: 'half',
  });
  assert.equal(res.status, 413);
  // 流在超限时应提前取消，不会拉完所有 20 个分块。
  assert.ok(chunksPulled < 20, `expected early cancel, pulled ${chunksPulled}`);
});

test('corrupted story tags JSON in the database does not break listing reports', async () => {
  const h = createHarness({}, { withSeeds: false });
  await h.call('/api/reports', { method: 'POST', json: body, headers: USER_HEADERS });
  h.DB.raw.exec("UPDATE report_stories SET tags = '{not-json' WHERE idx = 0");
  const res = await h.call('/api/reports');
  assert.equal(res.status, 200);
  const data = (await res.json()) as ReportsResponse;
  assert.equal(data.reports.length, 1);
  assert.deepEqual(data.reports[0].stories[0].tags, []);
});

test('re-runs for the same date and topic merge into revision history across distinct Drive fileIds and surface 0-story warnings', async () => {
  const h = createHarness({}, { withSeeds: false });
  const firstFile = {
    raw: sampleRaw,
    date: '2026-10-19',
    topic: '全球技术社区' as const,
    sourceFileId: '1AA9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsX',
  };
  const r1 = (await (await h.call('/api/sync', { method: 'POST', json: firstFile, headers: PROGRAM_HEADERS })).json()) as {
    id: string;
    status: string;
    revision: number;
    storiesCount: number;
    warnings: string[];
  };
  assert.equal(r1.status, 'created');
  assert.equal(r1.revision, 1);
  assert.ok(r1.storiesCount > 0);
  assert.deepEqual(r1.warnings, []);

  // Bot 重跑在云盘产生了第二个同名文件（不同 fileId），应合并为同一期的 revision 2 而非生成重复日报。
  const secondFile = {
    raw: `${sampleRaw}\n补充修订说明。`,
    date: '2026-10-19',
    topic: '全球技术社区' as const,
    sourceFileId: '1BB9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsY',
  };
  const r2 = (await (await h.call('/api/sync', { method: 'POST', json: secondFile, headers: PROGRAM_HEADERS })).json()) as {
    id: string;
    status: string;
    revision: number;
  };
  assert.equal(r2.id, r1.id);
  assert.equal(r2.status, 'updated');
  assert.equal(r2.revision, 2);

  const archive = (await (await h.call('/api/reports')).json()) as ReportsResponse;
  assert.equal(archive.reports.length, 1);
  assert.equal(archive.reports[0].revision, 2);
  assert.equal(archive.reports[0].sourceFileId, '1BB9Z4C-qdLryYO4Vwsr5cvaqfkt1nrsY');

  // 正文合法但未拆出动态卡片时，照常原样归档并在 warnings 中明确返回诊断提示。
  const proseOnly = `# 2026-10-20 全球技术社区日报\n\n${'今日仅有一段纯散文记录，没有按条目格式编号。'.repeat(8)}`;
  const r3 = (await (
    await h.call('/api/reports', { method: 'POST', json: { raw: proseOnly, date: '2026-10-20' }, headers: USER_HEADERS })
  ).json()) as { status: string; storiesCount: number; warnings: string[] };
  assert.equal(r3.status, 'created');
  assert.equal(r3.storiesCount, 0);
  assert.ok(r3.warnings.length > 0);
});
