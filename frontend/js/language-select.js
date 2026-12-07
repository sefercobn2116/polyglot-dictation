/**
 * Polyglot Dictation - Language Selection Module
 * Handles native language and target language selection
 */

export class LanguageSelect {
	constructor(appState) {
		this.appState = appState;
		this.languages = [];
		this.nativeLang = null;
		this.targetLang = null;
		this.isFirstLaunch = false;
		this.onComplete = null;

		// DOM elements
		this.view = null;
		this.nativeCards = null;
		this.targetCards = null;
		this.continueBtn = null;
		this.warningEl = null;
	}

	/**
	 * Initialize the language selection screen
	 */
	async init(onComplete) {
		this.onComplete = onComplete;

		// Load languages
		await this.loadLanguages();

		// Check if first launch (no settings saved)
		const settings = this.getSettings();
		this.isFirstLaunch = !settings.nativeLang && !settings.targetLang;

		// Get saved preferences
		this.nativeLang = settings.nativeLang || "tr";
		this.targetLang = settings.targetLang || "en";

		// Render the view
		this.render();

		// Set up event listeners
		this.bindEvents();

		// Update UI for current selections
		this.updateSelectionUI();

		// Validate and update continue button
		this.validateSelection();
	}

	/**
	 * Load languages from JSON
	 */
	async loadLanguages() {
		try {
			const res = await fetch("./data/languages.json");
			this.languages = await res.json();
		} catch (e) {
			console.error("Failed to load languages:", e);
			this.languages = [
				{ code: "tr", name: "Turkish", nativeName: "Türkçe", flag: "🇹🇷" },
				{ code: "en", name: "English", nativeName: "English", flag: "🇺🇸" },
				{ code: "es", name: "Spanish", nativeName: "Español", flag: "🇪🇸" },
				{ code: "sr", name: "Serbian", nativeName: "Српски", flag: "🇷🇸" },
				{ code: "de", name: "German", nativeName: "Deutsch", flag: "🇩🇪" },
				{ code: "ja", name: "Japanese", nativeName: "日本語", flag: "🇯🇵" },
			];
		}
	}

	/**
	 * Get settings from localStorage
	 */
	getSettings() {
		try {
			return JSON.parse(localStorage.getItem("polyglot-settings") || "{}");
		} catch {
			return {};
		}
	}

	/**
	 * Save settings to localStorage
	 */
	saveSettings(settings) {
		try {
			localStorage.setItem("polyglot-settings", JSON.stringify(settings));
		} catch (e) {
			console.warn("Failed to save settings:", e);
		}
	}

