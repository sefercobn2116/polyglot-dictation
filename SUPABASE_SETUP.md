# Supabase Setup Guide for Polyglot Dictation

## Overview
This guide covers setting up Supabase for authentication, database, and realtime features for the Polyglot Dictation app.

---

## 1. Project Setup

### Create Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project
2. Note your project reference ID (e.g., `abcdefghijklmnop`)
3. Save the API keys:
   - **Project URL**: `https://<project-ref>.supabase.co`
   - **Anon/Public Key**: `eyJ...` (safe for client-side)
   - **Service Role Key**: `eyJ...` (server-side only!)

### Local Development
```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Link to your project
supabase link --project-ref <your-project-ref>

# Start local stack
supabase start

# Apply migrations
supabase db push
```

---

## 2. Database Migration

### Apply Initial Schema
```bash
# From project root
supabase db push
```

Or manually run the migration:
```bash
supabase migration up
```

This creates:
- `profiles` table (extends `auth.users`)
- `user_progress` table (lesson progress tracking)
- `srs_schedule` table (spaced repetition)
- RLS policies for all tables
- Helper functions (`get_or_create_progress`, `update_lesson_progress`, `update_srs_schedule`, `get_due_reviews`)
- Auto-profile creation trigger on signup

### Verify Tables
```bash
supabase db shell
# Then run:
\dt public.*
```

---

## 3. Authentication Configuration

### Email/Password Auth
Enabled by default. Configure in Supabase Dashboard > Authentication > Providers.

### Magic Link (Passwordless)
1. Go to Authentication > Providers > Email
2. Enable "Email OTP" (magic link)
3. Set redirect URL: `https://your-domain.com/auth/callback`

### OAuth Providers (Optional)
Configure in Dashboard > Authentication > Providers:
- Google: Add Client ID/Secret from Google Cloud Console
- GitHub: Add OAuth App credentials
- Apple: Configure Sign in with Apple

### Email Templates
Customize in Dashboard > Authentication > Email Templates:
- Confirmation: "Confirm your Polyglot Dictation account"
- Recovery: "Reset your Polyglot Dictation password"
- Magic Link: "Sign in to Polyglot Dictation"

---

## 4. Edge Functions Deployment

### Deploy Auth Handler
```bash
# Deploy the auth-handler function
supabase functions deploy auth-handler --no-verify-jwt

# Set secrets
supabase secrets set SITE_URL=https://your-domain.com
```

### Function Environment Variables
Required secrets (set via CLI or Dashboard):
```bash
supabase secrets set SUPABASE_URL=https://<project-ref>.supabase.co
supabase secrets set SUPABASE_ANON_KEY=<your-anon-key>
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
supabase secrets set SITE_URL=https://your-domain.com
```

### Test Function Locally
```bash
supabase functions serve auth-handler --no-verify-jwt

# Test with curl
curl -X POST http://localhost:54321/functions/v1/auth-handler \
  -H "Content-Type: application/json" \
  -d '{"action":"signup","email":"test@example.com","password":"password123"}'
```

---

## 5. Storage Buckets

### Create Buckets (via Dashboard or SQL)

**Audio Recordings (Private)**
```sql
-- Run in SQL Editor
INSERT INTO storage.buckets (id, name, public) VALUES ('audio-recordings', 'audio-recordings', false);

-- RLS policy for user folders
CREATE POLICY "Users manage own recordings" ON storage.objects
  FOR ALL USING (bucket_id = 'audio-recordings' AND auth.uid()::text = (storage.foldername(name))[1]);
```

**Curriculum Audio (Public)**
```sql
INSERT INTO storage.buckets (id, name, public) VALUES ('curriculum-audio', 'curriculum-audio', true);

-- Public read access
CREATE POLICY "Public read curriculum audio" ON storage.objects
  FOR SELECT USING (bucket_id = 'curriculum-audio');
```

---

## 6. Client Integration

### Install Dependencies
```bash
npm install @supabase/supabase-js
```

### Create Supabase Client
```typescript
// lib/supabase.ts
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/supabase'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
})
```

### Environment Variables
```env
# .env.local
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
```

---

## 7. Auth Flow Implementation

### Signup
```typescript
async function signup(email: string, password: string, username?: string) {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'signup', email, password, username }
  })
  return { data, error }
}
```

### Login
```typescript
async function login(email: string, password: string) {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'login', email, password }
  })
  return { data, error }
}
```

### Magic Link
```typescript
async function sendMagicLink(email: string) {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'magic_link', email }
  })
  return { data, error }
}
```

### Guest Upgrade
```typescript
async function upgradeGuest(guestData: GuestData, email: string, password: string) {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'guest_upgrade', email, password, guest_data: guestData }
  })
  return { data, error }
}
```

### Session Management
```typescript
// Listen for auth state changes
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN' && session) {
    // Sync local progress to cloud
    await syncLocalProgressToCloud(session.user.id)
  }
  if (event === 'SIGNED_OUT') {
    // Clear local user data
    clearLocalUserData()
  }
})

// Get current session
const { data: { session } } = await supabase.auth.getSession()
```

---

## 8. Progress Tracking

### Update Lesson Progress
```typescript
async function updateProgress(
  lang: string,
  level: string,
  moduleId: string,
  lessonId: string,
  mode: 'dictation' | 'pronunciation',
  isCorrect: boolean,
  itemIndex: number
) {
  const { data, error } = await supabase.rpc('update_lesson_progress', {
    p_user_id: (await supabase.auth.getUser()).data.user?.id,
    p_lang: lang,
    p_level: level,
    p_module_id: moduleId,
    p_lesson_id: lessonId,
    p_mode: mode,
    p_is_correct: isCorrect,
    p_item_index: itemIndex,
  })
  return { data, error }
}
```

