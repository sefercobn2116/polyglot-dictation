# Polyglot Dictation Platform - Master Plan

## Vision
YouType.app tarzında; **dinle-yaz (dikte)** ve **dinle-konuş (telaffuz)** odaklı, **A0'dan C2 (Fluent)** seviyesine kadar tüm dilleri öğreten **Mobile-First Web/PWA** platformu.

## Core Principles
- **Mobile-First** tasarım, PWA desteği
- **Token tasarrufu**: Modüler yapı, lazy loading, minimal bağımlılık
- **Graphify kullanımı**: Bilgi grafiği ile kod organizasyonu
- **Offline-first**: Service Worker ile önbellekleme

## Tech Stack
- **Frontend**: Vanilla JS (ES Modules), CSS Custom Properties, PWA
- **Backend**: Node.js (Express), PM2 (ecosystem.config.js)
- **Data**: JSON tabanlı curriculum (dil/seviye/modül yapısı)
- **Audio**: Web Speech API (TTS/STT), MediaRecorder API

## Project Structure
```
polyglot-dictation/
├── MASTER_PLAN.md
├── CLAUDE.md
├── frontend/
│   ├── index.html
│   ├── manifest.json
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js
├── backend/
│   ├── server.js
│   ├── ecosystem.config.js
│   └── .env.example
└── data/
    ├── languages.json
    └── curriculum/
        ├── es/
        │   └── a0.json
        ├── en/
        │   └── a0.json
        ├── sr/
        │   └── a0.json
        ├── de/
        │   └── a0.json
        ├── tr/
        │   └── a0.json
        └── ja/
            └── a0.json
```

## Phases

### Phase 1: Foundation (Current)
- [x] Project structure & config files
- [x] MASTER_PLAN.md & CLAUDE.md
- [x] Frontend shell (HTML, CSS, JS, Manifest)
- [x] Backend server (Express + PM2)
- [x] Language definitions (6 languages)
- [x] A0 Curriculum for 3 languages (es, en, sr) - Universal schema with audio checkpoints

### Phase 2: Core Features
- [ ] Dictation Mode (Listen → Write)
- [ ] Pronunciation Mode (Listen → Speak)
- [ ] Speech Recognition integration
- [ ] Text-to-Speech integration
- [ ] Progress tracking (localStorage + sync)
- [ ] Level selection UI

### Phase 3: Curriculum Expansion
- [ ] A1, A2, B1, B2, C1, C2 levels
- [ ] All 6 languages complete curriculum
- [ ] Spaced repetition algorithm
- [ ] Adaptive difficulty

### Phase 4: PWA & Polish
- [ ] Service Worker (offline support)
- [ ] Push notifications
- [ ] Install prompts
- [ ] Performance optimization
- [ ] Accessibility (WCAG AA)

### Phase 5: Backend Features
- [ ] User authentication
- [ ] Cloud sync
- [ ] Analytics dashboard
- [ ] Teacher/Classroom features

## Universal Curriculum Schema
```json
{
  "language": "es",
  "level": "A0",
  "modules": [
    {
      "id": "module-1",
      "title": "Temel Selamlaşma",
      "lessons": [
        {
          "id": "lesson-1",
          "type": "dictation|pronunciation|mixed",
          "items": [
            {
              "id": "item-1",
              "text": "Hola",
              "translation": "Merhaba",
              "audio_url": "/audio/es/a0/hola.mp3",
              "phonetic": "/ˈola/",
              "audio_only_checkpoint": false
            }
          ]
        }
      ]
    }
  ]
}
```

**Checkpoint Rule**: Her 10 öğede bir `audio_only_checkpoint: true` olan pekiştirme cümlesi yer alacak.

## Token Saving Rules
1. **Modüler dosya yapısı** - Her özellik ayrı modül
2. **Lazy loading** - Sadece gerekli modüller yüklenir
3. **Graphify** - Kod ilişkileri grafiğinde tutulur, tekrar okunmaz
4. **Shared types** - Schema tanımları merkezi
5. **Minimal dependencies** - Vanilla JS tercih edilir

## Graphify Usage Rules
- `/graphify` komutu ile bilgi grafiği güncellenir
- Yeni dosya eklendiğinde: `graphify add <file>`
- Büyük değişikliklerde: `graphify rebuild`
- Sorgu: `graphify query "..."`