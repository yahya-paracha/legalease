import { z } from "zod";
import type { DbClient } from "@/lib/db/client";
import type { Profile } from "@/lib/auth/types";

export const LoginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z.string().min(1, "Password is required."),
});

export const SignupSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  role: z.enum(["citizen", "lawyer"]).default("citizen"),
  phone: z.string().trim().max(32).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
});

export const ProfileUpdateSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    city: z.string().trim().max(80).nullable().optional(),
    area: z.string().trim().max(120).nullable().optional(),
    preferred_language: z.string().trim().max(32).optional(),
    avatar_url: z.string().trim().max(500).nullable().optional(),
    notification_preferences: z.record(z.string(), z.boolean()).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one valid profile field must be provided.",
  });

export const PasswordUpdateSchema = z.object({
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
});

export const UserModel = {
  async findProfileById(db: DbClient, userId: string): Promise<Profile | null> {
    const { data } = await db
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    return (data as Profile) ?? null;
  },

  async updateProfile(
    db: DbClient,
    userId: string,
    updates: z.infer<typeof ProfileUpdateSchema>
  ): Promise<{ profile: Profile | null; error: string | null }> {
    const { data, error } = await db
      .from("profiles")
      .update(updates)
      .eq("id", userId)
      .select("*")
      .single();

    if (error) return { profile: null, error: error.message };
    return { profile: data as Profile, error: null };
  },
};
