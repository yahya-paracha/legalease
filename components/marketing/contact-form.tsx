"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  FIELD_CONSTRAINTS,
  validateEmail,
  validateFullName,
  validateRequiredText,
} from "@/lib/validation/field-constraints";

export function ContactForm() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const err =
      validateFullName(String(data.get("name") ?? "")) ??
      validateEmail(String(data.get("email") ?? "")) ??
      validateRequiredText(
        messageText,
        "Message",
        FIELD_CONSTRAINTS.descriptionMin,
        FIELD_CONSTRAINTS.descriptionMax
      );
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setLoading(true);
    window.setTimeout(() => {
      setLoading(false);
      setSubmitted(true);
    }, 800);
  };

  if (submitted) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-border bg-white px-6 py-20 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-teal-soft text-teal">
          <CheckCircle2 className="size-7" />
        </span>
        <h2 className="mt-6 font-heading text-2xl font-bold text-navy">
          Message received
        </h2>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Thanks for reaching out. We&apos;ll reply to the email you provided
          within one business day. This is a preview form — no message was
          actually sent.
        </p>
        <Button
          variant="outline"
          className="mt-6 text-navy"
          onClick={() => setSubmitted(false)}
        >
          Send another message
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex h-full flex-col gap-4 rounded-2xl border border-border bg-white p-6 sm:p-8"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input
            id="name"
            name="name"
            placeholder="Aliya Khan"
            minLength={FIELD_CONSTRAINTS.nameMin}
            maxLength={FIELD_CONSTRAINTS.nameMax}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="you@example.com"
            maxLength={FIELD_CONSTRAINTS.emailMax}
            required
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="topic">Topic</Label>
        <Select name="topic">
          <SelectTrigger id="topic" className="w-full">
            <SelectValue placeholder="What is your message about?" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="general">General question</SelectItem>
            <SelectItem value="lawyer">Finding a lawyer</SelectItem>
            <SelectItem value="assistant">AI assistant</SelectItem>
            <SelectItem value="partner">Partner with LegalEase</SelectItem>
            <SelectItem value="feedback">Feedback</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="message">Message</Label>
          <span className="text-[11px] text-muted-foreground">
            {messageText.length}/{FIELD_CONSTRAINTS.descriptionMax}
          </span>
        </div>
        <Textarea
          id="message"
          name="message"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder="Tell us what's on your mind (min 15 characters)…"
          minLength={FIELD_CONSTRAINTS.descriptionMin}
          maxLength={FIELD_CONSTRAINTS.descriptionMax}
          className="min-h-32 flex-1"
          required
        />
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      <Button type="submit" className="mt-2 w-full sm:w-auto" disabled={loading}>
        {loading && <Loader2 className="animate-spin" />}
        Send message
      </Button>
      <p className="text-xs text-muted-foreground">
        Preview form — submissions are simulated and not stored anywhere.
      </p>
    </form>
  );
}