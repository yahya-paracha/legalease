/**
 * Centralized web input field constraints, sanitizers, formatters, and validators.
 * Mirrors `flutter_app/lib/utils/validators.dart` and backend Zod schemas (`lib/models/*.model.ts`).
 */

export const FIELD_CONSTRAINTS = {
  nameMin: 2,
  nameMax: 120,

  emailMax: 254,

  passwordMin: 8,
  passwordMax: 128,

  phoneMax: 32,
  cityMax: 80,
  areaMax: 120,

  subjectMin: 5,
  subjectMax: 140,

  notesMax: 1500,
  descriptionMin: 15,
  descriptionMax: 2000,
  messageMax: 1000,
  aiPromptMax: 4000,
  reviewCommentMax: 1000,

  titleMin: 3,
  titleMax: 100,
  licenseMin: 3,
  licenseMax: 40,
  bioMin: 20,
  bioMax: 1500,
  addressMin: 5,
  addressMax: 250,
  minExperienceYears: 0,
  maxExperienceYears: 65,
  minConsultationFee: 500,
  maxConsultationFee: 250000,
  maxClaimAmountPkr: 100000000,
  ibanLength: 24,
} as const;

const EMAIL_REGEX = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
const NAME_REGEX = /^[a-zA-Z\s.\-']+$/;
const BAR_LICENSE_REGEX = /^[A-Za-z0-9\-/\s]+$/;
const PK_IBAN_REGEX = /^PK[0-9]{2}[A-Z0-9]{4}[0-9]{16}$/;

export interface PasswordStrengthResult {
  level: "empty" | "weak" | "fair" | "strong";
  progress: number;
  label: string;
}

export function evaluatePasswordStrength(value: string): PasswordStrengthResult {
  if (!value) {
    return { level: "empty", progress: 0, label: "" };
  }
  let score = 0;
  if (value.length >= FIELD_CONSTRAINTS.passwordMin) score++;
  if (value.length >= 12) score++;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score++;
  if (/[0-9]/.test(value)) score++;
  if (/[!@#$%^&*(),.?":{}|<>_\-+=/\\[\]]/.test(value)) score++;

  if (value.length < FIELD_CONSTRAINTS.passwordMin || score <= 2) {
    return {
      level: "weak",
      progress: 33,
      label: "Weak — use 8+ characters with letters & numbers",
    };
  }
  if (score <= 3) {
    return {
      level: "fair",
      progress: 66,
      label: "Fair — add uppercase or a symbol for stronger security",
    };
  }
  return { level: "strong", progress: 100, label: "Strong password" };
}

// ── Formatters / Sanitizers ──────────────────────────────────────────────────

/** Auto-formats 13-digit Pakistani CNIC as `XXXXX-XXXXXXX-X`, or keeps 7–9 digit NTN when allowNtn=true. */
export function formatCnicOrNtn(raw: string, allowNtn = true): string {
  const maxDigits = allowNtn ? 15 : 13;
  const digits = raw.replace(/[^0-9]/g, "").slice(0, maxDigits);

  if (!allowNtn || digits.length > 9) {
    let out = "";
    for (let i = 0; i < digits.length; i++) {
      if (i === 5 || i === 12) out += "-";
      out += digits[i];
    }
    return out;
  }
  return digits;
}

/** Restricts phone input to digits, `+`, `-`, and spaces (max 20 chars). */
export function formatPakistanPhone(raw: string): string {
  return raw.replace(/[^0-9+\-\s]/g, "").slice(0, 20);
}

/** Strips non-digits and clips to maxLength. */
export function formatNumericOnly(raw: string, maxLength = 9): string {
  return raw.replace(/[^0-9]/g, "").slice(0, maxLength);
}

/** Uppercases and strips spaces/symbols for 24-character Pakistani IBAN. */
export function formatPakistanIban(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, FIELD_CONSTRAINTS.ibanLength);
}

// ── Validators (return error string or null) ─────────────────────────────────

export function validateFullName(value: string, label = "Full name"): string | null {
  const v = value.trim();
  if (!v) return `${label} is required.`;
  if (v.length < FIELD_CONSTRAINTS.nameMin) {
    return `${label} must be at least ${FIELD_CONSTRAINTS.nameMin} characters.`;
  }
  if (v.length > FIELD_CONSTRAINTS.nameMax) {
    return `${label} must be at most ${FIELD_CONSTRAINTS.nameMax} characters.`;
  }
  if (!NAME_REGEX.test(v)) {
    return `${label} can only contain letters, spaces, dots, and hyphens.`;
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (!v) return "Email address is required.";
  if (v.length > FIELD_CONSTRAINTS.emailMax) return "Email address is too long.";
  if (!EMAIL_REGEX.test(v)) {
    return "Please enter a valid email address (e.g. name@domain.com).";
  }
  return null;
}

export function validateLoginPassword(value: string): string | null {
  if (!value) return "Password is required.";
  if (value.length > FIELD_CONSTRAINTS.passwordMax) return "Password exceeds maximum length.";
  return null;
}

export function validateNewPassword(value: string): string | null {
  if (!value) return "Password is required.";
  if (value.length < FIELD_CONSTRAINTS.passwordMin) {
    return `Password must be at least ${FIELD_CONSTRAINTS.passwordMin} characters.`;
  }
  if (value.length > FIELD_CONSTRAINTS.passwordMax) {
    return `Password must be at most ${FIELD_CONSTRAINTS.passwordMax} characters.`;
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return "Password must include at least one letter and one number.";
  }
  return null;
}

export function validateConfirmPassword(value: string, original: string): string | null {
  if (!value) return "Please confirm your password.";
  if (value !== original) return "Passwords do not match.";
  return null;
}

export function validatePakistaniPhone(value: string, required = false): string | null {
  const v = value.trim();
  if (!v) return required ? "Phone number is required." : null;
  if (v.length > FIELD_CONSTRAINTS.phoneMax) return "Phone number is too long.";
  const digits = v.replace(/[^0-9]/g, "");
  if (digits.length < 10 || digits.length > 13) {
    return "Enter a valid Pakistani phone (e.g. +92 300 1234567 or 0300-1234567).";
  }
  if (digits.startsWith("92") && digits.length !== 12) {
    return "International +92 number must have 12 digits total.";
  }
  if (digits.startsWith("03") && digits.length !== 11) {
    return "Mobile number starting with 03 must be 11 digits.";
  }
  return null;
}

export function validateCnicOrNtn(value: string, cnicOnly = false): string | null {
  const raw = value.trim();
  if (!raw) {
    return cnicOnly
      ? "Please enter a 13-digit CNIC number."
      : "Please enter a 13-digit CNIC or 7–9 digit NTN.";
  }
  const digits = raw.replace(/[^0-9]/g, "");
  if (cnicOnly) {
    if (digits.length !== 13) {
      return "CNIC must be exactly 13 digits (e.g. 42101-1234567-1).";
    }
    return null;
  }
  if (digits.length < 7 || digits.length > 15) {
    return "Enter a valid 13-digit CNIC or 7–15 digit NTN.";
  }
  return null;
}

export function validateRequiredText(
  value: string,
  label: string,
  min = 2,
  max = 200
): string | null {
  const v = value.trim();
  if (!v) return `${label} is required.`;
  if (v.length < min) return `${label} must be at least ${min} characters.`;
  if (v.length > max) return `${label} must be at most ${max} characters.`;
  return null;
}

export function validateOptionalText(
  value: string,
  label: string,
  max = 1000
): string | null {
  const v = value.trim();
  if (!v) return null;
  if (v.length > max) return `${label} must be at most ${max} characters.`;
  return null;
}

export function validateIntegerRange(
  value: string | number,
  label: string,
  min: number,
  max: number
): string | null {
  const str = String(value ?? "").trim();
  if (!str) return `${label} is required.`;
  const parsed = Number(str);
  if (!Number.isInteger(parsed)) return `${label} must be a whole number.`;
  if (parsed < min || parsed > max) {
    return `${label} must be between ${min} and ${max}.`;
  }
  return null;
}

export function validateAmountPkr(
  value: string | number,
  label: string,
  min = 1,
  max: number = FIELD_CONSTRAINTS.maxClaimAmountPkr,
  required = true
): string | null {
  const str = String(value ?? "").replace(/,/g, "").trim();
  if (!str) return required ? `${label} is required.` : null;
  const parsed = Number(str);
  if (!Number.isFinite(parsed)) return "Enter a valid numeric PKR amount.";
  if (parsed < min || parsed > max) {
    return `${label} must be between PKR ${min.toLocaleString()} and PKR ${max.toLocaleString()}.`;
  }
  return null;
}

export function validateBarLicense(value: string): string | null {
  const v = value.trim();
  if (!v) return "Bar license number is required.";
  if (v.length < FIELD_CONSTRAINTS.licenseMin || v.length > FIELD_CONSTRAINTS.licenseMax) {
    return `License # must be ${FIELD_CONSTRAINTS.licenseMin}–${FIELD_CONSTRAINTS.licenseMax} characters.`;
  }
  if (!BAR_LICENSE_REGEX.test(v)) {
    return "Use only letters, numbers, hyphens, or slashes.";
  }
  return null;
}

export function validatePakistanIban(value: string, required = false): string | null {
  const v = value.replace(/\s+/g, "").trim().toUpperCase();
  if (!v) return required ? "Pakistani IBAN is required." : null;
  if (!PK_IBAN_REGEX.test(v)) {
    return "Enter a valid 24-character Pakistani IBAN (e.g. PK36SCBL0000001123456702).";
  }
  return null;
}
