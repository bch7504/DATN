"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type JSX } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  BookOpen,
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  FileQuestion,
  FileText,
  ListChecks,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { ApiClientError, chatApi, personalDocApi } from "@/lib/api-client";
import type {
  AssistantCapability,
  ChatConversation,
  ChatMessage,
  PersonalCitation,
} from "@/types/chat";
import type { PersonalDocument } from "@/types/material";
import { AssistantMessageContent } from "./assistant-message-content";
import { CitationExcerpt } from "./citation-excerpt";

const SUGGESTIONS = [
  {
    icon: FileQuestion,
    title: "Hỏi đáp tài liệu",
    prompt: "Giải thích hệ nhị phân dựa trên các tài liệu đã chọn.",
  },
  {
    icon: FileText,
    title: "Tóm tắt nội dung",
    prompt: "Tóm tắt tài liệu thành 7 ý chính và kèm trích dẫn.",
  },
  {
    icon: ListChecks,
    title: "Tạo Quiz ôn tập",
    prompt: "Tạo 15 câu trắc nghiệm khó từ tài liệu đã chọn.",
  },
  {
    icon: Copy,
    title: "Nhập Quiz từ văn bản",
    prompt: "Nhập bộ câu hỏi sau thành Quiz để tôi duyệt: [dán câu hỏi, 4 lựa chọn và đáp án đúng tại đây]",
  },
] as const;

const CAPABILITY_LABELS: Record<AssistantCapability, string> = {
  ASK_DOCUMENT: "Hỏi đáp tài liệu",
  SUMMARIZE_DOCUMENT: "Tóm tắt tài liệu",
  CREATE_QUIZ: "Tạo Quiz",
  IMPORT_QUIZ_FROM_TEXT: "Nhập Quiz từ văn bản",
  NEEDS_CLARIFICATION: "Cần thêm thông tin",
};

/**
 * args/input: required onBackToLibrary callback; owner-scoped conversations/PDFs from Java.
 * output: nested assistant UI; callback returns void and restores the library.
 * errors: API failures are rendered in the assistant; no access to other owners' PDFs.
 */
