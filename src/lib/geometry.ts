/** Polygon helpers for the zone editor. Points are normalised to [0, 1]. */
export type Point = [number, number];
export type Polygon = Point[];

export function isValidPolygon(p: unknown): p is Polygon {
  return (
    Array.isArray(p) &&
    p.length >= 3 &&
    p.every(
      (pt) =>
        Array.isArray(pt) && pt.length === 2 &&
        pt.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1),
    )
  );
}

/** Ray casting. Points on the edge may go either way. */
export function pointInPolygon([x, y]: Point, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Proper intersection of segments ab and cd (touching endpoints do not count). */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when two polygons share interior area (edges cross or one contains the other). */
export function polygonsOverlap(a: Polygon, b: Polygon): boolean {
  if (a.length < 3 || b.length < 3) return false;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      if (segmentsIntersect(a1, a2, b[j], b[(j + 1) % b.length])) return true;
    }
  }
  return pointInPolygon(a[0], b) || pointInPolygon(b[0], a);
}

/** Removes consecutive near-duplicate points (e.g. the two clicks of a double click). */
export function dedupe(points: Polygon, epsilon = 0.004): Polygon {
  return points.filter((p, i) => {
    if (i === 0) return true;
    const q = points[i - 1];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > epsilon;
  });
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const round4 = (v: number) => Math.round(v * 10_000) / 10_000;
