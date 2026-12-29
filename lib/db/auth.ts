import bcrypt from "bcryptjs";
import crypto from "crypto";
import type { Pool } from "pg";
import {
  signSessionToken,
  verifySessionToken,
  type AuthSession,
  type AuthUser,
} from "@/lib/auth/session";
import type { DbError } from "@/lib/db/query-builder";
import { TtlCache } from "@/lib/core/cache";

const userLookupCache = new TtlCache<AuthUser>(30_000, 500);

export interface AuthCookieAdapter {
  getToken(): Promise<string | null>;
  setToken(token: string): Promise<void>;
  clearToken(): Promise<void>;
}

interface UserRow {
  id: string;
  email: string;
  encrypted_password: string;
  email_confirmed_at: string | null;
  raw_user_meta_data: Record<string, unknown> | null;
  raw_app_meta_data: Record<string, unknown> | null;
  last_sign_in_at: string | null;
  created_at: string;
}

function rowToAuthUser(row: UserRow): AuthUser {
  const meta = row.raw_user_meta_data ?? {};
  return {
    id: row.id,
    email: row.email,
    role: typeof meta.role === "string" ? meta.role : "citizen",
    user_metadata: meta,
    app_metadata: row.raw_app_meta_data ?? { provider: "email", providers: ["email"] },
    email_confirmed_at: row.email_confirmed_at,
    created_at: row.created_at,
    last_sign_in_at: row.last_sign_in_at,
  };
}

export class PostgresAuthClient {
  private cachedUser: AuthUser | null | undefined = undefined;

  constructor(
    private readonly pool: Pool,
    private readonly cookies?: AuthCookieAdapter
  ) {}

  async getCurrentUserId(): Promise<string | null> {
    const { data } = await this.getUser();
    return data.user?.id ?? null;
  }

  async getUser(
    overrideToken?: string
  ): Promise<{ data: { user: AuthUser | null }; error: DbError | null }> {
    try {
      if (!overrideToken && this.cachedUser !== undefined) {
        return { data: { user: this.cachedUser }, error: null };
      }

      const token = overrideToken ?? (await this.cookies?.getToken()) ?? null;
      if (!token) {
        this.cachedUser = null;
        return { data: { user: null }, error: null };
      }

      const payload = await verifySessionToken(token);
      if (!payload) {
        this.cachedUser = null;
        return { data: { user: null }, error: null };
      }

      const cached = userLookupCache.get(payload.id);
      if (cached) {
        if (!overrideToken) this.cachedUser = cached;
        return { data: { user: cached }, error: null };
      }

      // Verify user still exists in PostgreSQL
      const res = await this.pool.query<UserRow>(
        `SELECT id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                raw_app_meta_data, last_sign_in_at, created_at
         FROM public.users WHERE id = $1 LIMIT 1`,
        [payload.id]
      );

      if (res.rows.length === 0) {
        this.cachedUser = null;
        return { data: { user: null }, error: null };
      }

      const user = rowToAuthUser(res.rows[0]);
      userLookupCache.set(user.id, user);
      if (!overrideToken) this.cachedUser = user;
      return { data: { user }, error: null };
    } catch (err) {
      return {
        data: { user: null },
        error: { message: err instanceof Error ? err.message : "Failed to get user" },
      };
    }
  }

  async getSession(): Promise<{
    data: { session: AuthSession | null };
    error: DbError | null;
  }> {
    const token = (await this.cookies?.getToken()) ?? null;
    if (!token) return { data: { session: null }, error: null };
    const { data, error } = await this.getUser(token);
    if (error || !data.user) return { data: { session: null }, error };
    return {
      data: {
        session: {
          access_token: token,
          token_type: "bearer",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: data.user,
        },
      },
      error: null,
    };
  }

  async signUp(params: {
    email: string;
    password: string;
    options?: {
      emailRedirectTo?: string;
      data?: Record<string, unknown>;
    };
  }): Promise<{
    data: { user: AuthUser | null; session: AuthSession | null };
    error: DbError | null;
  }> {
    try {
      const email = params.email.trim().toLowerCase();
      const passwordHash = await bcrypt.hash(params.password, 10);
      const metadata = params.options?.data ?? {};

      const existing = await this.pool.query(
        `SELECT id FROM public.users WHERE lower(email) = $1 LIMIT 1`,
        [email]
      );
      if (existing.rows.length > 0) {
        return {
          data: { user: null, session: null },
          error: { message: "User already registered with this email address" },
        };
      }

      const res = await this.pool.query<UserRow>(
        `INSERT INTO public.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data, last_sign_in_at)
         VALUES ($1, $2, now(), $3::jsonb, now())
         RETURNING id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                   raw_app_meta_data, last_sign_in_at, created_at`,
        [email, passwordHash, JSON.stringify(metadata)]
      );

      const user = rowToAuthUser(res.rows[0]);
      const { token, expiresAt } = await signSessionToken(user);
      await this.cookies?.setToken(token);
      this.cachedUser = user;

      return {
        data: {
          user,
          session: {
            access_token: token,
            token_type: "bearer",
            expires_at: expiresAt,
            user,
          },
        },
        error: null,
      };
    } catch (err) {
      return {
        data: { user: null, session: null },
        error: { message: err instanceof Error ? err.message : "Sign up failed" },
      };
    }
  }

