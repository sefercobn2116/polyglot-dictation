# DELIVERABLES: Polyglot Dictation Speech Engine Modules

## Files Created

### 1. `frontend/js/speech.js`
**Size**: 20,565 bytes | **Purpose**: Core shared TTS/STT utilities

**Exports:**
- `getLangCode(lang)` - Language code mapping (tr→tr-TR, en→en-US, etc.)
- `speak(text, lang, options)` - Promise-based TTS
- `TTS_SPEEDS` - {slow: 0.65, normal: 0.75, fast: 0.95}
- `startRecognition(lang, callbacks)` / `stopRecognition()` / `abortRecognition()`
- `playAudio(url)` - Cached audio playback
- `startRecording(options)` / `stopRecording()` - MediaRecorder (100ms chunks)
- `createWaveformBars(container, count)` / `updateWaveformBars(container, dataArray)` - Web Audio API
- `evaluatePronunciation(audioBlob, referenceText, lang)` - API integration + mock fallback
- `compareWords(userText, targetText)` - Word-level comparison
- `highlightWords(element, comparison)` - Text highlighting
- `normalizeText(text)` - Text normalization

### 2. `frontend/js/dictation.js`
**Size**: 15,241 bytes | **Purpose**: Dictation mode (Dinle-Yaz)

**Exports:**
- `initDictation(container, items, callbacks, options)` - Initialize dictation
- `playCurrent()` - Play current item audio
- `checkInput(userText)` - Word-level validation
- `nextItem()` / `prevItem()` - Navigation
- `goToItem(index)` - Jump to item
- `handleKeydown(e)` - Keyboard shortcuts
- `updateSettings(settings)` - Settings update

**Features:**
- Word-level correct/incorrect highlighting
- Auto-advance on correct (configurable via `autoAdvance` option)
- Checkpoint handling (`audio_only_checkpoint` items)
- Stats tracking (correct/wrong, streaks)
- Keyboard: Enter=check, ArrowRight=next, ArrowLeft=prev

### 3. `frontend/js/pronunciation.js`
**Size**: 17,397 bytes | **Purpose**: Pronunciation mode (Dinle-Konuş)

**Exports:**
- `initPronunciation(container, items, callbacks)` - Initialize pronunciation
- `playReference()` - Play model audio
- `toggleRecording()` - Start/stop recording
- `nextItem()` / `prevItem()` - Navigation
- `getCurrentItem()` / `getStats()` / `resetStats()`
- `handleKeydown(e)` - Keyboard shortcuts

**Features:**
- Waveform visualization: 32 canvas bars via `analyser.getByteFrequencyData`
- MediaRecorder with 100ms chunks, max 10s
- Send audio blob to `/api/evaluate-pronunciation` for scoring
- Circular progress display (score 0-100%), feedback text
- Attempts counter + best score tracking
- Checkpoint auto-play (no recording needed)

### 4. `frontend/js/app.js`
**Size**: 31,735 bytes | **Purpose**: Main application integration

**Key Integration:**
- Imports all three modules
- Manages shared lesson state (`lessonItems`, `currentItemIndex`, `currentMode`)
- `initModeControllers()` - Creates dictation/pronunciation controllers
- Mode routing: `nextItem()`, `prevItem()`, navigation buttons delegate to active controller
- Settings: TTS rate, volume, recognition lang, dictation auto-advance
- `retryLesson()` - Resets both module statistics

**Integration Pattern:**
```javascript
// In startLesson():
this.dictationController = initDictation(dictationContainer, this.lessonItems, callbacks, { autoAdvance });
this.pronunciationController = initPronunciation(pronunciationContainer, this.lessonItems, callbacks);

// Navigation example:
nextItem() {
  if (this.currentMode === 'dictation') this.dictationController.nextItem();
  else this.pronunciationController.nextItem();
}
```

## Module Dependencies
```
speech.js (shared by both)
  ↑           ↑
dictation.js   pronunciation.js
```

## Checkpoint Handling (Both Modes)
Items with `audio_only_checkpoint === true`:
- **Dictation**: Auto-plays audio, input disabled, advances automatically
- **Pronunciation**: Auto-plays audio, no recording needed, advances automatically

## Keyboard Shortcuts
- **Dictation**: Enter = check, ArrowRight = next, ArrowLeft = prev, Space = play audio
- **Pronunciation**: Space = toggle recording, ArrowRight = next, ArrowLeft = prev
- **Global**: Escape = close dropdowns

## Evaluation
- **Real**: POST audio blob + reference text to `/api/evaluate-pronunciation`
- **Mock fallback**: Score 70-95, weighted by text length similarity
- Display: circular progress (`--score` CSS custom property), score%, categorized feedback