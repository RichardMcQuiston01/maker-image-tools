import { useCallback, useMemo, useState } from "react";
import {
  createFilterRegistry,
  exportImageData,
  registerBuiltInFilters,
} from "@richardmcquiston01/core-image";
import {
  addLayer,
  addObject,
  createDocument,
  pathsToDxf,
  pathsToSvg,
  textToPaths,
  traceImage,
  updateLayer,
  type ColorLayer,
  type LayerSettings,
  type NestResult,
  type VectorDocument,
} from "@richardmcquiston01/core-vector";
import type * as opentype from "opentype.js";
import { DropZone } from "./components/DropZone";
import { CanvasPreview } from "./components/CanvasPreview";
import { FilterPanel } from "./components/FilterPanel";
import { VectorPreview } from "./components/VectorPreview";
import { LayerPanel } from "./components/LayerPanel";
import { TextToPathPanel } from "./components/TextToPathPanel";
import { SvgImportPanel } from "./components/SvgImportPanel";
import { GcodePanel } from "./components/GcodePanel";
import { GcodeToolpathPreview } from "./components/GcodeToolpathPreview";
import { NestingPanel } from "./components/NestingPanel";
import { NestingPreview } from "./components/NestingPreview";
import { MachinePanel } from "./components/MachinePanel";
import { HeightmapPanel } from "./components/HeightmapPanel";
import { GeneratorsPanel } from "./components/GeneratorsPanel";
import { BackgroundRemovalPanel } from "./components/BackgroundRemovalPanel";
import { UpscalePanel } from "./components/UpscalePanel";
import { AutoCropPanel } from "./components/AutoCropPanel";
import { MaterialDetectionPanel } from "./components/MaterialDetectionPanel";
import { DepthMapPanel } from "./components/DepthMapPanel";
import { ImageGenerationPanel } from "./components/ImageGenerationPanel";
import { VectorizeColorsPanel } from "./components/VectorizeColorsPanel";
import { AuthPanel } from "./components/AuthPanel";
import { AuthProvider } from "./hooks/AuthContext";
import { BillingPanel } from "./components/BillingPanel";
import { CloudProjectsPanel } from "./components/CloudProjectsPanel";
import { MaterialDbPanel } from "./components/MaterialDbPanel";
import { CommunityLibraryPanel } from "./components/CommunityLibraryPanel";
import { ModerationPanel } from "./components/ModerationPanel";
import { EmailVerificationPanel } from "./components/EmailVerificationPanel";
import { OAuthCallbackPanel } from "./components/OAuthCallbackPanel";
import { ResetPasswordPanel } from "./components/ResetPasswordPanel";
import { SharedProjectPanel } from "./components/SharedProjectPanel";
import { useHashRoute } from "./hooks/useHashRoute";
import { downloadBlob } from "./lib/download";

interface NestingState {
  result: NestResult;
  binWidth: number;
  binHeight: number;
}

function createInitialDocument(): VectorDocument {
  return addLayer(createDocument(), { name: "Layer 1" });
}