  async signInWithPassword(params: {
    email: string;
    password: string;
  }): Promise<{
    data: { user: AuthUser | null; session: AuthSession | null };
    error: DbError | null;
  }> {
    try {
      const email = params.email.trim().toLowerCase();
      const res = await this.pool.query<UserRow>(
        `SELECT id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                raw_app_meta_data, last_sign_in_at, created_at
         FROM public.users WHERE lower(email) = $1 LIMIT 1`,
        [email]
      );

      if (res.rows.length === 0) {
        return {
          data: { user: null, session: null },
          error: { message: "Invalid login credentials" },
        };
      }

      const row = res.rows[0];
      // Support both bcryptjs ($2a$/$2b$) and pgcrypto bf ($2a$) hashes
      const valid = await bcrypt.compare(params.password, row.encrypted_password);
      if (!valid) {
        return {
          data: { user: null, session: null },
          error: { message: "Invalid login credentials" },
        };
      }

      // Check if account is deactivated in profiles
      const profRes = await this.pool.query<{ is_active: boolean; role: string }>(
        `SELECT is_active, role FROM public.profiles WHERE id = $1 LIMIT 1`,
        [row.id]
      );
      if (profRes.rows[0] && profRes.rows[0].is_active === false) {
        return {
          data: { user: null, session: null },
          error: { message: "This account has been deactivated. Contact support." },
        };
      }

      await this.pool.query(
        `UPDATE public.users SET last_sign_in_at = now(), updated_at = now() WHERE id = $1`,
        [row.id]
      );

      const user = rowToAuthUser(row);
      if (profRes.rows[0]?.role) {
        user.role = profRes.rows[0].role;
        user.user_metadata = { ...user.user_metadata, role: profRes.rows[0].role };
      }

      const { token, expiresAt } = await signSessionToken(user);
      await this.cookies?.setToken(token);
      this.cachedUser = user;

      return {
        data: {
          user,
          session: {
            access_token: token,
            token_type: "bearer",
            expires_at: expiresAt,
            user,
          },
        },
        error: null,
      };
    } catch (err) {
      return {
        data: { user: null, session: null },
        error: { message: err instanceof Error ? err.message : "Sign in failed" },
      };
    }
  }

  async signOut(): Promise<{ error: DbError | null }> {
    await this.cookies?.clearToken();
    this.cachedUser = null;
    return { error: null };
  }

  async updateUser(attrs: {
    password?: string;
    email?: string;
    data?: Record<string, unknown>;
  }): Promise<{ data: { user: AuthUser | null }; error: DbError | null }> {
    try {
      const { data } = await this.getUser();
      if (!data.user) {
        return { data: { user: null }, error: { message: "Not authenticated" } };
      }

      const sets: string[] = ["updated_at = now()"];
      const params: unknown[] = [];

      if (attrs.password) {
        const hash = await bcrypt.hash(attrs.password, 10);
        params.push(hash);
        sets.push(`encrypted_password = $${params.length}`);
      }
      if (attrs.email) {
        params.push(attrs.email.trim().toLowerCase());
        sets.push(`email = $${params.length}`);
      }
      if (attrs.data) {
        params.push(JSON.stringify(attrs.data));
        sets.push(`raw_user_meta_data = raw_user_meta_data || $${params.length}::jsonb`);
      }

      params.push(data.user.id);
      const res = await this.pool.query<UserRow>(
        `UPDATE public.users SET ${sets.join(", ")} WHERE id = $${params.length}
         RETURNING id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                   raw_app_meta_data, last_sign_in_at, created_at`,
        params
      );

      const updated = res.rows[0] ? rowToAuthUser(res.rows[0]) : null;
      if (updated) userLookupCache.set(updated.id, updated);
      this.cachedUser = updated;
      return { data: { user: updated }, error: null };
    } catch (err) {
      return {
        data: { user: null },
        error: { message: err instanceof Error ? err.message : "Failed to update user" },
      };
    }
  }

  async resetPasswordForEmail(
    email: string,
    _options?: { redirectTo?: string }
  ): Promise<{ data: { token?: string }; error: DbError | null }> {
    try {
      const token = crypto.randomBytes(32).toString("hex");
      await this.pool.query(
        `UPDATE public.users
         SET reset_token = $1, reset_token_expires_at = now() + interval '1 hour', updated_at = now()
         WHERE lower(email) = $2`,
        [token, email.trim().toLowerCase()]
      );
      return { data: { token }, error: null };
    } catch (err) {
      return {
        data: {},
        error: { message: err instanceof Error ? err.message : "Failed to create reset token" },
      };
    }
  }

