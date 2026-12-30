import { addCleanup, state } from '../state.js';
import { byId, escapeHtml, lastActivity } from '../utils.js';
import { createVisitTracker } from '../visits.js';
import { frame } from './shared.js';

export function renderPanel() {
	frame('Panel de control :: qué cambió, qué tengo abandonado y un desfragmentador', null,
		'<h2>Desde tu &uacute;ltima visita</h2><div id="diff"></div><h2>Mascotas</h2><p><small>Su &aacute;nimo depende de hace cu&aacute;nto las toqu&eacute;.</small></p><div class="tamas" id="tamas"></div><h2>Tabla ordenable</h2><p><small>(clic en una cabecera para ordenar)</small></p><table class="data sortable" id="sortable"></table><h2>Desfragmentador</h2><p><label for="tool">Hito de:</label> <select id="tool"></select> <button id="defragBtn" type="button">Desfragmentar</button> <small id="defragInfo"></small></p><div class="defrag" id="defrag"></div>');
	initPanel();
}

function initPanel() {
	const tools = state.items.map((item) => ({
		name: item.name, version: item.currentVersion, working: item.status === 'working', milestone: item.milestone,
		updatedAt: lastActivity(item),
		stats: item.milestoneStats ? { closed: item.milestoneStats.closedIssues, open: item.milestoneStats.openIssues, total: item.milestoneStats.totalIssues, progress: item.milestoneStats.progress } : null,
	}));
	const now = Date.now();
	const DAY = 86400000;
	const progress = (tool) => tool.stats ? tool.stats.progress : 0;
	const openIssues = (tool) => tool.stats ? tool.stats.open : 0;
	const age = (date) => (now - Date.parse(date)) / DAY;

	const mood = (days) => days <= 3 ? ['(^o^)', 'feliz'] : days <= 10 ? ['(-_-)', 'tranquilo'] : days <= 30 ? ['(u_u)', 'aburrido'] : ['(-.-)zZ', 'dormido'];
	byId('tamas').innerHTML = tools.map((tool) => { const currentMood = mood(age(tool.updatedAt)); return `<div class="tama">${escapeHtml(tool.name)}<b>${currentMood[0]}</b>${currentMood[1]}</div>`; }).join('');

	initDefragmenter(tools);
	initSortableTable(tools, progress, openIssues, age);
	initVisitDiff(tools);
}

function initDefragmenter(tools) {
	const selector = byId('tool');
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	selector.innerHTML = tools.filter((tool) => tool.stats).map((tool) => `<option value="${escapeHtml(tool.name)}">${escapeHtml(tool.name)}</option>`).join('');
	let sorted = [], shuffled = [], timer = null;
	const paint = (blocks) => { byId('defrag').innerHTML = blocks.map((block) => `<i class="${block ? 'd' : ''}"></i>`).join(''); };
	const pick = () => {
		const tool = tools.find((candidate) => candidate.name === selector.value); if (!tool) return;
		const { stats } = tool, total = Math.min(stats.total, 300), closed = Math.round(total * stats.closed / Math.max(1, stats.total));
		sorted = Array.from({ length: total }, (_, index) => index < closed ? 1 : 0);
		shuffled = [...sorted].sort(() => Math.random() - 0.5);
		paint(shuffled);
		byId('defragInfo').textContent = `${tool.milestone}: ${stats.closed} cerrados, ${stats.open} abiertos`;
	};
	byId('defragBtn').onclick = () => {
		clearInterval(timer);
		if (reduceMotion) { paint(sorted); return; }
		let index = 0;
		timer = setInterval(() => { index += 6; paint(sorted.slice(0, index).concat(shuffled.slice(index))); if (index >= sorted.length) clearInterval(timer); }, 40);
	};
	addCleanup(() => clearInterval(timer));
	selector.onchange = pick;
	pick();
}

function initSortableTable(tools, progress, openIssues, age) {
	const columns = [['Herramienta', (tool) => tool.name.toLowerCase()], ['Versión', (tool) => tool.version || ''], ['Progreso', progress], ['Abiertos', openIssues], ['Días sin tocar', (tool) => age(tool.updatedAt)]];
	let sortColumn = 4, sortDirection = -1;
	const draw = () => {
		const rows = [...tools].sort((left, right) => (columns[sortColumn][1](left) > columns[sortColumn][1](right) ? 1 : columns[sortColumn][1](left) < columns[sortColumn][1](right) ? -1 : 0) * sortDirection);
		byId('sortable').innerHTML = `<tr>${columns.map((column, index) => `<th scope="col"${index === sortColumn ? ` aria-sort="${sortDirection > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-i="${index}">${column[0]}${index === sortColumn ? (sortDirection > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr>${rows.map((tool) => `<tr><td>${escapeHtml(tool.name)}</td><td>${escapeHtml(tool.version || '-')}</td><td>${progress(tool)}%</td><td>${openIssues(tool)}</td><td>${age(tool.updatedAt).toFixed(1)}</td></tr>`).join('')}`;
	};
	byId('sortable').onclick = (event) => { const button = event.target.closest?.('button[data-i]'); const index = button?.dataset.i; if (index == null) return; const numericIndex = Number(index); sortDirection = numericIndex === sortColumn ? -sortDirection : 1; sortColumn = numericIndex; draw(); };
	draw();
}

let compareVisit = null;

function initVisitDiff(tools) {
	let output = '';
	try {
		compareVisit ||= createVisitTracker(localStorage);
		const changed = compareVisit(tools);
		if (!changed) output = 'Primera visita. Guard&eacute; el estado: la pr&oacute;xima vez te mostrar&eacute; qu&eacute; cambi&oacute;.';
		else if (!changed.length) output = 'Sin cambios desde tu &uacute;ltima visita.';
		else output = `<ul>${changed.map((change) => `<li>${escapeHtml(change.name)}: ${escapeHtml(change.from || 'nuevo')} &rarr; <b>${escapeHtml(change.to)}</b></li>`).join('')}</ul>`;
	} catch { output = 'Tu navegador no deja guardar estado local.'; }
	byId('diff').innerHTML = output;
}
