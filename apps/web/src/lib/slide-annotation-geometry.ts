import type { SlideMark, SlideMarkPoint } from "@/types/material";

export interface SlideBounds { left: number; top: number; width: number; height: number }

/** Args: client pointer and displayed image bounds. Input: finite screen coordinates.
 * Output: clamped source-normalized point, or null for unavailable/invalid dimensions.
 * Errors/side effects: none. Marks use these coordinates across resize, zoom and page changes. */
export function normalizeSlidePoint(x: number, y: number, bounds: SlideBounds): SlideMarkPoint | null {
  if (![x, y, bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite) || bounds.width <= 0 || bounds.height <= 0) return null;
  return { x: Math.max(0, Math.min(1, (x - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (y - bounds.top) / bounds.height)) };
}

/** Args: normalized mark points and positive PDF dimensions. Output: SVG path data only.
 * Errors: none; invalid/nonpositive dimensions return empty path. No executable markup is generated. */
export function slideMarkPath(points: readonly SlideMarkPoint[], width: number, height: number): string {
  if (width <= 0 || height <= 0 || !Number.isFinite(width + height)) return "";
  return points.map((point, index) => `${index ? "L" : "M"}${point.x * width},${point.y * height}`).join(" ");
}

/** Args: private mark, normalized pointer, positive source aspect ratio and eraser radius as a width fraction.
 * Output: whether the pointer touches that mark. Errors/side effects: none.
 * Distances account for page aspect ratio, so pen erasing works at every zoom. */
export function touchesSlideMark(mark: SlideMark, point: SlideMarkPoint, aspect: number, radius: number): boolean {
  if (!mark.points.length || aspect <= 0 || radius < 0 || !Number.isFinite(aspect + radius)) return false;
  const p = { x: point.x, y: point.y / aspect };
  const points = mark.points.map((value) => ({ x: value.x, y: value.y / aspect }));
  const tolerance = radius + mark.width / 2;
  if (mark.type !== "pen") {
    const [a, b] = points;
    if (!b) return false;
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
    if (mark.type === "highlight") return Math.abs(p.x - cx) <= rx + tolerance && Math.abs(p.y - cy) <= ry + tolerance;
    if (!rx || !ry) return false;
    return Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1) * Math.min(rx, ry) <= tolerance;
  }
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
    if (Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)) <= tolerance) return true;
  }
  return false;
}