  /** Admin auth operations (server-only, used by admin actions and seed scripts). */
  get admin() {
    const pool = this.pool;
    return {
      async createUser(params: {
        email: string;
        password?: string;
        email_confirm?: boolean;
        user_metadata?: Record<string, unknown>;
      }): Promise<{ data: { user: AuthUser | null }; error: DbError | null }> {
        try {
          const email = params.email.trim().toLowerCase();
          const rawPass = params.password ?? crypto.randomBytes(16).toString("hex");
          const hash = await bcrypt.hash(rawPass, 10);
          const meta = params.user_metadata ?? {};

          const res = await pool.query<UserRow>(
            `INSERT INTO public.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data)
             VALUES ($1, $2, $3, $4::jsonb)
             RETURNING id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                       raw_app_meta_data, last_sign_in_at, created_at`,
            [
              email,
              hash,
              params.email_confirm === false ? null : new Date().toISOString(),
              JSON.stringify(meta),
            ]
          );

          return { data: { user: rowToAuthUser(res.rows[0]) }, error: null };
        } catch (err) {
          return {
            data: { user: null },
            error: { message: err instanceof Error ? err.message : "Failed to create user" },
          };
        }
      },

      async deleteUser(userId: string): Promise<{ data: { user: null }; error: DbError | null }> {
        try {
          await pool.query(`DELETE FROM public.users WHERE id = $1`, [userId]);
          userLookupCache.delete(userId);
          return { data: { user: null }, error: null };
        } catch (err) {
          return {
            data: { user: null },
            error: { message: err instanceof Error ? err.message : "Failed to delete user" },
          };
        }
      },

      async listUsers(options?: {
        page?: number;
        perPage?: number;
      }): Promise<{ data: { users: AuthUser[] }; error: DbError | null }> {
        try {
          const perPage = options?.perPage ?? 200;
          const page = Math.max(1, options?.page ?? 1);
          const offset = (page - 1) * perPage;

          const res = await pool.query<UserRow>(
            `SELECT id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                    raw_app_meta_data, last_sign_in_at, created_at
             FROM public.users
             ORDER BY created_at DESC
             LIMIT $1 OFFSET $2`,
            [perPage, offset]
          );

          return {
            data: { users: res.rows.map(rowToAuthUser) },
            error: null,
          };
        } catch (err) {
          return {
            data: { users: [] },
            error: { message: err instanceof Error ? err.message : "Failed to list users" },
          };
        }
      },

      async getUserById(
        userId: string
      ): Promise<{ data: { user: AuthUser | null }; error: DbError | null }> {
        try {
          const res = await pool.query<UserRow>(
            `SELECT id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                    raw_app_meta_data, last_sign_in_at, created_at
             FROM public.users WHERE id = $1 LIMIT 1`,
            [userId]
          );
          return {
            data: { user: res.rows[0] ? rowToAuthUser(res.rows[0]) : null },
            error: null,
          };
        } catch (err) {
          return {
            data: { user: null },
            error: { message: err instanceof Error ? err.message : "Failed to get user" },
          };
        }
      },

      async updateUserById(
        userId: string,
        attrs: {
          email?: string;
          password?: string;
          email_confirm?: boolean;
          user_metadata?: Record<string, unknown>;
        }
      ): Promise<{ data: { user: AuthUser | null }; error: DbError | null }> {
        try {
          const sets: string[] = ["updated_at = now()"];
          const params: unknown[] = [];

          if (attrs.email) {
            params.push(attrs.email.trim().toLowerCase());
            sets.push(`email = $${params.length}`);
          }
          if (attrs.password) {
            const hash = await bcrypt.hash(attrs.password, 10);
            params.push(hash);
            sets.push(`encrypted_password = $${params.length}`);
          }
          if (attrs.email_confirm) {
            sets.push(`email_confirmed_at = COALESCE(email_confirmed_at, now())`);
          }
          if (attrs.user_metadata) {
            params.push(JSON.stringify(attrs.user_metadata));
            sets.push(`raw_user_meta_data = raw_user_meta_data || $${params.length}::jsonb`);
          }

          params.push(userId);
          const res = await pool.query<UserRow>(
            `UPDATE public.users SET ${sets.join(", ")} WHERE id = $${params.length}
             RETURNING id, email, encrypted_password, email_confirmed_at, raw_user_meta_data,
                       raw_app_meta_data, last_sign_in_at, created_at`,
            params
          );

          return {
            data: { user: res.rows[0] ? rowToAuthUser(res.rows[0]) : null },
            error: null,
          };
        } catch (err) {
          return {
            data: { user: null },
            error: { message: err instanceof Error ? err.message : "Failed to update user" },
          };
        }
      },
    };
  }
}
