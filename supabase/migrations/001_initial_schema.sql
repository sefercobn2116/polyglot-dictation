-- Polyglot Dictation - Initial Database Schema
-- Migration: 001_initial_schema.sql

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- PROFILES TABLE (extends auth.users)
-- ============================================================
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE,
    native_lang TEXT NOT NULL DEFAULT 'tr',
    target_lang TEXT NOT NULL DEFAULT 'en',
    current_level TEXT NOT NULL DEFAULT 'A0' CHECK (current_level IN ('A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    xp INTEGER NOT NULL DEFAULT 0,
    streak_days INTEGER NOT NULL DEFAULT 0,
    last_active_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for username lookups
CREATE INDEX idx_profiles_username ON public.profiles(username);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- USER_PROGRESS TABLE (per language/level/module/lesson/mode)
-- ============================================================
CREATE TABLE public.user_progress (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    lang TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
    module_id TEXT NOT NULL,
    lesson_id TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('dictation', 'pronunciation', 'mixed')),
    completed_items INTEGER NOT NULL DEFAULT 0,
    total_items INTEGER NOT NULL,
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    best_accuracy INTEGER NOT NULL DEFAULT 0,
    last_item_index INTEGER NOT NULL DEFAULT 0,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, lang, level, module_id, lesson_id, mode)
);

-- Indexes for common query patterns
CREATE INDEX idx_user_progress_user_lang ON public.user_progress(user_id, lang);
CREATE INDEX idx_user_progress_user_level ON public.user_progress(user_id, level);
CREATE INDEX idx_user_progress_next_review ON public.user_progress(user_id, lang, level, module_id, lesson_id, mode);

