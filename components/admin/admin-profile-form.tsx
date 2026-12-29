"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Save,
  ShieldCheck,
  User,
} from "lucide-react";
import { updateOwnProfile, updateOwnPassword } from "@/lib/db/browser";
import { getErrorMessage } from "@/lib/errors";
import { CITIES, PAKISTAN_CITIES } from "@/lib/constants/legal";
import type { Profile } from "@/lib/auth/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AdminProfileFormProps {
  initialProfile: Profile;
}

export function AdminProfileForm({ initialProfile }: AdminProfileFormProps) {
  const router = useRouter();

  const [fullName, setFullName] = useState(initialProfile.full_name || "");
  const [phone, setPhone] = useState(initialProfile.phone || "");
  const [city, setCity] = useState(initialProfile.city || "Islamabad");
  const [area, setArea] = useState(initialProfile.area || "");
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatar_url || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const cityAreas = PAKISTAN_CITIES[city] || [];

  const initials = fullName
    ? fullName
        .split(" ")
        .map((p) => p[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "AD";

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    setProfileError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("type", "avatar");
      formData.append("entityId", initialProfile.id);

      const res = await fetch("/api/upload", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to upload avatar image.");
      setAvatarUrl(json.url || json.storagePath || "");
    } catch (err) {
      setProfileError(getErrorMessage(err) || "Failed to upload avatar image.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setProfileError("Full name is required.");
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileSaved(false);

    try {
      const result = await updateOwnProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        city: city || null,
        area: area.trim() || null,
        preferred_language: "English",
        avatar_url: avatarUrl || null,
      });

      if (!result.ok) {
        throw new Error(result.error || "Failed to update administrator profile.");
      }

      setProfileSaved(true);
      router.refresh();
      setTimeout(() => setProfileSaved(false), 4000);
    } catch (err) {
      setProfileError(getErrorMessage(err) || "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);

    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters long.");
      return;
    }
    if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPasswordError("Password must include both letters and numbers.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await updateOwnPassword(newPassword);
      if (!res.ok) {
        throw new Error(res.error || "Could not update password.");
      }
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 4000);
    } catch (err) {
      setPasswordError(getErrorMessage(err) || "Could not update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Personal Profile Card */}
      <Card className="lg:col-span-2 border-slate-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-teal/10 p-2 text-teal">
              <User className="size-5" />
            </div>
            <div>
              <CardTitle className="font-heading text-lg text-navy">
                Administrator Details
              </CardTitle>
              <CardDescription className="text-xs">
                Update your display name, contact information, and profile avatar.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <form onSubmit={handleProfileSubmit} className="space-y-5">
            {profileError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}
            {profileSaved && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>Administrator profile updated successfully!</span>
              </div>
            )}

            {/* Avatar Row */}
            <div className="flex items-center gap-4 pb-2">
              <div className="relative">
                <Avatar className="size-16 border-2 border-slate-200">
                  {avatarUrl && <AvatarImage src={avatarUrl} alt={fullName} />}
                  <AvatarFallback className="bg-navy font-heading text-base font-bold text-teal">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <label
                  htmlFor="admin-avatar-upload"
                  className="absolute -bottom-1 -right-1 flex size-7 cursor-pointer items-center justify-center rounded-full bg-teal text-white shadow hover:bg-teal-hover transition-colors"
                  title="Upload profile photo"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Camera className="size-3.5" />
                  )}
                  <input
                    id="admin-avatar-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                    disabled={uploadingAvatar}
                  />
                </label>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-heading text-sm font-bold text-navy">
                    {fullName || "Platform Administrator"}
                  </p>
                  <Badge className="bg-navy text-teal text-[10px]">
                    <ShieldCheck className="size-3 mr-1" /> Admin
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {initialProfile.email}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="adminFullName" className="text-xs font-semibold">
                  Full Name
                </Label>
                <Input
                  id="adminFullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Platform Administrator"
                  className="text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adminEmail" className="text-xs font-semibold">
                  Email Address
                </Label>
                <Input
                  id="adminEmail"
                  value={initialProfile.email}
                  disabled
                  className="text-xs bg-slate-50 text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adminPhone" className="text-xs font-semibold">
                  Phone Number
                </Label>
                <Input
                  id="adminPhone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adminCity" className="text-xs font-semibold">
                  City
                </Label>
                <Select
                  value={city}
                  onValueChange={(v) => {
                    setCity(v);
                    setArea("");
                  }}
                >
                  <SelectTrigger id="adminCity" className="text-xs">
                    <SelectValue placeholder="Select city" />
                  </SelectTrigger>
                  <SelectContent>
                    {CITIES.map((c) => (
                      <SelectItem key={c} value={c} className="text-xs">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="adminArea" className="text-xs font-semibold">
                  Area / Sector (Optional)
                </Label>
                {cityAreas.length > 0 ? (
                  <Select value={area} onValueChange={setArea}>
                    <SelectTrigger id="adminArea" className="text-xs">
                      <SelectValue placeholder={`Select area in ${city}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {cityAreas.map((a) => (
                        <SelectItem key={a} value={a} className="text-xs">
                          {a}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="adminArea"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="e.g. F-7, Clifton, Gulberg"
                    className="text-xs"
                  />
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                size="sm"
                disabled={savingProfile}
                className="bg-navy hover:bg-navy/90 text-white text-xs"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="size-3.5 mr-1.5" /> Save Profile
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Password & Account Security Card */}
      <Card className="border-slate-200 bg-white shadow-xs h-fit">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-navy/10 p-2 text-navy">
              <KeyRound className="size-5" />
            </div>
            <div>
              <CardTitle className="font-heading text-lg text-navy">
                Security &amp; Password
              </CardTitle>
              <CardDescription className="text-xs">
                Update your administrator portal password.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {passwordError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800 flex items-center gap-1.5">
                <AlertCircle className="size-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}
            {passwordSaved && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>Password updated successfully!</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="newAdminPassword" className="text-xs font-semibold">
                New Password
              </Label>
              <Input
                id="newAdminPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, letters + numbers"
                className="text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmAdminPassword" className="text-xs font-semibold">
                Confirm New Password
              </Label>
              <Input
                id="confirmAdminPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="text-xs"
                required
              />
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={savingPassword}
              className="w-full bg-teal hover:bg-teal-hover text-white text-xs"
            >
              {savingPassword ? (
                <>
                  <Loader2 className="size-3.5 mr-1.5 animate-spin" /> Updating...
                </>
              ) : (
                <>
                  <KeyRound className="size-3.5 mr-1.5" /> Update Password
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
