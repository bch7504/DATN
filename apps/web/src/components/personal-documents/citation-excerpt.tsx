import type { ReactElement } from "react";
import { AssistantMessageContent } from "./assistant-message-content";

// Curated Vietnamese words only; arbitrary ASCII variables and unknown fragments are not joined.
const DISPLAY_WORDS = [
  "chương", "hệ", "đếm", "giới", "thiệu", "thập", "phân", "nhị", "bát", "lục",
  "của", "là", "chỉ", "nên", "rất", "dễ", "thể", "hiện", "bằng", "các", "thiết", "bị",
  "điện", "máy", "tính", "và", "thống", "đều", "trên", "cơ", "sở", "hoạt", "động",
  "trạng", "thái", "đó", "được", "ngôn", "ngữ", "mạch", "toán", "đại", "ưu", "nhược",
  "điểm", "biểu", "diễn", "dài", "thời", "viết", "đọc", "trọng", "số", "tương", "ứng",
  "một", "những", "nhiều", "người", "thường", "nghĩ", "đến", "với", "chữ", "ký", "hiệu",
  "từ", "được", "lấy", "gốc", "nhưng", "thực", "tế", "nguyên", "dương", "bất", "kỳ",
  "nào", "cũng", "sử", "dụng", "rộng", "rãi", "thay", "thế", "nghiên", "cứu", "cách",
  "chuyển", "đổi", "giữa", "dấu", "tính", "chất", "quan", "trọng", "dãy", "tự", "giá", "trị",
  "vị", "trí", "mỗi", "này", "tăng", "dần", "phải", "trái", "gọi", "bất", "kỳ", "bằng",
  "độ", "có", "không", "nhận", "thành", "lượng", "nhất", "nhỏ", "lớn", "phần", "âm",
  "tài", "liệu", "nội", "dung", "định", "nghĩa", "khái", "niệm", "mô", "phỏng", "thức",
  "cứ", "đặc", "chức", "năng", "loại", "chính", "tổ", "hợp", "tuần", "trình", "bày",
  "đầu", "vào", "ổn", "cấu", "trúc", "trong", "xét", "phụ", "thuộc", "tín", "dùng",
  "để", "phương", "pháp", "hàm", "bảng", "kiểm", "tra", "giải", "mã", "cổng", "nhị",
];
const SPLIT_WORD = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...new Set(DISPLAY_WORDS)]
  .sort((left, right) => right.length - left.length).map((word) => [...word].join("[ \\t]*")).join("|")})(?![\\p{L}\\p{N}_])`, "giu");

/** Args: raw authorized PDF excerpt. Output: display-only text with known split syllables joined,
 * layout line breaks reflowed, two legacy Symbol glyphs mapped, and a confirmed whole-block duplicate removed.
 * Only spaces inside allowlisted words are removed; missing letters/formula structure are never generated.
 * Errors: none. The caller retains the original excerpt separately for inspection. */
export function cleanExcerptText(text: string): string {
  let normalized = text.normalize("NFC").replace(/\s+/gu, " ").trim();
  // Require a long exact repeat; PTIT is ignored only when it occurs at the duplicated page boundary.
  if (normalized.length >= 320) {
    const prefix = normalized.slice(0, 80);
    let boundary = normalized.indexOf(prefix, 160);
    while (boundary !== -1) {
      const first = normalized.slice(0, boundary).trim().replace(/(?:\s*PTIT)+$/u, "").trim();
      const second = normalized.slice(boundary).trim().replace(/(?:\s*PTIT)+$/u, "").trim();
      if (first === second) { normalized = first; break; }
      boundary = normalized.indexOf(prefix, boundary + 1);
    }
  }
  return normalized.replace(SPLIT_WORD, (word: string) => word.replace(/[ \t]/g, ""))
    .replace(/\uF02D/g, "−").replace(/\uF0AE/g, "→");
}

/** Args: required raw PDF excerpt. Input: text already authorized by Java, possibly with layout whitespace.
 * Output: readable groups of up to three sentences after conservative display cleanup.
 * No factual rewriting; original text is retained by CitationExcerpt. Errors: none; blank text returns []. */
export function excerptParagraphs(text: string): string[] {
  const blocks = [cleanExcerptText(text)];
  const paragraphs: string[] = [];
  for (const block of blocks) {
    const normalized = block.replace(/\s+/gu, " ").trim();
    if (!normalized) continue;
    const sentences = normalized.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
    let paragraph = "";
    let sentenceCount = 0;
    for (const sentence of sentences) {
      if (paragraph && (paragraph.length + sentence.length > 420 || sentenceCount >= 3)) {
        paragraphs.push(paragraph);
        paragraph = "";
        sentenceCount = 0;
      }
      paragraph += `${paragraph ? " " : ""}${sentence}`;
      sentenceCount++;
    }
    if (paragraph) paragraphs.push(paragraph);
  }
  return paragraphs;
}

/** Args: required authorized excerpt string. Output: cleaned readable quote plus expandable verbatim text.
 * Original text remains intact; model/PDF HTML stays escaped. Errors: empty excerpt shows an explicit message. */
export function CitationExcerpt({ text }: { text: string }): ReactElement {
  // Preserve Markdown line boundaries and formula whitespace instead of reflowing structured sources.
  const structured = /^\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\||\x60{3})|\*\*|__|\$|\\[[(]|^.*\|.*\r?\n\s*:?-+:?\s*\|/m.test(text);
  const display = structured ? text : excerptParagraphs(text).join("\n\n");
  const startsMidSentence = !structured && /^\p{Ll}/u.test(display);
  const endsMidSentence = !structured && !!display && !/[.!?…]$/u.test(display);
  const visible = `${startsMidSentence ? "… " : ""}${display}${endsMidSentence ? " …" : ""}`;
  return <div className="space-y-5">
    <blockquote aria-label="Đoạn trích từ tài liệu" className="min-w-0 overflow-x-auto [overflow-wrap:anywhere] space-y-5 rounded-2xl border border-slate-200 bg-white p-4 font-sans text-base font-normal leading-8 tracking-normal text-slate-800 sm:p-6">
      {visible.trim() ? <AssistantMessageContent text={visible} /> : <p className="text-slate-500">Nguồn này chưa có đoạn trích văn bản.</p>}
    </blockquote>
    <p className="text-xs leading-5 text-slate-500">Bạn có thể đối chiếu nội dung trên với bản trích xuất gốc bên dưới.</p>
    <details className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">Văn bản trích xuất gốc</summary>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-600">{text}</p>
    </details>
  </div>;
}
