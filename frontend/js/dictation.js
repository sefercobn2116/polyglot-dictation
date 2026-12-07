/**
 * Polyglot Dictation - Dictation Mode Module
 * Dinle-Yaz (Listen-Write) practice mode
 * @module dictation
 */

import { speak, compareWords, highlightWords, getTTSRate } from "./speech.js";

/**
 * Dictation mode state
 * @type {Object}
 */
const dictationState = {
	container: null,
	items: [],
	currentIndex: 0,
	callbacks: null,
	isChecking: false,
	userInput: "",
	comparison: null,
	speed: "normal", // slow, normal, fast
};

/**
 * Initialize dictation mode
 * @param {HTMLElement} container - Container element for dictation UI
 * @param {Array} items - Lesson items array
 * @param {Object} callbacks - Callback functions
 * @param {Function} callbacks.onCorrect - Called when answer is correct
 * @param {Function} callbacks.onWrong - Called when answer is wrong
 * @param {Function} callbacks.onNext - Called when moving to next item
 * @param {Function} callbacks.onComplete - Called when lesson completes
 * @param {Function} callbacks.onProgress - Called with progress {current, total, percent}
 * @returns {Object} Dictation controller
 */
export function initDictation(container, items, callbacks = {}) {
	dictationState.container = container;
	dictationState.items = items || [];
	dictationState.currentIndex = 0;
	dictationState.callbacks = {
		onCorrect: callbacks.onCorrect || (() => {}),
		onWrong: callbacks.onWrong || (() => {}),
		onNext: callbacks.onNext || (() => {}),
		onComplete: callbacks.onComplete || (() => {}),
		onProgress: callbacks.onProgress || (() => {}),
	};
	dictationState.isChecking = false;
	dictationState.speed = "normal";

	render();
	bindEvents();
	updateProgress();

	// Auto-play first item if it's a checkpoint
	const currentItem = getCurrentItem();
	if (currentItem?.audio_only_checkpoint) {
		playCurrent();
	}

	return {
		playCurrent: playCurrent,
		checkInput: checkInput,
		nextItem: nextItem,
		prevItem: prevItem,
		setSpeed: setSpeed,
		getCurrentItem: getCurrentItem,
		getState: () => ({ ...dictationState }),
	};
}

/**
 * Get current item
 * @returns {Object|null}
 */
function getCurrentItem() {
	return dictationState.items[dictationState.currentIndex] || null;
}

/**
 * Render dictation UI
 */
