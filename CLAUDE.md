# Polyglot Dictation - CLAUDE.md

## Project Rules

### Token Saving Rules
1. **Modular Architecture**: Each feature in its own module/file
2. **Lazy Loading**: Load modules only when needed
3. **Graphify First**: Use `/graphify` to understand codebase before editing
4. **Shared Types**: Define schemas in single location (data/schemas/)
5. **Vanilla JS Preferred**: Minimize dependencies, use native APIs

### Graphify Usage Rules
- **Before any edit**: Run `/graphify` to load current knowledge graph
- **After new files**: Run `/graphify add <file-path>` 
- **After major changes**: Run `/graphify rebuild`
- **Query pattern**: `/graphify query "your question about codebase"`
- **Graph location**: `.claude/graphify-out/` (auto-generated)

### Parallel Agent Execution Rules
- **Always run independent agents in parallel**: When multiple specialized agents can work simultaneously, launch them in a single message with multiple Agent tool calls
- **Agent specialization**: Use the 6 expert agents for their domains:
  - `ui-mobile-architect` - Mobile-first UI, PWA, CSS, accessibility
  - `speech-dictation-engine` - STT/TTS, Web Speech API, audio recording, pronunciation scoring
  - `supabase-db-auth` - Database schema, RLS, auth, Edge Functions, realtime
  - `backend-api-pm2` - Express API, PM2, static serving, deployment
  - `curriculum-writer` - CEFR-aligned curriculum content for 6 languages
  - `schema-qa-auditor` - JSON schema validation, API contracts, quality gates
- **Coordination**: Main thread orchestrates, agents work independently, results merged
- **No sequential waits**: Don't wait for one agent to finish before starting another if they're independent

### Frontend Modularity Rules
- **Single Responsibility**: Each JS module handles one feature (state, speech, UI, navigation, progress)
- **ES Modules Only**: `import`/`export` - no global namespace pollution
- **Lazy View Loading**: Views loaded on demand via dynamic `import()`
- **Shared State Module**: `state.js` - single source of truth, no duplicate state
- **Event Bus**: Custom events for cross-module communication (no direct imports)
- **CSS Component Scoping**: Each component's styles in its own CSS file, imported by main
- **No Monolithic app.js**: Split into `state.js`, `speech.js`, `ui.js`, `navigation.js`, `progress.js`, `settings.js`

### Code Style
- **ES Modules** (`type: module` in package.json)
- **CSS Custom Properties** for theming
- **Mobile-First** responsive breakpoints: 320px, 480px, 768px, 1024px
- **Accessibility**: Semantic HTML, ARIA labels, focus management
- **PWA Ready**: Service Worker, Manifest, HTTPS required

### Data Conventions
- **Language codes**: ISO 639-1 (tr, en, es, sr, de, ja)
- **Levels**: CEFR (A0, A1, A2, B1, B2, C1, C2)
- **Curriculum**: Universal schema (see MASTER_PLAN.md)
- **Audio checkpoints**: Every 10th item has `audio_only_checkpoint: true`

### Development Workflow
1. Start backend: `cd backend && npm install && npm run dev` (PM2)
2. Serve frontend: `cd frontend && npx serve` (or any static server)
3. Test PWA: Chrome DevTools → Application tab
4. Audio files: Place in `frontend/audio/{lang}/{level}/`

### Key Files to Know
- `frontend/js/app.js` - Main entry point, router, state management
- `frontend/css/style.css` - All styles, CSS variables for theming
- `backend/server.js` - Express API, static file serving
- `data/languages.json` - Language metadata
- `data/curriculum/{lang}/{level}.json` - Course content

### Testing Checklist
- [ ] Mobile viewport (375px width)
- [ ] Offline mode (Service Worker)
- [ ] Speech Recognition (HTTPS/localhost)
- [ ] TTS voices (language matching)
- [ ] Install prompt (PWA criteria)
- [ ] Keyboard navigation
- [ ] Screen reader (NVDA/VoiceOver)

### Environment Variables (backend/.env)
```
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:8080
```

### Commands
```bash
# Development
cd backend && npm run dev          # PM2 dev mode
cd frontend && npx serve -p 8080   # Static server

# Production
cd backend && npm run start        # PM2 start
cd backend && npm run stop         # PM2 stop
cd backend && npm run logs         # PM2 logs
```