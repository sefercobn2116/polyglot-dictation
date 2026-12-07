/**
 * Polyglot Dictation - Backend Server
 * Express.js server with static file serving and API endpoints
 */

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import cors from 'cors';
import compression from 'compression';
import dotenv from 'dotenv';
import { authRequired, optionalAuth, guestOnly } from './middleware/auth.js';
import { supabaseAdmin, createUserClient, verifyToken, upsertUserProfile } from './supabase.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '../frontend');
const DATA_DIR = path.join(__dirname, '../data');

// CORS configuration - allow GitHub Pages, local development, and Cloudflare tunnel URLs
const corsOptions = {
  origin: [
    'https://sefercobn2116.github.io',
    'http://localhost:8080',
    'http://127.0.0.1:8080',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    /\.trycloudflare\.com$/,  // Allow Cloudflare tunnel URLs (all sub-paths)
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
};

// Middleware
app.use(compression());
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve static files from frontend
app.use(express.static(FRONTEND_DIR, {
  maxAge: '1d',
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    // Cache audio files longer
    if (filePath.endsWith('.mp3') || filePath.endsWith('.webm') || filePath.endsWith('.ogg')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    // Service worker should not be cached
    if (filePath.endsWith('sw.js')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

// Serve data files
app.use('/data', express.static(DATA_DIR, {
  maxAge: '1h',
  etag: true,
}));

// ============================================
// API ROUTES
// ============================================

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// Get available languages
app.get('/api/languages', (req, res) => {
  res.json({
    languages: [
      { code: 'tr', name: 'Türkçe', nativeName: 'Türkçe', flag: '🇹🇷', rtl: false },
      { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸', rtl: false },
      { code: 'es', name: 'Español', nativeName: 'Español', flag: '🇪🇸', rtl: false },
      { code: 'sr', name: 'Srpski', nativeName: 'Српски', flag: '🇷🇸', rtl: false },
      { code: 'de', name: 'Deutsch', nativeName: 'Deutsch', flag: '🇩🇪', rtl: false },
      { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵', rtl: false },
    ]
  });
});

// Get curriculum for a language/level
app.get('/api/curriculum/:lang/:level', (req, res) => {
  const { lang, level } = req.params;
  const validLangs = ['tr', 'en', 'es', 'sr', 'de', 'ja'];
  const validLevels = ['a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2'];

  if (!validLangs.includes(lang.toLowerCase()) || !validLevels.includes(level.toLowerCase())) {
    return res.status(400).json({ error: 'Invalid language or level' });
  }

  // In production, read from file system
  // For now, return mock structure
  res.json({
    language: lang,
    level: level.toUpperCase(),
    modules: []
  });
});

// Pronunciation evaluation endpoint (for future backend processing)
app.post('/api/evaluate-pronunciation', async (req, res) => {
  // This would integrate with Whisper, Google Speech-to-Text, or similar
  // For now, return mock response
  const { audioBase64, referenceText, language } = req.body;

  if (!audioBase64 || !referenceText) {
    return res.status(400).json({ error: 'Missing audio or reference text' });
  }

  // Mock scoring - in production, send audio to ASR service
  const score = Math.floor(Math.random() * 30) + 70; // 70-100

  res.json({
    score,
    feedback: score >= 85 ? 'Excellent!' : score >= 70 ? 'Good, keep practicing!' : 'Try again, speak clearly',
    details: {
      accuracy: score,
      fluency: Math.floor(Math.random() * 20) + 80,
      completeness: Math.floor(Math.random() * 15) + 85,
    }
  });
});

// Text-to-Speech proxy (for voices not available in browser)
app.post('/api/tts', async (req, res) => {
  const { text, lang, voice } = req.body;

  if (!text) {
    return res.status(400).json({ error: 'Missing text' });
  }

  // In production, integrate with cloud TTS (Google, AWS, Azure, ElevenLabs)
  // For now, return info for client-side Web Speech API
  res.json({
    useBrowserTTS: true,
    lang: lang || 'en-US',
    voice: voice || null,
  });
});

// ============================================
// AUTH ENDPOINTS
// ============================================

// Signup with email/password
app.post('/api/auth/signup', guestOnly, async (req, res) => {
  try {
    const { email, password, username } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required', code: 'MISSING_CREDENTIALS' });
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      user_metadata: { username: username || email.split('@')[0] },
      email_confirm: true,
    });

    if (error) {
      return res.status(400).json({ error: error.message, code: 'SIGNUP_FAILED' });
    }

    // Sign in the new user to get session
    const { data: signInData, error: signInError } = await supabaseAdmin.auth.admin.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      return res.status(400).json({ error: signInError.message, code: 'AUTO_SIGNIN_FAILED' });
    }

    res.status(201).json({
      user: signInData.user,
      session: signInData.session,
      message: 'Account created successfully',
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'SIGNUP_ERROR' });
  }
});

// Login with email/password
app.post('/api/auth/login', guestOnly, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required', code: 'MISSING_CREDENTIALS' });
    }

    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return res.status(401).json({ error: error.message, code: 'LOGIN_FAILED' });
    }

    res.json({
      user: data.user,
      session: data.session,
      message: 'Login successful',
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'LOGIN_ERROR' });
  }
});

// Magic link (passwordless)
app.post('/api/auth/magic-link', guestOnly, async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email required', code: 'MISSING_EMAIL' });
    }

    const { error } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });

    if (error) {
      return res.status(400).json({ error: error.message, code: 'MAGIC_LINK_FAILED' });
    }

    res.json({ message: 'Magic link sent to email' });
  } catch (err) {
    console.error('Magic link error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'MAGIC_LINK_ERROR' });
  }
});

