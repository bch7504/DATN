"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, ExternalLink } from "lucide-react";
import { AssistantMessageContent } from "@/components/personal-documents/assistant-message-content";

/** Render the authorized excerpt only while expanded, especially for long pages with tables. */
export function SourceExcerpt({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="group/excerpt min-w-0" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 text-sm font-semibold text-slate-700 hover:text-red-700 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 group-open/excerpt:rotate-180" aria-hidden />
        <span className="group-open/excerpt:hidden">Xem đoạn trích</span>
        <span className="hidden group-open/excerpt:inline">Thu gọn đoạn trích</span>
      </summary>
      {open && <div className="mt-2 max-h-80 overflow-auto rounded-lg border border-slate-200 bg-white p-3 text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">
        <AssistantMessageContent text={text} />
      </div>}
    </details>
  );
}

interface SourceProps {
  documentName?: string;
  pageNumber?: number;
  excerpt?: string;
  label?: string;
  href?: string;
}

/** Only show document navigation when the caller supplies a viewer for the current role. */
export function SourceCitation({ documentName, pageNumber, excerpt, label = "Nguồn ôn tập", href }: SourceProps) {
  return (
    <div className="min-w-0 space-y-1 border-t border-slate-200 pt-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-2 font-semibold text-slate-700">
          <BookOpen className="size-4 shrink-0" aria-hidden />
          <span className="[overflow-wrap:anywhere]">
            {label}{documentName && " · " + documentName}{pageNumber != null && " · Trang " + pageNumber}
          </span>
        </span>
        {href && (
          <Link href={href} target="_blank" rel="noopener noreferrer" prefetch={false} className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline">
            Mở tài liệu <ExternalLink className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      {excerpt?.trim() && <SourceExcerpt text={excerpt} />}
    </div>
  );
}
