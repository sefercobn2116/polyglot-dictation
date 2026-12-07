// Supabase Client for Polyglot Dictation Frontend
// Place in frontend/src/lib/supabase.ts

import { createClient } from '@supabase/supabase-js'
import type { Database, Profile, UserProgress, SrsSchedule } from '../../types/supabase'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables')
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storageKey: 'polyglot-dictation-auth',
  },
})

// ============================================================
// AUTH HELPERS
// ============================================================

export interface AuthUser {
  id: string
  email: string
  username?: string
  native_lang: string
  target_lang: string
  current_level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
  xp: number
  streak_days: number
}

export interface AuthSession {
  access_token: string
  refresh_token: string
  expires_at: number
}

export interface AuthResponse<T = unknown> {
  success: boolean
  user?: AuthUser
  session?: AuthSession
  error?: string
  message?: string
  data?: T
}

// Sign up with email/password
export async function signUp(
  email: string,
  password: string,
  username?: string,
  native_lang = 'tr',
  target_lang = 'en',
  current_level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' = 'A0'
): Promise<AuthResponse> {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'signup', email, password, username, native_lang, target_lang, current_level },
  })
  return data as AuthResponse
}

// Sign in with email/password
export async function signIn(email: string, password: string): Promise<AuthResponse> {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'login', email, password },
  })
  return data as AuthResponse
}

// Send magic link
export async function sendMagicLink(email: string): Promise<AuthResponse> {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'magic_link', email },
  })
  return data as AuthResponse
}

// Upgrade guest to registered user
export async function upgradeGuest(
  email: string,
  password: string,
  guestData: Record<string, unknown>,
  username?: string
): Promise<AuthResponse> {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'guest_upgrade', email, password, username, guest_data: guestData },
  })
  return data as AuthResponse
}

// Sign out
export async function signOut(): Promise<AuthResponse> {
  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'logout' },
  })
  return data as AuthResponse
}

// Get current session
export async function getSession(): Promise<AuthResponse> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { success: false, error: 'No session' }

  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'session' },
    headers: { Authorization: `Bearer ${session.access_token}` },
  })
  return data as AuthResponse
}

// Update profile
export async function updateProfile(updates: Partial<AuthUser>): Promise<AuthResponse> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { success: false, error: 'No session' }

  const { data, error } = await supabase.functions.invoke('auth-handler', {
    body: { action: 'update_profile', ...updates },
    headers: { Authorization: `Bearer ${session.access_token}` },
  })
  return data as AuthResponse
}

// Listen for auth state changes
export function onAuthStateChange(callback: (user: AuthUser | null) => void) {
  return supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN' && session?.user) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single()
      callback(data ? {
        id: session.user.id,
        email: session.user.email!,
        username: data.username,
        native_lang: data.native_lang,
        target_lang: data.target_lang,
        current_level: data.current_level,
        xp: data.xp,
        streak_days: data.streak_days,
      } : null)
    } else if (event === 'SIGNED_OUT') {
      callback(null)
    }
  })
}

// ============================================================
// PROGRESS HELPERS
// ============================================================

export interface ProgressUpdateParams {
  lang: string
  level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
  module_id: string
  lesson_id: string
  mode: 'dictation' | 'pronunciation'
  is_correct: boolean
  item_index: number
}

export async function updateLessonProgress(params: ProgressUpdateParams): Promise<UserProgress | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase.rpc('update_lesson_progress', {
    p_user_id: user.id,
    p_lang: params.lang,
    p_level: params.level,
    p_module_id: params.module_id,
    p_lesson_id: params.lesson_id,
    p_mode: params.mode,
    p_is_correct: params.is_correct,
    p_item_index: params.item_index,
  })

  if (error) {
    console.error('Progress update error:', error)
    return null
  }
  return data as UserProgress
}

export async function getUserProgress(
  lang?: string,
  level?: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
): Promise<UserProgress[]> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  let query = supabase
    .from('user_progress')
    .select('*')
    .eq('user_id', user.id)
    .order('level', { ascending: true })
    .order('module_id', { ascending: true })
    .order('lesson_id', { ascending: true })

  if (lang) query = query.eq('lang', lang)
  if (level) query = query.eq('level', level)

  const { data, error } = await query
  if (error) {
    console.error('Get progress error:', error)
    return []
  }
  return data as UserProgress[]
}

