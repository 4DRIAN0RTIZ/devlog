const DAY = 86400000;

// Naive pace: issues closed in the milestone over the milestone's age.
export function estimateFinish(stats, now) {
	const created = Date.parse(stats.createdAt);
	if (!created || !stats.closedIssues) return null;
	const rate = stats.closedIssues / Math.max(1, (now - created) / DAY);
	return { perWeek: rate * 7, date: new Date(now + (stats.openIssues / rate) * DAY).toISOString().slice(0, 10) };
}