function render() {
	if (!dictationState.container) return;

	const item = getCurrentItem();
	const isCheckpoint = item?.audio_only_checkpoint === true;
	const t = getTranslations();

	dictationState.container.innerHTML = `
    <div class="dictation-mode" data-mode="dictation">
      <div class="dictation-header">
        <span class="mode-badge">${t.modeBadge}</span>
        <div class="mode-stats">
          <span class="stat" id="dictation-correct">${t.correct}: ${dictationState.correctCount || 0}</span>
          <span class="stat" id="dictation-wrong">${t.wrong}: ${dictationState.wrongCount || 0}</span>
        </div>
      </div>

      <div class="dictation-area">
        <!-- Speed Control -->
        <div class="speed-control" id="speed-control">
          <label for="dictation-speed" class="speed-label">${t.speed}</label>
          <select id="dictation-speed" class="speed-select" aria-label="${t.speed}">
            <option value="slow" ${dictationState.speed === "slow" ? "selected" : ""}>${t.slow} (0.65x)</option>
            <option value="normal" ${dictationState.speed === "normal" ? "selected" : ""}>${t.normal} (0.75x)</option>
            <option value="fast" ${dictationState.speed === "fast" ? "selected" : ""}>${t.fast} (0.95x)</option>
          </select>
        </div>

        <!-- Audio Playback -->
        <button class="btn btn-large btn-primary" id="play-audio-dictation" aria-label="${t.playAudio}">
          <svg class="btn-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z"/>
          </svg>
          <span>${isCheckpoint ? t.listening : t.listen}</span>
        </button>

        ${
					isCheckpoint
						? `
          <div class="checkpoint-notice" role="status" aria-live="polite">
            <span class="checkpoint-icon">⭐</span>
            <span>${t.checkpointNotice}</span>
          </div>
        `
						: ""
				}

        <!-- Transcription Area -->
        <div class="transcription-area" id="transcription-area" ${isCheckpoint ? "hidden" : ""}>
          <label for="dictation-input" class="sr-only">${t.writeWhatYouHeard}</label>
          <textarea
            id="dictation-input"
            placeholder="${t.placeholder}"
            aria-label="${t.writeWhatYouHeard}"
            rows="3"
            ${isCheckpoint ? "disabled" : ""}
          ></textarea>
          <div class="input-actions">
            <button class="btn btn-primary" id="check-dictation" aria-label="${t.check}" ${isCheckpoint ? "disabled" : ""}>
              ${t.check}
            </button>
            <button class="btn btn-ghost" id="replay-dictation" aria-label="${t.replay}">
              ${t.replay}
            </button>
          </div>
        </div>

        <!-- Feedback -->
        <div class="feedback" id="dictation-feedback" aria-live="polite" hidden></div>

        <!-- Word-level comparison display -->
        <div class="word-comparison" id="word-comparison" hidden></div>

        <!-- Target text reveal (after check) -->
        <div class="target-reveal" id="target-reveal" hidden>
          <h4>${t.targetText}</h4>
          <p id="target-text"></p>
          <p class="translation" id="target-translation"></p>
        </div>
      </div>

      <!-- Navigation -->
      <div class="navigation">
        <button class="btn btn-secondary" id="prev-dictation" aria-label="${t.previous}" disabled>
          ${t.previous}
        </button>
        <button class="btn btn-primary" id="next-dictation" aria-label="${t.next}">
          ${dictationState.currentIndex === dictationState.items.length - 1 ? t.finish : t.next}
        </button>
      </div>
    </div>
  `;
}

/**
 * Get translations for dictation UI
 */
function getTranslations() {
	// These would come from app state/i18n
	const nativeLang = document.documentElement.lang || "tr";
	const translations = {
		tr: {
			modeBadge: "🎯 Dinle - Yaz",
			correct: "Doğru",
			wrong: "Yanlış",
			speed: "Hız",
			slow: "Yavaş",
			normal: "Orta",
			fast: "Normal",
			playAudio: "Sesli oynat",
			listening: "Dinleniyor...",
			listen: "Dinle",
			writeWhatYouHeard: "Ne duydun? Yaz:",
			placeholder: "Dinledikten sonra buraya yaz...",
			check: "Kontrol Et",
			replay: "🔁 Tekrar",
			checkpointNotice:
				"Pekiştirme kontrol noktası - Bu cümle sadece dinleniyor",
			targetText: "Doğru Cevap:",
			previous: "← Önceki",
			next: "Sonraki →",
			finish: "Bitir",
		},
		en: {
			modeBadge: "🎯 Listen - Write",
			correct: "Correct",
			wrong: "Wrong",
			speed: "Speed",
			slow: "Slow",
			normal: "Normal",
			fast: "Fast",
			playAudio: "Play audio",
			listening: "Listening...",
			listen: "Listen",
			writeWhatYouHeard: "What did you hear? Write:",
			placeholder: "Write what you heard...",
			check: "Check",
			replay: "🔁 Replay",
			checkpointNotice: "Checkpoint - This sentence is for listening only",
			targetText: "Correct Answer:",
			previous: "← Previous",
			next: "Next →",
			finish: "Finish",
		},
	};
	return translations[nativeLang] || translations.tr;
}

/**
 * Bind event listeners
 */