	/**
	 * Render the language selection view HTML
	 */
	render() {
		this.view = document.getElementById("view-language-select");
		if (!this.view) {
			console.error("view-language-select not found in DOM");
			return;
		}

		// Build native language cards
		const nativeCardsHtml = this.languages
			.map(
				(lang) => `
      <button class="lang-card ${lang.code === this.nativeLang ? "selected" : ""}"
              data-lang="${lang.code}"
              data-section="native"
              role="radio"
              aria-checked="${lang.code === this.nativeLang}"
              aria-label="${lang.nativeName} (${lang.name})"
              tabindex="${lang.code === this.nativeLang ? "0" : "-1"}">
        <span class="lang-flag" aria-hidden="true">${lang.flag}</span>
        <div class="lang-info">
          <span class="lang-native-name">${lang.nativeName}</span>
          <span class="lang-english-name">${lang.name}</span>
        </div>
        <svg class="lang-check" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </button>
    `,
			)
			.join("");

		// Build target language cards
		const targetCardsHtml = this.languages
			.map(
				(lang) => `
      <button class="lang-card ${lang.code === this.targetLang ? "selected" : ""}"
              data-lang="${lang.code}"
              data-section="target"
              role="radio"
              aria-checked="${lang.code === this.targetLang}"
              aria-label="${lang.nativeName} (${lang.name})"
              tabindex="${lang.code === this.targetLang ? "0" : "-1"}">
        <span class="lang-flag" aria-hidden="true">${lang.flag}</span>
        <div class="lang-info">
          <span class="lang-native-name">${lang.nativeName}</span>
          <span class="lang-english-name">${lang.name}</span>
        </div>
        <svg class="lang-check" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </button>
    `,
			)
			.join("");

		// Get translated strings (use current app language or default to Turkish)
		const t = this.getTranslations();

		this.view.innerHTML = `
      <header class="view-header">
        <h2 id="lang-select-title">${t.title}</h2>
        <p class="view-subtitle" id="lang-select-subtitle">${t.subtitle}</p>
      </header>

      <div class="lang-select-content">
        <!-- Native Language Section -->
        <section class="lang-section" aria-labelledby="native-lang-heading">
          <h3 id="native-lang-heading" class="lang-section-title">
            <span class="section-icon" aria-hidden="true">🏠</span>
            ${t.nativeLang}
          </h3>
          <p class="lang-section-hint">${t.nativeLangHint}</p>
          <div class="lang-grid" id="native-lang-grid" role="radiogroup" aria-label="${t.nativeLang}">
            ${nativeCardsHtml}
          </div>
        </section>

        <!-- Target Language Section -->
        <section class="lang-section" aria-labelledby="target-lang-heading">
          <h3 id="target-lang-heading" class="lang-section-title">
            <span class="section-icon" aria-hidden="true">🎯</span>
            ${t.targetLang}
          </h3>
          <p class="lang-section-hint">${t.targetLangHint}</p>
          <div class="lang-grid" id="target-lang-grid" role="radiogroup" aria-label="${t.targetLang}">
            ${targetCardsHtml}
          </div>
        </section>

        <!-- Validation Warning -->
        <div class="validation-warning" id="lang-warning" hidden role="alert" aria-live="polite">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span id="lang-warning-text">${t.sameLangWarning}</span>
        </div>

        <!-- Continue Button -->
        <button class="btn btn-primary btn-large btn-continue" id="lang-continue-btn" disabled>
          ${t.continue}
        </button>
      </div>
    `;

		// Cache DOM references
		this.nativeCards = this.view.querySelectorAll(
			"#native-lang-grid .lang-card",
		);
		this.targetCards = this.view.querySelectorAll(
			"#target-lang-grid .lang-card",
		);
		this.continueBtn = this.view.querySelector("#lang-continue-btn");
		this.warningEl = this.view.querySelector("#lang-warning");
	}

	/**
	 * Get translations based on current native language
	 */
	getTranslations() {
		const translations = {
			tr: {
				title: "Dil Seçimi",
				subtitle: "Ana dilinizi ve öğrenmek istediğiniz dili seçin",
				nativeLang: "Ana Dil",
				nativeLangHint: "Uygulama menüleri ve açıklamalar bu dilde görünecek",
				targetLang: "Hedef Dil",
				targetLangHint: "Öğrenmek istediğiniz dil",
				sameLangWarning: "Ana dil ve hedef dil aynı olamaz",
				continue: "Devam Et",
			},
			en: {
				title: "Select Languages",
				subtitle:
					"Choose your native language and the language you want to learn",
				nativeLang: "Native Language",
				nativeLangHint:
					"App menus and descriptions will appear in this language",
				targetLang: "Target Language",
				targetLangHint: "The language you want to learn",
				sameLangWarning: "Native and target language cannot be the same",
				continue: "Continue",
			},
			es: {
				title: "Seleccionar Idiomas",
				subtitle: "Elige tu idioma nativo y el idioma que quieres aprender",
				nativeLang: "Idioma Nativo",
				nativeLangHint:
					"Los menús y descripciones de la app aparecerán en este idioma",
				targetLang: "Idioma Objetivo",
				targetLangHint: "El idioma que quieres aprender",
				sameLangWarning: "El idioma nativo y el objetivo no pueden ser iguales",
				continue: "Continuar",
			},
			sr: {
				title: "Изабор Језика",
				subtitle: "Изаберите свој матерњи језик и језик који желите да научите",
				nativeLang: "Матерњи Језик",
				nativeLangHint:
					"Менији и описи апликације ће се појављивати на овом језику",
				targetLang: "Цљани Језик",
				targetLangHint: "Језик који желите да научите",
				sameLangWarning: "Матерњи и цљани језик не могу бити исти",
				continue: "Настави",
			},
			de: {
				title: "Sprachen Auswählen",
				subtitle:
					"Wählen Sie Ihre Muttersprache und die Sprache, die Sie lernen möchten",
				nativeLang: "Muttersprache",
				nativeLangHint:
					"App-Menüs und Beschreibungen erscheinen in dieser Sprache",
				targetLang: "Zielsprache",
				targetLangHint: "Die Sprache, die Sie lernen möchten",
				sameLangWarning:
					"Muttersprache und Zielsprache dürfen nicht identisch sein",
				continue: "Fortfahren",
			},
			ja: {
				title: "言語を選択",
				subtitle: "母国語と学習したい言語を選んでください",
				nativeLang: "母国語",
				nativeLangHint: "アプリのメニューと説明はこの言語で表示されます",
				targetLang: "学習言語",
				targetLangHint: "学びたい言語",
				sameLangWarning: "母国語と学習言語は同じにできません",
				continue: "続ける",
			},
		};

		// Use saved native language or default to Turkish
		const lang = this.nativeLang || "tr";
		return translations[lang] || translations.tr;
	}

