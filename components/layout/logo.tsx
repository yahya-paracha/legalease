import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  variant?: "dark" | "light";
  className?: string;
  href?: string | null;
  showTagline?: boolean;
  /** "full" = full PNG wordmark (default), "icon" = square icon only (collapsed sidebar) */
  mode?: "full" | "icon";
}

export function Logo({
  variant = "dark",
  className,
  href = "/",
  mode = "full",
}: LogoProps) {
  const content =
    mode === "icon" ? (
      /* Icon-only — vector LE scales mark (used when sidebar is collapsed) */
      <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-xs ring-1 ring-slate-200">
        <Image
          src="/favicon.svg"
          alt="LegalEase"
          width={32}
          height={32}
          className={cn(
            "size-7 object-contain",
            variant === "light" && "brightness-0 invert"
          )}
          priority
          unoptimized
        />
      </span>
    ) : (
      /* Full horizontal wordmark — "Legal Ease / Legal Help. Made Easier." */
      <Image
        src="/logo-brand.png"
        alt="LegalEase — Legal Help. Made Easier."
        width={185}
        height={50}
        className={cn(
          "h-9 w-auto object-contain sm:h-10",
          variant === "light" && "brightness-0 invert"
        )}
        priority
      />
    );

  if (href === null) {
    return (
      <div className={cn("inline-flex items-center", className)}>
        {content}
      </div>
    );
  }

  return (
    <Link
      href={href}
      aria-label="LegalEase — Legal Help. Made Easier."
      className={cn("inline-flex items-center", className)}
    >
      {content}
    </Link>
  );
}