export function PersonalDocumentAssistant({ onBackToLibrary }: { onBackToLibrary: () => void }): JSX.Element {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [documents, setDocuments] = useState<PersonalDocument[]>([]);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [openingConversationId, setOpeningConversationId] = useState<string | null>(null);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [citation, setCitation] = useState<PersonalCitation | null>(null);
  const [copied, setCopied] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [sourceReload, setSourceReload] = useState(0);
  const [historyReload, setHistoryReload] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [activePanel, setActivePanel] = useState<"history" | "sources" | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const openingRef = useRef<AbortController | null>(null);
  const creatingRef = useRef(false);
  const pendingPromptRef = useRef("");
  const interactedRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    setDocumentsLoading(true);
    setDocumentsError(null);
    // Source PDFs must not depend on the availability or latency of chat history.
    void personalDocApi.getDocuments()
      .then((documentItems) => {
        if (!mounted) return;
        setDocuments(documentItems);
      })
      .catch((reason: unknown) => {
        if (mounted) setDocumentsError(reason instanceof Error ? reason.message : "Không thể tải nguồn tài liệu.");
      })
      .finally(() => { if (mounted) setDocumentsLoading(false); });
    return () => { mounted = false; };
  }, [sourceReload]);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    let retryTimer: number | undefined;
    let retryDelay = 5000;
    setHistoryLoading(true);
    setHistoryError(null);

    /** Args: none. Input: current owner's history and abort signal for unmount/reload only.
     * Output: void; merges delayed history with locally created sessions without replacing active chat.
     * Errors: transient network/5xx/408/429 retry after 5..30s; authorization/schema errors are displayed. */
    async function loadHistory(): Promise<void> {
      try {
        const conversationItems = await chatApi.getConversations(controller.signal);
        if (!mounted) return;
        setConversations((current) => {
          const returnedIds = new Set(conversationItems.map((item) => item.id));
          return [...current.filter((item) => !returnedIds.has(item.id)), ...conversationItems];
        });
        const first = conversationItems[0] ?? null;
        if (!interactedRef.current) {
          setActiveConversation(first);
          setSelectedDocumentIds(first?.selectedDocumentIds ?? []);
        }
        setHistoryLoading(false);
      } catch (reason: unknown) {
        if (!mounted || controller.signal.aborted) return;
        const transient = reason instanceof ApiClientError && reason.code !== "INVALID_CONVERSATION_LIST" &&
          (reason.status === 0 || reason.status === 408 || reason.status === 429 || reason.status >= 500);
        if (transient) {
          retryTimer = window.setTimeout(() => { void loadHistory(); }, retryDelay);
          retryDelay = Math.min(retryDelay * 2, 30000);
          return;
        }
        setHistoryError(reason instanceof Error ? reason.message : "Không thể tải lịch sử hội thoại.");
        setHistoryLoading(false);
      }
    }
    void loadHistory();
    return () => {
      mounted = false;
      window.clearTimeout(retryTimer);
      controller.abort();
    };
  }, [historyReload]);

  useEffect(() => () => { requestRef.current?.abort(); requestRef.current = null; openingRef.current?.abort(); openingRef.current = null; }, []);

  const readyDocuments = useMemo(
    () => documents.filter((item) => item.status === "READY"),
    [documents],
  );

  const filteredDocuments = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return documents;
    return documents.filter(
      (item) =>
        item.title.toLowerCase().includes(keyword) ||
        item.fileName.toLowerCase().includes(keyword),
    );
  }, [documents, search]);

  /** Args: optional title/default new session and browser signal. Input: selected READY scope.
   * Output: owned session or null; updates UI only while not aborted. Errors: API/AbortError propagate. */
  async function createConversation(initialTitle: string = "Phiên tài liệu mới", signal?: AbortSignal): Promise<ChatConversation | null> {
    if (creatingRef.current) return null;
    interactedRef.current = true;
    const scope = selectedDocumentIds.filter((id) =>
      readyDocuments.some((document) => document.id === id),
    );
    if (scope.length === 0) {
      setError("Hãy chọn ít nhất một Personal PDF ở trạng thái READY.");
      return null;
    }
    creatingRef.current = true;
    setCreatingConversation(true);
    try {
      const created = await chatApi.createConversation({ selectedDocumentIds: scope, title: initialTitle }, signal);
      if (signal?.aborted) return null;
      setConversations((current) => [created, ...current]);
      setActiveConversation(created);
      return created;
    } finally { creatingRef.current = false; setCreatingConversation(false); }
  }

  /** Args: owner conversation ID. Output: void; loads session/scope and shows a per-row pending status.
   * Errors: API/15-second timeout displayed; superseded/unmounted requests ignored, old conversation retained. */
  async function switchConversation(id: string): Promise<void> {
    interactedRef.current = true;
    setActivePanel(null);
    openingRef.current?.abort();
    const controller = new AbortController();
    openingRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setOpeningConversationId(id);
    setCitation(null);
    setError(null);
    try {
      const selected = await chatApi.getConversation(id, controller.signal);
      if (openingRef.current !== controller || controller.signal.aborted) return;
      setActiveConversation(selected);
      setSelectedDocumentIds(selected.selectedDocumentIds);
      setStopped(false);
    } catch (reason: unknown) {
      if (openingRef.current === controller) setError(controller.signal.aborted ? "Tải hội thoại quá lâu. Hãy chọn lại phiên để thử tải lại." : reason instanceof Error ? reason.message : "Không thể mở phiên tài liệu.");
    } finally {
      window.clearTimeout(timeout);
      if (openingRef.current === controller) { openingRef.current = null; setLoading(false); setOpeningConversationId(null); }
    }
  }

  /** Args: optional text/default composer. Input: selected READY scope. Output: void; updates this run only.
   * Errors: API failures rendered; user abort is a stopped status. No replay or server cancellation claim. */
  async function sendMessage(value?: string): Promise<void> {
    const content = (value ?? message).trim();
    if (!content || requestRef.current || loading || creatingRef.current) return;
    if (selectedDocumentIds.length === 0) {
      setError("Hãy chọn ít nhất một Personal PDF trước khi gửi yêu cầu.");
      return;
    }

    interactedRef.current = true;
    const controller = new AbortController();
    requestRef.current = controller;
    pendingPromptRef.current = content;
    setSending(true);
    setLoading(false);
    setStopped(false);
    setError(null);
    try {
      const sameScope = activeConversation &&
        activeConversation.selectedDocumentIds.length === selectedDocumentIds.length &&
        selectedDocumentIds.every((id) => activeConversation.selectedDocumentIds.includes(id));
      const conversation =
        (sameScope ? activeConversation : null) ??
        (await createConversation(content.length > 38 ? `${content.slice(0, 38)}…` : content, controller.signal));
      if (!conversation || controller.signal.aborted || requestRef.current !== controller) return;

      const optimisticMessage: ChatMessage = {
        id: `local-${Date.now()}`,
        role: "user",
        content,
        createdAt: new Date().toISOString(),
      };
      setActiveConversation((current) =>
        current ? { ...current, messages: [...current.messages, optimisticMessage] } : current,
      );
      setMessage("");

      const response = await chatApi.sendMessage(conversation.id, { message: content }, controller.signal);
      if (controller.signal.aborted || requestRef.current !== controller) return;
      setActiveConversation((current) =>
        current?.id === conversation.id ? { ...current, messages: [...current.messages, response] } : current,
      );
      setTimeout(() => { const panel = messagesScrollRef.current; panel?.scrollTo({ top: panel.scrollHeight, behavior: "smooth" }); }, 50);
    } catch (reason: unknown) {
      if (controller.signal.aborted || requestRef.current !== controller) return;
      setError(
        reason instanceof ApiClientError
          ? reason.message
          : reason instanceof Error
            ? reason.message
            : "Không thể xử lý yêu cầu trên tài liệu cá nhân.",
      );
    } finally {
      if (requestRef.current === controller) { requestRef.current = null; setSending(false); }
    }
  }

  /** Args: none. Input: current browser request. Output: void; aborts waiting and restores unsent composer text.
   * Server processing may continue; late results are ignored. Errors: none, history is retained. */
  function stopResponse(): void {
    requestRef.current?.abort();
    requestRef.current = null;
    setSending(false);
    setStopped(true);
    setMessage((current) => current || pendingPromptRef.current);
  }

  /** Required document; toggles READY source within 10-source limit; void, no network or exceptions. */
  function toggleDocument(document: PersonalDocument): void {
    interactedRef.current = true;
    if (document.status !== "READY") return;
    setSelectedDocumentIds((current) =>
      current.includes(document.id)
        ? current.filter((id) => id !== document.id)
        : current.length < 10
          ? [...current, document.id]
          : current,
    );
  }

  /** Optional capability; returns semantic badge classes, defaults to answer; no side effects/errors. */
  function capabilityClass(capability?: AssistantCapability): string {
    if (capability === "CREATE_QUIZ") return "border-violet-200 bg-violet-50 text-violet-700";
    if (capability === "SUMMARIZE_DOCUMENT") return "border-blue-200 bg-blue-50 text-blue-700";
    if (capability === "NEEDS_CLARIFICATION") return "border-amber-200 bg-amber-50 text-amber-800";
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <header id="personal-ai-assistant" data-fixed-workspace className="flex shrink-0 flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="sr-only">
          <div className="mb-2 hidden items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-ptit-red md:inline-flex">
            <Sparkles className="h-3.5 w-3.5" /> AI cho PDF cá nhân
          </div>
          <h1 className="font-display text-lg font-extrabold tracking-tight text-slate-950 md:text-2xl">
            Hỏi đáp, tóm tắt & tạo Quiz
          </h1>
          <p className="mt-1 hidden max-w-2xl text-xs text-slate-500 lg:block">
            Chọn PDF ngay trong kho tài liệu cá nhân, sau đó nhập yêu cầu tự nhiên. Hệ thống tự nhận diện tác vụ và trả kết quả kèm nguồn.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToLibrary}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ptit-red px-4 py-2 text-sm font-bold text-white shadow-sm"
        >
          <BookOpen className="h-4 w-4" /> Quay lại kho tài liệu
        </button>
      </header>

      {error && (
        <div className="flex shrink-0 items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Đóng thông báo">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:grid-cols-[190px_minmax(0,1fr)_260px]">
        {activePanel && <button type="button" aria-label="Đóng bảng bên" onClick={() => setActivePanel(null)} className="absolute inset-0 z-10 bg-slate-950/30 xl:hidden" />}
        <nav aria-label="Lịch sử hội thoại" className={`${activePanel === "history" ? "absolute inset-y-0 left-0 z-20 flex w-[min(85%,280px)] shadow-xl" : "hidden"} min-h-0 min-w-0 flex-col border-r border-slate-200 bg-slate-50 p-3 xl:static xl:z-auto xl:flex xl:w-auto xl:shadow-none`}>
            <button type="button" aria-label="Đóng lịch sử hội thoại" onClick={() => setActivePanel(null)} className="mb-2 self-end rounded-lg p-1.5 text-slate-500 xl:hidden"><X className="h-4 w-4" /></button>
            <button
              type="button"
              disabled={sending || loading || creatingConversation}
              onClick={() => void createConversation().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Không thể tạo phiên mới."))}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-ptit-red px-3 text-sm font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> {creatingConversation ? "Đang tạo…" : "Phiên mới"}
            </button>
            <h2 className="mb-3 mt-6 px-2 text-xs font-bold uppercase tracking-wide text-slate-500">Lịch sử hội thoại</h2>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-busy={historyLoading}>
            {historyLoading ? <div role="status" className="space-y-3 px-2 py-3 text-sm text-slate-500"><p>Đang tải lịch sử hội thoại…</p><div aria-hidden="true" className="h-10 animate-pulse rounded-lg bg-slate-200/70" /><div aria-hidden="true" className="h-10 animate-pulse rounded-lg bg-slate-200/70" /></div> : <>
            {historyError && <div role="alert" className="rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-800"><p>{historyError}</p><button type="button" disabled={sending} onClick={() => setHistoryReload((value) => value + 1)} className="mt-2 font-semibold disabled:opacity-50">Thử tải lại lịch sử</button></div>}
            {conversations.length ? conversations.map((conversation) => (
              <button
                type="button"
                key={conversation.id}
                disabled={sending || loading}
                onClick={() => void switchConversation(conversation.id)}
                aria-current={activeConversation?.id === conversation.id ? "true" : undefined}
                className={`w-full rounded-xl border px-3 py-3 text-left text-xs disabled:opacity-60 ${
                  activeConversation?.id === conversation.id
                    ? "border-red-200 bg-white text-ptit-red"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <span className="line-clamp-2 break-words font-semibold leading-5">{conversation.title}</span>
                <span className="mt-1 block text-[11px] font-normal text-slate-500">{openingConversationId === conversation.id ? "Đang tải…" : new Date(conversation.updatedAt).toLocaleDateString("vi-VN")}</span>
              </button>
            )) : !historyError && <p className="px-2 py-3 text-xs leading-5 text-slate-500">Chưa có hội thoại nào. Chọn tài liệu và bắt đầu phiên mới.</p>}
            </>}
            </div>
        </nav>
        <section aria-label="Nội dung hỏi đáp" className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-3 py-2 sm:px-4">
            <p className="min-w-0 truncate text-sm font-bold text-slate-800">{activeConversation?.title ?? "Hội thoại mới"}</p>
            <div className="flex shrink-0 gap-1 xl:hidden"><button type="button" aria-label="Mở lịch sử hội thoại" onClick={() => setActivePanel("history")} className="rounded-lg border border-slate-200 p-2 text-slate-600"><ListChecks className="h-4 w-4" /></button><button type="button" aria-label="Mở nguồn tài liệu" onClick={() => setActivePanel("sources")} className="rounded-lg border border-slate-200 p-2 text-slate-600"><FileText className="h-4 w-4" /></button></div>
            <span className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 xl:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> {selectedDocumentIds.length} nguồn được cấp quyền
            </span>
          </div>

          <div ref={messagesScrollRef} role="log" aria-label="Tin nhắn hội thoại" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-gradient-to-b from-slate-50/70 to-white p-4 sm:p-6">
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">Đang tải phiên làm việc…</div>
            ) : !activeConversation || activeConversation.messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center py-6 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-ptit-red">
                  <Bot className="h-8 w-8" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900">Bạn muốn làm gì với tài liệu?</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Chỉ cần viết yêu cầu tự nhiên. Trợ lý sẽ chọn đúng chức năng và không truy cập ngoài những PDF bạn đã chọn.
                </p>
                <div className="mt-7 grid w-full gap-3 sm:grid-cols-3">
                  {SUGGESTIONS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        type="button"
                        key={item.title}
                        onClick={() => void sendMessage(item.prompt)}
                        className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm"
                      >
                        <Icon className="h-5 w-5 text-ptit-red" />
                        <strong className="mt-3 block text-sm text-slate-900">{item.title}</strong>
                        <span className="mt-1 block text-xs leading-5 text-slate-500">{item.prompt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              activeConversation.messages.map((item) => (
                <div key={item.id} className={`flex gap-3 ${item.role === "user" ? "justify-end" : "justify-start"}`}>
                  {item.role === "assistant" && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-ptit-red">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}
                  <div className={`max-w-3xl ${item.role === "user" ? "rounded-2xl rounded-tr-md bg-ptit-red px-4 py-3 text-white" : "space-y-3"}`}>
                    {item.role === "assistant" && item.capability && (
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${capabilityClass(item.capability)}`}>
                        {CAPABILITY_LABELS[item.capability]}
                      </span>
                    )}
                    <div className={item.role === "assistant" ? "rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-700 shadow-sm" : "text-sm leading-6"}>
                      {item.role === "assistant" ? <AssistantMessageContent text={item.content} /> : <p className="whitespace-pre-line">{item.content}</p>}
                      {item.citations && item.citations.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                          {item.citations.map((source, index) => (
                            <button
                              type="button"
                              key={`${item.id}-${source.documentId}-${source.pageNumber}-${index}`}
                              onClick={() => setCitation(source)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-ptit-red"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0" />
                              {item.citations && item.citations.length > 1 && <span className="max-w-48 truncate">{source.documentName}</span>}
                              <span className="shrink-0">Trang {source.pageNumber}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {item.status === "NEEDS_CLARIFICATION" && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                        <div className="grid gap-3 sm:grid-cols-3">
                          <label className="text-xs font-bold text-slate-700">
                            Số câu
                            <input className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2" defaultValue="15" />
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Phạm vi
                            <select className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2" defaultValue="all">
                              <option value="all">Toàn bộ tài liệu</option>
                              <option value="range">Chọn khoảng trang</option>
                            </select>
                          </label>
                          <label className="text-xs font-bold text-slate-700">
                            Độ khó
                            <select className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2" defaultValue="mixed">
                              <option value="mixed">Hỗn hợp</option>
                              <option value="easy">Dễ</option>
                              <option value="hard">Khó</option>
                            </select>
                          </label>
                        </div>
                        <button type="button" onClick={() => void sendMessage("Tạo 15 câu trắc nghiệm mức độ hỗn hợp từ toàn bộ tài liệu đã chọn.")} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-ptit-red px-4 text-xs font-bold text-white">
                          Tiếp tục <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}

                    {item.quizDraft && (
                      <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-violet-700"><ListChecks className="h-5 w-5" /></div>
                          <div className="flex-1">
                            <h3 className="font-bold text-slate-900">Bản nháp Quiz đã sẵn sàng</h3>
                            <p className="mt-1 text-xs text-slate-600">{item.quizDraft.questionCount} câu · {item.quizDraft.difficulty ?? "Hỗn hợp"} · REVIEW_REQUIRED</p>
                          </div>
                        </div>
                        <Link href="/review" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-ptit-red px-4 text-xs font-bold text-white">
                          Xem và duyệt Quiz <ChevronRight className="h-4 w-4" />
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-center gap-3 text-sm text-slate-500">
                <div className="h-8 w-8 animate-pulse rounded-full bg-red-100" />
                Đang nhận diện yêu cầu và đối chiếu nguồn…
              </div>
            )}
            {stopped && <p role="status" className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">Đã dừng chờ phản hồi. Máy chủ có thể vẫn xử lý; mở lại phiên để xem kết quả đã lưu.</p>}
            <div ref={messagesEndRef} />
          </div>

          <div className="shrink-0 border-t border-slate-200 bg-white p-3 sm:p-4">
            <div className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-slate-50 p-2 focus-within:border-red-300 focus-within:ring-2 focus-within:ring-red-100">
              <textarea
                value={message}
                onChange={(event) => { interactedRef.current = true; setMessage(event.target.value); }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void sendMessage();
                  }
                }}
                rows={2}
                maxLength={4000}
                className="min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
                placeholder="Hỏi, tóm tắt, tạo Quiz hoặc dán bộ câu hỏi để nhập…"
              />
              {sending ? <button type="button" onClick={stopResponse} aria-label="Dừng trả lời" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-red-700 px-3 text-sm font-bold text-white"><Square className="h-4 w-4" /> Dừng</button> : <button
                type="button"
                disabled={sending || loading || creatingConversation || !message.trim()}
                onClick={() => void sendMessage()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ptit-red text-white disabled:opacity-40"
                aria-label="Gửi yêu cầu"
              >
                <Send className="h-4 w-4" />
              </button>}
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-400">Quiz nhập từ văn bản chưa được kiểm chứng; kết quả từ PDF phải có citation.</p>
          </div>
        </section>

        <aside aria-label="Nguồn tài liệu" className={`${activePanel === "sources" ? "absolute inset-y-0 right-0 z-20 block w-[min(90%,320px)] shadow-xl" : "hidden"} min-h-0 overflow-y-auto border-l border-slate-200 bg-slate-50 p-4 xl:static xl:z-auto xl:block xl:w-auto xl:shadow-none`}>
          <button type="button" aria-label="Đóng nguồn tài liệu" onClick={() => setActivePanel(null)} className="mb-2 ml-auto block rounded-lg p-1.5 text-slate-500 xl:hidden"><X className="h-4 w-4" /></button>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Nguồn đang sử dụng</h2>
              <p className="text-xs text-slate-500">Chỉ Personal PDF của bạn</p>
            </div>
            <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-ptit-red">{selectedDocumentIds.length}/10</span>
          </div>
          <div className="relative mt-4">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs outline-none focus:border-red-300" placeholder="Tìm Personal PDF…" />
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => { interactedRef.current = true; setSelectedDocumentIds(readyDocuments.slice(0, 10).map((item) => item.id)); }} className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-[11px] font-semibold text-slate-600">Chọn tất cả</button>
            <button type="button" onClick={() => { interactedRef.current = true; setSelectedDocumentIds([]); }} className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-[11px] font-semibold text-slate-600">Bỏ chọn</button>
          </div>
          <div className="mt-4 space-y-2">
            {documentsLoading && <p role="status" className="text-xs text-slate-500">Đang tải nguồn tài liệu…</p>}
            {documentsError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"><p>{documentsError}</p><button type="button" onClick={() => setSourceReload((value) => value + 1)} className="mt-2 font-bold">Thử tải lại tài liệu</button></div>}
            {!documentsLoading && !documentsError && filteredDocuments.length === 0 && <p className="text-xs text-slate-500">{documents.length ? "Không tìm thấy tài liệu phù hợp." : "Chưa có PDF cá nhân. Hãy tải tài liệu lên từ kho."}</p>}
            {filteredDocuments.map((document) => {
              const selected = selectedDocumentIds.includes(document.id);
              const ready = document.status === "READY";
              return (
                <button
                  type="button"
                  key={document.id}
                  disabled={!ready}
                  onClick={() => toggleDocument(document)}
                  className={`flex w-full items-start gap-2 rounded-xl border p-3 text-left ${selected ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"} disabled:opacity-55`}
                >
                  {selected ? <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-ptit-red" /> : <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-xs text-slate-800">{document.title}</strong>
                    <span className="mt-1 block text-[11px] text-slate-500">{ready ? `${document.pageCount} trang · READY` : document.status}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={onBackToLibrary} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2.5 text-xs font-bold text-ptit-red">
            <Plus className="h-4 w-4" /> Tải thêm PDF
          </button>
        </aside>
      </div>

      {citation && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35" role="dialog" aria-modal="true" aria-label="Chi tiết trích dẫn">
          <button type="button" className="flex-1" onClick={() => setCitation(null)} aria-label="Đóng chi tiết trích dẫn" />
          <aside className="h-full w-full max-w-3xl overflow-y-auto bg-white px-4 pb-6 shadow-2xl sm:px-8">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white py-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-ptit-red">Nguồn trích dẫn</span>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900">Trang {citation.pageNumber}</h2>
                <p className="mt-2 break-words text-sm font-semibold leading-6 text-slate-600">{citation.documentName}</p>
              </div>
              <button type="button" onClick={() => setCitation(null)} className="rounded-lg border border-slate-200 p-2 text-slate-500" aria-label="Đóng"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-5">
              <CitationExcerpt text={citation.excerpt} />
            </div>
            {citation.sha256 && (
              <button type="button" onClick={() => { void navigator.clipboard.writeText(citation.sha256 ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} {copied ? "Đã sao chép mã đối chiếu" : "Sao chép mã đối chiếu"}
              </button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
