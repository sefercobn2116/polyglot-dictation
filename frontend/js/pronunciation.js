/**
 * Polyglot Dictation - Pronunciation Mode Module
 * Dinle-Konuş (Listen-Speak) practice mode
 * @module pronunciation
 */

import {
	speak,
	startRecording,
	stopRecording,
	createWaveformBars,
	updateWaveformBars,
	evaluatePronunciation,
} from "./speech.js";

/**
 * Pronunciation mode state
 * @type {Object}
 */
const pronunciationState = {
	container: null,
	items: [],
	currentIndex: 0,
	callbacks: null,
	isRecording: false,
	attempts: 0,
	lastScore: null,
	speed: "normal",
};

/**
 * Initialize pronunciation mode
 * @param {HTMLElement} container - Container element for pronunciation UI
 * @param {Array} items - Lesson items array
 * @param {Object} callbacks - Callback functions
 * @param {Function} callbacks.onScore - Called with score result
 * @param {Function} callbacks.onNext - Called when moving to next item
 * @param {Function} callbacks.onComplete - Called when lesson completes
 * @param {Function} callbacks.onProgress - Called with progress {current, total, percent}
 * @returns {Object} Pronunciation controller
 */
export function initPronunciation(container, items, callbacks = {}) {
	pronunciationState.container = container;
	pronunciationState.items = items || [];
	pronunciationState.currentIndex = 0;
	pronunciationState.callbacks = {
		onScore: callbacks.onScore || (() => {}),
		onNext: callbacks.onNext || (() => {}),
		onComplete: callbacks.onComplete || (() => {}),
		onProgress: callbacks.onProgress || (() => {}),
	};
	pronunciationState.isRecording = false;
	pronunciationState.attempts = 0;
	pronunciationState.speed = "normal";

	render();
	bindEvents();
	updateProgress();

	// Auto-play reference for first item if checkpoint
	const currentItem = getCurrentItem();
	if (currentItem?.audio_only_checkpoint) {
		playReference();
	}

	return {
		playReference: playReference,
		startRecording: startRecordingHandler,
		stopRecording: stopRecordingHandler,
		nextItem: nextItem,
		prevItem: prevItem,
		setSpeed: setSpeed,
		getCurrentItem: getCurrentItem,
		getState: () => ({ ...pronunciationState }),
	};
}

/**
 * Get current item
 * @returns {Object|null}
 */
function getCurrentItem() {
	return pronunciationState.items[pronunciationState.currentIndex] || null;
}

/**
 * Render pronunciation UI
 */
function render() {
	if (!pronunciationState.container) return;

	const item = getCurrentItem();
	const isCheckpoint = item?.audio_only_checkpoint === true;
	const t = getTranslations();

	pronunciationState.container.innerHTML = `
    <div class="pronunciation-mode" data-mode="pronunciation">
      <div class="pronunciation-header">
        <span class="mode-badge">${t.modeBadge}</span>
        <div class="mode-stats">
          <span class="stat" id="pronunciation-score">${t.score}: ${pronunciationState.lastScore !== null ? `${pronunciationState.lastScore}%` : "--"}</span>
          <span class="stat" id="pronunciation-attempts">${t.attempts}: ${pronunciationState.attempts}</span>
        </div>
      </div>

      <div class="pronunciation-area">
        <!-- Speed Control -->
        <div class="speed-control" id="speed-control">
          <label for="pronunciation-speed" class="speed-label">${t.speed}</label>
          <select id="pronunciation-speed" class="speed-select" aria-label="${t.speed}">
            <option value="slow" ${pronunciationState.speed === "slow" ? "selected" : ""}>${t.slow} (0.65x)</option>
            <option value="normal" ${pronunciationState.speed === "normal" ? "selected" : ""}>${t.normal} (0.75x)</option>
            <option value="fast" ${pronunciationState.speed === "fast" ? "selected" : ""}>${t.fast} (0.95x)</option>
          </select>
        </div>

        <!-- Reference Text -->
        <div class="reference-text" id="reference-text" aria-live="polite">
          ${item ? item.text : ""}
        </div>

        <!-- Play Reference Audio -->
        <button class="btn btn-large btn-primary" id="play-reference" aria-label="${t.playReference}">
          <svg class="btn-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z"/>
          </svg>
          <span>${isCheckpoint ? t.listeningReference : t.playReference}</span>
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

        <!-- Recording Area -->
        <div class="recording-area" id="recording-area" ${isCheckpoint ? "hidden" : ""}>
          <button class="btn btn-record" id="record-btn" aria-label="${t.record}" aria-pressed="false">
            <span class="record-ring" aria-hidden="true"></span>
            <svg class="record-icon" width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="12" cy="12" r="8"/>
            </svg>
            <span class="record-text" id="record-text">${t.holdToRecord}</span>
          </button>
          <div class="recording-hint" id="recording-hint" hidden>
            ${t.recording} <span class="recording-timer" id="recording-timer">0.0s</span>
          </div>
          <div class="waveform" id="waveform" aria-hidden="true"></div>
        </div>

        <!-- Feedback -->
        <div class="feedback" id="pronunciation-feedback" aria-live="polite" hidden></div>

        <!-- Score Display -->
        <div class="score-display" id="score-display" hidden>
          <div class="score-circle" id="score-circle" style="--score: 0%">
            <span class="score-value" id="score-value">0%</span>
          </div>
          <p class="score-detail" id="score-detail"></p>
        </div>
      </div>

      <!-- Navigation -->
      <div class="navigation">
        <button class="btn btn-secondary" id="prev-pronunciation" aria-label="${t.previous}" disabled>
          ${t.previous}
        </button>
        <button class="btn btn-primary" id="next-pronunciation" aria-label="${t.next}">
          ${pronunciationState.currentIndex === pronunciationState.items.length - 1 ? t.finish : t.next}
        </button>
      </div>
    </div>
  `;

	// Create waveform bars
	const waveformContainer =
		pronunciationState.container.querySelector("#waveform");
	if (waveformContainer) {
		createWaveformBars(waveformContainer, 32);
	}
}