-- Trigger for updated_at
CREATE TRIGGER user_progress_updated_at
    BEFORE UPDATE ON public.user_progress
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- SRS_SCHEDULE TABLE (Spaced Repetition System)
-- ============================================================
CREATE TABLE public.srs_schedule (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    lang TEXT NOT NULL,
    item_id TEXT NOT NULL, -- e.g., 'es-a0-1-1'
    ease_factor REAL NOT NULL DEFAULT 2.5,
    interval_days INTEGER NOT NULL DEFAULT 1,
    repetitions INTEGER NOT NULL DEFAULT 0,
    next_review TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_reviewed TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for finding due reviews
CREATE INDEX idx_srs_schedule_user_next_review ON public.srs_schedule(user_id, next_review);
CREATE INDEX idx_srs_schedule_user_lang ON public.srs_schedule(user_id, lang);
CREATE UNIQUE INDEX idx_srs_schedule_user_item ON public.srs_schedule(user_id, lang, item_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.srs_schedule ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- PROFILES POLICIES
-- ------------------------------------------------------------
-- Users can read their own profile
CREATE POLICY "Users read own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users update own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = id);

-- Users can insert their own profile (on signup)
CREATE POLICY "Users insert own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- ------------------------------------------------------------
-- USER_PROGRESS POLICIES
-- ------------------------------------------------------------
-- Users can read their own progress
CREATE POLICY "Users read own progress" ON public.user_progress
    FOR SELECT USING (auth.uid() = user_id);

-- Users can insert their own progress
CREATE POLICY "Users insert own progress" ON public.user_progress
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own progress
CREATE POLICY "Users update own progress" ON public.user_progress
    FOR UPDATE USING (auth.uid() = user_id);

-- Users can delete their own progress
CREATE POLICY "Users delete own progress" ON public.user_progress
    FOR DELETE USING (auth.uid() = user_id);

-- ------------------------------------------------------------
-- SRS_SCHEDULE POLICIES
-- ------------------------------------------------------------
-- Users can read their own SRS schedule
CREATE POLICY "Users read own SRS" ON public.srs_schedule
    FOR SELECT USING (auth.uid() = user_id);

-- Users can insert their own SRS entries
CREATE POLICY "Users insert own SRS" ON public.srs_schedule
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own SRS entries
CREATE POLICY "Users update own SRS" ON public.srs_schedule
    FOR UPDATE USING (auth.uid() = user_id);

-- Users can delete their own SRS entries
CREATE POLICY "Users delete own SRS" ON public.srs_schedule
    FOR DELETE USING (auth.uid() = user_id);

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

-- Function to get or create user progress for a lesson
CREATE OR REPLACE FUNCTION public.get_or_create_progress(
    p_user_id UUID,
    p_lang TEXT,
    p_level TEXT,
    p_module_id TEXT,
    p_lesson_id TEXT,
    p_mode TEXT,
    p_total_items INTEGER
) RETURNS public.user_progress LANGUAGE plpgsql AS $$
DECLARE
    v_progress public.user_progress;
BEGIN
    -- Try to get existing progress
    SELECT * INTO v_progress
    FROM public.user_progress
    WHERE user_id = p_user_id
      AND lang = p_lang
      AND level = p_level
      AND module_id = p_module_id
      AND lesson_id = p_lesson_id
      AND mode = p_mode;

    -- If not found, create new
    IF v_progress IS NULL THEN
        INSERT INTO public.user_progress (user_id, lang, level, module_id, lesson_id, mode, total_items)
        VALUES (p_user_id, p_lang, p_level, p_module_id, p_lesson_id, p_mode, p_total_items)
        RETURNING * INTO v_progress;
    END IF;

    RETURN v_progress;
END;
$$;

-- Function to update progress after completing an item
CREATE OR REPLACE FUNCTION public.update_lesson_progress(
    p_user_id UUID,
    p_lang TEXT,
    p_level TEXT,
    p_module_id TEXT,
    p_lesson_id TEXT,
    p_mode TEXT,
    p_is_correct BOOLEAN,
    p_item_index INTEGER
) RETURNS public.user_progress LANGUAGE plpgsql AS $$
DECLARE
    v_progress public.user_progress;
BEGIN
    -- Get or create progress (assuming total_items = 10 for now)
    SELECT * INTO v_progress
    FROM public.get_or_create_progress(p_user_id, p_lang, p_level, p_module_id, p_lesson_id, p_mode, 10);

    -- Update counts
    IF p_is_correct THEN
        v_progress.correct_count := v_progress.correct_count + 1;
    ELSE
        v_progress.wrong_count := v_progress.wrong_count + 1;
    END IF;

    v_progress.completed_items := v_progress.completed_items + 1;
    v_progress.last_item_index := GREATEST(v_progress.last_item_index, p_item_index);
    v_progress.best_accuracy := GREATEST(
        v_progress.best_accuracy,
        ROUND((v_progress.correct_count::NUMERIC / v_progress.completed_items) * 100)
    );

    -- Mark completed if all items done
    IF v_progress.completed_items >= v_progress.total_items AND v_progress.completed_at IS NULL THEN
        v_progress.completed_at := NOW();
    END IF;

    -- Update the record
    UPDATE public.user_progress
    SET
        completed_items = v_progress.completed_items,
        correct_count = v_progress.correct_count,
        wrong_count = v_progress.wrong_count,
        best_accuracy = v_progress.best_accuracy,
        last_item_index = v_progress.last_item_index,
        completed_at = v_progress.completed_at,
        updated_at = NOW()
    WHERE id = v_progress.id
    RETURNING * INTO v_progress;

    RETURN v_progress;
END;
$$;

-- Function to update SRS schedule after review (SM-2 algorithm simplified)
CREATE OR REPLACE FUNCTION public.update_srs_schedule(
    p_user_id UUID,
    p_lang TEXT,
    p_item_id TEXT,
    p_quality INTEGER -- 0-5 quality rating
) RETURNS public.srs_schedule LANGUAGE plpgsql AS $$
DECLARE
    v_srs public.srs_schedule;
    v_new_ease REAL;
    v_new_interval INTEGER;
    v_new_repetitions INTEGER;
BEGIN
    -- Get existing SRS entry
    SELECT * INTO v_srs
    FROM public.srs_schedule
    WHERE user_id = p_user_id
      AND lang = p_lang
      AND item_id = p_item_id;

    -- If not found, create new
    IF v_srs IS NULL THEN
        INSERT INTO public.srs_schedule (user_id, lang, item_id)
        VALUES (p_user_id, p_lang, p_item_id)
        RETURNING * INTO v_srs;
    END IF;

    -- SM-2 Algorithm
    IF p_quality >= 3 THEN
        -- Correct response
        v_new_repetitions := v_srs.repetitions + 1;

        IF v_new_repetitions = 1 THEN
            v_new_interval := 1;
        ELSIF v_new_repetitions = 2 THEN
            v_new_interval := 6;
        ELSE
            v_new_interval := ROUND(v_srs.interval_days * v_srs.ease_factor);
        END IF;

        -- Update ease factor
        v_new_ease := v_srs.ease_factor + (0.1 - (5 - p_quality) * (0.08 + (5 - p_quality) * 0.02));
        v_new_ease := GREATEST(1.3, v_new_ease);
    ELSE
        -- Incorrect response - reset
        v_new_repetitions := 0;
        v_new_interval := 1;
        v_new_ease := v_srs.ease_factor - 0.2;
        v_new_ease := GREATEST(1.3, v_new_ease);
    END IF;

    -- Update the record
    UPDATE public.srs_schedule
    SET
        ease_factor = v_new_ease,
        interval_days = v_new_interval,
        repetitions = v_new_repetitions,
        next_review = NOW() + (v_new_interval || ' days')::INTERVAL,
        last_reviewed = NOW()
    WHERE id = v_srs.id
    RETURNING * INTO v_srs;

    RETURN v_srs;
END;
$$;

-- Function to get due reviews for a user
CREATE OR REPLACE FUNCTION public.get_due_reviews(
    p_user_id UUID,
    p_lang TEXT DEFAULT NULL,
    p_limit INTEGER DEFAULT 20
) RETURNS SETOF public.srs_schedule LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT * FROM public.srs_schedule
    WHERE user_id = p_user_id
      AND next_review <= NOW()
      AND (p_lang IS NULL OR lang = p_lang)
    ORDER BY next_review ASC
    LIMIT p_limit;
END;
$$;

-- ============================================================
-- TRIGGER: Auto-create profile on user signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    INSERT INTO public.profiles (id, username)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)))
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();