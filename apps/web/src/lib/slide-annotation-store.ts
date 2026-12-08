import type { PageAnnotations, SavePageAnnotations, SlideMark } from "@/types/material";

export interface SlideAnnotationApi {
  getPageAnnotations(documentId: string, page: number): Promise<PageAnnotations>;
  savePageAnnotations(documentId: string, page: number, body: SavePageAnnotations): Promise<PageAnnotations>;
}
export interface AnnotationPageState {
  loaded: boolean; loading: boolean; saving: boolean; dirty: boolean; blocked: boolean;
  documentVersion: number; revision: number; marks: SlideMark[];
  past: SlideMark[][]; future: SlideMark[][]; savedSignature: string; error: string | null;
}
export const EMPTY_ANNOTATION_PAGE: AnnotationPageState = {
  loaded: false, loading: true, saving: false, dirty: false, blocked: false,
  documentVersion: 0, revision: 0, marks: [], past: [], future: [], savedSignature: "[]", error: null,
};

/** One mounted owner's document workspace. All coordinates are source-normalized.
 * Args: authorized document id and typed Java API adapter. Input: browser interaction.
 * Output: observable page snapshots; saves are serialized per page and retain drafts on error.
 * Errors: API failures are exposed in snapshots; no mutation is blindly replayed after conflict.
 * No browser storage, document bytes, AI call or learning event is involved. */
export class SlideAnnotationStore {
  private readonly pages = new Map<number, AnnotationPageState>();
  private readonly listeners = new Set<() => void>();
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  /** Args: document id, Java API. Output: empty isolated store. Errors/side effects: none. */
  constructor(private readonly documentId: string, private readonly api: SlideAnnotationApi) { }

  /** Args: snapshot listener. Output: unsubscribe callback; no fetch or errors. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /** Args: one-based page. Output: stable page snapshot until the next update. Errors: none. */
  get(page: number): AnnotationPageState { return this.pages.get(page) ?? EMPTY_ANNOTATION_PAGE; }

  /** Args: page, replacement snapshot. Output: void; notifies subscribed React views. Errors: none. */
  private update(page: number, state: AnnotationPageState): void {
    this.pages.set(page, state);
    this.listeners.forEach((listener) => listener());
  }

  /** Args: page and explicit discard/reload flag (default false).
   * Input: currently authorized Java scope. Output: Promise<void>, loaded snapshot or visible error.
   * Does not overwrite local edits with a delayed GET. Caller confirms discard before force=true. */
  async load(page: number, force = false): Promise<void> {
    const previous = this.pages.get(page);
    if (previous && !force) return;
    if (previous?.saving) return;
    const loading = { ...EMPTY_ANNOTATION_PAGE };
    this.update(page, loading);
    try {
      const result = await this.api.getPageAnnotations(this.documentId, page);
      if (this.get(page) !== loading) return;
      this.update(page, { ...loading, loaded: true, loading: false,
        documentVersion: result.documentVersion, revision: result.revision,
        marks: result.marks, savedSignature: JSON.stringify(result.marks) });
    } catch (error: unknown) {
      if (this.get(page) === loading) this.update(page, { ...loading, loading: false,
        error: error instanceof Error ? error.message : "Không thể tải đánh dấu của trang." });
    }
  }

  /** Args: page, complete mark list. Output: void; adds one undo step and debounces a save.
   * Errors: bounds limit is shown without changing marks. Input must be UI-produced normalized marks. */
  commit(page: number, marks: SlideMark[]): void {
    const state = this.get(page);
    if (!state.loaded || state.blocked) return;
    if (marks.length > 200 || marks.reduce((count, mark) => count + mark.points.length, 0) > 20_000) {
      this.update(page, { ...state, error: "Trang đã đạt giới hạn đánh dấu. Hãy xóa bớt trước khi vẽ thêm." });
      return;
    }
    this.change(page, { ...state, marks, past: [...state.past, state.marks].slice(-30), future: [], error: null });
  }

  /** Args: page and undo/redo direction. Output: void; restores a snapshot and schedules persistence.
   * Errors: unavailable history or blocked scope is a no-op. */
  history(page: number, direction: "undo" | "redo"): void {
    const state = this.get(page);
    if (!state.loaded || state.blocked) return;
    const source = direction === "undo" ? state.past : state.future;
    if (!source.length) return;
    this.change(page, { ...state, marks: source[source.length - 1], error: null,
      past: direction === "undo" ? state.past.slice(0, -1) : [...state.past, state.marks].slice(-30),
      future: direction === "redo" ? state.future.slice(0, -1) : [...state.future, state.marks].slice(-30) });
  }

  /** Args: page and edited snapshot. Output: void; serializes equality and saves after 700ms.
   * Errors: none. No request per pointer-move; callers commit complete gestures only. */
  private change(page: number, state: AnnotationPageState): void {
    this.update(page, { ...state, dirty: JSON.stringify(state.marks) !== state.savedSignature });
    const timer = this.timers.get(page);
    if (timer) clearTimeout(timer);
    this.timers.set(page, setTimeout(() => { this.timers.delete(page); void this.save(page); }, 700));
  }

  /** Args: page. Input: loaded dirty page and last server revision.
   * Output: Promise<void>; saves in order, including edits made during an existing PUT.
   * Errors: captured in snapshot; 409 blocks retry until explicit reload. Draft/history remain intact. */
  async save(page: number): Promise<void> {
    const timer = this.timers.get(page);
    if (timer) { clearTimeout(timer); this.timers.delete(page); }
    const state = this.get(page);
    if (!state.loaded || state.saving || !state.dirty || state.blocked) return;
    const signature = JSON.stringify(state.marks);
    this.update(page, { ...state, saving: true, error: null });
    try {
      const result = await this.api.savePageAnnotations(this.documentId, page, {
        documentVersion: state.documentVersion, revision: state.revision, marks: state.marks,
      });
      const latest = this.get(page);
      this.update(page, { ...latest, saving: false, revision: result.revision,
        savedSignature: signature, dirty: JSON.stringify(latest.marks) !== signature });
      if (this.get(page).dirty) await this.save(page);
    } catch (error: unknown) {
      const blocked = typeof error === "object" && error !== null && "status" in error &&
        (error.status === 409 || error.status === 401 || error.status === 403 || error.status === 404);
      this.update(page, { ...this.get(page), saving: false, blocked,
        error: error instanceof Error ? error.message : "Không thể lưu đánh dấu. Nét vẽ vẫn được giữ để thử lại." });
    }
  }

  /** No args. Output: true if unload could lose an in-flight or unsaved edit. Errors: none. */
  hasUnsavedChanges(): boolean { return [...this.pages.values()].some((state) => state.dirty || state.saving); }

  /** No args. Output: void; flushes complete gestures on route departure and clears timers.
   * In-flight saves finish, including any newer edits; server errors retain their private memory draft.
   * This does not promise delivery on browser termination; the UI warns while dirty/saving. */
  flush(): void {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.pages.forEach((_state, page) => { void this.save(page); });
  }
}