export async function getLessonProgress(
  lang: string,
  level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2',
  module_id: string,
  lesson_id: string,
  mode: 'dictation' | 'pronunciation'
): Promise<UserProgress | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('user_progress')
    .select('*')
    .eq('user_id', user.id)
    .eq('lang', lang)
    .eq('level', level)
    .eq('module_id', module_id)
    .eq('lesson_id', lesson_id)
    .eq('mode', mode)
    .single()

  if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
    console.error('Get lesson progress error:', error)
    return null
  }
  return data as UserProgress | null
}

// ============================================================
// SRS HELPERS
// ============================================================

export interface SrsReviewParams {
  lang: string
  item_id: string
  quality: number // 0-5
}

export async function updateSrsSchedule(params: SrsReviewParams): Promise<SrsSchedule | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase.rpc('update_srs_schedule', {
    p_user_id: user.id,
    p_lang: params.lang,
    p_item_id: params.item_id,
    p_quality: params.quality,
  })

  if (error) {
    console.error('SRS update error:', error)
    return null
  }
  return data as SrsSchedule
}

export async function getDueReviews(
  lang?: string,
  limit = 20
): Promise<SrsSchedule[]> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase.rpc('get_due_reviews', {
    p_user_id: user.id,
    p_lang: lang || null,
    p_limit: limit,
  })

  if (error) {
    console.error('Get due reviews error:', error)
    return []
  }
  return data as SrsSchedule[]
}

export async function getSrsSchedule(lang?: string): Promise<SrsSchedule[]> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  let query = supabase
    .from('srs_schedule')
    .select('*')
    .eq('user_id', user.id)
    .order('next_review', { ascending: true })

  if (lang) query = query.eq('lang', lang)

  const { data, error } = await query
  if (error) {
    console.error('Get SRS schedule error:', error)
    return []
  }
  return data as SrsSchedule[]
}

// ============================================================
// PROFILE HELPERS
// ============================================================

export async function getProfile(): Promise<Profile | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (error) {
    console.error('Get profile error:', error)
    return null
  }
  return data as Profile
}

export async function updateProfileSettings(
  updates: Partial<Pick<Profile, 'username' | 'native_lang' | 'target_lang' | 'current_level'>>
): Promise<Profile | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select()
    .single()

  if (error) {
    console.error('Update profile error:', error)
    return null
  }
  return data as Profile
}

// ============================================================
// REALTIME SUBSCRIPTIONS
// ============================================================

export function subscribeToProgress(
  callback: (payload: { new: UserProgress | null; old: UserProgress | null; eventType: string }) => void
) {
  return supabase
    .channel('progress-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_progress',
      },
      (payload) => {
        callback({
          new: payload.new as UserProgress | null,
          old: payload.old as UserProgress | null,
          eventType: payload.eventType,
        })
      }
    )
    .subscribe()
}

export function subscribeToSrs(
  callback: (payload: { new: SrsSchedule | null; old: SrsSchedule | null; eventType: string }) => void
) {
  return supabase
    .channel('srs-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'srs_schedule',
      },
      (payload) => {
        callback({
          new: payload.new as SrsSchedule | null,
          old: payload.old as SrsSchedule | null,
          eventType: payload.eventType,
        })
      }
    )
    .subscribe()
}

// ============================================================
// GUEST DATA MIGRATION
// ============================================================

export interface GuestData {
  profile?: {
    native_lang: string
    target_lang: string
    current_level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
  }
  progress?: Array<{
    lang: string
    level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
    module_id: string
    lesson_id: string
    mode: 'dictation' | 'pronunciation'
    completed_items: number
    total_items: number
    correct_count: number
    wrong_count: number
    best_accuracy: number
    last_item_index: number
    completed_at?: string
  }>
  srs?: Array<{
    lang: string
    item_id: string
    ease_factor: number
    interval_days: number
    repetitions: number
    next_review: string
    last_reviewed?: string
  }>
}

export function getGuestData(): GuestData | null {
  try {
    const stored = localStorage.getItem('polyglot-guest-data')
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

export function saveGuestData(data: GuestData): void {
  localStorage.setItem('polyglot-guest-data', JSON.stringify(data))
}

export function clearGuestData(): void {
  localStorage.removeItem('polyglot-guest-data')
}

// ============================================================
// UTILITY
// ============================================================

export function isAuthenticated(): boolean {
  const { data: { session } } = supabase.auth.getSession()
  return !!session
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const profile = await getProfile()
  if (!profile) return null

  return {
    id: user.id,
    email: user.email!,
    username: profile.username,
    native_lang: profile.native_lang,
    target_lang: profile.target_lang,
    current_level: profile.current_level,
    xp: profile.xp,
    streak_days: profile.streak_days,
  }
}