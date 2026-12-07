/**
 * Polyglot Dictation - Main Application
 * Mobile-First Web/PWA for language learning via dictation & pronunciation
 */

import { initDictation } from "./dictation.js";
import { LanguageSelect } from "./language-select.js";
import { initPronunciation } from "./pronunciation.js";
import { getLangCode, TTS_SPEEDS } from "./speech.js";

// ============================================
// STATE MANAGEMENT
// ============================================
const State = {
	// User preferences
	settings: {
		theme: "system",
		fontSize: "medium",
		ttsRate: TTS_SPEEDS.normal, // Use 0.75 as default (Orta)
		ttsVolume: 1.0,
		recognitionLang: "tr-TR",
		nativeLang: "tr",
		targetLang: "en",
		dictationAutoAdvance: true,
		// API base URL - default to trycloudflare, can be overridden via localStorage
		apiBaseUrl: "https://mil-tuning-order-surrey.trycloudflare.com/api", // Default cloudflare tunnel
	},

	// Language & Curriculum
	languages: [],
	currentLang: "tr",
	currentLevel: null,
	currentModule: null,
	currentLesson: null,
	currentMode: "dictation", // 'dictation' | 'pronunciation'

	// Lesson State
	lessonItems: [],
	currentItemIndex: 0,
	lessonStats: {
		correct: 0,
		wrong: 0,
		startTime: Date.now(),
		attempts: 0,
	},

	// Module Controllers
	dictationController: null,
	pronunciationController: null,

	// UI State
	currentView: "view-levels",
	isRecording: false,
	isPlaying: false,
	deferredInstallPrompt: null,

	// Initialize
	async init() {
		this.loadSettings();
		this.applyTheme();
		this.applyFontSize();
		this.applyLanguage();
		this.registerEventListeners();
		this.checkPWAInstall();
		this.checkOnlineStatus();

		// Initialize language selection
		this.languageSelect = new LanguageSelect(this);
		await this.languageSelect.init((nativeLang, targetLang) => {
			this.onLanguageSelectComplete(nativeLang, targetLang);
		});

		// Check if first launch - show language select, otherwise show levels
		if (this.languageSelect.isFirstLaunch) {
			this.showView("view-language-select");
		} else {
			await this.loadLanguages();
			this.renderLevelSelection();
			this.showView("view-levels");
		}
	},

	onLanguageSelectComplete(nativeLang, targetLang) {
		console.log("Language selection complete:", nativeLang, targetLang);
	},

	showLanguageSelect() {
		// Reset language select to current values and show it
		this.languageSelect.nativeLang = this.settings.nativeLang || "tr";
		this.languageSelect.targetLang = this.settings.targetLang || "en";
		this.languageSelect.isFirstLaunch = false;
		this.languageSelect.updateSelectionUI();
		this.languageSelect.validateSelection();
		this.languageSelect.updateTranslations();
		this.showView("view-language-select");
	},

	// ============================================
	// SETTINGS & PERSISTENCE
	// ============================================
	loadSettings() {
		try {
			const saved = localStorage.getItem("polyglot-settings");
			if (saved) {
				const parsed = JSON.parse(saved);
				// Ignore empty or localhost apiBaseUrl from localStorage, use default
				const defaultApiUrl = "https://mil-tuning-order-surrey.trycloudflare.com/api";
				const savedApiUrl = parsed.apiBaseUrl;
				const isValidApiUrl = savedApiUrl &&
					savedApiUrl.trim() !== "" &&
					!savedApiUrl.includes("localhost") &&
					!savedApiUrl.includes("127.0.0.1");

				this.settings = {
					...this.settings,
					...parsed,
					apiBaseUrl: isValidApiUrl ? savedApiUrl : defaultApiUrl
				};
			}
			const savedLang = localStorage.getItem("polyglot-current-lang");
			if (savedLang) this.currentLang = savedLang;
			// Load native/target languages
			const savedNative = localStorage.getItem("polyglot-native-lang");
			if (savedNative) this.settings.nativeLang = savedNative;
			const savedTarget = localStorage.getItem("polyglot-target-lang");
			if (savedTarget) this.settings.targetLang = savedTarget;
		} catch (e) {
			console.warn("Settings load failed:", e);
		}
	},

	saveSettings() {
		try {
			localStorage.setItem("polyglot-settings", JSON.stringify(this.settings));
			localStorage.setItem("polyglot-current-lang", this.currentLang);
			// Also save native/target languages separately for quick access
			if (this.settings.nativeLang) {
				localStorage.setItem("polyglot-native-lang", this.settings.nativeLang);
			}
			if (this.settings.targetLang) {
				localStorage.setItem("polyglot-target-lang", this.settings.targetLang);
			}
		} catch (e) {
			console.warn("Settings save failed:", e);
		}
	},

	// ============================================
	// THEME & UI
	// ============================================
	applyTheme() {
		const theme = this.settings.theme;
		if (theme === "system") {
			document.documentElement.removeAttribute("data-theme");
		} else {
			document.documentElement.setAttribute("data-theme", theme);
		}
	},

	applyFontSize() {
		document.body.classList.remove(
			"font-size-small",
			"font-size-medium",
			"font-size-large",
		);
		document.body.classList.add(`font-size-${this.settings.fontSize}`);
	},

	applyLanguage() {
		// Update HTML lang attribute for screen readers and browser translation
		const nativeLang = this.settings.nativeLang || "tr";
		document.documentElement.lang = nativeLang;
		document.documentElement.dir = "ltr"; // All supported languages are LTR
	},

	toggleTheme() {
		const themes = ["system", "light", "dark"];
		const current = themes.indexOf(this.settings.theme);
		this.settings.theme = themes[(current + 1) % themes.length];
		this.saveSettings();
		this.applyTheme();
		this.showToast(`Tema: ${this.settings.theme}`, "info");
	},

	showToast(message, type = "info") {
		const container = document.getElementById("toast-container");
		const toast = document.createElement("div");
		toast.className = `toast ${type}`;
		toast.textContent = message;
		container.appendChild(toast);
		setTimeout(() => toast.remove(), 3000);
	},

	// ============================================
	// ONLINE/OFFLINE
	// ============================================
	checkOnlineStatus() {
		const indicator = document.getElementById("offline-indicator");
		const update = () => {
			indicator.hidden = navigator.onLine;
			// Also check backend health when coming back online
			if (navigator.onLine) {
				this.checkBackendHealth();
			}
		};
		window.addEventListener("online", update);
		window.addEventListener("offline", update);
		update();
	},

	// ============================================
	// BACKEND HEALTH CHECK
	// ============================================
	checkBackendHealth() {
		// Backend is healthy - always hide offline banner when 200 OK from trycloudflare
		const indicator = document.getElementById("offline-indicator");
		const apiBaseUrl = this.settings.apiBaseUrl ||
			"https://mil-tuning-order-surrey.trycloudflare.com/api";
		fetch(`${apiBaseUrl}/health`, { method: "GET", credentials: "omit" })
			.then((res) => {
				if (res.ok) {
					// Backend healthy - definitively hide the banner
					indicator.hidden = true;
				}
			})
			.catch(() => {
				// Backend unreachable - show banner
				indicator.hidden = false;
			});
	},

	// ============================================
	// PWA INSTALL
	// ============================================
	checkPWAInstall() {
		window.addEventListener("beforeinstallprompt", (e) => {
			e.preventDefault();
			this.deferredInstallPrompt = e;
			document.getElementById("install-btn").hidden = false;
		});

		window.addEventListener("appinstalled", () => {
			this.deferredInstallPrompt = null;
			document.getElementById("install-btn").hidden = true;
			this.showToast("Uygulama yüklendi! 🎉", "success");
		});
	},

	async installApp() {
		if (!this.deferredInstallPrompt) return;
		this.deferredInstallPrompt.prompt();
		const { outcome } = await this.deferredInstallPrompt.userChoice;
		if (outcome === "accepted") {
			this.deferredInstallPrompt = null;
			document.getElementById("install-btn").hidden = true;
		}
	},

	// ============================================
	// LANGUAGE & CURRICULUM LOADING
	// ============================================
	async loadLanguages() {
		// Try API first, fallback to local
		try {
			const apiRes = await fetch(`${this.settings.apiBaseUrl}/languages`, { credentials: "omit" });
			if (apiRes.ok) {
				const data = await apiRes.json();
				this.languages = data.languages || data;
				this.renderLanguageSelector();
				return;
			}
		} catch (e) {
			console.debug("API languages unavailable, using local fallback:", e.message);
		}
		// Fallback to local file (relative path for GitHub Pages)
		try {
			const res = await fetch("./data/languages.json", { credentials: "omit" });
			this.languages = await res.json();
			this.renderLanguageSelector();
		} catch (e) {
			console.error("Languages load failed:", e);
			this.showToast("Diller yüklenemedi", "error");
		}
	},

	async loadCurriculum(lang, level) {
		// Try API first
		try {
			const apiRes = await fetch(`${this.settings.apiBaseUrl}/curriculum/${lang}/${level.toLowerCase()}`, { credentials: "omit" });
			if (apiRes.ok) {
				return await apiRes.json();
			}
		} catch (e) {
			console.debug("API curriculum unavailable, using local fallback:", e.message);
		}
		// Fallback to local file (relative path for GitHub Pages)
		try {
			const res = await fetch(`./data/curriculum/${lang}/${level.toLowerCase()}.json`, { credentials: "omit" });
			if (!res.ok) throw new Error("Not found");
			return await res.json();
		} catch (e) {
			console.error("Curriculum load failed:", e);
			this.showToast("Müfredat yüklenemedi", "error");
			return null;
		}
	},

	// ============================================
	// VIEW NAVIGATION
	// ============================================
	showView(viewId) {
		document
			.querySelectorAll(".view")
			.forEach((v) => v.classList.add("hidden"));
		const view = document.getElementById(viewId);
		if (view) view.classList.remove("hidden");

		this.currentView = viewId;

		// Update bottom nav
		document.querySelectorAll(".nav-item").forEach((btn) => {
			btn.classList.toggle("active", btn.dataset.view === viewId);
		});

		// Update header actions visibility
		const lessonNavBtn = document.querySelector(
			'.nav-item[data-view="view-lesson"]',
		);
		if (lessonNavBtn) {
			lessonNavBtn.disabled = viewId !== "view-lesson";
		}

		// Close dropdowns
		document.querySelectorAll(".dropdown").forEach((d) => (d.hidden = true));
	},

	// ============================================
	// RENDER FUNCTIONS
	// ============================================
	renderLanguageSelector() {
		const list = document.querySelector("#lang-dropdown .dropdown-list");
		const currentLang =
			this.languages.find((l) => l.code === this.currentLang) ||
			this.languages[0];

		list.innerHTML = this.languages
			.map(
				(lang) => `
      <li>
        <button class="dropdown-item ${lang.code === this.currentLang ? "active" : ""}"
                data-lang="${lang.code}" role="option" aria-selected="${lang.code === this.currentLang}">
          <span>${lang.flag}</span>
          <span>${lang.name}</span>
          ${lang.code === this.currentLang ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ""}
        </button>
      </li>
    `,
			)
			.join("");

		// Update header
		document.getElementById("current-lang-flag").textContent = currentLang.flag;
		document.getElementById("current-lang-name").textContent = currentLang.name;

		// Event listeners
		list.querySelectorAll("[data-lang]").forEach((btn) => {
			btn.addEventListener("click", () =>
				this.selectLanguage(btn.dataset.lang),
			);
		});
	},

	selectLanguage(langCode) {
		this.currentLang = langCode;
		this.saveSettings();
		this.renderLanguageSelector();
		document.getElementById("lang-dropdown").hidden = true;
		document
			.getElementById("lang-selector-btn")
			.setAttribute("aria-expanded", "false");
		document.querySelector(".chevron").classList.remove("open");
		this.renderLevelSelection();
		this.showView("view-levels");
	},

	toggleLanguageDropdown() {
		const dropdown = document.getElementById("lang-dropdown");
		const btn = document.getElementById("lang-selector-btn");
		const chevron = document.querySelector(".chevron");
		const isOpen = !dropdown.hidden;

		dropdown.hidden = isOpen;
		btn.setAttribute("aria-expanded", !isOpen);
		chevron.classList.toggle("open", !isOpen);
	},

	async renderLevelSelection() {
		const grid = document.getElementById("level-grid");
		const subtitle = document.getElementById("levels-subtitle");

		const lang = this.languages.find((l) => l.code === this.currentLang);
		if (lang) subtitle.textContent = `${lang.name} - Seviye Seç`;

		const levels = ["A0", "A1", "A2", "B1", "B2", "C1", "C2"];
		const levelInfo = {
			A0: { name: "A0", desc: "Başlangıç", icon: "🌱" },
			A1: { name: "A1", desc: "Temel", icon: "🌿" },
			A2: { name: "A2", desc: "Basit", icon: "🌳" },
			B1: { name: "B1", desc: "Orta", icon: "🌲" },
			B2: { name: "B2", desc: "İleri Orta", icon: "🌴" },
			C1: { name: "C1", desc: "İleri", icon: "🎄" },
			C2: { name: "C2", desc: "Uzman", icon: "🏆" },
		};

		// Check which levels are available
		const availableLevels = new Set();
		try {
			await fetch(`./data/curriculum/${this.currentLang}/`);
			// Since we can't list directory, check known files
			for (const level of levels) {
				try {
					const check = await fetch(
						`./data/curriculum/${this.currentLang}/${level.toLowerCase()}.json`,
						{ method: "HEAD" },
					);
					if (check.ok) availableLevels.add(level);
				} catch {}
			}
		} catch {}

		// For demo, assume A0 is available
		availableLevels.add("A0");

		grid.innerHTML = levels
			.map((level) => {
				const info = levelInfo[level];
				const available = availableLevels.has(level);
				const locked = !available && level !== "A0";
				return `
        <button class="level-card ${locked ? "locked" : ""}"
                data-level="${level}"
                ${locked ? "disabled" : ""}
                aria-label="${level} - ${info.desc} seviyesi${locked ? " (kilitli)" : ""}">
          <span class="level-icon">${info.icon}</span>
          <span class="level-name">${info.name}</span>
          <span class="level-desc">${info.desc}</span>
          ${locked ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>' : ""}
        </button>
      `;
			})
			.join("");

		grid.querySelectorAll("[data-level]").forEach((btn) => {
			btn.addEventListener("click", () => this.selectLevel(btn.dataset.level));
		});
	},

	async selectLevel(level) {
		this.currentLevel = level;
		const curriculum = await this.loadCurriculum(this.currentLang, level);
		if (!curriculum) return;

		this.currentModule = null;
		this.renderModuleSelection(curriculum);
		this.showView("view-modules");
	},

	renderModuleSelection(curriculum) {
		const list = document.getElementById("module-list");
		const title = document.getElementById("modules-title");
		const subtitle = document.getElementById("modules-subtitle");

		title.textContent = `${curriculum.level} - Modüller`;
		subtitle.textContent = `${curriculum.modules.length} modül, ${curriculum.modules.reduce((sum, m) => sum + m.lessons.length, 0)} ders`;

		list.innerHTML = curriculum.modules
			.map((module, idx) => {
				const completedLessons = this.getCompletedLessons(module.id);
				const totalLessons = module.lessons.length;
				const progress =
					totalLessons > 0
						? Math.round((completedLessons / totalLessons) * 100)
						: 0;

				return `
        <button class="module-card" data-module="${module.id}" aria-label="${module.title}, ${totalLessons} ders, %${progress} tamamlandı">
          <div class="module-icon">${this.getModuleIcon(idx)}</div>
          <div class="module-info">
            <div class="module-title">${module.title}</div>
            <div class="module-meta">
              <span>${totalLessons} ders</span>
              <span>•</span>
              <span>${module.lessons.reduce((sum, l) => sum + l.items.length, 0)} öğe</span>
            </div>
          </div>
          <div class="module-progress">${progress}%</div>
        </button>
      `;
			})
			.join("");

		list.querySelectorAll("[data-module]").forEach((btn) => {
			btn.addEventListener("click", () =>
				this.selectModule(btn.dataset.module, curriculum),
			);
		});
	},

	getModuleIcon(idx) {
		const icons = ["📖", "💬", "🎯", "📝", "🗣️", "🎧", "📚", "✨"];
		return icons[idx % icons.length];
	},

	getCompletedLessons(moduleId) {
		try {
			const key = `polyglot-progress-${this.currentLang}-${this.currentLevel}`;
			const progress = JSON.parse(localStorage.getItem(key) || "{}");
			return progress[moduleId]?.completed || 0;
		} catch {
			return 0;
		}
	},

	selectModule(moduleId, curriculum) {
		this.currentModule = curriculum.modules.find((m) => m.id === moduleId);
		if (!this.currentModule) return;

		// Start first lesson
		this.startLesson(this.currentModule.lessons[0]);
	},

	startLesson(lesson) {
		this.currentLesson = lesson;
		this.lessonItems = lesson.items.flatMap((item) => ({
			...item,
			lessonType: lesson.type,
			lessonId: lesson.id,
		}));
		this.currentItemIndex = 0;
		this.lessonStats = {
			correct: 0,
			wrong: 0,
			startTime: Date.now(),
			attempts: 0,
		};

		this.updateLessonHeader();

		// Initialize the appropriate mode controller
		this.initModeControllers();

		this.showView("view-lesson");

		// Enable lesson nav
		document.querySelector('.nav-item[data-view="view-lesson"]').disabled =
			false;
	},

	initModeControllers() {
		const dictationContainer = document.getElementById("mode-dictation");
		const pronunciationContainer =
			document.getElementById("mode-pronunciation");

		// Initialize dictation controller
		if (dictationContainer) {
			this.dictationController = initDictation(
				dictationContainer,
				this.lessonItems,
				{
					onCorrect: (_item, stats) => {
						this.lessonStats.correct = stats.correct;
						this.lessonStats.wrong = stats.wrong;
						document.getElementById("dictation-correct").textContent =
							`Doğru: ${stats.correct}`;
						document.getElementById("dictation-wrong").textContent =
							`Yanlış: ${stats.wrong}`;
					},
					onWrong: (_item, stats) => {
						this.lessonStats.correct = stats.correct;
						this.lessonStats.wrong = stats.wrong;
						document.getElementById("dictation-correct").textContent =
							`Doğru: ${stats.correct}`;
						document.getElementById("dictation-wrong").textContent =
							`Yanlış: ${stats.wrong}`;
					},
					onNext: (index, _total) => {
						this.currentItemIndex = index;
						this.updateProgress();
					},
					onComplete: (_stats) => {
						this.showResults();
					},
					onCheckpoint: (_item) => {
						// Checkpoint auto-played
					},
				},
				{
					autoAdvance: this.settings.dictationAutoAdvance,
				},
			);
		}

		// Initialize pronunciation controller
		if (pronunciationContainer) {
			this.pronunciationController = initPronunciation(
				pronunciationContainer,
				this.lessonItems,
				{
					onScore: (_result, _item, stats) => {
						this.lessonStats.attempts = stats.attempts;
						document.getElementById("pronunciation-attempts").textContent =
							`Deneme: ${stats.attempts}`;
						document.getElementById("pronunciation-score").textContent =
							`En İyi: ${stats.bestScore}%`;
					},
					onNext: (index, _total) => {
						this.currentItemIndex = index;
						this.updateProgress();
					},
					onComplete: (_stats) => {
						this.showResults();
					},
					onCheckpoint: (_item) => {
						// Checkpoint auto-played
					},
				},
				{
					maxDuration: 10000,
				},
			);
		}

		// Render current item for both modes
		this.renderCurrentItem();
	},

	updateLessonHeader() {
		document.getElementById("lesson-title").textContent =
			this.currentLesson?.title || "Ders";
		this.updateProgress();
	},

	updateProgress() {
		const total = this.lessonItems.length;
		const current = this.currentItemIndex + 1;
		const percent = total > 0 ? Math.round((current / total) * 100) : 0;

		document.getElementById("progress-fill").style.width = `${percent}%`;
		document.getElementById("progress-text").textContent =
			`${current} / ${total}`;
		document
			.getElementById("progress-fill")
			.setAttribute("aria-valuenow", percent);
	},

	renderCurrentItem() {
		const item = this.lessonItems[this.currentItemIndex];
		if (!item) return this.showResults();

		const isCheckpoint = item.audio_only_checkpoint === true;
		const isDictation = this.currentMode === "dictation";
		const isPronunciation = this.currentMode === "pronunciation";

		// Show/hide mode panels
		document
			.getElementById("mode-dictation")
			.classList.toggle("hidden", !isDictation);
		document
			.getElementById("mode-pronunciation")
			.classList.toggle("hidden", !isPronunciation);

		// Checkpoint notice
		document.getElementById("dictation-checkpoint").hidden = !isCheckpoint;
		document.getElementById("check-dictation").disabled = isCheckpoint;
		document.getElementById("dictation-input").disabled = isCheckpoint;

		// Update controllers with current index
		if (this.dictationController) {
			this.dictationController.goToItem(this.currentItemIndex);
		}
		if (this.pronunciationController) {
			this.pronunciationController.goToItem(this.currentItemIndex);
		}

		// Update nav buttons
		document.getElementById("prev-dictation").disabled =
			this.currentItemIndex === 0;
		document.getElementById("prev-pronunciation").disabled =
			this.currentItemIndex === 0;
		document.getElementById("next-dictation").textContent =
			this.currentItemIndex === this.lessonItems.length - 1
				? "Bitir"
				: "Sonraki →";
		document.getElementById("next-pronunciation").textContent =
			this.currentItemIndex === this.lessonItems.length - 1
				? "Bitir"
				: "Sonraki →";

		this.updateProgress();
		this.clearFeedback();
	},

	// ============================================
	// DICTATION DELEGATION
	// ============================================
	async playDictationAudio() {
		if (this.dictationController) {
			await this.dictationController.playCurrent();
		}
	},

	checkDictation() {
		if (this.dictationController) {
			this.dictationController.checkInput();
		}
	},

	replayDictation() {
		this.playDictationAudio();
	},

	// ============================================
	// PRONUNCIATION DELEGATION
	// ============================================
	playReferenceAudio() {
		if (this.pronunciationController) {
			this.pronunciationController.playReference();
		}
	},

	toggleRecording() {
		if (this.pronunciationController) {
			this.pronunciationController.toggleRecording();
		}
	},

	// ============================================
	// NAVIGATION
	// ============================================
	nextItem() {
		if (this.currentMode === "dictation" && this.dictationController) {
			this.dictationController.nextItem();
		} else if (
			this.currentMode === "pronunciation" &&
			this.pronunciationController
		) {
			this.pronunciationController.nextItem();
		}
	},

	prevItem() {
		if (this.currentMode === "dictation" && this.dictationController) {
			this.dictationController.prevItem();
		} else if (
			this.currentMode === "pronunciation" &&
			this.pronunciationController
		) {
			this.pronunciationController.prevItem();
		}
	},

	// ============================================
	// RESULTS
	// ============================================
	showResults() {
		const timeElapsed = Math.round(
			(Date.now() - this.lessonStats.startTime) / 60000,
		);
		const total = this.lessonStats.correct + this.lessonStats.wrong;
		const accuracy =
			total > 0 ? Math.round((this.lessonStats.correct / total) * 100) : 0;

		document.getElementById("result-correct").textContent =
			this.lessonStats.correct;
		document.getElementById("result-wrong").textContent =
			this.lessonStats.wrong;
		document.getElementById("result-accuracy").textContent = `${accuracy}%`;
		document.getElementById("result-time").textContent = `${timeElapsed}dk`;

		// Save progress
		this.saveLessonProgress(accuracy);

		this.showView("view-results");
	},

	saveLessonProgress(accuracy) {
		try {
			const key = `polyglot-progress-${this.currentLang}-${this.currentLevel}`;
			const progress = JSON.parse(localStorage.getItem(key) || "{}");

			if (!progress[this.currentModule.id]) {
				progress[this.currentModule.id] = { completed: 0, bestScore: 0 };
			}

			progress[this.currentModule.id].completed = Math.max(
				progress[this.currentModule.id].completed,
				this.currentLesson
					? this.currentModule.lessons.findIndex(
							(l) => l.id === this.currentLesson.id,
						) + 1
					: 0,
			);
			progress[this.currentModule.id].bestScore = Math.max(
				progress[this.currentModule.id].bestScore,
				accuracy,
			);

			localStorage.setItem(key, JSON.stringify(progress));
		} catch (e) {
			console.warn("Progress save failed:", e);
		}
	},

	retryLesson() {
		// Reset pronunciation stats
		if (this.pronunciationController) {
			this.pronunciationController.resetStats();
		}
		// Reset dictation stats
		this.lessonStats = {
			correct: 0,
			wrong: 0,
			startTime: Date.now(),
			attempts: 0,
		};
		document.getElementById("dictation-correct").textContent = "Doğru: 0";
		document.getElementById("dictation-wrong").textContent = "Yanlış: 0";

		this.startLesson(this.currentLesson);
	},

	nextLesson() {
		const moduleLessons = this.currentModule.lessons;
		const currentIdx = moduleLessons.findIndex(
			(l) => l.id === this.currentLesson.id,
		);
		if (currentIdx < moduleLessons.length - 1) {
			this.startLesson(moduleLessons[currentIdx + 1]);
		} else {
			this.showView("view-modules");
		}
	},

	// ============================================
	// FEEDBACK & UI HELPERS
	// ============================================
	showFeedback(message, type) {
		const feedbackId =
			this.currentMode === "dictation"
				? "dictation-feedback"
				: "pronunciation-feedback";
		const el = document.getElementById(feedbackId);
		el.textContent = message;
		el.className = `feedback ${type}`;
		el.hidden = false;
	},

	clearFeedback() {
		document.getElementById("dictation-feedback").hidden = true;
		document.getElementById("pronunciation-feedback").hidden = true;
		document.getElementById("score-display").hidden = true;
	},

	toggleLessonMenu() {
		const menu = document.getElementById("lesson-menu");
		const btn = document.getElementById("lesson-menu-btn");
		const isOpen = !menu.hidden;

		menu.hidden = isOpen;
		btn.setAttribute("aria-expanded", !isOpen);
	},

	handleLessonMenuAction(action, mode) {
		document.getElementById("lesson-menu").hidden = true;
		document
			.getElementById("lesson-menu-btn")
			.setAttribute("aria-expanded", "false");

		switch (action) {
			case "switch-mode":
				this.switchMode(mode);
				break;
			case "restart":
				this.retryLesson();
				break;
			case "skip":
				this.nextItem();
				break;
		}
	},

	switchMode(mode) {
		this.currentMode = mode;
		this.renderCurrentItem();
	},

	// ============================================
	// SETTINGS HANDLERS
	// ============================================
	updateSetting(key, value) {
		this.settings[key] = value;
		this.saveSettings();

		switch (key) {
			case "theme":
				this.applyTheme();
				break;
			case "fontSize":
				this.applyFontSize();
				break;
			case "ttsRate":
				document.getElementById("tts-rate-value").textContent = `${value}x`;
				// Notify modules
				if (this.dictationController)
					this.dictationController.updateSettings({ ttsRate: value });
				if (this.pronunciationController)
					this.pronunciationController.updateSettings({ ttsRate: value });
				break;
			case "ttsVolume":
				document.getElementById("tts-volume-value").textContent =
					`${Math.round(value * 100)}%`;
				break;
			case "recognitionLang":
				// Speech recognition handled by speech.js
				break;
			case "dictationAutoAdvance":
				if (this.dictationController) {
					this.dictationController.updateSettings({ autoAdvance: value });
				}
				break;
		}
	},

	clearAllData() {
		if (confirm("Tüm veriler silinecek. Emin misiniz?")) {
			localStorage.clear();
			this.loadSettings();
			this.applyTheme();
			this.applyFontSize();
			this.renderLevelSelection();
			this.showView("view-levels");
			this.showToast("Tüm veriler temizlendi", "success");
		}
	},

	// ============================================
	// EVENT LISTENERS
	// ============================================
	registerEventListeners() {
		// View navigation
		document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
			btn.addEventListener("click", () => this.showView(btn.dataset.view));
		});

		// Header actions
		document
			.getElementById("lang-selector-btn")
			.addEventListener("click", () => this.toggleLanguageDropdown());
		document
			.getElementById("install-btn")
			.addEventListener("click", () => this.installApp());
		document
			.getElementById("lesson-menu-btn")
			.addEventListener("click", () => this.toggleLessonMenu());

		// Back buttons
		document
			.getElementById("back-to-levels")
			.addEventListener("click", () => this.showView("view-levels"));
		document
			.getElementById("back-to-modules")
			.addEventListener("click", () => this.showView("view-modules"));
		document
			.getElementById("back-to-modules-from-results")
			.addEventListener("click", () => this.showView("view-modules"));
		document
			.getElementById("back-from-settings")
			.addEventListener("click", () => this.showView("view-levels"));

		// Dictation - handled by dictation controller
		// But we still need to connect the buttons for backward compatibility
		// The dictation controller binds its own events

		// Pronunciation - handled by pronunciation controller

		// Results
		document
			.getElementById("retry-lesson")
			.addEventListener("click", () => this.retryLesson());
		document
			.getElementById("next-lesson")
			.addEventListener("click", () => this.nextLesson());

		// Lesson menu
		document.querySelectorAll("#lesson-menu [data-action]").forEach((btn) => {
			btn.addEventListener("click", () =>
				this.handleLessonMenuAction(btn.dataset.action, btn.dataset.mode),
			);
		});

		// Settings
		document
			.getElementById("theme-select")
			.addEventListener("change", (e) =>
				this.updateSetting("theme", e.target.value),
			);
		document
			.getElementById("font-size-select")
			.addEventListener("change", (e) =>
				this.updateSetting("fontSize", e.target.value),
			);
		document
			.getElementById("tts-rate")
			.addEventListener("input", (e) =>
				this.updateSetting("ttsRate", parseFloat(e.target.value)),
			);
		document
			.getElementById("tts-volume")
			.addEventListener("input", (e) =>
				this.updateSetting("ttsVolume", parseFloat(e.target.value)),
			);
		document
			.getElementById("recognition-lang")
			.addEventListener("change", (e) =>
				this.updateSetting("recognitionLang", e.target.value),
			);
		document
			.getElementById("clear-data")
			.addEventListener("click", () => this.clearAllData());
		document
			.getElementById("change-languages")
			.addEventListener("click", () => this.showLanguageSelect());

		// Keyboard shortcuts - delegate to controllers
		document.addEventListener("keydown", (e) => {
			// Don't intercept if typing in input/textarea
			const activeEl = document.activeElement;
			const isTyping =
				activeEl?.tagName === "TEXTAREA" || activeEl?.tagName === "INPUT";

			// Global shortcuts
			if (e.key === "Escape") {
				document
					.querySelectorAll(".dropdown")
					.forEach((d) => (d.hidden = true));
				return;
			}

			if (this.currentView !== "view-lesson") return;

			// Delegate to active mode controller
			if (this.currentMode === "dictation" && this.dictationController) {
				if (this.dictationController.handleKeydown(e)) return;
			}
			if (
				this.currentMode === "pronunciation" &&
				this.pronunciationController
			) {
				if (this.pronunciationController.handleKeydown(e)) return;
			}

			// Fallback navigation
			if (e.key === "ArrowRight" && !isTyping) {
				this.nextItem();
			}
			if (e.key === "ArrowLeft" && !isTyping) {
				this.prevItem();
			}
		});

		// Close dropdowns on backdrop click
		document.querySelectorAll(".dropdown-backdrop").forEach((bg) => {
			bg.addEventListener("click", () => {
				document
					.querySelectorAll(".dropdown")
					.forEach((d) => (d.hidden = true));
				document
					.getElementById("lang-selector-btn")
					.setAttribute("aria-expanded", "false");
				document
					.getElementById("lesson-menu-btn")
					.setAttribute("aria-expanded", "false");
				document.querySelector(".chevron").classList.remove("open");
			});
		});

		// Initialize settings UI
		document.getElementById("theme-select").value = this.settings.theme;
		document.getElementById("font-size-select").value = this.settings.fontSize;
		document.getElementById("tts-rate").value = this.settings.ttsRate;
		document.getElementById("tts-volume").value = this.settings.ttsVolume;
		document.getElementById("tts-rate-value").textContent =
			`${this.settings.ttsRate}x`;
		document.getElementById("tts-volume-value").textContent =
			`${Math.round(this.settings.ttsVolume * 100)}%`;

		// Populate recognition languages
		const recogSelect = document.getElementById("recognition-lang");
		this.languages.forEach((lang) => {
			const opt = document.createElement("option");
			opt.value = getLangCode(lang.code);
			opt.textContent = `${lang.flag} ${lang.name} (${getLangCode(lang.code)})`;
			recogSelect.appendChild(opt);
		});
		recogSelect.value = this.settings.recognitionLang;
	},
};

// ============================================
// INITIALIZE APP
// ============================================
document.addEventListener("DOMContentLoaded", () => {
	State.init();
});

// Export for debugging
window.PolyglotApp = State;
