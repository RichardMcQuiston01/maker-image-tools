import { describe, expect, it } from "vitest";
import { kerfCompensate, offsetPath } from "../src/offset.js";
import { boundingBoxOfPath } from "../src/geometry.js";
import type { VectorPath } from "../src/types.js";

function squarePath(size: number): VectorPath {
  return {
    id: "square",
    commands: [
      { type: "M", point: { x: 0, y: 0 } },
      { type: "L", point: { x: size, y: 0 } },
      { type: "L", point: { x: size, y: size } },
      { type: "L", point: { x: 0, y: size } },
      { type: "Z" },
    ],
  };
}

describe("offsetPath", () => {
  it("offsets each outline of a compound path on its own", () => {
    const path: VectorPath = {
      id: "two",
      commands: [
        ...squarePath(10).commands,
        ...squarePath(10).commands.map((c) =>
          c.type === "Z" ? c : { ...c, point: { x: c.point.x + 20, y: c.point.y } },
        ),
      ],
    };
    const result = offsetPath(path, 1);
    expect(result).toHaveLength(2);
    const boxes = result.map(boundingBoxOfPath).sort((a, b) => a.x - b.x);
    // Two 12 × 12 squares, not one polygon that bridges the 10-unit gap.
    expect(boxes.map((b) => [b.x, b.width])).toEqual([
      [expect.closeTo(-1, 1), expect.closeTo(12, 1)],
      [expect.closeTo(19, 1), expect.closeTo(12, 1)],
    ]);
  });

  it("shrinks a hole wound opposite to its outer outline", () => {
    const hole: VectorPath["commands"] = [
      { type: "M", point: { x: 4, y: 4 } },
      { type: "L", point: { x: 4, y: 16 } },
      { type: "L", point: { x: 16, y: 16 } },
      { type: "L", point: { x: 16, y: 4 } },
      { type: "Z" },
    ];
    const result = offsetPath({ id: "frame", commands: [...squarePath(20).commands, ...hole] }, 1);
    const boxes = result.map(boundingBoxOfPath).sort((a, b) => b.width - a.width);
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.width).toBeCloseTo(22, 1);
    expect(boxes[1]!.x).toBeCloseTo(5, 1);
    expect(boxes[1]!.width).toBeCloseTo(10, 1);
  });

  it("grows a square outward by roughly the given distance", () => {
    const path = squarePath(10);
    const [result] = offsetPath(path, 2);
    expect(result).toBeDefined();

    const bbox = boundingBoxOfPath(result!);
    // Original bbox is [0,10]x[0,10]; offsetting outward by 2 with miter
    // joins on a square should produce almost exactly [-2,12]x[-2,12].
    expect(bbox.x).toBeCloseTo(-2, 1);
    expect(bbox.y).toBeCloseTo(-2, 1);
    expect(bbox.width).toBeCloseTo(14, 1);
    expect(bbox.height).toBeCloseTo(14, 1);
  });

  it("shrinks a square inward for a negative distance", () => {
    const path = squarePath(10);
    const [result] = offsetPath(path, -2);
    expect(result).toBeDefined();

    const bbox = boundingBoxOfPath(result!);
    expect(bbox.x).toBeCloseTo(2, 1);
    expect(bbox.y).toBeCloseTo(2, 1);
    expect(bbox.width).toBeCloseTo(6, 1);
    expect(bbox.height).toBeCloseTo(6, 1);
  });

  it("returns closed paths ending with a Z command", () => {
    const path = squarePath(10);
    const results = offsetPath(path, 3);
    for (const result of results) {
      expect(result.commands[result.commands.length - 1]).toEqual({ type: "Z" });
      expect(result.commands[0]!.type).toBe("M");
    }
  });

  it("produces distinct ids from the input path", () => {
    const path = squarePath(10);
    const [result] = offsetPath(path, 1);
    expect(result!.id).not.toBe(path.id);
  });
});

describe("kerfCompensate", () => {
  it("outset matches offsetPath with +kerfWidth/2", () => {
    const path = squarePath(10);
    const kerfWidth = 4;

    const viaWrapper = kerfCompensate(path, kerfWidth, { side: "outset" });
    const viaDirect = offsetPath(path, kerfWidth / 2);

    expect(viaWrapper.length).toBe(viaDirect.length);
    for (let i = 0; i < viaWrapper.length; i++) {
      expect(viaWrapper[i]!.commands).toEqual(viaDirect[i]!.commands);
    }
  });

  it("inset matches offsetPath with -kerfWidth/2", () => {
    const path = squarePath(10);
    const kerfWidth = 4;

    const viaWrapper = kerfCompensate(path, kerfWidth, { side: "inset" });
    const viaDirect = offsetPath(path, -kerfWidth / 2);

    expect(viaWrapper.length).toBe(viaDirect.length);
    for (let i = 0; i < viaWrapper.length; i++) {
      expect(viaWrapper[i]!.commands).toEqual(viaDirect[i]!.commands);
    }
  });

  it("defaults to outset when side is omitted", () => {
    const path = squarePath(10);
    const kerfWidth = 4;

    const viaWrapper = kerfCompensate(path, kerfWidth);
    const viaDirect = offsetPath(path, kerfWidth / 2);

    expect(viaWrapper.length).toBe(viaDirect.length);
    for (let i = 0; i < viaWrapper.length; i++) {
      expect(viaWrapper[i]!.commands).toEqual(viaDirect[i]!.commands);
    }
  });

  it("forwards joinType to offsetPath", () => {
    const path = squarePath(10);
    const kerfWidth = 4;

    const viaWrapper = kerfCompensate(path, kerfWidth, { side: "outset", joinType: "round" });
    const viaDirect = offsetPath(path, kerfWidth / 2, { joinType: "round" });

    expect(viaWrapper.length).toBe(viaDirect.length);
    for (let i = 0; i < viaWrapper.length; i++) {
      expect(viaWrapper[i]!.commands).toEqual(viaDirect[i]!.commands);
    }
  });
});
