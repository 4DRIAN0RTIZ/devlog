import { POLL_MS } from './config.js';
import { loadAllLogs, refresh } from './api.js';
import { render, renderFooter } from './router.js';
import { state } from './state.js';

function retryFailedLogs() {
	const failed = () => state.items.filter((item) => state.logs[item.name]?.failed).length;
	const before = failed();
	if (before) loadAllLogs().then(() => { if (failed() < before) render(); });
}

function cycle() {
	return refresh().then((changed) => {
		if (changed) {
			render();
			loadAllLogs().then(render);
		} else if (!state.loadedOnce) {
			render();
		} else {
			renderFooter();
			retryFailedLogs();
		}
	});
}

window.addEventListener('hashchange', render);
render();
cycle();
setInterval(cycle, POLL_MS);
