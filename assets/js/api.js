import { API } from './config.js';
import { parseChangelog } from './changelog.js';
import { logPromises, state } from './state.js';

function getJson(url) {
	return fetch(url, { headers: { accept: 'application/json' } }).then((response) => {
		if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
		return response.json();
	});
}

export function loadLog(item) {
	const key = item.name;
	if (!logPromises[key]) {
		const save = (markdown, failed) => {
			state.logs[key] = { version: item.currentVersion, releases: markdown ? parseChangelog(markdown) : [], raw: markdown || null, failed };
		};
		logPromises[key] = getJson(`${API}/changelog?repo=${encodeURIComponent(item.repo)}`)
			.then((data) => save(data?.markdown, false))
			.catch((error) => {
				// A 404 means there is no CHANGELOG.md; anything else is retried.
				const failed = error.status !== 404;
				save(null, failed);
				if (failed) delete logPromises[key];
			});
	}
	return logPromises[key];
}

export const loadAllLogs = () => Promise.all(state.items.map(loadLog));

export function refresh() {
	return getJson(`${API}/activity?all=1`).then((data) => {
		// The endpoint answers 200 with `error: true` when GitHub fails.
		if (data.error) throw new Error('Upstream error');
		const items = data.items || [];
		const changed = JSON.stringify(items) !== JSON.stringify(state.items) || !state.loadedOnce;
		items.forEach((item) => {
			const previous = state.logs[item.name];
			if (previous && previous.version !== item.currentVersion) {
				delete state.logs[item.name];
				delete logPromises[item.name];
			}
		});
		state.items = items;
		state.error = false;
		state.stale = Boolean(data.stale);
		state.updatedAt = data.generatedAt ? new Date(data.generatedAt) : null;
		state.loadedOnce = true;
		return changed;
	}).catch(() => {
		state.error = true;
		return false;
	});
}

export function entries() {
	const result = [];
	state.items.forEach((item) => {
		const log = state.logs[item.name];
		if (!log) return;
		log.releases.forEach((release) => {
			if (release.date) result.push({ tool: item, release, date: release.date, count: release.sections.reduce((count, section) => count + section.items.length, 0) });
		});
	});
	return result;
}

export function monthRange(list) {
	if (!list.length) return [];
	const keys = list.map((entry) => entry.date.slice(0, 7)).sort();
	const [startYear, startMonth] = keys[0].split('-').map(Number);
	const [endYear, endMonth] = keys[keys.length - 1].split('-').map(Number);
	const months = [];
	for (let year = startYear, month = startMonth; year < endYear || (year === endYear && month <= endMonth); month += 1) {
		months.push(`${year}-${String(month).padStart(2, '0')}`);
		if (month === 12) { year += 1; month = 0; }
	}
	return months;
}