	/**
	 * Bind event listeners
	 */
	bindEvents() {
		// Native language cards
		this.nativeCards.forEach((card) => {
			card.addEventListener("click", () => this.selectLanguage(card, "native"));
			card.addEventListener("keydown", (e) =>
				this.handleKeydown(e, card, "native"),
			);
		});

		// Target language cards
		this.targetCards.forEach((card) => {
			card.addEventListener("click", () => this.selectLanguage(card, "target"));
			card.addEventListener("keydown", (e) =>
				this.handleKeydown(e, card, "target"),
			);
		});

		// Continue button
		this.continueBtn.addEventListener("click", () => this.handleContinue());

		// Re-render when language changes (for translation updates)
		this.view.addEventListener("languageselectchange", () =>
			this.updateTranslations(),
		);
	}

	/**
	 * Handle keyboard navigation
	 */
	handleKeydown(e, card, section) {
		const grid = card.closest(".lang-grid");
		const cards = Array.from(grid.querySelectorAll(".lang-card"));
		const currentIndex = cards.indexOf(card);

		let newIndex = currentIndex;

		switch (e.key) {
			case "ArrowRight":
				e.preventDefault();
				newIndex = (currentIndex + 1) % cards.length;
				break;
			case "ArrowLeft":
				e.preventDefault();
				newIndex = (currentIndex - 1 + cards.length) % cards.length;
				break;
			case "ArrowDown":
				e.preventDefault();
				newIndex = Math.min(currentIndex + 3, cards.length - 1);
				break;
			case "ArrowUp":
				e.preventDefault();
				newIndex = Math.max(currentIndex - 3, 0);
				break;
			case "Enter":
			case " ":
				e.preventDefault();
				this.selectLanguage(card, section);
				return;
			case "Tab":
				// Let browser handle tab naturally
				return;
			default:
				return;
		}

		cards[newIndex].focus();
	}

	/**
	 * Select a language for a section
	 */
	selectLanguage(card, section) {
		const langCode = card.dataset.lang;

		if (section === "native") {
			this.nativeLang = langCode;
		} else {
			this.targetLang = langCode;
		}

		// Update UI
		this.updateSelectionUI();
		this.validateSelection();

		// Update translations if native language changed
		if (section === "native") {
			this.updateTranslations();
		}

		// Announce to screen readers
		const lang = this.languages.find((l) => l.code === langCode);
		if (lang) {
			this.announce(
				`${section === "native" ? "Native language" : "Target language"} set to ${lang.nativeName}`,
			);
		}
	}

	/**
	 * Update selection UI (visual states)
	 */
	updateSelectionUI() {
		// Update native cards
		this.nativeCards.forEach((card) => {
			const isSelected = card.dataset.lang === this.nativeLang;
			card.classList.toggle("selected", isSelected);
			card.setAttribute("aria-checked", isSelected);
			card.tabIndex = isSelected ? 0 : -1;
		});

		// Update target cards
		this.targetCards.forEach((card) => {
			const isSelected = card.dataset.lang === this.targetLang;
			card.classList.toggle("selected", isSelected);
			card.setAttribute("aria-checked", isSelected);
			card.tabIndex = isSelected ? 0 : -1;
		});
	}