export function App() {
  const route = useHashRoute();
  const [originalImage, setOriginalImage] = useState<ImageData | null>(null);
  const [image, setImage] = useState<ImageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vectorDoc, setVectorDoc] = useState<VectorDocument>(createInitialDocument);
  const [gcode, setGcode] = useState<string | null>(null);
  const [nesting, setNesting] = useState<NestingState | null>(null);
  const [feedRate, setFeedRate] = useState(1000);
  const [gcodePower, setGcodePower] = useState(1000);
  const [passes, setPasses] = useState(1);

  const filterRegistry = useMemo(() => {
    const registry = createFilterRegistry();
    registerBuiltInFilters(registry);
    return registry;
  }, []);

  const handleImageLoaded = useCallback((loaded: ImageData) => {
    setOriginalImage(loaded);
    setImage(loaded);
    setError(null);
  }, []);

  const handleApplyFilter = useCallback(
    (name: string) => {
      if (!image) return;
      try {
        setImage(filterRegistry.apply(name, image, {}));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed to apply filter "${name}"`);
      }
    },
    [filterRegistry, image],
  );

  const handleImageProcessed = useCallback((processed: ImageData) => {
    setImage(processed);
    setError(null);
  }, []);

  const handleReset = useCallback(() => {
    setImage(originalImage);
    setError(null);
  }, [originalImage]);

  const handleExport = useCallback(async () => {
    if (!image) return;
    try {
      const blob = await exportImageData(image, { mimeType: "image/png" });
      downloadBlob(blob, "maker-image-tools-export.png");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export image");
    }
  }, [image]);

  const addPathsToFirstLayer = useCallback((paths: ReturnType<typeof traceImage>) => {
    setVectorDoc((doc) => {
      let next = doc.layers.length > 0 ? doc : addLayer(doc, { name: "Layer 1" });
      const layerId = next.layers[0]!.id;
      for (const path of paths) {
        next = addObject(next, path, layerId);
      }
      return next;
    });
  }, []);

  const handleTraceToVector = useCallback(() => {
    if (!image) return;
    try {
      addPathsToFirstLayer(traceImage(image, {}));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to trace image");
    }
  }, [image, addPathsToFirstLayer]);

  const handleAddText = useCallback(
    (font: opentype.Font, text: string, fontSize: number) => {
      try {
        // textToPaths positions glyphs relative to a baseline at (x, y), with
        // ascenders extending to y < 0 (matching Canvas2D's fillText convention) —
        // place the baseline near the bottom of the visible canvas so the text
        // actually falls inside the preview's 0..height viewBox instead of
        // rendering above it.
        const baselineY = (image?.height ?? 400) - Math.round(fontSize * 0.2);
        addPathsToFirstLayer(textToPaths(font, text, { fontSize, x: 10, y: baselineY }));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to convert text to paths");
      }
    },
    [addPathsToFirstLayer, image],
  );

  const handleAddLayer = useCallback(() => {
    setVectorDoc((doc) => addLayer(doc, { name: `Layer ${doc.layers.length + 1}` }));
  }, []);

  const handleAddColorLayers = useCallback(
    (layers: Array<{ colorHex: string; paths: ColorLayer["paths"] }>) => {
      setVectorDoc((doc) => {
        let next = doc;
        for (const layer of layers) {
          next = addLayer(next, {
            name: `Color ${next.layers.length + 1}`,
            color: layer.colorHex,
          });
          const layerId = next.layers[next.layers.length - 1]!.id;
          for (const path of layer.paths) {
            next = addObject(next, path, layerId);
          }
        }
        return next;
      });
    },
    [],
  );

  const handleUpdateLayer = useCallback((layerId: string, changes: Partial<LayerSettings>) => {
    setVectorDoc((doc) => updateLayer(doc, layerId, changes));
  }, []);

  const vectorPaths = useMemo(() => vectorDoc.objects.map((object) => object.path), [vectorDoc]);

  const handleExportSvg = useCallback(() => {
    const svg = pathsToSvg(
      vectorPaths,
      image ? { width: image.width, height: image.height } : undefined,
    );
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), "maker-image-tools-export.svg");
  }, [vectorPaths, image]);

  const handleExportDxf = useCallback(() => {
    const dxf = pathsToDxf(vectorPaths);
    downloadBlob(new Blob([dxf], { type: "application/dxf" }), "maker-image-tools-export.dxf");
  }, [vectorPaths]);

  const handleGcodeGenerated = useCallback((generated: string) => {
    setGcode(generated);
  }, []);

  const handleDownloadGcode = useCallback(() => {
    if (!gcode) return;
    downloadBlob(new Blob([gcode], { type: "text/plain" }), "maker-image-tools-export.gcode");
  }, [gcode]);

  const handleNested = useCallback((result: NestResult, binWidth: number, binHeight: number) => {
    setNesting({ result, binWidth, binHeight });
  }, []);

  const handleLoadDocument = useCallback((doc: VectorDocument) => {
    setVectorDoc(doc);
  }, []);

  const handleApplyPreset = useCallback((speed: number, power: number, presetPasses: number) => {
    setFeedRate(speed);
    setGcodePower(power);
    setPasses(presetPasses);
  }, []);

  const hasVectorObjects = vectorDoc.objects.length > 0;

  return (
    <AuthProvider>
      <div className="app">
        <header className="app__header">
          <h1>Maker Image Tools</h1>
          <nav>
            <a href="#/">Home</a>
            <a href="#/editor">Editor</a>
          </nav>
          <AuthPanel />
        </header>

        <main className="app__main">
          {route.startsWith("/oauth-callback") ? (
            <OAuthCallbackPanel route={route} />
          ) : route.startsWith("/reset-password") ? (
            <ResetPasswordPanel route={route} />
          ) : route.startsWith("/verify-email") ? (
            <EmailVerificationPanel route={route} />
          ) : route.startsWith("/shared/") ? (
            <SharedProjectPanel route={route} onLoadDocument={handleLoadDocument} />
          ) : route === "/editor" ? (
            <>
              <div className="account-section">
                <CloudProjectsPanel
                  document={vectorDoc}
                  onLoadDocument={handleLoadDocument}
                  sourceWidth={image?.width}
                  sourceHeight={image?.height}
                />
                <BillingPanel />
                <MaterialDbPanel onApplyPreset={handleApplyPreset} />
                <CommunityLibraryPanel document={vectorDoc} onLoadDocument={handleLoadDocument} />
                <ModerationPanel />
              </div>

              <div className="editor">
                <DropZone onImageLoaded={handleImageLoaded} />
                <div className="editor__preview">
                  <CanvasPreview image={image} />
                  <div className="editor__actions">
                    <button type="button" disabled={!image} onClick={handleReset}>
                      Reset
                    </button>
                    <button type="button" disabled={!image} onClick={() => void handleExport()}>
                      Export PNG
                    </button>
                  </div>
                  {error && (
                    <p role="alert" className="editor__error">
                      {error}
                    </p>
                  )}
                </div>
                <FilterPanel onApply={handleApplyFilter} disabled={!image} />
              </div>

              <div className="ai-section">
                <BackgroundRemovalPanel image={image} onProcessed={handleImageProcessed} />
                <UpscalePanel image={image} onProcessed={handleImageProcessed} />
                <AutoCropPanel image={image} onProcessed={handleImageProcessed} />
                <MaterialDetectionPanel image={image} />
                <DepthMapPanel image={image} />
                <ImageGenerationPanel onProcessed={handleImageProcessed} />
                <VectorizeColorsPanel image={image} onAddColorLayers={handleAddColorLayers} />
              </div>

              <div className="vector-section">
                <div className="vector-section__preview">
                  <VectorPreview
                    document={vectorDoc}
                    width={image?.width ?? 400}
                    height={image?.height ?? 400}
                  />
                  <div className="editor__actions">
                    <button type="button" disabled={!image} onClick={handleTraceToVector}>
                      Trace to Vector
                    </button>
                    <button type="button" disabled={!hasVectorObjects} onClick={handleExportSvg}>
                      Export SVG
                    </button>
                    <button type="button" disabled={!hasVectorObjects} onClick={handleExportDxf}>
                      Export DXF
                    </button>
                  </div>
                </div>
                <div className="vector-section__side">
                  <LayerPanel
                    document={vectorDoc}
                    onAddLayer={handleAddLayer}
                    onUpdateLayer={handleUpdateLayer}
                  />
                  <TextToPathPanel onAddText={handleAddText} />
                  <SvgImportPanel
                    width={image?.width ?? 400}
                    height={image?.height ?? 400}
                    onAddPaths={addPathsToFirstLayer}
                  />
                </div>
              </div>

              <div className="toolpath-section">
                <div className="toolpath-section__preview">
                  {nesting && (
                    <NestingPreview
                      result={nesting.result}
                      binWidth={nesting.binWidth}
                      binHeight={nesting.binHeight}
                    />
                  )}
                  {gcode && (
                    <>
                      <GcodeToolpathPreview gcode={gcode} />
                      <div className="editor__actions">
                        <button type="button" onClick={handleDownloadGcode}>
                          Download .gcode
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <div className="toolpath-section__side">
                  <NestingPanel paths={vectorPaths} onNested={handleNested} />
                  <GcodePanel
                    paths={vectorPaths}
                    feedRate={feedRate}
                    power={gcodePower}
                    passes={passes}
                    onFeedRateChange={setFeedRate}
                    onPowerChange={setGcodePower}
                    onPassesChange={setPasses}
                    onGenerate={handleGcodeGenerated}
                  />
                  <MachinePanel gcode={gcode} />
                </div>
              </div>

              <div className="advanced-section">
                <HeightmapPanel image={image} />
                <GeneratorsPanel onAddPaths={addPathsToFirstLayer} />
              </div>
            </>
          ) : (
            <p>
              Stage 0 foundation shell. Head to the <a href="#/editor">editor</a> to try the drop
              zone and canvas preview.
            </p>
          )}
        </main>
      </div>
    </AuthProvider>
  );
}
