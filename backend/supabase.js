import "dotenv/config";
/**
 * Supabase Client Configuration
 * Singleton pattern for Supabase client instances
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('⚠️  Supabase environment variables not fully configured. Auth features will not work.');
  console.warn('   Required: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY');
}

/**
 * Admin client with service role key - bypasses RLS, for server-side admin operations
 */
export const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

/**
 * Create a user-scoped client with the user's JWT
 * This client respects RLS policies
 */
export function createUserClient(accessToken) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Verify a JWT and return the user if valid
 * @param {string} token - JWT access token
 * @returns {Promise<{user: object, error: object|null}>}
 */
export async function verifyToken(token) {
  if (!token) {
    return { user: null, error: { message: 'No token provided', code: 'NO_TOKEN' } };
  }

  const client = createUserClient(token);
  const { data: { user }, error } = await client.auth.getUser();

  if (error) {
    return { user: null, error: { message: error.message, code: 'INVALID_TOKEN' } };
  }

  return { user, error: null };
}

/**
 * Get user profile from profiles table
 * @param {object} userClient - User-scoped Supabase client
 * @param {string} userId - User ID
 * @returns {Promise<{profile: object, error: object|null}>}
 */
export async function getUserProfile(userClient, userId) {
  const { data: profile, error } = await userClient
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error && error.code !== 'PGRST116') { // PGRST116 = no rows found
    return { profile: null, error: { message: error.message, code: 'PROFILE_FETCH_FAILED' } };
  }

  return { profile, error: null };
}

/**
 * Upsert user profile
 * @param {object} userClient - User-scoped Supabase client
 * @param {string} userId - User ID
 * @param {object} updates - Profile updates
 * @returns {Promise<{profile: object, error: object|null}>}
 */
export async function upsertUserProfile(userClient, userId, updates) {
  const { data: profile, error } = await userClient
    .from('profiles')
    .upsert({ id: userId, ...updates, updated_at: new Date().toISOString() })
    .select()
    .single();

  if (error) {
    return { profile: null, error: { message: error.message, code: 'PROFILE_UPSERT_FAILED' } };
  }

  return { profile, error: null };
}

export default {
  supabaseAdmin,
  createUserClient,
  verifyToken,
  getUserProfile,
  upsertUserProfile,
};