/**
 * Authentication Middleware
 * Handles JWT verification and user attachment to request
 */

import { verifyToken, createUserClient, getUserProfile } from '../supabase.js';

/**
 * Required authentication middleware
 * Verifies JWT and attaches user to req.user
 * Returns 401 if invalid/expired token
 */
export async function authRequired(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
    }

    const token = authHeader.slice(7); // Remove 'Bearer ' prefix

    const { user, error } = await verifyToken(token);

    if (error || !user) {
      return res.status(401).json({
        error: error?.message || 'Invalid or expired token',
        code: error?.code || 'INVALID_TOKEN',
      });
    }

    // Create user-scoped client for database operations
    const userClient = createUserClient(token);

    // Fetch profile
    const { profile, error: profileError } = await getUserProfile(userClient, user.id);

    if (profileError) {
      console.error('Profile fetch error:', profileError);
    }

    // Attach to request
    req.user = user;
    req.userClient = userClient;
    req.profile = profile || null;
    req.accessToken = token;

    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(500).json({
      error: 'Authentication error',
      code: 'AUTH_ERROR',
    });
  }
}

/**
 * Optional authentication middleware
 * Attaches user if valid token provided, continues anyway
 * Used for endpoints that support both guest and authenticated users
 */
export async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.user = null;
      req.userClient = null;
      req.profile = null;
      req.accessToken = null;
      return next();
    }

    const token = authHeader.slice(7);
    const { user, error } = await verifyToken(token);

    if (error || !user) {
      req.user = null;
      req.userClient = null;
      req.profile = null;
      req.accessToken = null;
      return next();
    }

    const userClient = createUserClient(token);
    const { profile, error: profileError } = await getUserProfile(userClient, user.id);

    if (profileError) {
      console.error('Profile fetch error:', profileError);
    }

    req.user = user;
    req.userClient = userClient;
    req.profile = profile || null;
    req.accessToken = token;

    next();
  } catch (err) {
    console.error('Optional auth middleware error:', err);
    req.user = null;
    req.userClient = null;
    req.profile = null;
    req.accessToken = null;
    next();
  }
}

/**
 * Guest-only middleware
 * Allows only unauthenticated requests
 * Used for guest session creation
 */
export function guestOnly(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    return res.status(403).json({
      error: 'Already authenticated',
      code: 'ALREADY_AUTHENTICATED',
    });
  }

  next();
}

export default {
  authRequired,
  optionalAuth,
  guestOnly,
};