"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { updatePassword, type AuthActionResult } from "@/app/actions/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/password-input";
import {
  FIELD_CONSTRAINTS,
  evaluatePasswordStrength,
  validateConfirmPassword,
  validateNewPassword,
} from "@/lib/validation/field-constraints";

const initialState: AuthActionResult = { ok: true };

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(
    updatePassword,
    initialState
  );
  const [clientError, setClientError] = useState<string | null>(null);
  const [passwordValue, setPasswordValue] = useState("");
  const strength = evaluatePasswordStrength(passwordValue);

  if (state.ok && state.message) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-teal/30 bg-teal-soft/60 px-6 py-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-teal text-white">
          <CheckCircle2 className="size-6" />
        </span>
        <h2 className="mt-5 font-heading text-lg font-bold text-navy">
          Password updated
        </h2>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
          {state.message}
        </p>
        <Button asChild className="mt-5">
          <Link href="/login">Log in with new password</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        action={formAction}
        className="space-y-5"
        onSubmit={(event) => {
          const form = event.currentTarget;
          const data = new FormData(form);
          const pwd = String(data.get("password") ?? "");
          const confirm = String(data.get("confirm_password") ?? "");
          const err =
            validateNewPassword(pwd) ?? validateConfirmPassword(confirm, pwd);
          if (err) {
            event.preventDefault();
            setClientError(err);
            return;
          }
          setClientError(null);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">New password</Label>
            <span className="text-xs text-muted-foreground">
              Min. 8 characters, letters + numbers
            </span>
          </div>
          <PasswordInput
            id="password"
            name="password"
            placeholder="••••••••"
            autoComplete="new-password"
            minLength={FIELD_CONSTRAINTS.passwordMin}
            maxLength={FIELD_CONSTRAINTS.passwordMax}
            value={passwordValue}
            onChange={(e) => setPasswordValue(e.target.value)}
            required
          />
          {strength.level !== "empty" && (
            <div className="space-y-1 pt-0.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={
                    strength.level === "strong"
                      ? "h-full bg-emerald-500 transition-all"
                      : strength.level === "fair"
                        ? "h-full bg-amber-500 transition-all"
                        : "h-full bg-rose-500 transition-all"
                  }
                  style={{ width: `${strength.progress}%` }}
                />
              </div>
              <p className="text-[11px] font-medium text-muted-foreground">
                {strength.label}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirm_password">Confirm new password</Label>
          <PasswordInput
            id="confirm_password"
            name="confirm_password"
            placeholder="••••••••"
            autoComplete="new-password"
            minLength={FIELD_CONSTRAINTS.passwordMin}
            maxLength={FIELD_CONSTRAINTS.passwordMax}
            required
          />
        </div>

        {(clientError ?? state.error) && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Password reset failed</AlertTitle>
            <AlertDescription>{clientError ?? state.error}</AlertDescription>
          </Alert>
        )}

        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          <KeyRound />
          Set new password
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-teal hover:text-navy">
          Back to log in
        </Link>
      </p>
    </div>
  );
}