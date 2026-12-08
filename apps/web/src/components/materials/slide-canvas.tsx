"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type JSX, type PointerEvent } from "react";
import { Circle, Eraser, Eye, EyeOff, Highlighter, MousePointer2, PenLine, Redo2, Save, SlidersHorizontal, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { materialApi } from "@/lib/api-client";
import { normalizeSlidePoint, slideMarkPath, touchesSlideMark } from "@/lib/slide-annotation-geometry";
import { EMPTY_ANNOTATION_PAGE, SlideAnnotationStore } from "@/lib/slide-annotation-store";
import type { SlideMark, SlideMarkPoint, SlideMarkType, SlideTextLayer, TutorSelection, SlideSelectionBounds } from "@/types/material";
import { extractTutorSelection, normalizeSelectionText, slideHighlightOpacity, validSelectionBounds } from "@/lib/slide-tutor-selection";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { ErrorAlert } from "@/components/ui/error-states";

type Tool = "select" | SlideMarkType | "eraser";
interface Props {
  documentId: string; pageNumber: number; title: string; imageUrl: string | null;
  textLayer: SlideTextLayer | null; loading: boolean; error: string | null; onRetry: () => void;
  textLayerLoading: boolean; textLayerError: string | null;
  selection: TutorSelection | null; onTutorSelectionChange: (selection: TutorSelection | null) => void;
  onDocumentVersionChange: (version: number) => void;
}
interface Gesture { page: number; pointerId: number; mark: SlideMark; erased: Set<string> }
const TOOLS = [
  { id: "select", label: "Bôi đen / chọn chữ", Icon: MousePointer2 },
  { id: "ellipse", label: "Khoanh tròn", Icon: Circle },
  { id: "highlight", label: "Tô sáng", Icon: Highlighter },
  { id: "pen", label: "Bút vẽ", Icon: PenLine },
  { id: "eraser", label: "Tẩy", Icon: Eraser },
] as const;
const COLORS = ["#d71920", "#eab308", "#2563eb", "#16a34a", "#172033"];
const BUTTON = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40";

/** Args: normalized mark and source dimensions. Output: inert SVG shape with proportional stroke.
 * Input: Java-validated marks or bounded local draft. Errors/side effects: none. */
function MarkShape({ mark, width, height }: { mark: SlideMark; width: number; height: number }): JSX.Element {
  const a = mark.points[0], b = mark.points[mark.points.length - 1];
  const shared = { stroke: mark.color, strokeWidth: mark.width * width, opacity: mark.opacity };
  if (mark.type === "pen") return <path {...shared} d={slideMarkPath(mark.points, width, height)} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  const x = Math.min(a.x, b.x) * width, y = Math.min(a.y, b.y) * height;
  const w = Math.abs(b.x - a.x) * width, h = Math.abs(b.y - a.y) * height;
  if (mark.type === "highlight") return <rect x={x} y={y} width={w} height={h} fill={mark.color} opacity={Math.min(mark.opacity, slideHighlightOpacity(mark.color))} />;
  return <ellipse {...shared} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="none" />;
}

/** One authorized document's slide surface, toolbar, private marks and zoom.
 * Args: document/page/image/text-layer state and retry callback. Parent keys this component by owner+document.
 * Output: fixed toolbar with independently scrolling image and source-aligned SVG marks.
 * Errors: Java failures shown without losing local gestures; conflict requires explicit reload.
 * Selection props: controlled same-page untrusted query context; completed circles/highlights/native text notify the parent,
 * never call AI. Reports the Java annotation version (0 while unavailable); no guessed document version.
 * Switching pages preserves per-page drafts/history and serialized saves in the same store. */
export function SlideCanvas({ documentId, pageNumber, title, imageUrl, textLayer, loading, error, onRetry,
  textLayerLoading, textLayerError, selection, onTutorSelectionChange, onDocumentVersionChange }: Props): JSX.Element {
  const [store] = useState(() => new SlideAnnotationStore(documentId, materialApi));
  const snapshot = useCallback(() => store.get(pageNumber), [store, pageNumber]);
  const state = useSyncExternalStore(store.subscribe, snapshot, () => EMPTY_ANNOTATION_PAGE);
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(true);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState(COLORS[0]);
  const [lineWidth, setLineWidth] = useState(0.003);
  const [zoom, setZoom] = useState(100);
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 500 });
  const [naturalSize, setNaturalSize] = useState({ width: 842, height: 595 });
  const [draft, setDraft] = useState<{ page: number; mark: SlideMark } | null>(null);
  const [erased, setErased] = useState<{ page: number; ids: Set<string> } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const textSurface = useRef<SVGSVGElement>(null);
  const width = textLayer?.pageWidth ?? naturalSize.width;
  const height = textLayer?.pageHeight ?? naturalSize.height;
  const fitWidth = Math.max(1, Math.min(viewportSize.width - 32, (viewportSize.height - 32) * width / height));
  const displayWidth = fitWidth * zoom / 100;
  const ready = !!imageUrl && !loading && !error;
  const canDraw = ready && state.loaded && !state.blocked;
  const drawing = open && tool !== "select" && canDraw;

  /** Input: active page. Output: load that page's private marks, independently of image/Tutor. Errors: store state. */
  useEffect(() => { void store.load(pageNumber); }, [store, pageNumber]);

  /** Input: current Java-owned version/marks. Output: version notification and removal of stale or erased unsent context.
   * No AI request or automatic selection of stored marks; errors leave the normal Viewer usable. */
  useEffect(() => {
    onDocumentVersionChange(state.loaded ? state.documentVersion : 0);
    if (selection && selection.documentId === documentId && selection.pageNumber === pageNumber && state.loaded
      && (state.blocked || selection.documentVersion !== state.documentVersion || (selection.markId && !state.marks.some((mark) => mark.id === selection.markId)))) {
      onTutorSelectionChange(null);
    }
  }, [state.loaded, state.blocked, state.documentVersion, state.marks, documentId, pageNumber, selection, onTutorSelectionChange, onDocumentVersionChange]);

  /** Args: completed same-page ellipse/highlight context. Output: preview from authorized text, loading/empty/error.
   * No OCR or AI call; the parent rejects results belonging to an old page/document/version. */
  const publishRegion = useCallback((next: TutorSelection): void => {
    if (next.kind === "text") return;
    const result = extractTutorSelection(textLayer, next.bounds, next.kind, pageNumber);
    onTutorSelectionChange({ ...next, text: result.text, state: result.state === "unavailable"
      ? textLayerLoading && !textLayerError ? "loading" : "error" : result.state });
  }, [textLayer, textLayerLoading, textLayerError, pageNumber, onTutorSelectionChange]);

  /** Input: completion of a delayed text-layer request. Output: resolves only the still-current loading selection. */
  useEffect(() => {
    if (selection?.state === "loading" && selection.documentId === documentId && selection.pageNumber === pageNumber
      && selection.documentVersion === state.documentVersion && (textLayer?.pageNumber === pageNumber || !textLayerLoading)) publishRegion(selection);
  }, [selection, documentId, pageNumber, state.documentVersion, textLayer, textLayerLoading, publishRegion]);

  /** Input: native mouse/keyboard text selection wholly inside this page's SVG text layer.
   * Output: debounced text context with normalized client rects, without changing prompt/annotations or sending AI.
   * Errors: unavailable version/layer, collapsed/outside-page selections and invalid geometry are ignored. */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const capture = (): void => {
      const surface = textSurface.current, selected = window.getSelection();
      if ((open && tool !== "select") || !surface || !selected || selected.isCollapsed || !selected.rangeCount || !state.loaded || state.blocked || state.documentVersion < 1
        || !textLayer || textLayer.pageNumber !== pageNumber) return;
      const range = selected.getRangeAt(0);
      if (!surface.contains(range.startContainer) || !surface.contains(range.endContainer)) return;
      const text = normalizeSelectionText(selected.toString());
      if (!text) return;
      const page = surface.getBoundingClientRect();
      if (!page.width || !page.height) return;
      const rects: SlideSelectionBounds[] = Array.from(range.getClientRects()).map((rect) => {
        const x = Math.max(0, Math.min(1, (rect.left - page.left) / page.width));
        const y = Math.max(0, Math.min(1, (rect.top - page.top) / page.height));
        return { x, y, width: Math.max(0, Math.min(1 - x, rect.width / page.width)), height: Math.max(0, Math.min(1 - y, rect.height / page.height)) };
      }).filter(validSelectionBounds);
      if (!rects.length) return;
      const x = Math.min(...rects.map((rect) => rect.x)), y = Math.min(...rects.map((rect) => rect.y));
      const bounds = { x, y, width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x, height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y };
      onTutorSelectionChange({ selectionId: crypto.randomUUID(), documentId, documentVersion: state.documentVersion,
        pageNumber, kind: "text", bounds, rects, text, state: "ready" });
    };
    const changed = (): void => { clearTimeout(timer); timer = setTimeout(capture, 120); };
    window.document.addEventListener("selectionchange", changed);
    return () => { clearTimeout(timer); window.document.removeEventListener("selectionchange", changed); };
  }, [documentId, pageNumber, textLayer, state.loaded, state.blocked, state.documentVersion, onTutorSelectionChange, open, tool]);

  /** Input: document workspace lifetime. Output: flush on route departure and warn before an unsafe browser unload. */
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent): void => {
      if (store.hasUnsavedChanges()) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => { window.removeEventListener("beforeunload", beforeUnload); store.flush(); };
  }, [store]);

  /** Input: available viewport including tool/Tutor/sidebar changes. Output: fitted size; zoom stays proportional. */
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setViewportSize({ width: rect.width, height: rect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /** Args: a tool id. Output: switch tool, reveal marks for drawing, cancel incomplete gesture. Errors: none. */
  function chooseTool(next: Tool): void {
    gesture.current = null; setDraft(null); setErased(null); setTool(next);
    if (next !== "select") setVisible(true);
  }

  /** Args: SVG pointer event. Output: normalized point or null for unavailable image. Errors: none. */
  function point(event: PointerEvent<SVGSVGElement>): SlideMarkPoint | null {
    return normalizeSlidePoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
  }

  /** Args: current pointer, ongoing eraser gesture and canvas width. Output: update erased IDs only until pointer-up. */
  function eraseAt(position: SlideMarkPoint, current: Gesture, screenWidth: number): void {
    for (const mark of state.marks) {
      if (touchesSlideMark(mark, position, width / height, 10 / Math.max(1, screenWidth))) current.erased.add(mark.id);
    }
    setErased({ page: pageNumber, ids: new Set(current.erased) });
  }

  /** Args: primary pointer-down. Output: capture a bounded gesture; no API request or history entry yet. */
  function start(event: PointerEvent<SVGSVGElement>): void {
    if (!drawing || event.button !== 0 || !event.isPrimary) return;
    const position = point(event);
    if (!position) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.parentElement?.focus({ preventScroll: true });
    const current: Gesture = { page: pageNumber, pointerId: event.pointerId, erased: new Set(), mark: {
      id: crypto.randomUUID(), type: tool === "eraser" ? "pen" : tool as SlideMarkType,
      color: tool === "highlight" && color === COLORS[0] ? COLORS[1] : color,
      width: lineWidth, opacity: tool === "highlight" ? slideHighlightOpacity(color === COLORS[0] ? COLORS[1] : color) : 1, points: [position, position],
    } };
    gesture.current = current;
    if (tool === "eraser") eraseAt(position, current, event.currentTarget.getBoundingClientRect().width);
    else setDraft({ page: pageNumber, mark: current.mark });
  }

  /** Args: captured pointer movement. Output: source-normalized preview; bounded to 1,000 points/pen stroke. */
  function move(event: PointerEvent<SVGSVGElement>): void {
    const current = gesture.current;
    if (!current || current.page !== pageNumber || current.pointerId !== event.pointerId) return;
    const position = point(event);
    if (!position) return;
    if (tool === "eraser") { eraseAt(position, current, event.currentTarget.getBoundingClientRect().width); return; }
    const points = current.mark.points;
    current.mark = { ...current.mark, points: current.mark.type === "pen"
      ? points.length < 1000 ? [...points, position] : [...points.slice(0, -1), position]
      : [points[0], position] };
    setDraft({ page: pageNumber, mark: current.mark });
  }

  /** Args: pointer-up/cancel. Output: one undoable completed gesture, or discard on cancel/page change.
   * No zero-size shapes or incomplete strokes are saved. Errors: limits/API errors belong to the store. */
  function finish(event: PointerEvent<SVGSVGElement>): void {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null; setDraft(null); setErased(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (current.page !== pageNumber || event.type === "pointercancel") return;
    if (tool === "eraser") {
      if (current.erased.size) store.commit(pageNumber, state.marks.filter((mark) => !current.erased.has(mark.id)));
      return;
    }
    const first = current.mark.points[0], last = current.mark.points[current.mark.points.length - 1];
    if (current.mark.type !== "pen" && (Math.abs(first.x - last.x) < .002 || Math.abs(first.y - last.y) < .002)) return;
    if (current.mark.type === "pen" && current.mark.points.every((p) => p.x === first.x && p.y === first.y)) return;
    store.commit(pageNumber, [...state.marks, current.mark]);
    if (current.mark.type !== "pen" && store.get(pageNumber).marks.some((mark) => mark.id === current.mark.id)) {
      publishRegion({ selectionId: current.mark.id, markId: current.mark.id, documentId, documentVersion: state.documentVersion,
        pageNumber, kind: current.mark.type, bounds: { x: Math.min(first.x, last.x), y: Math.min(first.y, last.y),
          width: Math.abs(last.x - first.x), height: Math.abs(last.y - first.y) }, text: "", state: "loading" });
    }
  }

  /** No args. Output: explicitly confirmed discard/reload of this page only. Errors: shown by store. */
  function reload(): void {
    if (state.dirty && !window.confirm("Bỏ các nét chưa lưu của trang này và tải lại bản đã lưu?")) return;
    chooseTool("select"); void store.load(pageNumber, true);
  }

  return <section className="flex h-[min(76dvh,850px)] min-h-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Trình xem slide">
    <div className="z-20 shrink-0 border-b border-slate-200 bg-white p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-expanded={open} aria-controls="slide-mark-toolbar" onClick={() => { chooseTool("select"); setOpen(!open); }} className={`${BUTTON} ${open ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 text-slate-700"}`}><SlidersHorizontal className="h-4 w-4" />Công cụ đánh dấu</button>
        <button type="button" aria-pressed={visible} onClick={() => { chooseTool("select"); setVisible(!visible); }} className={`${BUTTON} border-slate-200 text-slate-700`}>{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{visible ? "Ẩn đánh dấu" : "Hiện đánh dấu"}</button>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" aria-label="Thu nhỏ slide" disabled={zoom <= 50} onClick={() => setZoom(Math.max(50, zoom - 25))} className={`${BUTTON} border-slate-200`}><ZoomOut className="h-4 w-4" /></button>
          <button type="button" title="Vừa khung" onClick={() => setZoom(100)} className={`${BUTTON} min-w-16 border-slate-200 tabular-nums`}>{zoom}%</button>
          <button type="button" aria-label="Phóng to slide" disabled={zoom >= 250} onClick={() => setZoom(Math.min(250, zoom + 25))} className={`${BUTTON} border-slate-200`}><ZoomIn className="h-4 w-4" /></button>
        </div>
      </div>
      {open && <div id="slide-mark-toolbar" role="toolbar" aria-label="Công cụ đánh dấu slide" className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
        {TOOLS.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={tool === id} disabled={id !== "select" && !canDraw} onClick={() => chooseTool(id)} className={`${BUTTON} ${tool === id ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 text-slate-600"}`}><Icon className="h-4 w-4" />{label}</button>)}
        <label className="flex items-center gap-1 text-xs text-slate-600">Màu<input type="color" aria-label="Màu đánh dấu" value={color} onChange={(event) => setColor(event.target.value)} className="h-8 w-9 cursor-pointer rounded border border-slate-200" /></label>
        <label className="flex items-center gap-1 text-xs text-slate-600">Nét<select aria-label="Độ dày nét" value={lineWidth} onChange={(event) => setLineWidth(Number(event.target.value))} className="h-9 rounded-lg border border-slate-200 px-1"><option value={0.0015}>Mảnh</option><option value={0.003}>Vừa</option><option value={0.006}>Đậm</option></select></label>
        <button type="button" title="Hoàn tác" aria-label="Hoàn tác đánh dấu" disabled={!state.past.length || state.blocked} onClick={() => store.history(pageNumber, "undo")} className={`${BUTTON} border-slate-200`}><Undo2 className="h-4 w-4" /></button>
        <button type="button" title="Làm lại" aria-label="Làm lại đánh dấu" disabled={!state.future.length || state.blocked} onClick={() => store.history(pageNumber, "redo")} className={`${BUTTON} border-slate-200`}><Redo2 className="h-4 w-4" /></button>
        <button type="button" aria-label="Xóa đánh dấu trang này" disabled={!state.marks.length || state.blocked} onClick={() => { if (window.confirm("Xóa toàn bộ đánh dấu của riêng bạn trên trang này?")) store.commit(pageNumber, []); }} className={`${BUTTON} border-slate-200 text-red-700`}><Trash2 className="h-4 w-4" /></button>
        <button type="button" disabled={!state.dirty || state.saving || state.blocked} onClick={() => { void store.save(pageNumber); }} className={`${BUTTON} border-slate-200`}><Save className="h-4 w-4" />Lưu</button>
      </div>}
      <div role="status" className="mt-2 text-[11px] text-slate-500">{state.error ? "Đánh dấu chưa được đồng bộ" : state.loading ? "Đang tải đánh dấu..." : state.saving ? "Đang lưu đánh dấu..." : state.dirty ? "Chưa lưu thay đổi" : "Đã đồng bộ đánh dấu"}</div>
      {state.error && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-700"><span>{state.error}</span><button type="button" disabled={state.saving} onClick={state.blocked || !state.loaded ? reload : () => { void store.save(pageNumber); }} className="font-bold underline">{state.blocked || !state.loaded ? "Tải lại bản đã lưu" : "Thử lưu lại"}</button></div>}
    </div>
    <div ref={viewport} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-slate-100" data-testid="slide-canvas-scroll">
      {!ready ? <div className="flex h-full min-h-64 items-center justify-center p-4">{error ? <div className="space-y-3"><ErrorAlert message={error} /><button type="button" onClick={onRetry} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white">Thử hiển thị lại</button></div> : <LoadingSpinner size="lg" text={`Đang hiển thị slide ${pageNumber}...`} />}</div>
        : <div className="flex min-h-full min-w-full items-center justify-center p-4" style={{ width: Math.max(viewportSize.width, displayWidth + 32) }}>
          <div className="relative shrink-0 bg-white shadow-lg" style={{ width: displayWidth }} tabIndex={0} aria-label={`Trang ${pageNumber}, có thể chọn và sao chép chữ`}
            onKeyDown={(event) => {
              if (event.key === "Escape") chooseTool("select");
              if (open && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); store.history(pageNumber, event.shiftKey ? "redo" : "undo"); }
            }}>
            <img src={imageUrl ?? ""} alt={`Trang ${pageNumber}: ${title}`} draggable={false} className="block h-auto w-full" onLoad={(event) => setNaturalSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
            {textLayer?.pageNumber === pageNumber && <svg ref={textSurface} className="absolute inset-0 h-full w-full overflow-hidden [&_text::selection]:bg-yellow-300/20" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-label="Lớp chữ có thể bôi đen">
              {textLayer.items.map((item, index) => <text key={`${index}-${item.x}-${item.y}`} x={item.x} y={item.y + item.height} fontSize={Math.max(1, item.height)} textLength={Math.max(1, item.width)} lengthAdjust="spacingAndGlyphs" fill="rgba(0,0,0,0.001)" style={{ userSelect: "text", cursor: "text" }}>{item.text}</text>)}
            </svg>}
            <svg data-testid="slide-mark-overlay" className="absolute inset-0 h-full w-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-label={drawing ? "Vùng vẽ đánh dấu slide" : "Đánh dấu cá nhân trên slide"}
              style={{ pointerEvents: drawing ? "auto" : "none", touchAction: drawing ? "none" : "auto", cursor: tool === "eraser" ? "cell" : "crosshair" }}
              onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}>
              {visible && state.marks.filter((mark) => !(erased?.page === pageNumber && erased.ids.has(mark.id))).map((mark) => <g key={mark.id} data-mark-id={mark.id}><MarkShape mark={mark} width={width} height={height} /></g>)}
              {visible && draft?.page === pageNumber && <MarkShape mark={draft.mark} width={width} height={height} />}
            </svg>
          </div>
        </div>}
    </div>
  </section>;
}
