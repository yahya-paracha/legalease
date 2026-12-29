"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { RagSourceCitation } from "@/lib/rag/service";
import type { LawyerRecommendationResult } from "@/lib/rag/recommend-lawyers";

export interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
}

export interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: RagSourceCitation[];
  recommendations?: LawyerRecommendationResult | null;
  model?: string | null;
  created_at?: string;
}

interface Props {
  initialConversations: ConversationSummary[];
  totalIndexedLaws: number;
  totalIndexedChunks: number;
  isConfigured: boolean;
}

const STARTER_QUESTIONS = [
  "What are my fundamental rights under Article 10 of the Constitution of Pakistan if arrested or detained?",
  "What protections does the Domestic Violence (Prevention and Protection) Act, 2026 provide?",
  "What does the Torture and Custodial Death (Prevention and Punishment) Act, 2022 say about custodial abuse?",
  "How does the Letters of Administration and Succession Certificates Act, 2020 simplify inheritance?",
];

export function CitizenRagChatClient({
  initialConversations,
  totalIndexedLaws,
  totalIndexedChunks,
  isConfigured,
}: Props) {
  const [conversations, setConversations] =
    useState<ConversationSummary[]>(initialConversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loadingConv, setLoadingConv] = useState(false);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [historyOpen, setHistoryOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const tempIdRef = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const loadConversation = async (id: string) => {
    setHistoryOpen(false);
    setLoadingConv(true);
    setError(null);
    try {
      const res = await fetch(`/api/rag/conversations/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load conversation.");
      setActiveConvId(id);
      setMessages(
        Array.isArray(data.messages)
          ? data.messages.map((m: ChatMsg) => ({
              ...m,
              sources: Array.isArray(m.sources) ? m.sources : [],
              recommendations: m.recommendations ?? null,
            }))
          : []
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat history.");
    } finally {
      setLoadingConv(false);
    }
  };

  const handleNewChat = () => {
    setHistoryOpen(false);
    setActiveConvId(null);
    setMessages([]);
    setError(null);
    setInput("");
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetch(`/api/rag/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        handleNewChat();
      }
    } catch {
      // ignore
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;

    setError(null);
    setInput("");
    setSending(true);

    tempIdRef.current += 1;
    const optimisticUser: ChatMsg = {
      id: `temp-${tempIdRef.current}`,
      role: "user",
      content: prompt,
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch("/api/rag/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: prompt,
          conversationId: activeConvId ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate answer.");
      }

      const nextConvId = data.conversationId as string;
      setActiveConvId(nextConvId);

      tempIdRef.current += 1;
      const assistantMsg: ChatMsg = {
        id: data.message?.id || `asst-${tempIdRef.current}`,
        role: "assistant",
        content: data.message?.content || "",
        sources: Array.isArray(data.sources) ? data.sources : [],
        recommendations: data.recommendations ?? data.message?.recommendations ?? null,
        model: data.model || null,
        created_at: data.message?.created_at,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === nextConvId);
        const updatedItem: ConversationSummary = {
          id: nextConvId,
          title: data.title || prompt.slice(0, 72),
          updated_at: new Date().toISOString(),
        };
        if (exists) {
          return [updatedItem, ...prev.filter((c) => c.id !== nextConvId)];
        }
        return [updatedItem, ...prev];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const renderConversationList = () => (
    <>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            Your legal research conversations will appear here.
          </div>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeConvId;
            return (
              <div
                key={conv.id}
                onClick={() => void loadConversation(conv.id)}
                className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                  active
                    ? "bg-teal/10 text-navy font-semibold"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare
                    className={`size-3.5 shrink-0 ${active ? "text-teal" : "text-slate-400"}`}
                  />
                  <span className="truncate">{conv.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => void handleDeleteConversation(conv.id, e)}
                  className="shrink-0 opacity-60 lg:opacity-0 lg:group-hover:opacity-100 text-slate-400 hover:text-rose-600 p-1 transition-opacity"
                  title="Delete chat"
                  aria-label="Delete chat"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="p-3 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-600 space-y-1 shrink-0">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-medium text-navy">
            <BookOpen className="size-3.5 text-teal" />
            Indexed Laws
          </span>
          <Badge variant="outline" className="bg-white text-[10px] font-mono">
            {totalIndexedLaws} PDFs
          </Badge>
        </div>
        <p className="text-[10px] text-muted-foreground">
          {totalIndexedChunks.toLocaleString()} vectorized statutory passages in PostgreSQL
        </p>
      </div>
    </>
  );

  return (
    <div className="flex flex-col lg:flex-row gap-3 lg:gap-4 h-[calc(100dvh-6.25rem)] sm:h-[calc(100dvh-7.75rem)] lg:h-[calc(100dvh-9.5rem)] min-h-[480px] sm:min-h-[560px] w-full min-w-0">
      {/* Desktop Conversation History Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="size-4 shrink-0 text-teal" />
            <span className="font-heading text-sm font-bold text-navy truncate">
              Legal RAG Chats
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleNewChat}
            className="h-7 px-2.5 bg-navy hover:bg-navy/90 text-white text-xs gap-1 shrink-0"
          >
            <Plus className="size-3.5" />
            New
          </Button>
        </div>

        {renderConversationList()}
      </aside>

      {/* Mobile Conversation History Drawer */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-[min(18.5rem,88vw)] p-0 flex flex-col gap-0">
          <div className="p-3.5 pr-12 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="size-4 shrink-0 text-teal" />
              <SheetTitle className="font-heading text-sm font-bold text-navy truncate">
                Legal RAG Chats
              </SheetTitle>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleNewChat}
              className="h-7 px-2.5 bg-navy hover:bg-navy/90 text-white text-xs gap-1 shrink-0"
            >
              <Plus className="size-3.5" />
              New
            </Button>
          </div>
          {renderConversationList()}
        </SheetContent>
      </Sheet>

      {/* Main RAG Chat Stage */}
      <section className="flex-1 min-h-0 min-w-0 flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {/* Header */}
        <div className="px-3 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="grid size-8 sm:size-9 shrink-0 place-items-center rounded-xl bg-navy text-white">
              <Scale className="size-4 text-teal" />
            </div>
            <div className="min-w-0">
              <h1 className="font-heading text-sm sm:text-base font-bold text-navy truncate">
                Pakistani Legal RAG Assistant
              </h1>
              <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">
                {totalIndexedLaws} vectorized statutes · Constitution &amp; Federal Acts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setHistoryOpen(true)}
              className="lg:hidden h-8 px-2 text-xs gap-1"
              title="Chat history"
            >
              <History className="size-3.5" />
              <span className="hidden sm:inline">History</span>
              {conversations.length > 0 && (
                <Badge
                  variant="secondary"
                  className="h-4 min-w-4 px-1 text-[10px] bg-slate-100 text-slate-700"
                >
                  {conversations.length}
                </Badge>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleNewChat}
              className="lg:hidden h-8 w-8"
              title="New chat"
              aria-label="New chat"
            >
              <Plus className="size-4" />
            </Button>
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex text-xs h-8">
              <Link href="/citizen/lawyers">Consult a Verified Lawyer</Link>
            </Button>
          </div>
        </div>

        {!isConfigured && (
          <div className="mx-3 sm:mx-5 mt-2.5 sm:mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 sm:p-3 text-xs text-amber-900 flex items-start gap-2 shrink-0">
            <AlertCircle className="size-4 shrink-0 text-amber-600 mt-0.5" />
            <span>
              OpenRouter API key is not configured yet. An Administrator must add it in{" "}
              <strong>Admin → RAG &amp; OpenRouter Settings</strong> before chat responses can be
              generated.
            </span>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-3.5 sm:px-5 sm:py-5 space-y-4 sm:space-y-5">
          {loadingConv ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground gap-2">
              <Loader2 className="size-4 animate-spin text-teal" />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-4 sm:space-y-6 text-center">
              <div className="mx-auto grid size-12 sm:size-14 place-items-center rounded-2xl bg-teal/10 text-teal">
                <Sparkles className="size-6 sm:size-7" />
              </div>
              <div className="space-y-1.5 px-1">
                <h2 className="font-heading text-lg sm:text-xl font-bold text-navy">
                  Ask About Pakistani Laws &amp; Constitutional Rights
                </h2>
                <p className="text-xs text-muted-foreground max-w-lg mx-auto">
                  Every answer searches your vectorized Pakistani legal Knowledgebase using
                  pgvector + full-text retrieval and cites exact statutes and page numbers.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 text-left">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(q)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 text-xs text-slate-700 hover:border-teal hover:bg-teal/5 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              const sources = msg.sources ?? [];
              const showSources = Boolean(expandedSources[msg.id]);

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="hidden sm:grid size-8 shrink-0 place-items-center rounded-lg bg-navy text-teal mt-0.5">
                      <Scale className="size-4" />
                    </div>
                  )}

                  <div
                    className={`min-w-0 max-w-[92%] sm:max-w-[85%] rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 text-sm break-words ${
                      isUser
                        ? "bg-navy text-white rounded-tr-sm"
                        : "bg-slate-50 border border-slate-200 text-slate-800 rounded-tl-sm"
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap leading-relaxed break-words">{msg.content}</p>
                    ) : (
                      <div className="prose prose-sm prose-slate max-w-none leading-relaxed break-words overflow-x-auto [&_table]:block [&_table]:overflow-x-auto [&_pre]:overflow-x-auto [&_code]:break-words">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>
                    )}

                    {/* Smart Lawyer Recommendations */}
                    {!isUser &&
                      msg.recommendations &&
                      msg.recommendations.lawyers &&
                      msg.recommendations.lawyers.length > 0 && (
                        <div className="mt-3.5 pt-3 border-t border-slate-200/80 space-y-2.5">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Briefcase className="size-3.5 text-teal" />
                                <span className="text-xs font-bold text-navy">
                                  Recommended Advocates
                                </span>
                                <Badge
                                  variant="outline"
                                  className="text-[10px] bg-teal/10 text-teal border-teal/30 font-semibold"
                                >
                                  {msg.recommendations.predictedCategory}
                                </Badge>
                              </div>
                              <p className="text-[11px] text-slate-600">
                                {msg.recommendations.reason}
                              </p>
                            </div>
                            <Link
                              href="/citizen/lawyers"
                              className="text-[11px] font-medium text-teal hover:text-navy inline-flex items-center gap-0.5 shrink-0"
                            >
                              View all
                              <ArrowUpRight className="size-3" />
                            </Link>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {msg.recommendations.lawyers.map((lawyer) => (
                              <div
                                key={`${msg.id}-lawyer-${lawyer.id}`}
                                className="rounded-xl border border-slate-200 bg-white p-2.5 flex flex-col justify-between gap-2 hover:border-teal/50 transition-colors"
                              >
                                <div className="space-y-1">
                                  <div className="flex items-start justify-between gap-1">
                                    <span className="font-semibold text-xs text-navy leading-tight line-clamp-1">
                                      {lawyer.fullName}
                                    </span>
                                    <Badge
                                      variant="outline"
                                      className={`text-[9px] px-1.5 py-0 shrink-0 ${
                                        lawyer.matchBadge === "Best Value"
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : lawyer.matchBadge === "Top Rated"
                                            ? "bg-amber-50 text-amber-700 border-amber-200"
                                            : "bg-navy/5 text-navy border-navy/20"
                                      }`}
                                    >
                                      {lawyer.matchBadge}
                                    </Badge>
                                  </div>

                                  <div className="flex items-center gap-1 text-[10px] text-teal font-medium">
                                    <ShieldCheck className="size-3 shrink-0" />
                                    <span className="truncate">{lawyer.primarySpecialization}</span>
                                  </div>

                                  <div className="flex items-center gap-2 text-[10px] text-slate-600 flex-wrap">
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                                      <Star className="size-3 fill-amber-400 text-amber-400" />
                                      {lawyer.rating.toFixed(1)}
                                      <span className="font-normal text-slate-400">
                                        ({lawyer.reviewCount})
                                      </span>
                                    </span>
                                    {lawyer.city && (
                                      <span className="inline-flex items-center gap-0.5 text-slate-500">
                                        <MapPin className="size-2.5" />
                                        {lawyer.city}
                                      </span>
                                    )}
                                    {lawyer.yearsOfExperience != null &&
                                      lawyer.yearsOfExperience > 0 && (
                                        <span className="text-slate-500">
                                          {lawyer.yearsOfExperience}y exp
                                        </span>
                                      )}
                                  </div>
                                </div>

                                <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                                  <div>
                                    <p className="text-[9px] uppercase tracking-wide text-slate-400">
                                      Consultation
                                    </p>
                                    <p className="text-xs font-bold text-navy">
                                      PKR {lawyer.consultationFee.toLocaleString()}
                                    </p>
                                  </div>
                                  <Button
                                    asChild
                                    size="sm"
                                    className="h-7 px-2.5 text-[11px] bg-navy hover:bg-teal text-white"
                                  >
                                    <Link href={`/lawyers/${lawyer.id}`}>Book</Link>
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                          <p className="text-[10px] text-slate-400">
                            {msg.recommendations.rankingCriteria}
                          </p>
                        </div>
                      )}

                    {/* Cited Sources Accordion */}
                    {!isUser && sources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSources((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal hover:text-navy transition-colors"
                          >
                            <BookOpen className="size-3.5" />
                            <span>
                              {sources.length} Cited Law Source{sources.length === 1 ? "" : "s"}
                            </span>
                            {showSources ? (
                              <ChevronUp className="size-3.5" />
                            ) : (
                              <ChevronDown className="size-3.5" />
                            )}
                          </button>

                          {msg.model && (
                            <span className="text-[10px] font-mono text-slate-400">
                              {msg.model}
                            </span>
                          )}
                        </div>

                        {showSources && (
                          <div className="space-y-2 pt-1">
                            {sources.map((src, idx) => (
                              <div
                                key={`${msg.id}-${src.chunkId}-${idx}`}
                                className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-semibold text-navy">
                                    [Source {idx + 1}] {src.title}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {src.pageNumber && (
                                      <Badge variant="outline" className="text-[10px]">
                                        Page {src.pageNumber}
                                      </Badge>
                                    )}
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] text-teal border-teal/30"
                                    >
                                      {Math.round(src.score * 100)}% match
                                    </Badge>
                                  </div>
                                </div>
                                {src.sectionHeading && (
                                  <p className="text-[11px] font-medium text-teal">
                                    {src.sectionHeading}
                                  </p>
                                )}
                                <p className="text-[11px] text-slate-600 line-clamp-4 whitespace-pre-line">
                                  {src.excerpt}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="hidden sm:grid size-8 shrink-0 place-items-center rounded-lg bg-teal/15 text-teal mt-0.5">
                      <User className="size-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-3">
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-navy text-teal">
                <Scale className="size-4" />
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                <Loader2 className="size-4 animate-spin text-teal" />
                Searching vectorized Pakistani laws &amp; generating cited answer...
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <div className="p-2.5 sm:p-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
          <div className="flex items-end gap-2 sm:gap-2.5">
            <Textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={sending}
              maxLength={4000}
              placeholder="Ask about Pakistani laws..."
              className="resize-none bg-white text-base sm:text-sm min-h-[44px] sm:min-h-[52px] max-h-32 py-2.5"
            />
            <Button
              type="button"
              onClick={() => void sendMessage()}
              disabled={sending || !input.trim()}
              className="h-[44px] sm:h-[52px] px-3.5 sm:px-4 bg-teal hover:bg-teal-hover text-white shrink-0"
              aria-label="Send message"
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </div>
          <p className="mt-1 sm:mt-1.5 text-[10px] text-muted-foreground text-center leading-tight">
            Informational legal research — not formal legal representation.
          </p>
        </div>
      </section>
    </div>
  );
}
