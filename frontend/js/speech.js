/**
 * Polyglot Dictation - Core Speech Engine
 * Shared TTS/STT utilities for dictation and pronunciation modules
 * @module speech
 */

// ============================================
// LANGUAGE CODE MAPPING
// ============================================

/**
 * Map language codes to BCP 47 codes for Speech APIs
 * @param {string} lang - Short language code (e.g., 'tr', 'en', 'es')
 * @returns {string} BCP 47 language code (e.g., 'tr-TR', 'en-US')
 */
export function getLangCode(lang) {
	const codes = {
		tr: "tr-TR",
		en: "en-US",
		es: "es-ES",
		sr: "sr-RS",
		de: "de-DE",
		ja: "ja-JP",
		fr: "fr-FR",
		it: "it-IT",
		pt: "pt-PT",
		ru: "ru-RU",
		zh: "zh-CN",
		ko: "ko-KR",
		ar: "ar-SA",
		hi: "hi-IN",
		pl: "pl-PL",
		nl: "nl-NL",
		sv: "sv-SE",
		da: "da-DK",
		no: "nb-NO",
		fi: "fi-FI",
	};
	return codes[lang] || "en-US";
}

// ============================================
// SPEED PRESETS
// ============================================

/**
 * TTS speed presets (user preference: 3 speeds)
 * slow: 0.65x (Yavaş), normal: 0.75x (Orta), fast: 0.95x (Normal - DEFAULT)
 * @type {Object.<string, number>}
 */
export const TTS_SPEEDS = {
	slow: 0.65, // Yavaş
	normal: 0.75, // Orta (DEFAULT)
	fast: 0.95, // Normal
};

/**
 * Get TTS rate from speed preset or direct value
 * @param {string|number} speed - Speed preset name or numeric rate
 * @returns {number} Validated rate (0.5-2.0)
 */
export function getTTSRate(speed = "normal") {
	if (typeof speed === "number") {
		return Math.max(0.5, Math.min(2.0, speed));
	}
	return TTS_SPEEDS[speed] ?? TTS_SPEEDS.normal;
}

// ============================================
// TEXT-TO-SPEECH (TTS)
// ============================================

/**
 * Speech synthesis instance
 * @type {SpeechSynthesis|null}
 */
let synth = null;

/**
 * Initialize speech synthesis
 * @returns {SpeechSynthesis}
 */
function getSynth() {
	if (!synth && window.speechSynthesis) {
		synth = window.speechSynthesis;
	}
	return synth;
}

/**
 * Speak text using Web Speech API
 * @param {string} text - Text to speak
 * @param {string} lang - Language code (short, e.g., 'tr')
 * @param {Object} [options] - Speech options
 * @param {number} [options.rate=0.75] - Speech rate (0.5-2.0)
 * @param {number} [options.volume=1.0] - Volume (0-1)
 * @param {number} [options.pitch=1.0] - Pitch (0-2)
 * @param {string} [options.voice] - Voice URI to use
 * @returns {Promise<void>} Resolves when speech ends, rejects on error
 */
export function speak(text, lang, options = {}) {
	return new Promise((resolve, reject) => {
		const synthesis = getSynth();
		if (!synthesis) {
			return reject(new Error("Speech synthesis not supported"));
		}

		// Cancel any ongoing speech
		synthesis.cancel();

		const utterance = new SpeechSynthesisUtterance(text);
		utterance.lang = getLangCode(lang);
		utterance.rate = getTTSRate(options.rate);
		utterance.volume = Math.max(0, Math.min(1, options.volume ?? 1.0));
		utterance.pitch = Math.max(0, Math.min(2, options.pitch ?? 1.0));

		// Select specific voice if requested
		if (options.voice) {
			const voices = synthesis.getVoices();
			const voice = voices.find(
				(v) => v.voiceURI === options.voice || v.lang === utterance.lang,
			);
			if (voice) utterance.voice = voice;
		}

		utterance.onend = () => resolve();
		utterance.onerror = (e) => reject(e);

		synthesis.speak(utterance);
	});
}

/**
 * Stop any ongoing speech
 */
export function stopSpeaking() {
	const synthesis = getSynth();
	if (synthesis) {
		synthesis.cancel();
	}
}

/**
 * Get available voices for a language
 * @param {string} [lang] - Optional language filter (short code)
 * @returns {SpeechSynthesisVoice[]}
 */
