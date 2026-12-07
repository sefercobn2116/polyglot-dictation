// Supabase TypeScript Types for Polyglot Dictation
// Generated from database schema - DO NOT EDIT MANUALLY
// Run: supabase gen types typescript --project-id <id> > types/supabase.ts

export interface Json {
  [key: string]: string | number | boolean | null | Json[] | Json
}

export interface Profile {
  id: string
  username: string | null
  native_lang: string
  target_lang: string
  current_level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
  xp: number
  streak_days: number
  last_active_date: string | null
  created_at: string
  updated_at: string
}

export interface UserProgress {
  id: number
  user_id: string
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
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface SrsSchedule {
  id: number
  user_id: string
  lang: string
  item_id: string
  ease_factor: number
  interval_days: number
  repetitions: number
  next_review: string
  last_reviewed: string | null
  created_at: string
}

export type Tables = {
  profiles: {
    Row: Profile
    Insert: Omit<Profile, 'created_at' | 'updated_at'> & {
      created_at?: string
      updated_at?: string
    }
    Update: Partial<Omit<Profile, 'id' | 'created_at' | 'updated_at'>> & {
      updated_at?: string
    }
  }
  user_progress: {
    Row: UserProgress
    Insert: Omit<UserProgress, 'id' | 'created_at' | 'updated_at'> & {
      created_at?: string
      updated_at?: string
    }
    Update: Partial<Omit<UserProgress, 'id' | 'user_id' | 'created_at' | 'updated_at'>> & {
      updated_at?: string
    }
  }
  srs_schedule: {
    Row: SrsSchedule
    Insert: Omit<SrsSchedule, 'id' | 'created_at'> & {
      created_at?: string
    }
    Update: Partial<Omit<SrsSchedule, 'id' | 'user_id' | 'created_at'>>
  }
}

export type Database = {
  public: {
    Tables: Tables
    Views: {}
    Functions: {
      get_or_create_progress: {
        Args: {
          p_user_id: string
          p_lang: string
          p_level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
          p_module_id: string
          p_lesson_id: string
          p_mode: 'dictation' | 'pronunciation'
          p_total_items: number
        }
        Returns: UserProgress
      }
      update_lesson_progress: {
        Args: {
          p_user_id: string
          p_lang: string
          p_level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
          p_module_id: string
          p_lesson_id: string
          p_mode: 'dictation' | 'pronunciation'
          p_is_correct: boolean
          p_item_index: number
        }
        Returns: UserProgress
      }
      update_srs_schedule: {
        Args: {
          p_user_id: string
          p_lang: string
          p_item_id: string
          p_quality: number
        }
        Returns: SrsSchedule
      }
      get_due_reviews: {
        Args: {
          p_user_id: string
          p_lang?: string | null
          p_limit?: number
        }
        Returns: SrsSchedule[]
      }
      handle_new_user: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      handle_updated_at: {
        Args: Record<PropertyKey, never>
        Returns: unknown
      }
    }
    Enums: {}
    CompositeTypes: {}
  }
}

// Helper types for client-side usage
export type UserProfile = Profile

export interface ProgressKey {
  lang: string
  level: 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
  module_id: string
  lesson_id: string
  mode: 'dictation' | 'pronunciation'
}

export interface ProgressStats {
  totalLessons: number
  completedLessons: number
  totalItems: number
  completedItems: number
  correctItems: number
  wrongItems: number
  averageAccuracy: number
  currentStreak: number
  xp: number
}

export interface SrsItem {
  id: string
  lang: string
  item_id: string
  ease_factor: number
  interval_days: number
  repetitions: number
  next_review: Date
  last_reviewed: Date | null
  is_due: boolean
}