// Guest mode - create anonymous session
app.post('/api/auth/guest', guestOnly, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.auth.signInAnonymously();

    if (error) {
      return res.status(400).json({ error: error.message, code: 'GUEST_FAILED' });
    }

    res.json({
      user: data.user,
      session: data.session,
      isGuest: true,
      message: 'Guest session created',
    });
  } catch (err) {
    console.error('Guest auth error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'GUEST_ERROR' });
  }
});

// Refresh access token
app.post('/api/auth/refresh', async (req, res) => {
  try {
    const { refresh_token } = req.body;

    if (!refresh_token) {
      return res.status(400).json({ error: 'Refresh token required', code: 'MISSING_REFRESH_TOKEN' });
    }

    const { data, error } = await supabaseAdmin.auth.refreshSession({
      refresh_token,
    });

    if (error) {
      return res.status(401).json({ error: error.message, code: 'REFRESH_FAILED' });
    }

    res.json({
      session: data.session,
      user: data.user,
    });
  } catch (err) {
    console.error('Token refresh error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'REFRESH_ERROR' });
  }
});

// Get current user profile
app.get('/api/auth/me', authRequired, async (req, res) => {
  try {
    res.json({
      user: req.user,
      profile: req.profile,
    });
  } catch (err) {
    console.error('Get profile error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'PROFILE_ERROR' });
  }
});

// Update profile (native_lang, target_lang, current_level)
app.put('/api/auth/me', authRequired, async (req, res) => {
  try {
    const { native_lang, target_lang, current_level, username } = req.body;
    const updates = {};

    if (native_lang) updates.native_lang = native_lang;
    if (target_lang) updates.target_lang = target_lang;
    if (current_level) updates.current_level = current_level;
    if (username) updates.username = username;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update', code: 'NO_UPDATES' });
    }

    const { profile, error } = await upsertUserProfile(req.userClient, req.user.id, updates);

    if (error) {
      return res.status(400).json({ error: error.message, code: error.code });
    }

    res.json({ profile, message: 'Profile updated' });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'UPDATE_PROFILE_ERROR' });
  }
});

// ============================================
// PROGRESS ENDPOINTS
// ============================================

// Get all progress for current user
app.get('/api/progress', authRequired, async (req, res) => {
  try {
    const { lang, level } = req.query;

    let query = supabaseAdmin
      .from('user_progress')
      .select('*')
      .eq('user_id', req.user.id)
      .order('updated_at', { ascending: false });

    if (lang) query = query.eq('lang', lang);
    if (level) query = query.eq('level', level);

    const { data, error } = await query;

    if (error) {
      return res.status(400).json({ error: error.message, code: 'PROGRESS_FETCH_FAILED' });
    }

    res.json({ progress: data });
  } catch (err) {
    console.error('Get progress error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'PROGRESS_ERROR' });
  }
});

// Get progress for specific language/level
app.get('/api/progress/:lang/:level', authRequired, async (req, res) => {
  try {
    const { lang, level } = req.params;
    const { module_id, lesson_id, mode } = req.query;

    let query = supabaseAdmin
      .from('user_progress')
      .select('*')
      .eq('user_id', req.user.id)
      .eq('lang', lang)
      .eq('level', level.toUpperCase());

    if (module_id) query = query.eq('module_id', module_id);
    if (lesson_id) query = query.eq('lesson_id', lesson_id);
    if (mode) query = query.eq('mode', mode);

    const { data, error } = await query;

    if (error) {
      return res.status(400).json({ error: error.message, code: 'PROGRESS_FETCH_FAILED' });
    }

    res.json({ progress: data });
  } catch (err) {
    console.error('Get progress error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'PROGRESS_ERROR' });
  }
});

// Upsert lesson progress
app.post('/api/progress', authRequired, async (req, res) => {
  try {
    const {
      lang, level, module_id, lesson_id, mode,
      completed_items, total_items, correct_count, wrong_count,
      last_item_index, completed_at
    } = req.body;

    if (!lang || !level || !module_id || !lesson_id || !mode) {
      return res.status(400).json({ error: 'Missing required fields', code: 'MISSING_FIELDS' });
    }

    const { data, error } = await supabaseAdmin
      .from('user_progress')
      .upsert({
        user_id: req.user.id,
        lang,
        level: level.toUpperCase(),
        module_id,
        lesson_id,
        mode,
        completed_items: completed_items || 0,
        total_items: total_items || 10,
        correct_count: correct_count || 0,
        wrong_count: wrong_count || 0,
        last_item_index: last_item_index || 0,
        completed_at: completed_at || null,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,lang,level,module_id,lesson_id,mode',
      })
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: error.message, code: 'PROGRESS_UPSERT_FAILED' });
    }

    // Award XP if completed
    let xpAwarded = 0;
    if (data.completed_at && !data.completed_at_was_set) {
      // Check if this is a new completion
      const { data: oldData } = await supabaseAdmin
        .from('user_progress')
        .select('completed_at')
        .eq('id', data.id)
        .single();

      if (!oldData?.completed_at) {
        xpAwarded = 10; // Base XP for lesson completion
        // Award bonus for perfect score
        if (data.correct_count === data.total_items && data.wrong_count === 0) {
          xpAwarded += 5;
        }

        // Update user XP
        await supabaseAdmin.rpc('increment_user_xp', {
          p_user_id: req.user.id,
          p_xp: xpAwarded
        });
      }
    }

    res.json({ progress: data, xpAwarded });
  } catch (err) {
    console.error('Upsert progress error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'PROGRESS_UPSERT_ERROR' });
  }
});

