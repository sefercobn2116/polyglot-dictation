# Polyglot Dictation - Speech Engine Modules

## Files Created/Modified

### 1. `frontend/js/speech.js` (NEW - 20,565 bytes)
Core shared TTS/STT utilities imported by both dictation and pronunciation modules.

**Exports:**
- `getLangCode(lang)` - Maps 'tr'→'tr-TR', 'en'→'en-US', etc.
- `speak(text, lang, options)` - Promise-based TTS with rate/volume/pitch
- `TTS_SPEEDS` - {slow: 0.65, normal: 0.75, fast: 0.95}
- `startRecognition(lang, callbacks)` / `stopRecognition()` / `abortRecognition()`
- `playAudio(url)` - Cached HTMLAudioElement playback
- `startRecording(options)` / `stopRecording()` - MediaRecorder with 100ms chunks
- `createWaveformBars(container, count)` / `updateWaveformBars(container, dataArray)` - Web Audio API visualization
- `evaluatePronunciation(audioBlob, referenceText, lang)` - API with mock fallback
- `compareWords(userText, targetText)` - Word-level comparison
- `highlightWords(element, comparison)` - Text highlighting
- `normalizeText(text)` - Text normalization

### 2. `frontend/js/dictation.js` (NEW - 15,241 bytes)
Dictation mode (Dinle-Yaz): Play audio → User types → Word-level validation.

**Exports:**
- `initDictation(container, items, callbacks, options)` - Initialize dictation
- `playCurrent()` - Play current item audio
- `checkInput(userText)` - Validate user text against target
- `nextItem()` / `prevItem()` - Navigation
- `goToItem(index)` - Jump to specific item
- `getCurrentItem()` / `getItems()` / `setItems(newItems)`
- `handleKeydown(e)` - Keyboard shortcuts (Enter=check, ArrowRight/Left=navigate)
- `updateSettings(settings)` - Update auto-advance setting

**Features:**
- Word-level correct/incorrect highlighting
- Auto-advance on correct (configurable)
- Checkpoint handling: `audio_only_checkpoint` auto-plays, no input needed
- Stats: correct/wrong count, streak tracking
- Enter key = check, ArrowRight = next, ArrowLeft = prev

### 3. `frontend/js/pronunciation.js` (NEW - 17,397 bytes)
Pronunciation mode (Dinle-Konuş): Reference text → Model audio → Record → Score.

**Exports:**
- `initPronunciation(container, items, callbacks)` - Initialize pronunciation
- `playReference()` - Play model audio
- `toggleRecording()` - Start/stop recording
- `nextItem()` / `prevItem()` - Navigation
- `getCurrentItem()` / `getStats()` / `resetStats()`
- `handleKeydown(e)` - Keyboard shortcuts (Space=toggle recording)

**Features:**
- Waveform visualization: Canvas with `analyser.getByteFrequencyData`, 32 bars
- MediaRecorder with 100ms chunks, max 10s duration
- Send audio blob to `/api/evaluate-pronunciation` for scoring
- Circular progress display (score 0-100%), feedback text
- Attempts counter and best score tracking
- Checkpoint handling: auto-play, no recording needed

### 4. `frontend/js/app.js` (MODIFIED - 31,735 bytes)
Refactored to import and use all three modules.

**Key Changes:**
- Imports: `initDictation`, `initPronunciation`, `getLangCode`, `TTS_SPEEDS`, `LanguageSelect`
- Manages shared `lessonItems`, `currentItemIndex`, `currentMode`
- `initModeControllers()` - Creates dictation/pronunciation controllers on lesson start
- `renderCurrentItem()` - Delegates to appropriate controller based on mode
- `nextItem()` / `prevItem()` - Routes to active mode controller
- `playDictationAudio()` / `playReferenceAudio()` / `toggleRecording()` - Delegated calls
- `checkDictation()` - Delegated to dictation controller
- Settings integration: TTS rate, volume, recognition lang, dictation auto-advance
- `retryLesson()` - Resets both module stats

**Integration Pattern:**
```javascript
// In startLesson():
this.dictationController = initDictation(dictationContainer, this.lessonItems, callbacks, { autoAdvance });
this.pronunciationController = initPronunciation(pronunciationContainer, this.lessonItems, callbacks);

// Navigation:
nextItem() {
  if (this.currentMode === 'dictation') this.dictationController.nextItem();
  else this.pronunciationController.nextItem();
}
```

## Language Codes Mapping
```javascript
const langCodes = {
  tr: 'tr-TR', en: 'en-US', es: 'es-ES',
  sr: 'sr-RS', de: 'de-DE', ja: 'ja-JP'
};
```

## Pronunciation Scoring
- **Real API**: POST audio blob + reference text to `/api/evaluate-pronunciation`
- **Mock fallback**: 70-95 random score weighted by text length similarity
- Display: circular progress (--score CSS custom property), score%, feedback text
- Categories: 85+ = "Mükemmel telaffuz! 🌟", 70-84 = "İyi, pratik yapmaya devam! 👍", <70 = "Tekrar deneyin 💪"

## Checkpoint Handling
Both modes support `audio_only_checkpoint === true` items:
- Dictation: Auto-plays, input disabled, advances automatically
- Pronunciation: Auto-plays, no recording needed, advances automatically

## Keyboard Shortcuts
- **Dictation mode**: Enter = check, ArrowRight = next, ArrowLeft = prev, Space = play
- **Pronunciation mode**: Space = toggle recording, ArrowRight = next, ArrowLeft = prev
- **Global**: Escape = close dropdowns
<tool_call>