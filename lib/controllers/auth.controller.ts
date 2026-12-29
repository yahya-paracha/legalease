import type { NextRequest } from "next/server";
import { createClient } from "@/lib/db/server";
import { getAuthState, invalidateProfileCache } from "@/lib/auth/profile";
import {
  LoginSchema,
  PasswordUpdateSchema,
  ProfileUpdateSchema,
  SignupSchema,
  UserModel,
} from "@/lib/models/user.model";
import {
  apiError,
  apiOk,
  apiServiceUnavailable,
  apiUnauthorized,
  apiValidationError,
} from "@/lib/core/http-response";
import { logger } from "@/lib/core/logger";

export const AuthController = {
  async me() {
    const { user, profile } = await getAuthState();
    return apiOk({ user, profile });
  },

  async login(request: NextRequest) {
    try {
      const db = await createClient();
      if (!db) return apiServiceUnavailable();

      const body = await request.json().catch(() => null);
      const parsed = LoginSchema.safeParse(body);
      if (!parsed.success) return apiValidationError(parsed.error);

      const { data, error } = await db.auth.signInWithPassword(parsed.data);
      if (error || !data.user || !data.session) {
        logger.warn("AuthController.login", "Authentication rejected", {
          email: parsed.data.email,
        });
        return apiUnauthorized(error?.message ?? "Invalid login credentials.");
      }

      const profile = await UserModel.findProfileById(db, data.user.id);
      logger.info("AuthController.login", "User authenticated", {
        userId: data.user.id,
        role: profile?.role,
      });

      return apiOk({
        user: data.user,
        profile,
        access_token: data.session.access_token,
        expires_at: data.session.expires_at,
      });
    } catch (err) {
      logger.error("AuthController.login", "Unhandled login error", {
        error: err instanceof Error ? err.message : String(err),
      });
      return apiError("Login failed", 500);
    }
  },

  async signup(request: NextRequest) {
    try {
      const db = await createClient();
      if (!db) return apiServiceUnavailable();

      const body = await request.json().catch(() => null);
      const parsed = SignupSchema.safeParse(body);
      if (!parsed.success) return apiValidationError(parsed.error);

      const { email, password, full_name, role, phone, city } = parsed.data;
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: { role, full_name, phone: phone ?? null, city: city ?? null },
        },
      });

      if (error || !data.user || !data.session) {
        return apiError(error?.message ?? "Unable to create account.", 400);
      }

      const profile = await UserModel.findProfileById(db, data.user.id);
      logger.info("AuthController.signup", "Account registered", {
        userId: data.user.id,
        role,
      });

      return apiOk(
        {
          user: data.user,
          profile,
          access_token: data.session.access_token,
          expires_at: data.session.expires_at,
        },
        201
      );
    } catch (err) {
      logger.error("AuthController.signup", "Unhandled signup error", {
        error: err instanceof Error ? err.message : String(err),
      });
      return apiError("Sign up failed", 500);
    }
  },

  async logout() {
    const db = await createClient();
    if (db) await db.auth.signOut();
    return apiOk({ ok: true });
  },

  async updateProfile(request: NextRequest) {
    try {
      const db = await createClient();
      if (!db) return apiServiceUnavailable();

      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user) return apiUnauthorized();

      const body = await request.json().catch(() => null);
      const parsed = ProfileUpdateSchema.safeParse(body);
      if (!parsed.success) return apiValidationError(parsed.error);

      const { profile, error } = await UserModel.updateProfile(db, user.id, parsed.data);
      if (error) return apiError(error, 400);

      invalidateProfileCache(user.id);
      return apiOk({ ok: true, profile });
    } catch (err) {
      logger.error("AuthController.updateProfile", "Profile update failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      return apiError("Profile update failed", 500);
    }
  },

  async updatePassword(request: NextRequest) {
    try {
      const db = await createClient();
      if (!db) return apiServiceUnavailable();

      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user) return apiUnauthorized();

      const body = await request.json().catch(() => null);
      const parsed = PasswordUpdateSchema.safeParse(body);
      if (!parsed.success) return apiValidationError(parsed.error);

      const { error } = await db.auth.updateUser({ password: parsed.data.password });
      if (error) return apiError(error.message, 400);

      logger.info("AuthController.updatePassword", "Password updated", {
        userId: user.id,
      });
      return apiOk({ ok: true });
    } catch (err) {
      logger.error("AuthController.updatePassword", "Password update failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      return apiError("Password update failed", 500);
    }
  },
};
