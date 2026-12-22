import { useCallback, useState } from "react";
import type { VectorPath } from "@richardmcquiston01/core-vector";
import {
  MAX_LOGO_BYTES,
  fitLogo,
  importSvgLogo,
  toCoreVectorCommands,
} from "@richardmcquiston01/svg-logo-import";

/** Space left around an imported SVG, as a share of the canvas size. */
const MARGIN_RATIO = 0.05;

interface SvgImportPanelProps {
  /** Canvas size the imported outlines are fitted into. */
  width: number;
  height: number;
  onAddPaths: (paths: VectorPath[]) => void;
}

/**
 * Imports an SVG file (such as a logo) as vector outlines. Strokes become
 * filled shapes, text becomes outlines with the SVG's embedded font, and
 * overlaps are merged, so laser and CNC output matches what the SVG shows.
 */
export function SvgImportPanel({ width, height, onAddPaths }: SvgImportPanelProps) {
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setBusy(true);
      setError(null);
      setWarnings([]);
      try {
        if (file.size > MAX_LOGO_BYTES) {
          setError(
            `${file.name} is larger than 200 KB. Save it as an optimized SVG and try again.`,
          );
          return;
        }
        const result = await importSvgLogo(await file.text());
        if (!result.ok) {
          setError(result.error);
          return;
        }
        const margin = Math.min(width, height) * MARGIN_RATIO;
        const fitted = fitLogo(result.value.commands, {
          x: margin,
          y: margin,
          width: width - margin * 2,
          height: height - margin * 2,
        });
        onAddPaths([{ id: crypto.randomUUID(), commands: toCoreVectorCommands(fitted) }]);
        setWarnings(result.value.warnings);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to import the SVG file");
      } finally {
        setBusy(false);
      }
    },
    [width, height, onAddPaths],
  );

  return (
    <section className="svg-import-panel">
      <h2>Import SVG</h2>
      <label>
        SVG file (.svg)
        <input
          type="file"
          accept=".svg,image/svg+xml"
          disabled={busy}
          onChange={(event) => {
            void handleFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      <p className="svg-import-panel__hint">
        Lines and text become solid shapes, fitted to the canvas.
      </p>
      {busy && <p>Importing…</p>}
      {error && (
        <p role="alert" className="svg-import-panel__error">
          {error}
        </p>
      )}
      {warnings.length > 0 && (
        <ul className="svg-import-panel__warnings">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