export function getVoices(lang) {
	const synthesis = getSynth();
	if (!synthesis) return [];

	const voices = synthesis.getVoices();
	if (!lang) return voices;

	const langCode = getLangCode(lang);
	return voices.filter((v) => v.lang.startsWith(langCode.split("-")[0]));
}

/**
 * Wait for voices to be loaded (needed on some browsers)
 * @returns {Promise<SpeechSynthesisVoice[]>}
 */
export function waitForVoices() {
	return new Promise((resolve) => {
		const synthesis = getSynth();
		if (!synthesis) return resolve([]);

		const voices = synthesis.getVoices();
		if (voices.length > 0) return resolve(voices);

		synthesis.onvoiceschanged = () => {
			resolve(synthesis.getVoices());
		};
	});
}

// ============================================
// SPEECH RECOGNITION (STT)
// ============================================

/**
 * Speech recognition instance
 * @type {SpeechRecognition|null}
 */
let recognition = null;

/**
 * Initialize Speech Recognition
 * @param {string} lang - Language code (short, e.g., 'tr')
 * @returns {SpeechRecognition|null}
 */
export function createRecognition(lang) {
	const SpeechRecognition =
		window.SpeechRecognition || window.webkitSpeechRecognition;
	if (!SpeechRecognition) {
		console.warn("Speech recognition not supported");
		return null;
	}

	recognition = new SpeechRecognition();
	recognition.continuous = false;
	recognition.interimResults = true;
	recognition.lang = getLangCode(lang);
	recognition.maxAlternatives = 1;

	return recognition;
}

/**
 * Start speech recognition
 * @param {Object} callbacks - Event callbacks
 * @param {Function} [callbacks.onResult] - Called with transcript (interim & final)
 * @param {Function} [callbacks.onEnd] - Called when recognition ends
 * @param {Function} [callbacks.onError] - Called on error (receives error event)
 * @returns {boolean} True if started successfully
 */
export function startRecognition(callbacks = {}) {
	if (!recognition) return false;

	try {
		recognition.onresult = (e) => {
			if (callbacks.onResult) {
				const transcript = Array.from(e.results)
					.map((r) => r[0].transcript)
					.join("");
				const isFinal = e.results[e.results.length - 1].isFinal;
				callbacks.onResult(transcript, isFinal);
			}
		};

		recognition.onend = () => {
			if (callbacks.onEnd) callbacks.onEnd();
		};

		recognition.onerror = (e) => {
			// Silently ignore common non-errors
			const ignoredErrors = ["no-speech", "aborted", "audio-capture"];
			if (!ignoredErrors.includes(e.error) && callbacks.onError) {
				callbacks.onError(e);
			}
		};

		recognition.start();
		return true;
	} catch (e) {
		console.warn("Recognition start failed:", e);
		return false;
	}
}

/**
 * Stop speech recognition
 */
export function stopRecognition() {
	if (recognition) {
		try {
			recognition.stop();
		} catch (e) {
			console.warn("Recognition stop failed:", e);
		}
	}
}

/**
 * Abort speech recognition immediately
 */
export function abortRecognition() {
	if (recognition) {
		try {
			recognition.abort();
		} catch (e) {
			console.warn("Recognition abort failed:", e);
		}
	}
}

/**
 * Set recognition language
 * @param {string} lang - Short language code
 */
export function setRecognitionLang(lang) {
	if (recognition) {
		recognition.lang = getLangCode(lang);
	}
}

// ============================================
// AUDIO PLAYBACK (Pre-recorded audio files)
// ============================================

/**
 * Audio cache for pre-recorded files
 * @type {Map<string, HTMLAudioElement>}
 */
const audioCache = new Map();

/**
 * Play pre-recorded audio file
 * @param {string} url - Audio file URL
 * @returns {Promise<void>} Resolves when playback ends
 */
export function playAudio(url) {
	return new Promise((resolve, reject) => {
		// Check cache first
		let audio = audioCache.get(url);
		if (!audio) {
			audio = new Audio(url);
			audio.preload = "auto";
			audioCache.set(url, audio);
		}

		audio.onended = () => resolve();
		audio.onerror = (e) => reject(e);

		// Reset and play
		audio.currentTime = 0;
		audio.play().catch(reject);
	});
}

