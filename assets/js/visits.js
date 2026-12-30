const KEY = 'devlog:versions';

// The baseline is read once per page load: views re-render, and each render must
// not compare against what the previous render just saved.
export function createVisitTracker(storage) {
	let previous;
	return (tools) => {
		if (previous === undefined) previous = JSON.parse(storage.getItem(KEY) || 'null');
		const current = Object.fromEntries(tools.map((tool) => [tool.name, tool.version || '-']));
		storage.setItem(KEY, JSON.stringify(current));
		if (!previous) return null;
		return Object.keys(current)
			.filter((name) => previous[name] !== current[name])
			.map((name) => ({ name, from: previous[name] || null, to: current[name] }));
	};
}
