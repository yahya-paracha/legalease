"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, Loader2, LogOut, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchCurrentAuth, logoutClient } from "@/lib/db/browser";
import type { AuthUser } from "@/lib/auth/session";
import { DASHBOARD_PATH, type Role } from "@/lib/auth/types";

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

interface HeaderAuthProps {
  layout?: "desktop" | "mobile";
}

export function HeaderAuth({ layout = "desktop" }: HeaderAuthProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchCurrentAuth()
      .then(({ user: u, profile }) => {
        if (cancelled) return;
        setUser(u);
        if (profile?.role) setRole(profile.role);
        if (profile?.full_name) setName(profile.full_name);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    await logoutClient();
    setUser(null);
    setRole(null);
    setName("");
    setSigningOut(false);
    router.replace("/");
    router.refresh();
  };

  if (loading) {
    return <Skeleton className="h-9 w-36" />;
  }

  if (!user) {
    const isMobile = layout === "mobile";
    return (
      <div className={isMobile ? "flex flex-col gap-2" : "flex items-center gap-2"}>
        <Button
          asChild
          variant={isMobile ? "outline" : "ghost"}
          className={isMobile ? "w-full text-navy" : "text-muted-foreground"}
        >
          <Link href="/login">Log in</Link>
        </Button>
        <Button asChild className={isMobile ? "w-full" : undefined}>
          <Link href="/signup">
            {!isMobile && <Sparkles />}
            Get started
          </Link>
        </Button>
      </div>
    );
  }

  const email = user.email ?? "";
  const displayName = name || email.split("@")[0];
  const dashboardHref = role ? DASHBOARD_PATH[role] : null;

  if (layout === "mobile") {
    return (
      <div className="flex flex-col gap-2">
        {dashboardHref && (
          <Button asChild variant="outline" className="w-full text-navy">
            <Link href={dashboardHref}>
              <LayoutDashboard />
              My dashboard
            </Link>
          </Button>
        )}
        <Button className="w-full" onClick={handleSignOut} disabled={signingOut}>
          {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
          Log out
        </Button>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Avatar>
            <AvatarFallback className="bg-navy text-xs font-semibold text-white">
              {initials(displayName)}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <p className="truncate text-sm font-semibold text-navy">{displayName}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {dashboardHref && (
          <DropdownMenuItem asChild>
            <Link href={dashboardHref}>
              <LayoutDashboard />
              My dashboard
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          variant="destructive"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
