import { describe, expect, it } from "vitest";
import { dedupe, isValidPolygon, pointInPolygon, polygonsOverlap, type Polygon } from "./geometry";

const square = (x: number, y: number, s: number): Polygon => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];

describe("geometry", () => {
  it("validates normalised polygons", () => {
    expect(isValidPolygon(square(0.1, 0.1, 0.2))).toBe(true);
    expect(isValidPolygon([[0, 0], [1, 1]])).toBe(false);
    expect(isValidPolygon([[0, 0], [1.2, 0], [1, 1]])).toBe(false);
    expect(isValidPolygon("nope")).toBe(false);
  });
  it("detects points inside", () => {
    expect(pointInPolygon([0.2, 0.2], square(0.1, 0.1, 0.2))).toBe(true);
    expect(pointInPolygon([0.5, 0.5], square(0.1, 0.1, 0.2))).toBe(false);
  });
  it("detects overlapping polygons", () => {
    expect(polygonsOverlap(square(0, 0, 0.5), square(0.4, 0.4, 0.5))).toBe(true); // crossing edges
    expect(polygonsOverlap(square(0, 0, 0.9), square(0.2, 0.2, 0.1))).toBe(true); // containment
    expect(polygonsOverlap(square(0, 0, 0.3), square(0.5, 0.5, 0.3))).toBe(false); // apart
    expect(polygonsOverlap(square(0, 0, 0.3), square(0.3, 0, 0.3))).toBe(false); // sharing an edge
  });
  it("removes the duplicate points of a double click", () => {
    expect(dedupe([[0.1, 0.1], [0.5, 0.1], [0.5, 0.5], [0.5005, 0.5]])).toEqual([[0.1, 0.1], [0.5, 0.1], [0.5, 0.5]]);
  });
});