	/**
	 * Validate selection (native !== target)
	 */
	validateSelection() {
		const isValid =
			this.nativeLang && this.targetLang && this.nativeLang !== this.targetLang;
		const isSame =
			this.nativeLang && this.targetLang && this.nativeLang === this.targetLang;

		this.continueBtn.disabled = !isValid;
		this.warningEl.hidden = !isSame;

		if (isSame) {
			// Add shake animation to both selected cards
			this.nativeCards.forEach((card) => {
				if (card.dataset.lang === this.nativeLang) card.classList.add("shake");
			});
			this.targetCards.forEach((card) => {
				if (card.dataset.lang === this.targetLang) card.classList.add("shake");
			});

			// Remove shake after animation
			setTimeout(() => {
				this.view
					.querySelectorAll(".lang-card.shake")
					.forEach((c) => c.classList.remove("shake"));
			}, 500);
		}
	}

	/**
	 * Update translations when native language changes
	 */
	updateTranslations() {
		const t = this.getTranslations();

		// Update view texts
		const titleEl = this.view.querySelector("#lang-select-title");
		const subtitleEl = this.view.querySelector("#lang-select-subtitle");
		const nativeTitleEl = this.view.querySelector("#native-lang-heading");
		const nativeHintEl = this.view.querySelector(
			"#native-lang-heading + .lang-section-hint",
		);
		const targetTitleEl = this.view.querySelector("#target-lang-heading");
		const targetHintEl = this.view.querySelector(
			"#target-lang-heading + .lang-section-hint",
		);
		const warningTextEl = this.view.querySelector("#lang-warning-text");
		const continueBtnEl = this.view.querySelector("#lang-continue-btn");

		if (titleEl) titleEl.textContent = t.title;
		if (subtitleEl) subtitleEl.textContent = t.subtitle;
		if (nativeTitleEl)
			nativeTitleEl.innerHTML = `<span class="section-icon" aria-hidden="true">🏠</span> ${t.nativeLang}`;
		if (nativeHintEl) nativeHintEl.textContent = t.nativeLangHint;
		if (targetTitleEl)
			targetTitleEl.innerHTML = `<span class="section-icon" aria-hidden="true">🎯</span> ${t.targetLang}`;
		if (targetHintEl) targetHintEl.textContent = t.targetLangHint;
		if (warningTextEl) warningTextEl.textContent = t.sameLangWarning;
		if (continueBtnEl) continueBtnEl.textContent = t.continue;

		// Update ARIA labels on grids
		const nativeGrid = this.view.querySelector("#native-lang-grid");
		const targetGrid = this.view.querySelector("#target-lang-grid");
		if (nativeGrid) nativeGrid.setAttribute("aria-label", t.nativeLang);
		if (targetGrid) targetGrid.setAttribute("aria-label", t.targetLang);
	}

	/**
	 * Handle continue button click
	 */
	handleContinue() {
		if (this.continueBtn.disabled) return;

		// Save settings
		const settings = this.getSettings();
		settings.nativeLang = this.nativeLang;
		settings.targetLang = this.targetLang;
		this.saveSettings(settings);

		// Update app state
		this.appState.settings.nativeLang = this.nativeLang;
		this.appState.settings.targetLang = this.targetLang;
		this.appState.currentLang = this.targetLang; // Set target as current learning language
		this.appState.saveSettings();

		// Update HTML lang attribute
		document.documentElement.lang = this.nativeLang;

		// Trigger app language change
		this.appState.renderLanguageSelector();
		this.appState.renderLevelSelection();

		// Call completion callback
		if (this.onComplete) {
			this.onComplete(this.nativeLang, this.targetLang);
		}

		// Navigate to levels view
		this.appState.showView("view-levels");
	}

	/**
	 * Announce message to screen readers
	 */
	announce(message) {
		const announcer = document.createElement("div");
		announcer.setAttribute("role", "status");
		announcer.setAttribute("aria-live", "polite");
		announcer.className = "sr-only";
		announcer.textContent = message;
		document.body.appendChild(announcer);
		setTimeout(() => announcer.remove(), 1000);
	}

	/**
	 * Show the language selection view
	 */
	show() {
		if (this.view) {
			this.view.classList.remove("hidden");
			// Focus first selected card
			const selectedCard = this.view.querySelector(".lang-card.selected");
			if (selectedCard) selectedCard.focus();
		}
	}

	/**
	 * Hide the language selection view
	 */
	hide() {
		if (this.view) {
			this.view.classList.add("hidden");
		}
	}
}

// Default export for convenience
export default LanguageSelect;