function bindEvents() {
	const container = dictationState.container;
	if (!container) return;

	// Play audio
	const playBtn = container.querySelector("#play-audio-dictation");
	if (playBtn) {
		playBtn.addEventListener("click", playCurrent);
	}

	// Check input
	const checkBtn = container.querySelector("#check-dictation");
	if (checkBtn) {
		checkBtn.addEventListener("click", checkInput);
	}

	// Replay
	const replayBtn = container.querySelector("#replay-dictation");
	if (replayBtn) {
		replayBtn.addEventListener("click", playCurrent);
	}

	// Speed change
	const speedSelect = container.querySelector("#dictation-speed");
	if (speedSelect) {
		speedSelect.addEventListener("change", (e) => setSpeed(e.target.value));
	}

	// Navigation
	const prevBtn = container.querySelector("#prev-dictation");
	const nextBtn = container.querySelector("#next-dictation");

	if (prevBtn) {
		prevBtn.addEventListener("click", prevItem);
	}
	if (nextBtn) {
		nextBtn.addEventListener("click", nextItem);
	}

	// Enter key to check
	const input = container.querySelector("#dictation-input");
	if (input) {
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && !e.shiftKey) {
				e.preventDefault();
				checkInput();
			}
		});
	}
}

/**
 * Play current item audio
 */
async function playCurrent() {
	const item = getCurrentItem();
	if (!item) return;

	const playBtn = dictationState.container?.querySelector(
		"#play-audio-dictation",
	);
	if (playBtn) {
		playBtn.disabled = true;
		playBtn.innerHTML = `
      <svg class="btn-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M8 5v14l11-7z"/>
      </svg>
      <span>▶️ Oynatılıyor...</span>
    `;
	}

	try {
		await speak(item.text, item.lang || "tr", {
			rate: getTTSRate(dictationState.speed),
		});
	} catch (e) {
		console.error("TTS error:", e);
	} finally {
		if (playBtn) {
			const item2 = getCurrentItem();
			const isCheckpoint = item2?.audio_only_checkpoint === true;
			const t = getTranslations();
			playBtn.disabled = false;
			playBtn.innerHTML = `
        <svg class="btn-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8 5v14l11-7z"/>
        </svg>
        <span>${isCheckpoint ? t.listening : t.listen}</span>
      `;
		}
	}
}

/**
 * Check user input against target
 */
function checkInput() {
	const item = getCurrentItem();
	if (!item) return;

	// Skip for checkpoints
	if (item.audio_only_checkpoint) {
		nextItem();
		return;
	}

	const input = dictationState.container?.querySelector("#dictation-input");
	if (!input) return;

	const userText = input.value.trim();

	if (!userText) {
		showFeedback("Lütfen bir şeyler yazın", "error");
		return;
	}

	dictationState.isChecking = true;

	// Compare words
	const comparison = compareWords(userText, item.text);
	dictationState.comparison = comparison;
	dictationState.userInput = userText;

	// Highlight words in textarea
	highlightWords(input, comparison);

	// Show word-level comparison
	showWordComparison(comparison);

	// Show target text
	showTargetReveal(item);

	// Update stats
	if (comparison.isCorrect) {
		dictationState.correctCount = (dictationState.correctCount || 0) + 1;
		showFeedback("Harika! Doğru cevap ✅", "success");
		dictationState.callbacks.onCorrect(item, comparison);
	} else {
		dictationState.wrongCount = (dictationState.wrongCount || 0) + 1;
		showFeedback(`Yanlış. Doğru cevap: "${item.text}"`, "error");
		dictationState.callbacks.onWrong(item, comparison);
	}

	// Update stats display
	updateStatsDisplay();

	// Disable input and check button
	input.disabled = true;
	const checkBtn = dictationState.container?.querySelector("#check-dictation");
	if (checkBtn) checkBtn.disabled = true;

	dictationState.isChecking = false;
}

/**
 * Show word-level comparison
 */
