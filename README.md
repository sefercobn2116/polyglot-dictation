# Español B2

A bilingual, mobile-first 6-month Spanish speaking coach (A0–B2). On first visit, choose Spanish–Turkish or Spanish–English; change the pair at any time with the language button in the header. The app includes 200 level- and topic-organized flashcards with Spaced Repetition (SRS) and custom card creation, multi-turn roleplay dialogues, single-turn speaking scenes, shadowing pronunciation drills with word-by-word diff feedback, written and speaking level exams, a 12-verb / 4-tense grammar studio with `Ser vs. Estar` and Day-1 pronunciation guides, Apple Podcasts recommendations, a 180-day streak & roadmap tracker, JSON backup export/import, and optional account-based progress sync.

## Publish on GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Set the build source to **GitHub Actions**.
3. Push to `main` (or manually run **Deploy app to GitHub Pages** under **Actions**).
4. Wait for the deployment to finish and open the HTTPS URL shown by the workflow.
5. To enable account sync, follow **Set up private progress sync** below.
6. On iPhone, open that URL in Safari, tap **Share → Add to Home Screen**.

The project URL is <https://sefercobn2116.github.io/spanih-learn/>.

The deployment workflow builds the Tailwind stylesheet locally and publishes it with the app. Supabase JS v2.120.0 is loaded from jsDelivr for account login and cloud sync; without Supabase configuration, the app continues to save progress on the current device. The service worker caches the app shell and resources as they are successfully loaded. Open the app online at least once before relying on offline access. Podcast playback requires an internet connection.

This project and its Pages site are public. Never commit a Supabase `service_role` key, personal study data, or any other secret.

## Yerel Geliştirme / Local Development

Proje tamamen statik dosyalardan oluşur — ayrı bir derleme adımı yok (`app.css` hariç, `tailwind.input.css`’den Tailwind v3.4.17 ile derlenir).

```bash
# Uygulamayı yerel olarak çalıştır
python -m http.server 8000
# http://localhost:8000 adresinde açın

# curriculum.js yapı testi (tüm assertion'lar geçmeli)
node tests/plan-check.js

# graphify mimari haritasını yenile (her yapısal değişiklikten sonra)
python -m graphify update .
```

- `supabase-config.js` asla commit edilmez; GitHub Actions’da `SUPABASE_URL` ve `SUPABASE_ANON_KEY` sırrıyla derleme anı `public/supabase-config.js` olarak üretilir. Yerel geliştirme için `supabase-config.example.js`’yi kopyalayın.
- PWA offline kabuğu `sw.js`’de tanımlanır; uygulamayı en az bir kez online açtıktan sonra önbelleğe alınır.

## Use on iPhone

- Allow microphone access in Safari when prompted. If live speech recognition is unavailable, use the iOS keyboard dictation button.
- Use the **Podcasts** tab to open level-appropriate shows in Apple Podcasts. Tapping the link hands off to iOS; playback may still require a tap in Apple Podcasts.
- On first visit, choose a learning-language pair, then create an account or sign in with email. Choose **Continue on this device** to use the app without an account. Email confirmation may be required depending on the Supabase Auth settings.
- **Remember me on this device** is selected by default and keeps the sign-in on this device. Clear it to keep the session only for the current browser session.
- Once sync is configured, flashcard mastery, reviewed words, podcast markers, exam progress, unlocked levels and language preference are stored for the signed-in user and follow them across devices.
- Without an account, progress is stored only in that browser on that device. If a cloud request fails, local changes remain on the device and an error is shown.
- Sentence review checks that the sentence has at least four words and uses a target word; it does not claim to validate Spanish grammar.

## Sınav Sistemi / Exam System

Her seviyenin final sınavı üç fazdan oluşur ve sırayla (bir soru alla bir) geçilir:

