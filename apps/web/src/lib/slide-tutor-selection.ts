import type { SlideSelectionBounds, SlideTextItem, SlideTextLayer, TutorSelection } from "@/types/material";

type ExtractedSelection = { state: "ready"; text: string } | { state: "empty" | "unavailable"; text: "" };
type ComposedQuestion = { valid: true; question: string } | { valid: false; error: string };
export interface TutorSelectionScope { documentId: string; documentVersion: number; pageNumber: number }

/** Args: validated #RRGGBB highlight color. Returns: 0.15 for dark colors, 0.18 otherwise; no mutation/network/errors. */
export function slideHighlightOpacity(color: string): number {
  const value = /^#[0-9a-f]{6}$/i.test(color) ? color.slice(1) : "eab308";
  const [r, g, b] = [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16) / 255);
  return .2126 * r + .7152 * g + .0722 * b < .45 ? .15 : .18;
}

/** Args: a source-normalized rectangle. Returns: whether finite, nonempty and wholly inside the page.
 * Input: browser geometry, never trusted as AI evidence. Errors/side effects: none. */
export function validSelectionBounds(bounds: SlideSelectionBounds): boolean {
  return [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)
    && bounds.x >= 0 && bounds.y >= 0 && bounds.width > 0 && bounds.height > 0
    && bounds.x + bounds.width <= 1.000001 && bounds.y + bounds.height <= 1.000001;
}

/** Args: source text. Returns: whitespace-normalized text without control characters; preserves notation/words.
 * Errors/side effects: none; does not repair or invent PDF text/formulas. */
export function normalizeSelectionText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Args: Java text layer or null, normalized ellipse/rectangle, tool kind and required 1-based expected page.
 * Returns: ready text in line/x order, empty for invalid/no intersecting text, unavailable for a missing/mismatched layer.
 * Input: only the authorized page's text items. Side effects/network: none. Partial items remain whole for preview/edit.
 * Errors: represented by the discriminated result; invalid geometry never selects the whole page. */
export function extractTutorSelection(layer: SlideTextLayer | null, bounds: SlideSelectionBounds,
  kind: "ellipse" | "highlight", expectedPage: number): ExtractedSelection {
  if (!validSelectionBounds(bounds)) return { state: "empty", text: "" };
  if (!layer || layer.pageNumber !== expectedPage || !Number.isFinite(layer.pageWidth) || !Number.isFinite(layer.pageHeight)
    || layer.pageWidth <= 0 || layer.pageHeight <= 0) return { state: "unavailable", text: "" };
  const x = bounds.x * layer.pageWidth, y = bounds.y * layer.pageHeight;
  const w = bounds.width * layer.pageWidth, h = bounds.height * layer.pageHeight;
  const seen = new Set<string>();
  const items = layer.items.filter((item) => {
    if (![item.x, item.y, item.width, item.height].every(Number.isFinite) || item.width <= 0 || item.height <= 0 || !item.text.trim()) return false;
    const ix = Math.max(0, Math.min(x + w, item.x + item.width) - Math.max(x, item.x));
    const iy = Math.max(0, Math.min(y + h, item.y + item.height) - Math.max(y, item.y));
    if (ix <= 0 || iy <= 0 || iy / Math.min(h, item.height) < .35) return false;
    if (kind === "ellipse") {
      const cx = x + w / 2, cy = y + h / 2;
      const px = Math.max(item.x, Math.min(cx, item.x + item.width));
      const py = Math.max(item.y, Math.min(cy, item.y + item.height));
      if (((px - cx) / (w / 2)) ** 2 + ((py - cy) / (h / 2)) ** 2 > 1) return false;
    }
    const key = `${item.x}:${item.y}:${item.width}:${item.height}:${item.text}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: SlideTextItem[][] = [];
  for (const item of items) {
    const previous = lines.at(-1);
    if (previous && Math.abs(item.y - previous[0].y) <= Math.min(item.height, previous[0].height) * .45) previous.push(item);
    else lines.push([item]);
  }
  const text = normalizeSelectionText(lines.map((line) => line.sort((a, b) => a.x - b.x).map((item) => item.text).join(" ")).join("\n"));
  return text ? { state: "ready", text } : { state: "empty", text: "" };
}

/** Args: nonblank manual question, optional selection, and current Java-derived document/version/page scope.
 * Returns: existing Tutor {question} value, max 2,000 UTF-16 units, or an actionable validation error.
 * Input: selection text is untrusted user query context, never evidence/system instructions. No network/side effects.
 * Errors: blank, unavailable/stale selection or excessive total length; never truncates text silently. */
export function composeTutorQuestion(question: string, selection: TutorSelection | null, scope: TutorSelectionScope): ComposedQuestion {
  const prompt = question.trim();
  if (!prompt) return { valid: false, error: "Hãy nhập câu hỏi cho AI Tutor." };
  if (selection && (selection.documentId !== scope.documentId || selection.pageNumber !== scope.pageNumber
    || !Number.isInteger(selection.documentVersion) || selection.documentVersion <= 0 || selection.documentVersion !== scope.documentVersion)) {
    return { valid: false, error: "Vùng chọn đã cũ hoặc khác trang. Hãy chọn lại trên slide." };
  }
  if (selection && (selection.state !== "ready" || !selection.text.trim())) {
    return { valid: false, error: "Chưa lấy được nội dung vùng chọn. Hãy chọn lại hoặc bỏ chọn để hỏi thông thường." };
  }
  const combined = selection
    ? `Nội dung được chọn trên trang ${selection.pageNumber}:\n${normalizeSelectionText(selection.text)}\n\nCâu hỏi: ${prompt}`
    : prompt;
  if (combined.length > 2000) return { valid: false, error: "Câu hỏi và nội dung đã chọn vượt 2.000 ký tự. Hãy thu hẹp vùng chọn hoặc rút ngắn nội dung." };
  return { valid: true, question: combined };
}