function showWordComparison(comparison) {
	const container = dictationState.container?.querySelector("#word-comparison");
	if (!container) return;

	container.hidden = false;
	container.innerHTML = `
    <h4>${getTranslations().wordByWord}</h4>
    <div class="word-comparison-list">
      ${comparison.wordResults
				.map(
					(w) => `
        <span class="word-item ${w.correct ? "correct" : "wrong"}" title="${w.user} vs ${w.target}">
          ${escapeHtml(w.user || w.target)}
        </span>
      `,
				)
				.join("")}
    </div>
    <p class="comparison-summary">
      ${comparison.correctCount} / ${comparison.totalCount} ${getTranslations().wordsCorrect}
    </p>
  `;
}

/**
 * Show target text reveal
 */
function showTargetReveal(item) {
	const container = dictationState.container?.querySelector("#target-reveal");
	const textEl = dictationState.container?.querySelector("#target-text");
	const transEl = dictationState.container?.querySelector(
		"#target-translation",
	);

	if (container && textEl) {
		container.hidden = false;
		textEl.textContent = item.text;
		if (transEl && item.translation) {
			transEl.textContent = `"${item.translation}"`;
		}
	}
}

/**
 * Show feedback message
 */
function showFeedback(message, type) {
	const el = dictationState.container?.querySelector("#dictation-feedback");
	if (!el) return;

	el.textContent = message;
	el.className = `feedback ${type}`;
	el.hidden = false;
}

/**
 * Update stats display
 */
function updateStatsDisplay() {
	const correctEl =
		dictationState.container?.querySelector("#dictation-correct");
	const wrongEl = dictationState.container?.querySelector("#dictation-wrong");
	const t = getTranslations();

	if (correctEl)
		correctEl.textContent = `${t.correct}: ${dictationState.correctCount || 0}`;
	if (wrongEl)
		wrongEl.textContent = `${t.wrong}: ${dictationState.wrongCount || 0}`;
}

/**
 * Update progress bar and text
 */
function updateProgress() {
	const total = dictationState.items.length;
	const current = dictationState.currentIndex + 1;
	const percent = total > 0 ? Math.round((current / total) * 100) : 0;

	dictationState.callbacks.onProgress({
		current,
		total,
		percent,
	});

	// Update nav buttons
	const prevBtn = dictationState.container?.querySelector("#prev-dictation");
	const nextBtn = dictationState.container?.querySelector("#next-dictation");

	if (prevBtn) prevBtn.disabled = dictationState.currentIndex === 0;
	if (nextBtn) {
		nextBtn.textContent =
			dictationState.currentIndex === total - 1
				? getTranslations().finish
				: getTranslations().next;
	}
}

/**
 * Go to next item
 */
function nextItem() {
	if (dictationState.currentIndex < dictationState.items.length - 1) {
		dictationState.currentIndex++;
		resetUI();
		render();
		bindEvents();
		updateProgress();
		dictationState.callbacks.onNext(dictationState.currentIndex);

		// Auto-play if checkpoint
		const item = getCurrentItem();
		if (item?.audio_only_checkpoint) {
			playCurrent();
		}
	} else {
		// Lesson complete
		dictationState.callbacks.onComplete({
			correct: dictationState.correctCount,
			wrong: dictationState.wrongCount,
			total: dictationState.items.length,
		});
	}
}

/**
 * Go to previous item
 */
function prevItem() {
	if (dictationState.currentIndex > 0) {
		dictationState.currentIndex--;
		resetUI();
		render();
		bindEvents();
		updateProgress();
		dictationState.callbacks.onNext(dictationState.currentIndex);
	}
}

/**
 * Set playback speed
 */
function setSpeed(speed) {
	dictationState.speed = speed;
	// Re-render to update select
	const speedSelect =
		dictationState.container?.querySelector("#dictation-speed");
	if (speedSelect) speedSelect.value = speed;
}

/**
 * Reset UI for new item
 */
function resetUI() {
	dictationState.isChecking = false;
	dictationState.userInput = "";
	dictationState.comparison = null;
}

/**
 * Escape HTML
 */
function escapeHtml(text) {
	const div = document.createElement("div");
	div.textContent = text;
	return div.innerHTML;
}

export default {
	initDictation,
};