1. **Faz 1 — Çoktan Seçmeli (Multiple Choice):** 50 soru. İspança cümleden doğru Türkçe karşılığı 4 seçenekten seçmek. Her denemede karıştırılır.
2. **Faz 2 — Yazılı (Written):** en fazla 100 soru. Tam çeviri, boşluk doldurma (`____`) ve eksik çeviri biçimleri döner; kullanıcı tam İspança cümlesini yazar. `accept` alternatifleri de kabul edilir.
3. **Faz 3 — Sesli (Voice):** en fazla 100 soru. İspança cümleyi yüksek sesle okumak; Web Speech API ile %85 anahtar-kelime eşleşme eşiği.

Soru havuzu mevcut seviyenin **ve tüm alt seviyelerinin** sınavlarından kümülatif olarak oluşturulur, her denemede yeniden karıştırılır (ezberleme önlenir). Geçiş kuralı: 3 sınavın ortalaması **≥ %85** → sonraki seviye açılır. Sonuçlar ve puanlar `localStorage`’da (schemaVersion 2) saklanır; Supabase eşleştirilirse bulutta da senkronize olur.

## 3D Immersive Design

The app features a dark, immersive 3D design system built directly into `index.html` (no external UI framework):

- **Animated mesh background** — 5 drifting gradient orbs in brand colors (indigo, teal, rose, amber, emerald) that move continuously behind the content
- **Papel picado drift** — animated Mexican flag-style banners in the header that float gently
- **3D flip cards** — flashcards with `preserve-3d` perspective and smooth rotation on tap
- **Glass surfaces** — backdrop-blurred panels with subtle borders and depth shadows
- **Entrance animation** — app shell scales up on first load
- **3D score cards** — exam result cards with `rotateX`/`rotateY` tilt on hover
- **Voice pulse animation** — recording state indicated by expanding ripple effect

All 6 tabs (Review/Cards/Conversation/Exam/Logic/Podcast), the 3-phase exam, SRS, roleplay, shadowing, and TR/EN i18n are unchanged — only the visual layer was redesigned.

## Data and privacy

The public app has no admin page or browser-side GitHub write capability. App content is maintained through authenticated repository commits and published by GitHub Actions. Supabase Auth handles account credentials; the browser only receives the project URL and publishable/anon key. Row Level Security restricts progress records to their owner.

### Set up private progress sync

1. Create a Supabase project and open **SQL Editor**.
2. Run the contents of [`supabase-schema.sql`](./supabase-schema.sql). It creates `public.user_progress` and enables row-level policies so an authenticated user can only read or change the row whose `user_id` equals `auth.uid()`.
3. In Supabase **Project Settings → API**, copy the Project URL and the **publishable key** (or legacy anon key). For local development, copy `supabase-config.example.js` to `supabase-config.js` and fill in those values:

   ```js
   window.SUPABASE_CONFIG = {
     url: 'https://YOUR-PROJECT.supabase.co',
     anonKey: 'YOUR-PUBLISHABLE-OR-ANON-KEY'
   };
   ```

4. In **Authentication → URL Configuration**, set the site URL to the GitHub Pages URL and allow that URL as a redirect URL. Configure email confirmation to match your preference.
5. In GitHub **Settings → Secrets and variables → Actions**, add repository secrets named `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The Pages workflow uses them to generate `supabase-config.js` during deployment. Do not commit the local config file.
6. Wait for the GitHub Pages workflow, then reload the app and create an account. If an account has no existing cloud record, signing up imports the current browser's saved progress once.

Each user has one JSON progress record keyed by their Supabase user ID. RLS is the security boundary; do not remove or weaken the policies. Changes sync after a short debounce, with the most recently saved full progress record winning if multiple devices edit simultaneously. A failed sync does not delete the local copy.

The publishable/anon key is intended for browser use and will be visible in the deployed client-side JavaScript; GitHub Actions secrets keep it out of the source files, not out of the browser. **Never use or publish a `service_role` key.**
