import { API } from './config.js';

export const THEME_URL = `${API.replace(/\/+$/, '')}/theme`;
// Keyed by URL so a palette from an ?api= override never leaks into normal visits.
export const STORAGE_KEY = `devlog:theme:${THEME_URL}`;
const KEYS = ['bg', 'card', 'card-hi', 'line', 'text', 'muted', 'accent', 'on-accent', 'good', 'warn', 'bad'];
const HEX = /^#[0-9a-f]{6}$/i;

// All or nothing: a partial palette could put themed text on a default background.
export function parseTheme(data) {
	const vars = data?.vars;
	if (!vars || !KEYS.every((key) => typeof vars[key] === 'string' && HEX.test(vars[key]))) return null;
	return Object.fromEntries(KEYS.map((key) => [key, vars[key].toLowerCase()]));
}

export function applyTheme(theme) {
	const root = document.documentElement;
	Object.entries(theme).forEach(([key, value]) => root.style.setProperty(`--t-${key}`, value));
	root.dataset.themed = '';
}

function readCache() {
	try {
		return parseTheme({ vars: JSON.parse(localStorage.getItem(STORAGE_KEY)) });
	} catch {
		return null;
	}
}

function writeCache(theme) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
	} catch { /* Storage blocked: the next visit starts from the built-in styles. */ }
}

export function initTheme() {
	const cached = readCache();
	if (cached) applyTheme(cached);
	return fetch(THEME_URL)
		.then((response) => (response.status === 200 ? response.json() : null))
		.then((data) => {
			const theme = parseTheme(data);
			if (!theme) return;
			applyTheme(theme);
			writeCache(theme);
		})
		.catch(() => { /* The theme is cosmetic: keep whatever is on screen. */ });
}

initTheme();