/**
 * Preload audio file into cache
 * @param {string} url - Audio file URL
 * @returns {Promise<HTMLAudioElement>}
 */
export function preloadAudio(url) {
	return new Promise((resolve, reject) => {
		const audio = new Audio(url);
		audio.preload = "auto";
		audio.oncanplaythrough = () => {
			audioCache.set(url, audio);
			resolve(audio);
		};
		audio.onerror = reject;
	});
}

/**
 * Clear audio cache
 */
export function clearAudioCache() {
	audioCache.forEach((audio) => {
		audio.pause();
		audio.src = "";
	});
	audioCache.clear();
}

// ============================================
// AUDIO RECORDING (MediaRecorder)
// ============================================

/**
 * Recording state
 * @type {Object}
 */
const recordingState = {
	mediaRecorder: null,
	stream: null,
	chunks: [],
	audioContext: null,
	analyser: null,
	animationFrame: null,
	startTime: null,
	timerInterval: null,
};

/**
 * Initialize audio context for waveform visualization
 * @returns {AudioContext|null}
 */
function getAudioContext() {
	if (!recordingState.audioContext) {
		try {
			recordingState.audioContext = new (
				window.AudioContext || window.webkitAudioContext
			)();
			recordingState.analyser = recordingState.audioContext.createAnalyser();
			recordingState.analyser.fftSize = 256;
			recordingState.analyser.smoothingTimeConstant = 0.8;
		} catch (e) {
			console.warn("Audio context init failed:", e);
			return null;
		}
	}
	return recordingState.audioContext;
}

/**
 * Start audio recording with waveform visualization
 * @param {Object} options - Recording options
 * @param {Function} [options.onData] - Called with waveform data (Uint8Array) for visualization
 * @param {Function} [options.onTimer] - Called with elapsed seconds
 * @param {number} [options.maxDuration=10000] - Max recording duration in ms
 * @returns {Promise<void>} Resolves when recording starts
 */
export async function startRecording(options = {}) {
	const { onData, onTimer, maxDuration = 10000 } = options;

	// Check if already recording
	if (recordingState.mediaRecorder?.state === "recording") {
		return;
	}

	try {
		// Get microphone access
		recordingState.stream = await navigator.mediaDevices.getUserMedia({
			audio: {
				echoCancellation: true,
				noiseSuppression: true,
				autoGainControl: true,
			},
		});

		// Resume audio context if suspended
		const audioContext = getAudioContext();
		if (audioContext && audioContext.state === "suspended") {
			await audioContext.resume();
		}

		// Create MediaRecorder
		recordingState.mediaRecorder = new MediaRecorder(recordingState.stream, {
			mimeType: "audio/webm;codecs=opus",
		});
		recordingState.chunks = [];

		recordingState.mediaRecorder.ondataavailable = (e) => {
			if (e.data.size > 0) {
				recordingState.chunks.push(e.data);
			}
		};

		// Setup waveform visualization
		if (audioContext && recordingState.analyser && onData) {
			const source = audioContext.createMediaStreamSource(
				recordingState.stream,
			);
			source.connect(recordingState.analyser);

			const animate = () => {
				if (
					recordingState.mediaRecorder == null ||
					recordingState.mediaRecorder.state !== "recording"
				) {
					return;
				}
				const bufferLength = recordingState.analyser.frequencyBinCount;
				const dataArray = new Uint8Array(bufferLength);
				recordingState.analyser.getByteFrequencyData(dataArray);
				onData(dataArray);
				recordingState.animationFrame = requestAnimationFrame(animate);
			};
			animate();
		}

		// Start recording with 100ms chunks
		recordingState.mediaRecorder.start(100);
		recordingState.startTime = Date.now();

		// Timer callback
		if (onTimer) {
			recordingState.timerInterval = setInterval(() => {
				const elapsed = (Date.now() - recordingState.startTime) / 1000;
				onTimer(elapsed);
			}, 100);
		}

		// Auto-stop after max duration
		setTimeout(() => {
			if (recordingState.mediaRecorder?.state === "recording") {
				stopRecording();
			}
		}, maxDuration);
	} catch (e) {
		console.error("Recording failed:", e);
		throw new Error("Microphone access denied or unavailable");
	}
}

/**
 * Stop audio recording and return audio blob
 * @returns {Promise<Blob>} Recorded audio blob
 */
