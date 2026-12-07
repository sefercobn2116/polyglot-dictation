import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE",
};

interface AuthRequest {
  action: "signup" | "login" | "magic_link" | "guest_upgrade" | "logout" | "session" | "update_profile";
  email?: string;
  password?: string;
  username?: string;
  native_lang?: string;
  target_lang?: string;
  current_level?: string;
  guest_data?: Record<string, unknown>;
}

interface AuthResponse {
  success: boolean;
  user?: {
    id: string;
    email: string;
    username?: string;
    native_lang: string;
    target_lang: string;
    current_level: string;
    xp: number;
    streak_days: number;
  };
  session?: {
    access_token: string;
    refresh_token: string;
    expires_at: number;
  };
  error?: string;
  message?: string;
}

serve(async (req: Request): Promise<Response> => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Initialize Supabase client with service role key for admin operations
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body: AuthRequest = await req.json();
    const { action } = body;

    switch (action) {
      case "signup": {
        const { email, password, username, native_lang, target_lang, current_level } = body;

        if (!email || !password) {
          return jsonResponse({ success: false, error: "Email and password required" }, 400);
        }

        const { data: authData, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { username },
            emailRedirectTo: `${Deno.env.get("SITE_URL")}/auth/callback`,
          },
        });

        if (authError) {
          return jsonResponse({ success: false, error: authError.message }, 400);
        }

        // Profile is auto-created via trigger, but we can update additional fields
        if (authData.user) {
          await supabaseAdmin.from("profiles").update({
            native_lang: native_lang || "tr",
            target_lang: target_lang || "en",
            current_level: current_level || "A0",
          }).eq("id", authData.user.id);
        }

        return jsonResponse({
          success: true,
          user: authData.user ? formatUser(authData.user) : undefined,
          session: authData.session ? formatSession(authData.session) : undefined,
          message: "Signup successful. Please check your email for verification.",
        });
      }

      case "login": {
        const { email, password } = body;

        if (!email || !password) {
          return jsonResponse({ success: false, error: "Email and password required" }, 400);
        }

        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          return jsonResponse({ success: false, error: error.message }, 401);
        }

        return jsonResponse({
          success: true,
          user: data.user ? formatUser(data.user) : undefined,
          session: data.session ? formatSession(data.session) : undefined,
        });
      }

      case "magic_link": {
        const { email } = body;

        if (!email) {
          return jsonResponse({ success: false, error: "Email required" }, 400);
        }

        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: `${Deno.env.get("SITE_URL")}/auth/callback`,
          },
        });

        if (error) {
          return jsonResponse({ success: false, error: error.message }, 400);
        }

        return jsonResponse({
          success: true,
          message: "Magic link sent to your email",
        });
      }

      case "guest_upgrade": {
        // Convert anonymous/guest user to registered account
        const { email, password, username, guest_data } = body;

        if (!email || !password) {
          return jsonResponse({ success: false, error: "Email and password required" }, 400);
        }

        // Create the authenticated user
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { username },
            emailRedirectTo: `${Deno.env.get("SITE_URL")}/auth/callback`,
          },
        });

        if (authError) {
          return jsonResponse({ success: false, error: authError.message }, 400);
        }

        if (authData.user && guest_data) {
          // Migrate guest progress to authenticated user
          await migrateGuestData(supabaseAdmin, authData.user.id, guest_data);
        }

        return jsonResponse({
          success: true,
          user: authData.user ? formatUser(authData.user) : undefined,
          session: authData.session ? formatSession(authData.session) : undefined,
          message: "Account created successfully. Guest data migrated.",
        });
      }

      case "logout": {
        const authHeader = req.headers.get("Authorization");
        if (authHeader) {
          const token = authHeader.replace("Bearer ", "");
          await supabase.auth.admin.signOut(token);
        }
        return jsonResponse({ success: true, message: "Logged out successfully" });
      }

      case "session": {
        const authHeader = req.headers.get("Authorization");
        if (!authHeader) {
          return jsonResponse({ success: false, error: "No session provided" }, 401);
        }

        const token = authHeader.replace("Bearer ", "");
        const { data: { user }, error } = await supabase.auth.getUser(token);

        if (error || !user) {
          return jsonResponse({ success: false, error: "Invalid session" }, 401);
        }

        // Get profile data
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();

        return jsonResponse({
          success: true,
          user: profile ? formatUserFromProfile(user, profile) : formatUser(user),
        });
      }

      case "update_profile": {
        const authHeader = req.headers.get("Authorization");
        if (!authHeader) {
          return jsonResponse({ success: false, error: "No session provided" }, 401);
        }

        const token = authHeader.replace("Bearer ", "");
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);

        if (authError || !user) {
          return jsonResponse({ success: false, error: "Invalid session" }, 401);
        }

        const { username, native_lang, target_lang, current_level } = body;

        const updates: Record<string, unknown> = {};
        if (username !== undefined) updates.username = username;
        if (native_lang !== undefined) updates.native_lang = native_lang;
        if (target_lang !== undefined) updates.target_lang = target_lang;
        if (current_level !== undefined) updates.current_level = current_level;

        const { data: profile, error } = await supabase
          .from("profiles")
          .update(updates)
          .eq("id", user.id)
          .select()
          .single();

        if (error) {
          return jsonResponse({ success: false, error: error.message }, 400);
        }

        return jsonResponse({
          success: true,
          user: formatUserFromProfile(user, profile),
        });
      }

      default:
        return jsonResponse({ success: false, error: "Invalid action" }, 400);
    }
  } catch (error) {
    console.error("Auth handler error:", error);
    return jsonResponse({ success: false, error: "Internal server error" }, 500);
  }
});

