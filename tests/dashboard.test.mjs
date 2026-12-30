import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { search: '' };
const { parseChangelog } = await import('../assets/js/changelog.js');
const api = await import('../assets/js/api.js');
const { state, logPromises } = await import('../assets/js/state.js');
const utils = await import('../assets/js/utils.js');
const { estimateFinish } = await import('../assets/js/eta.js');
const { createVisitTracker } = await import('../assets/js/visits.js');

const reply = (body, status = 200) => () => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
const tool = { name: 'a', repo: 'o/a', currentVersion: 'v1' };

function reset() {
	Object.assign(state, { items: [], logs: {}, loadedOnce: false, error: false, stale: false, updatedAt: null });
	Object.keys(logPromises).forEach((key) => delete logPromises[key]);
}

test('parser ignores bullets under headings that are not releases', () => {
	const [release] = parseChangelog('## [0.2.0] - 2026-09-18\n### Features\n- one\n\n## Version Numbering\n- MAJOR\n- MINOR\n');
	assert.equal(release.sections[0].items.length, 1);
});

test('an error payload keeps the previous items', async () => {
	reset();
	Object.assign(state, { items: [tool], loadedOnce: true });
	globalThis.fetch = reply({ items: [], error: true });
	await api.refresh();
	assert.deepEqual(state.items, [tool]);
	assert.equal(state.error, true);
});

test('data time comes from the payload, not from the clock', async () => {
	reset();
	globalThis.fetch = reply({ items: [tool], generatedAt: '2026-12-01T10:00:00Z', stale: true });
	await api.refresh();
	assert.equal(state.updatedAt.toISOString(), '2026-12-01T10:00:00.000Z');
	assert.equal(state.stale, true);
	globalThis.fetch = reply({ items: [tool] });
	await api.refresh();
	assert.equal(state.updatedAt, null);
});

test('a transient changelog failure is retried, a 404 is not', async () => {
	reset();
	globalThis.fetch = reply({}, 502);
	await api.loadLog(tool);
	assert.equal(state.logs.a.failed, true);
	globalThis.fetch = reply({ markdown: '## [1.0.0] - 2026-01-01\n- x' });
	await api.loadLog(tool);
	assert.equal(state.logs.a.releases.length, 1);

	reset();
	globalThis.fetch = reply({ markdown: null }, 404);
	await api.loadLog(tool);
	assert.equal(state.logs.a.failed, false);
	globalThis.fetch = () => assert.fail('must not refetch');
	await api.loadLog(tool);
});

test('last activity is the latest of issue update and repo push', () => {
	assert.equal(utils.lastActivity({ updatedAt: '2026-11-09T00:00:00Z', pushedAt: '2026-12-28T00:00:00Z' }), '2026-12-28T00:00:00Z');
	assert.equal(utils.lastActivity({ updatedAt: '2026-11-09T00:00:00Z' }), '2026-11-09T00:00:00Z');
});

test('date and time are both local', () => {
	assert.equal(utils.localDateTime(new Date(2026, 0, 2, 23, 5, 9)), '2026-01-02 23:05:09');
});

test('estimate uses the milestone age', () => {
	const now = Date.parse('2026-01-11T00:00:00Z');
	const result = estimateFinish({ closedIssues: 5, openIssues: 5, createdAt: '2026-01-01T00:00:00Z' }, now);
	assert.equal(result.perWeek, 3.5);
	assert.equal(result.date, '2026-01-21');
	assert.equal(estimateFinish({ closedIssues: 5, openIssues: 5 }, now), null);
	assert.equal(estimateFinish({ closedIssues: 0, openIssues: 5, createdAt: '2026-01-01T00:00:00Z' }, now), null);
});

test('re-rendering keeps comparing against the previous visit', () => {
	const data = { 'devlog:versions': JSON.stringify({ a: 'v1' }) };
	const storage = { getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
	const compare = createVisitTracker(storage);
	const expected = [{ name: 'a', from: 'v1', to: 'v2' }];
	assert.deepEqual(compare([{ name: 'a', version: 'v2' }]), expected);
	assert.deepEqual(compare([{ name: 'a', version: 'v2' }]), expected);
	assert.deepEqual(createVisitTracker(storage)([{ name: 'a', version: 'v2' }]), []);
});