export async function stopRecording() {
	return new Promise((resolve, reject) => {
		if (
			!recordingState.mediaRecorder ||
			recordingState.mediaRecorder.state === "inactive"
		) {
			return reject(new Error("Not recording"));
		}

		// Stop animation
		if (recordingState.animationFrame) {
			cancelAnimationFrame(recordingState.animationFrame);
			recordingState.animationFrame = null;
		}

		// Stop timer
		if (recordingState.timerInterval) {
			clearInterval(recordingState.timerInterval);
			recordingState.timerInterval = null;
		}

		// Handle onstop to get blob
		recordingState.mediaRecorder.onstop = () => {
			// Stop all tracks
			if (recordingState.stream) {
				recordingState.stream.getTracks().forEach((track) => track.stop());
				recordingState.stream = null;
			}

			const audioBlob = new Blob(recordingState.chunks, { type: "audio/webm" });
			recordingState.chunks = [];
			recordingState.mediaRecorder = null;
			resolve(audioBlob);
		};

		recordingState.mediaRecorder.stop();
	});
}

/**
 * Check if currently recording
 * @returns {boolean}
 */
export function isRecording() {
	return recordingState.mediaRecorder?.state === "recording";
}

/**
 * Get recording duration in seconds
 * @returns {number}
 */
export function getRecordingDuration() {
	if (!recordingState.startTime) return 0;
	return (Date.now() - recordingState.startTime) / 1000;
}

// ============================================
// WAVEFORM VISUALIZATION HELPERS
// ============================================

/**
 * Create waveform bars in a container
 * @param {HTMLElement} container - Container element
 * @param {number} [barCount=32] - Number of bars
 */
export function createWaveformBars(container, barCount = 32) {
	container.innerHTML = "";
	container.style.display = "flex";
	container.style.alignItems = "center";
	container.style.justifyContent = "center";
	container.style.gap = "3px";
	container.style.height = "40px";

	for (let i = 0; i < barCount; i++) {
		const bar = document.createElement("div");
		bar.className = "waveform-bar";
		bar.style.width = "4px";
		bar.style.height = "4px";
		bar.style.background = "var(--color-primary)";
		bar.style.borderRadius = "2px";
		bar.style.opacity = "0.3";
		bar.style.transition = "height 50ms, opacity 50ms";
		container.appendChild(bar);
	}
}

/**
 * Update waveform bars with frequency data
 * @param {HTMLElement} container - Container with waveform bars
 * @param {Uint8Array} dataArray - Frequency data from analyser
 * @param {Object} [options] - Visualization options
 * @param {number} [options.sensitivity=128] - Sensitivity divisor
 * @param {number} [options.maxHeight=40] - Max bar height in px
 * @param {string} [options.activeColor] - Color for active bars
 * @param {string} [options.inactiveColor] - Color for inactive bars
 */
export function updateWaveformBars(container, dataArray, options = {}) {
	const {
		sensitivity = 128,
		maxHeight = 40,
		activeColor = "var(--color-danger)",
		inactiveColor = "var(--color-primary)",
	} = options;

	const bars = container.children;
	const bufferLength = dataArray.length;

	// Calculate average volume
	let sum = 0;
	for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
	const avg = sum / bufferLength;
	const normalized = Math.min(avg / sensitivity, 1);

	// Update each bar with some variation
	for (let i = 0; i < bars.length; i++) {
		const variation = 0.5 + Math.random() * 0.5;
		const height = Math.max(4, normalized * maxHeight * variation);
		bars[i].style.height = `${height}px`;
		bars[i].classList.toggle("active", normalized > 0.1);

		if (normalized > 0.1) {
			bars[i].style.background = activeColor;
			bars[i].style.opacity = "1";
		} else {
			bars[i].style.background = inactiveColor;
			bars[i].style.opacity = "0.3";
		}
	}
}

// ============================================
// PRONUNCIATION EVALUATION (API Integration)
// ============================================

/**
 * Evaluate pronunciation by sending audio to backend
 * @param {Blob} audioBlob - Recorded audio
 * @param {string} referenceText - Target text
 * @param {string} lang - Language code (short)
 * @returns {Promise<Object>} Score result {score, fluency, completeness, feedback}
 */
