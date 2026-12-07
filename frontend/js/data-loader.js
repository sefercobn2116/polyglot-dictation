/**
 * Polyglot Dictation - Data Loader Module
 * Single source of truth for all fetch operations with error fallback
 * All paths are relative for GitHub Pages compatibility
 */

export const defaultTrEs = {
	nativeLang: "tr",
	targetLang: "es",
	languages: [
		{ code: "tr", name: "Türkçe", nativeName: "Türkçe", flag: "🇹🇷" },
		{ code: "en", name: "English", nativeName: "English", flag: "🇺🇸" },
	],
};

export class DataLoader {
	constructor(appState) {
		this.appState = appState;
	}

	/**
	 * Generic fetch with fallback
	 * @param {string} path - Relative path from repo root
	 * @param {*} fallback - Value to return on failure
	 * @returns {Promise<*>} Parsed JSON on success, fallback on failure
	 */
	async fetchData(path, fallback) {
		try {
			const res = await fetch(path, { credentials: "omit" });
			if (res.ok) {
				return res.json();
			}
			return fallback;
		} catch (e) {
			console.debug(`Data fetch failed: ${path}`, e);
			return fallback;
		}
	}

	/**
	 * Load languages from API or local fallback
	 * @returns {Array} Languages array
	 */
	async loadLanguages() {
		// Return existing value if already loaded
		if (this.appState.languages && this.appState.languages.length > 0) {
			return this.appState.languages;
		}

		// Fetch from network
		const fallback = defaultTrEs.languages;
		const result = await this.fetchData("./data/languages.json", fallback);

		// Always return an array
		if (Array.isArray(result) && result.length > 0) {
			this.appState.languages = result;
			// Save to localStorage for future sessions
			try {
				localStorage.setItem("polyglot-languages", JSON.stringify(result));
			} catch {}
			return result;
		}

		// Fallback to defaults
		this.appState.languages = defaultTrEs.languages;
		return defaultTrEs.languages;
	}

	/**
	 * Load curriculum for a specific language/level
	 * @param {string} lang - Language code (tr, en, es, de, sr, ja)
	 * @param {string} level - CEFR level (A0, A1, A2, B1, B2, C1, C2)
	 * @returns {Promise<Object|boolean>} Curriculum data or false
	 */
	async loadCurriculum(lang, level) {
		const path = `./data/curriculum/${lang}/${level.toLowerCase()}.json`;
		const result = await this.fetchData(path, false);

		if (result && result.modules && result.modules.length > 0) {
			return result;
		}
		return false;
	}

	/**
	 * Check backend health
	 */
	async checkHealth() {
		const apiBaseUrl = this.appState.settings.apiBaseUrl ||
			"https://mil-tuning-order-surrey.trycloudflare.com/api";
		try {
			const res = await fetch(`${apiBaseUrl}/health`, { method: "GET", credentials: "omit" });
			if (res.ok) {
				const indicator = document.getElementById("offline-indicator");
				if (indicator) indicator.hidden = true;
				return true;
			}
		} catch (e) {
			console.debug("Backend health check failed", e);
		}
		return false;
	}
}