// Get due SRS items for review
app.get('/api/progress/srs/due', authRequired, async (req, res) => {
  try {
    const { lang, limit } = req.query;

    const { data, error } = await supabaseAdmin.rpc('get_due_reviews', {
      p_user_id: req.user.id,
      p_lang: lang || null,
      p_limit: limit ? parseInt(limit) : 20,
    });

    if (error) {
      return res.status(400).json({ error: error.message, code: 'SRS_FETCH_FAILED' });
    }

    res.json({ reviews: data });
  } catch (err) {
    console.error('Get SRS due error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'SRS_ERROR' });
  }
});

// Update SRS schedule after review
app.post('/api/progress/srs', authRequired, async (req, res) => {
  try {
    const { lang, item_id, quality } = req.body;

    if (!lang || !item_id || quality === undefined) {
      return res.status(400).json({ error: 'Missing required fields', code: 'MISSING_FIELDS' });
    }

    if (quality < 0 || quality > 5) {
      return res.status(400).json({ error: 'Quality must be 0-5', code: 'INVALID_QUALITY' });
    }

    const { data, error } = await supabaseAdmin.rpc('update_srs_schedule', {
      p_user_id: req.user.id,
      p_lang: lang,
      p_item_id: item_id,
      p_quality: quality,
    });

    if (error) {
      return res.status(400).json({ error: error.message, code: 'SRS_UPDATE_FAILED' });
    }

    res.json({ srs: data });
  } catch (err) {
    console.error('Update SRS error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'SRS_ERROR' });
  }
});

// ============================================
// STATS ENDPOINTS
// ============================================

// Get XP, streak, level
app.get('/api/stats/xp', authRequired, async (req, res) => {
  try {
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('xp, streak_days, current_level, last_active_date')
      .eq('id', req.user.id)
      .single();

    if (error) {
      return res.status(400).json({ error: error.message, code: 'STATS_FETCH_FAILED' });
    }

    // Calculate level from XP (every 100 XP = 1 level up from A0)
    const levels = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const xpLevelIndex = Math.min(Math.floor(profile.xp / 100), levels.length - 1);
    const calculatedLevel = levels[xpLevelIndex];

    res.json({
      xp: profile.xp,
      streak: profile.streak_days,
      currentLevel: profile.current_level,
      calculatedLevel,
      nextLevelXP: (xpLevelIndex + 1) * 100,
    });
  } catch (err) {
    console.error('Get stats error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'STATS_ERROR' });
  }
});

// Award XP (called on lesson complete)
app.post('/api/stats/xp', authRequired, async (req, res) => {
  try {
    const { xp, reason } = req.body;

    if (!xp || xp < 1) {
      return res.status(400).json({ error: 'Valid XP amount required', code: 'INVALID_XP' });
    }

    const { data, error } = await supabaseAdmin.rpc('increment_user_xp', {
      p_user_id: req.user.id,
      p_xp: xp,
    });

    if (error) {
      return res.status(400).json({ error: error.message, code: 'XP_AWARD_FAILED' });
    }

    res.json({ xp: data, message: `Awarded ${xp} XP${reason ? ` for ${reason}` : ''}` });
  } catch (err) {
    console.error('Award XP error:', err);
    res.status(500).json({ error: 'Internal server error', code: 'XP_ERROR' });
  }
});

// ============================================
// SPA FALLBACK
// ============================================
app.get('*', (req, res) => {
  // Don't fallback for API routes
  if (req.path.startsWith('/api/') || req.path.startsWith('/data/')) {
    return res.status(404).json({ error: 'Not found' });
  }

  // Serve index.html for SPA routing
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// ============================================
// ERROR HANDLING
// ============================================
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ============================================
// START SERVER
// ============================================
const server = app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════╗
║   Polyglot Dictation Server             ║
║   Running on http://localhost:${PORT}       ║
║   Environment: ${process.env.NODE_ENV || 'development'}              ║
╚══════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

export default app;