export async function evaluatePronunciation(audioBlob, referenceText, lang) {
	try {
		const formData = new FormData();
		formData.append("audio", audioBlob, "recording.webm");
		formData.append("reference", referenceText);
		formData.append("lang", lang);

		const response = await fetch("/api/evaluate-pronunciation", {
			method: "POST",
			body: formData,
		});

		if (!response.ok) {
			throw new Error(`Evaluation failed: ${response.status}`);
		}

		return await response.json();
	} catch (e) {
		console.error("Pronunciation evaluation error:", e);
		// Fallback mock scoring
		return mockPronunciationScore(referenceText);
	}
}

/**
 * Mock pronunciation scoring (fallback when API unavailable)
 * @param {string} referenceText - Target text
 * @returns {Object} Mock score result
 */
function mockPronunciationScore(referenceText) {
	// Simple heuristic based on text length
	const baseScore = 70;
	const lengthFactor = Math.min(referenceText.length / 20, 1) * 15;
	const randomFactor = (Math.random() - 0.5) * 20;
	const score = Math.min(
		95,
		Math.max(40, baseScore + lengthFactor + randomFactor),
	);

	return {
		score: Math.round(score),
		fluency: Math.round(score * (0.9 + Math.random() * 0.1)),
		completeness: Math.round(score * (0.85 + Math.random() * 0.15)),
		feedback:
			score >= 85
				? "Mükemmel telaffuz! 🌟"
				: score >= 70
					? "İyi, pratik yapmaya devam! 👍"
					: "Tekrar deneyin, yavaş ve net konuşun 💪",
	};
}

// ============================================
// UTILITIES
// ============================================

/**
 * Normalize text for comparison (remove punctuation, extra spaces, case)
 * @param {string} text - Text to normalize
 * @returns {string} Normalized text
 */
export function normalizeText(text) {
	return text
		.toLowerCase()
		.replace(/[.,!?;:¿¡"'"«»‹›]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Compare two texts word by word
 * @param {string} userText - User's text
 * @param {string} targetText - Target text
 * @returns {Object} Comparison result {isCorrect, userWords, targetWords, wordResults}
 */
export function compareWords(userText, targetText) {
	const userWords = normalizeText(userText)
		.split(" ")
		.filter((w) => w);
	const targetWords = normalizeText(targetText)
		.split(" ")
		.filter((w) => w);

	const maxLen = Math.max(userWords.length, targetWords.length);
	const wordResults = [];

	for (let i = 0; i < maxLen; i++) {
		const userWord = userWords[i] || "";
		const targetWord = targetWords[i] || "";
		const isMatch = userWord === targetWord;

		wordResults.push({
			user: userWord,
			target: targetWord,
			correct: isMatch,
			position: i,
		});
	}

	const correctCount = wordResults.filter((r) => r.correct).length;
	const isCorrect =
		correctCount === targetWords.length &&
		userWords.length === targetWords.length;

	return {
		isCorrect,
		userWords,
		targetWords,
		wordResults,
		correctCount,
		totalCount: targetWords.length,
	};
}

/**
 * Highlight words in a textarea/element based on comparison
 * @param {HTMLElement} element - Textarea or contenteditable element
 * @param {Object} comparison - Result from compareWords()
 * @param {Object} [options] - Styling options
 */
export function highlightWords(element, comparison, options = {}) {
	const {
		correctClass = "word-correct",
		wrongClass = "word-wrong",
		missingClass = "word-missing",
		extraClass = "word-extra",
	} = options;

	if (element.tagName === "TEXTAREA" || element.tagName === "INPUT") {
		// For textarea, we can only do whole-field styling
		element.classList.remove(correctClass, wrongClass);
		element.classList.add(comparison.isCorrect ? correctClass : wrongClass);
	} else {
		// For contenteditable, we can do word-level highlighting
		element.innerHTML = comparison.wordResults
			.map((w) => {
				if (!w.target && w.user) {
					return `<span class="${extraClass}">${escapeHtml(w.user)}</span>`;
				}
				if (!w.user && w.target) {
					return `<span class="${missingClass}">${escapeHtml(w.target)}</span>`;
				}
				return `<span class="${w.correct ? correctClass : wrongClass}">${escapeHtml(w.user || w.target)}</span>`;
			})
			.join(" ");
	}
}

/**
 * Escape HTML special characters
 * @param {string} text
 * @returns {string}
 */
function escapeHtml(text) {
	const div = document.createElement("div");
	div.textContent = text;
	return div.innerHTML;
}
