import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  boundingBoxOfPath,
  kerfCompensate,
  type VectorPath,
} from "@richardmcquiston01/core-vector";
import { SvgImportPanel } from "../components/SvgImportPanel";

function svgFile(body: string, name = "logo.svg"): File {
  const file = new File(
    [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`],
    name,
    { type: "image/svg+xml" },
  );
  // jsdom's File lacks text(); read it with FileReader instead.
  if (!file.text) {
    file.text = () =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error as DOMException);
        reader.readAsText(file);
      });
  }
  return file;
}

function upload(file: File): void {
  fireEvent.change(screen.getByLabelText(/svg file/i), { target: { files: [file] } });
}

function bounds(path: VectorPath): { minX: number; minY: number; maxX: number; maxY: number } {
  const points = path.commands.flatMap((c) => (c.type === "Z" ? [] : [c.point]));
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
}

describe("SvgImportPanel", () => {
  it("adds a stroked logo as one filled path fitted to the canvas", async () => {
    const onAddPaths = vi.fn();
    render(<SvgImportPanel width={200} height={100} onAddPaths={onAddPaths} />);
    upload(
      svgFile(
        '<circle cx="50" cy="50" r="40" fill="none" stroke="#000" stroke-width="10"/>' +
          '<defs><rect id="dot" width="10" height="10"/></defs><use href="#dot" x="45" y="45"/>',
      ),
    );
    await waitFor(() => expect(onAddPaths).toHaveBeenCalledOnce());
    const [paths] = onAddPaths.mock.calls[0] as [VectorPath[]];
    expect(paths).toHaveLength(1);
    // Ring outer and inner edge, plus the <use> copy in the middle.
    expect(paths[0]!.commands.filter((c) => c.type === "M")).toHaveLength(3);
    // A 5-unit margin on a 200 × 100 canvas leaves a 90-unit square, centred.
    const b = bounds(paths[0]!);
    expect(b.minY).toBeCloseTo(5, 1);
    expect(b.maxY).toBeCloseTo(95, 1);
    expect((b.minX + b.maxX) / 2).toBeCloseTo(100, 1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps a logo's outlines and holes apart under kerf compensation", async () => {
    const onAddPaths = vi.fn();
    render(<SvgImportPanel width={100} height={100} onAddPaths={onAddPaths} />);
    upload(
      svgFile(
        '<circle cx="50" cy="50" r="40" fill="none" stroke="#000" stroke-width="10"/>' +
          '<rect x="45" y="45" width="10" height="10"/>',
      ),
    );
    await waitFor(() => expect(onAddPaths).toHaveBeenCalledOnce());
    const [paths] = onAddPaths.mock.calls[0] as [VectorPath[]];
    const outlines = kerfCompensate(paths[0]!, 1).map(boundingBoxOfPath);
    // Ring outside edge, ring inside edge (a hole) and the square: three
    // outlines, each moved half the kerf, with no bridges between them.
    expect(outlines).toHaveLength(3);
    const widths = outlines.map((b) => b.width).sort((a, b) => b - a);
    expect(widths[0]).toBeCloseTo(90 + 1, 0);
    expect(widths[1]).toBeCloseTo(70 - 1, 0);
    expect(widths[2]).toBeCloseTo(10 + 1, 0);
  });

  it("lists warnings about skipped content", async () => {
    const onAddPaths = vi.fn();
    render(<SvgImportPanel width={100} height={100} onAddPaths={onAddPaths} />);
    upload(svgFile('<rect width="10" height="10"/><text font-family="Brand">Hi</text>'));
    expect(await screen.findByText(/“brand” was skipped/)).toBeTruthy();
    expect(onAddPaths).toHaveBeenCalledOnce();
  });

  it("shows an error for a file that isn't an SVG", async () => {
    const onAddPaths = vi.fn();
    render(<SvgImportPanel width={100} height={100} onAddPaths={onAddPaths} />);
    const file = new File(["not svg"], "notes.svg", { type: "image/svg+xml" });
    file.text = async () => "not svg";
    upload(file);
    expect((await screen.findByRole("alert")).textContent).toMatch(/not a valid SVG/);
    expect(onAddPaths).not.toHaveBeenCalled();
  });
});