function jsonResponse(data: AuthResponse, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function formatUser(user: { id: string; email: string; user_metadata?: Record<string, unknown> }): AuthResponse["user"] {
  return {
    id: user.id,
    email: user.email,
    username: user.user_metadata?.username as string | undefined,
    native_lang: "tr",
    target_lang: "en",
    current_level: "A0",
    xp: 0,
    streak_days: 0,
  };
}

function formatUserFromProfile(
  user: { id: string; email: string },
  profile: { username?: string; native_lang: string; target_lang: string; current_level: string; xp: number; streak_days: number }
): AuthResponse["user"] {
  return {
    id: user.id,
    email: user.email,
    username: profile.username,
    native_lang: profile.native_lang,
    target_lang: profile.target_lang,
    current_level: profile.current_level,
    xp: profile.xp,
    streak_days: profile.streak_days,
  };
}

function formatSession(session: { access_token: string; refresh_token: string; expires_at: number }): AuthResponse["session"] {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
  };
}

async function migrateGuestData(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  guestData: Record<string, unknown>
): Promise<void> {
  try {
    // Migrate user_progress
    if (guestData.progress && Array.isArray(guestData.progress)) {
      for (const progress of guestData.progress) {
        await supabase.from("user_progress").upsert({
          user_id: userId,
          lang: progress.lang,
          level: progress.level,
          module_id: progress.module_id,
          lesson_id: progress.lesson_id,
          mode: progress.mode,
          completed_items: progress.completed_items || 0,
          total_items: progress.total_items || 10,
          correct_count: progress.correct_count || 0,
          wrong_count: progress.wrong_count || 0,
          best_accuracy: progress.best_accuracy || 0,
          last_item_index: progress.last_item_index || 0,
          completed_at: progress.completed_at || null,
        }, {
          onConflict: "user_id,lang,level,module_id,lesson_id,mode",
        });
      }
    }

    // Migrate SRS schedule
    if (guestData.srs && Array.isArray(guestData.srs)) {
      for (const srs of guestData.srs) {
        await supabase.from("srs_schedule").upsert({
          user_id: userId,
          lang: srs.lang,
          item_id: srs.item_id,
          ease_factor: srs.ease_factor || 2.5,
          interval_days: srs.interval_days || 1,
          repetitions: srs.repetitions || 0,
          next_review: srs.next_review || new Date().toISOString(),
          last_reviewed: srs.last_reviewed || null,
        }, {
          onConflict: "user_id,lang,item_id",
        });
      }
    }

    // Migrate profile settings
    if (guestData.profile) {
      await supabase.from("profiles").update({
        native_lang: guestData.profile.native_lang || "tr",
        target_lang: guestData.profile.target_lang || "en",
        current_level: guestData.profile.current_level || "A0",
      }).eq("id", userId);
    }
  } catch (error) {
    console.error("Guest data migration error:", error);
    // Don't throw - migration failure shouldn't break account creation
  }
}