### Get User Progress
```typescript
async function getUserProgress(lang: string, level: string) {
  const user = (await supabase.auth.getUser()).data.user
  const { data, error } = await supabase
    .from('user_progress')
    .select('*')
    .eq('user_id', user?.id)
    .eq('lang', lang)
    .eq('level', level)
  return { data, error }
}
```

### SRS Schedule
```typescript
// Get due reviews
async function getDueReviews(lang?: string, limit = 20) {
  const user = (await supabase.auth.getUser()).data.user
  const { data, error } = await supabase.rpc('get_due_reviews', {
    p_user_id: user?.id,
    p_lang: lang || null,
    p_limit: limit,
  })
  return { data, error }
}

// Update SRS after review
async function updateSRS(itemId: string, lang: string, quality: number) {
  const user = (await supabase.auth.getUser()).data.user
  const { data, error } = await supabase.rpc('update_srs_schedule', {
    p_user_id: user?.id,
    p_lang: lang,
    p_item_id: itemId,
    p_quality: quality, // 0-5
  })
  return { data, error }
}
```

---

## 9. Realtime Subscriptions

### Live Progress Sync
```typescript
function subscribeToProgress(callback: (payload: RealtimePostgresChangesPayload<UserProgress>) => void) {
  const user = (await supabase.auth.getUser()).data.user
  
  return supabase
    .channel('progress-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_progress',
        filter: `user_id=eq.${user?.id}`,
      },
      callback
    )
    .subscribe()
}

// Usage
const subscription = subscribeToProgress((payload) => {
  console.log('Progress updated:', payload.new)
  // Update local state
})

// Cleanup
subscription.unsubscribe()
```

---

## 10. Profile Management

### Update Profile
```typescript
async function updateProfile(updates: Partial<Profile>) {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'update_profile', ...updates }
  })
  return { data, error }
}
```

### Get Profile
```typescript
async function getProfile() {
  const user = (await supabase.auth.getUser()).data.user
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user?.id)
    .single()
  return { data, error }
}
```

---

## 11. Row Level Security (RLS)

All tables have RLS enabled with policies:
- **profiles**: Users can read/update own profile
- **user_progress**: Users CRUD own progress
- **srs_schedule**: Users CRUD own SRS data

Test RLS:
```sql
-- As authenticated user
SET ROLE authenticated;
SET request.jwt.claims = '{"sub": "<user-id>"}';
SELECT * FROM profiles; -- Should return only your profile
```

---

## 12. TypeScript Types

Types are in `types/supabase.ts`. Regenerate after schema changes:
```bash
supabase gen types typescript --project-id <project-ref> > types/supabase.ts
```

---

## 13. Production Deployment

### Environment Variables
```env
# Production
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<production-anon-key>

# Edge Functions (set as secrets)
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<production-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<production-service-key>
SITE_URL=https://your-domain.com
```

### Custom Domain
1. Go to Dashboard > Settings > Custom Domains
2. Add your domain
3. Configure DNS records
4. Update `SITE_URL` and redirect URLs

### Enable Realtime
Dashboard > Realtime > Enable for tables:
- `user_progress`
- `srs_schedule`

---

## 14. Troubleshooting

### Common Issues

**Migration fails**
```bash
supabase db reset --linked
supabase migration up
```

**Auth not persisting**
- Check `persistSession: true` in client config
- Verify redirect URLs in Dashboard
- Check cookie settings for SSR

**RLS blocking queries**
- Verify user is authenticated: `supabase.auth.getUser()`
- Check policy conditions match your queries

**Edge Function CORS errors**
- Ensure `corsHeaders` are set correctly
- Check function deployed with `--no-verify-jwt` for public access

**Realtime not working**
- Enable Realtime in Dashboard for specific tables
- Check subscription filter syntax
- Verify WebSocket connection in browser DevTools

---

## 15. Useful SQL Queries

### Get User Stats
```sql
SELECT 
  p.username,
  p.xp,
  p.streak_days,
  p.current_level,
  COUNT(DISTINCT up.id) as lessons_started,
  COUNT(DISTINCT CASE WHEN up.completed_at IS NOT NULL THEN up.id END) as lessons_completed,
  SUM(up.correct_count) as total_correct,
  SUM(up.wrong_count) as total_wrong,
  ROUND(AVG(up.best_accuracy)) as avg_accuracy
FROM profiles p
LEFT JOIN user_progress up ON p.id = up.user_id
WHERE p.id = '<user-id>'
GROUP BY p.id;
```

### Get Due Reviews Count
```sql
SELECT lang, COUNT(*) as due_count
FROM srs_schedule
WHERE user_id = '<user-id>' AND next_review <= NOW()
GROUP BY lang;
```

### Reset User Progress (for testing)
```sql
DELETE FROM user_progress WHERE user_id = '<user-id>';
DELETE FROM srs_schedule WHERE user_id = '<user-id>';
```

---

## 16. Next Steps

Phase 5 enhancements:
- [ ] Add `recordings` table for pronunciation audio
- [ ] Create `evaluate-pronunciation` Edge Function (Whisper integration)
- [ ] Add `generate-curriculum` Edge Function (AI-assisted)
- [ ] Implement `daily-digest` function for notifications
- [ ] Add analytics events table
- [ ] Configure Supabase Storage CDN for audio assets
- [ ] Set up database backups and point-in-time recovery

---

## Support

- Supabase Docs: https://supabase.com/docs
- Discord: https://discord.supabase.com
- GitHub Issues: https://github.com/supabase/supabase/issues