/**
 * Get translations for pronunciation UI
 */
function getTranslations() {
	const nativeLang = document.documentElement.lang || "tr";
	const translations = {
		tr: {
			modeBadge: "🎤 Dinle - Konuş",
			score: "Skor",
			attempts: "Deneme",
			speed: "Hız",
			slow: "Yavaş",
			normal: "Orta",
			fast: "Normal",
			playReference: "Model Sesini Dinle",
			listeningReference: "Dinleniyor...",
			record: "Kayıt başlat",
			holdToRecord: "Basılı Tut Konuş",
			recording: "Konuşuyorsunuz...",
			checkpointNotice:
				"Pekiştirme kontrol noktası - Bu cümle sadece dinleniyor",
			previous: "← Önceki",
			next: "Sonraki →",
			finish: "Bitir",
		},
		en: {
			modeBadge: "🎤 Listen - Speak",
			score: "Score",
			attempts: "Attempts",
			speed: "Speed",
			slow: "Slow",
			normal: "Normal",
			fast: "Fast",
			playReference: "Play Reference",
			listeningReference: "Listening...",
			record: "Start Recording",
			holdToRecord: "Hold to Speak",
			recording: "Recording...",
			checkpointNotice: "Checkpoint - This sentence is for listening only",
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
	const container = pronunciationState.container;
	if (!container) return;

	// Play reference audio
	const playBtn = container.querySelector("#play-reference");
	if (playBtn) {
		playBtn.addEventListener("click", playReference);
	}

	// Record button - hold to record
	const recordBtn = container.querySelector("#record-btn");
	if (recordBtn) {
		// Mouse events
		recordBtn.addEventListener("mousedown", startRecordingHandler);
		recordBtn.addEventListener("mouseup", stopRecordingHandler);
		recordBtn.addEventListener("mouseleave", stopRecordingHandler);

		// Touch events
		recordBtn.addEventListener(
			"touchstart",
			(e) => {
				e.preventDefault();
				startRecordingHandler();
			},
			{ passive: false },
		);
		recordBtn.addEventListener(
			"touchend",
			(e) => {
				e.preventDefault();
				stopRecordingHandler();
			},
			{ passive: false },
		);
		recordBtn.addEventListener("touchcancel", stopRecordingHandler);
	}

	// Speed change
	const speedSelect = container.querySelector("#pronunciation-speed");
	if (speedSelect) {
		speedSelect.addEventListener("change", (e) => setSpeed(e.target.value));
	}

	// Navigation
	const prevBtn = container.querySelector("#prev-pronunciation");
	const nextBtn = container.querySelector("#next-pronunciation");

	if (prevBtn) {
		prevBtn.addEventListener("click", prevItem);
	}
	if (nextBtn) {
		nextBtn.addEventListener("click", nextItem);
	}
}

/**
 * Play reference audio
 */
async function playReference() {
	const item = getCurrentItem();
	if (!item) return;

	const playBtn =
		pronunciationState.container?.querySelector("#play-reference");
	if (playBtn) {
		playBtn.disabled = true;
		const t = getTranslations();
		playBtn.innerHTML = `
      <svg class="btn-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M8 5v14l11-7z"/>
      </svg>
      <span>${t.listeningReference}</span>
    `;
	}

	try {
		await speak(item.text, item.lang || "tr", {
			rate: getTTSRate(pronunciationState.speed),
		});
	} catch (e) {
		console.error("TTS error:", e);
	} finally {
		if (playBtn) {
			const t = getTranslations();
			playBtn.disabled = false;
			playBtn.innerHTML = `
        <svg class="btn-icon" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8 5v14l11-7z"/>
        </svg>
        <span>${t.playReference}</span>
      `;
		}
	}
}

/**
 * Start recording handler
 */
async function startRecordingHandler() {
	if (pronunciationState.isRecording) return;

	const item = getCurrentItem();
	if (!item || item.audio_only_checkpoint) return;

	try {
		pronunciationState.isRecording = true;
		pronunciationState.attempts++;

		const recordBtn =
			pronunciationState.container?.querySelector("#record-btn");
		const hint = pronunciationState.container?.querySelector("#recording-hint");
		const timer =
			pronunciationState.container?.querySelector("#recording-timer");
		const recordText =
			pronunciationState.container?.querySelector("#record-text");
		const waveformContainer =
			pronunciationState.container?.querySelector("#waveform");

		if (recordBtn) {
			recordBtn.classList.add("recording");
			recordBtn.setAttribute("aria-pressed", "true");
		}
		if (recordText) recordText.textContent = getTranslations().releaseToStop;
		if (hint) hint.hidden = false;

		await startRecording({
			onData: (dataArray) => {
				if (waveformContainer) {
					updateWaveformBars(waveformContainer, dataArray);
				}
			},
			onTimer: (elapsed) => {
				if (timer) timer.textContent = `${elapsed.toFixed(1)}s`;
			},
			maxDuration: 10000,
		});

		// Update attempts display
		updateAttemptsDisplay();
	} catch (e) {
		console.error("Recording failed:", e);
		showFeedback(
			getTranslations().micError || "Mikrofon erişimi reddedildi",
			"error",
		);
		pronunciationState.isRecording = false;
		resetRecordingUI();
	}
}

/**
 * Stop recording handler
 */
async function stopRecordingHandler() {
	if (!pronunciationState.isRecording) return;

	pronunciationState.isRecording = false;

	try {
		const audioBlob = await stopRecording();

		// Reset UI
		resetRecordingUI();

		// Evaluate pronunciation
		const item = getCurrentItem();
		if (item) {
			showFeedback(
				getTranslations().evaluating || "Değerlendiriliyor...",
				"info",
			);

			const result = await evaluatePronunciation(
				audioBlob,
				item.text,
				item.lang || "tr",
			);
			showScore(result);
			pronunciationState.callbacks.onScore(result, item);
		}
	} catch (e) {
		console.error("Stop recording error:", e);
		showFeedback("Kayıt hatası", "error");
		resetRecordingUI();
	}
}

/**
 * Reset recording UI
 */
function resetRecordingUI() {
	const recordBtn = pronunciationState.container?.querySelector("#record-btn");
	const hint = pronunciationState.container?.querySelector("#recording-hint");
	const recordText =
		pronunciationState.container?.querySelector("#record-text");
	const waveformContainer =
		pronunciationState.container?.querySelector("#waveform");
	const t = getTranslations();

	if (recordBtn) {
		recordBtn.classList.remove("recording");
		recordBtn.setAttribute("aria-pressed", "false");
	}
	if (recordText) recordText.textContent = t.holdToRecord;
	if (hint) hint.hidden = true;
	if (waveformContainer) {
		// Reset bars
		Array.from(waveformContainer.children).forEach((bar) => {
			bar.style.height = "4px";
			bar.classList.remove("active");
			bar.style.background = "var(--color-primary)";
			bar.style.opacity = "0.3";
		});
	}
}

/**
 * Show pronunciation score
 */
function showScore(result) {
	const display = pronunciationState.container?.querySelector("#score-display");
	const circle = pronunciationState.container?.querySelector("#score-circle");
	const value = pronunciationState.container?.querySelector("#score-value");
	const detail = pronunciationState.container?.querySelector("#score-detail");
	const scoreEl = pronunciationState.container?.querySelector(
		"#pronunciation-score",
	);
	const t = getTranslations();

	if (display && circle && value && detail) {
		const score = result.score || 0;
		pronunciationState.lastScore = score;

		circle.style.setProperty("--score", `${score}%`);
		value.textContent = `${score}%`;

		let message = result.feedback || "";
		let type = "success";

		if (score >= 85) {
			message = t.excellent || "Mükemmel telaffuz! 🌟";
		} else if (score >= 70) {
			message = t.good || "İyi, pratik yapmaya devam! 👍";
		} else {
			message = t.tryAgain || "Tekrar deneyin, yavaş ve net konuşun 💪";
			type = "info";
		}

		detail.textContent = message;
		detail.className = `score-detail ${type}`;
		display.hidden = false;

		if (scoreEl) {
			scoreEl.textContent = `${t.score}: ${score}%`;
		}
	}

	showFeedback(message, type);
}

/**
 * Show feedback message
 */
function showFeedback(message, type) {
	const el = pronunciationState.container?.querySelector(
		"#pronunciation-feedback",
	);
	if (!el) return;

	el.textContent = message;
	el.className = `feedback ${type}`;
	el.hidden = false;
}

/**
 * Update attempts display
 */
function updateAttemptsDisplay() {
	const attemptsEl = pronunciationState.container?.querySelector(
		"#pronunciation-attempts",
	);
	const t = getTranslations();
	if (attemptsEl) {
		attemptsEl.textContent = `${t.attempts}: ${pronunciationState.attempts}`;
	}
}

/**
 * Update progress bar and text
 */
function updateProgress() {
	const total = pronunciationState.items.length;
	const current = pronunciationState.currentIndex + 1;
	const percent = total > 0 ? Math.round((current / total) * 100) : 0;

	pronunciationState.callbacks.onProgress({
		current,
		total,
		percent,
	});

	// Update nav buttons
	const prevBtn = pronunciationState.container?.querySelector(
		"#prev-pronunciation",
	);
	const nextBtn = pronunciationState.container?.querySelector(
		"#next-pronunciation",
	);

	if (prevBtn) prevBtn.disabled = pronunciationState.currentIndex === 0;
	if (nextBtn) {
		nextBtn.textContent =
			pronunciationState.currentIndex === total - 1
				? getTranslations().finish
				: getTranslations().next;
	}
}

/**
 * Go to next item
 */
function nextItem() {
	if (pronunciationState.currentIndex < pronunciationState.items.length - 1) {
		pronunciationState.currentIndex++;
		resetUI();
		render();
		bindEvents();
		updateProgress();
		pronunciationState.callbacks.onNext(pronunciationState.currentIndex);

		// Auto-play reference if checkpoint
		const item = getCurrentItem();
		if (item?.audio_only_checkpoint) {
			playReference();
		}
	} else {
		// Lesson complete
		pronunciationState.callbacks.onComplete({
			attempts: pronunciationState.attempts,
			lastScore: pronunciationState.lastScore,
			total: pronunciationState.items.length,
		});
	}
}

/**
 * Go to previous item
 */
function prevItem() {
	if (pronunciationState.currentIndex > 0) {
		pronunciationState.currentIndex--;
		resetUI();
		render();
		bindEvents();
		updateProgress();
		pronunciationState.callbacks.onNext(pronunciationState.currentIndex);
	}
}

/**
 * Set playback speed
 */
function setSpeed(speed) {
	pronunciationState.speed = speed;
	const speedSelect = pronunciationState.container?.querySelector(
		"#pronunciation-speed",
	);
	if (speedSelect) speedSelect.value = speed;
}

/**
 * Reset UI for new item
 */
function resetUI() {
	pronunciationState.attempts = 0;
	pronunciationState.lastScore = null;

	// Hide score display
	const display = pronunciationState.container?.querySelector("#score-display");
	if (display) display.hidden = true;

	// Hide feedback
	const feedback = pronunciationState.container?.querySelector(
		"#pronunciation-feedback",
	);
	if (feedback) feedback.hidden = true;
}

export default {
	initPronunciation,
};
