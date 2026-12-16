import React, { useEffect, useId, useMemo, useReducer, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ThemeMode } from '../domain/entities/ui';
import { parseMermaidFrontmatter } from '../domain/services/markdown';
import {
  INITIAL_MERMAID_RENDER_STATE,
  mermaidRenderReducer,
} from '../domain/state-machines/mermaid-render.machine';
import {
  EXPANDED_MAX_ZOOM,
  EXPANDED_MIN_ZOOM,
  INITIAL_MERMAID_VIEWER_STATE,
  INLINE_MAX_ZOOM,
  INLINE_MIN_ZOOM,
  mermaidViewerReducer,
} from '../domain/state-machines/mermaid-viewer.machine';

interface MermaidDiagramProps {
  readonly chart: string;
  readonly theme: ThemeMode;
  readonly sectionLevel?: string;
}

export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({
  chart,
  theme,
  sectionLevel,
}) => {
  const uniqueId = useId().replace(/:/g, '');
  const [state, dispatch] = useReducer(mermaidRenderReducer, INITIAL_MERMAID_RENDER_STATE);
  const [viewer, dispatchViewer] = useReducer(
    mermaidViewerReducer,
    INITIAL_MERMAID_VIEWER_STATE,
  );
  const lightboxCanvasRef = useRef<HTMLDivElement>(null);
  const { title: diagramTitle, chartBody } = useMemo(
    () => parseMermaidFrontmatter(chart),
    [chart],
  );

  useEffect(() => {
    let cancelled = false;
    const trimmed = chartBody.trim();

    if (!trimmed) {
      dispatch({ type: 'RESET_EMPTY' });
      return;
    }

    async function renderChart() {
      dispatch({ type: 'RENDER_START' });
      try {
        const mermaidModule = await import('mermaid');
        const mermaid = mermaidModule.default;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'neutral',
          fontFamily: 'Instrument Sans, system-ui, sans-serif',
        });

        const { svg } = await mermaid.render(
          `mermaid-${uniqueId}-${Date.now()}`,
          trimmed,
        );

        if (!cancelled) {
          dispatch({ type: 'RENDER_SUCCESS', svg });
        }
      } catch (err: unknown) {
        if (!cancelled) {
          dispatch({
            type: 'RENDER_FAILURE',
            message:
              err instanceof Error ? err.message : 'Check the diagram text and try again.',
          });
        }
      }
    }

    void renderChart();

    return () => {
      cancelled = true;
    };
  }, [chartBody, theme, uniqueId]);

  // Keyboard shortcuts & scroll lock while expanded lightbox is open
  useEffect(() => {
    if (viewer.mode !== 'expanded') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dispatchViewer({ type: 'CLOSE_EXPANDED' });
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        dispatchViewer({ type: 'ZOOM_IN' });
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        dispatchViewer({ type: 'ZOOM_OUT' });
      } else if (event.key === '0') {
        event.preventDefault();
        dispatchViewer({ type: 'RESET_VIEW' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [viewer.mode]);

  // Non-passive wheel zoom inside expanded lightbox canvas
  useEffect(() => {
    if (viewer.mode !== 'expanded') return;
    const canvas = lightboxCanvasRef.current;
    if (!canvas) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.15 : -0.15;
      dispatchViewer({ type: 'ZOOM_BY', delta });
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, [viewer.mode]);

  if (state.status === 'empty') {
    return null;
  }

  if (state.status === 'error') {
    return (
      <div
        data-mermaid-status="error"
        data-section-level={sectionLevel}
        className="pdf-avoid-break my-6 rounded-xl border border-error/30 bg-canvas-light dark:bg-canvas-dark p-4 text-xs text-text-secondary-light dark:text-text-secondary-dark"
      >
        <div className="flex items-center gap-2 font-medium text-error mb-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>Could not draw this diagram</span>
        </div>
        <pre className="whitespace-pre-wrap font-mono text-xs text-text-muted-light dark:text-text-muted-dark">
          {state.message}
        </pre>
      </div>
    );
  }

  if (state.status === 'rendering') {
    return (
      <div
        data-mermaid-status="rendering"
        data-section-level={sectionLevel}
        className="pdf-avoid-break my-6 h-28 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark flex items-center justify-center text-xs text-text-muted-light dark:text-text-muted-dark"
      >
        Drawing diagram...
      </div>
    );
  }

  const inlineScale = viewer.mode === 'inline' ? viewer.scale : 1;
  const inlineZoomPercent = Math.round(inlineScale * 100);
  const isInlineScaled = inlineScale !== 1;

  const expandedZoomPercent =
    viewer.mode === 'expanded' ? Math.round(viewer.scale * 100) : 100;
  const isPanning =
    viewer.mode === 'expanded' && viewer.interaction.kind === 'panning';

  const toolbarBtnClass =
    'inline-flex items-center justify-center w-7 h-7 rounded-md text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark disabled:opacity-35 disabled:pointer-events-none micro-press cursor-pointer transition-colors';

  return (
    <>
      <div
        data-mermaid-status="rendered"
        data-section-level={sectionLevel}
        className="pdf-avoid-break group/mermaid relative my-6 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark overflow-hidden"
      >
        {/* Diagram header: optional title (kept in print/PDF) + inline zoom & expand controls */}
        <div
          className={`${
            diagramTitle ? '' : 'no-print'
          } flex items-center justify-between gap-3 px-3.5 py-1.5 border-b border-border-light/70 dark:border-border-dark/70 bg-surface-light/60 dark:bg-surface-dark/60`}
        >
          <div className="min-w-0 flex-1">
            {diagramTitle && (
              <span
                className="block truncate text-xs font-medium text-text-primary-light dark:text-text-primary-dark"
                title={diagramTitle}
              >
                {diagramTitle}
              </span>
            )}
          </div>

          <div className="no-print flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => dispatchViewer({ type: 'ZOOM_OUT' })}
              disabled={inlineScale <= INLINE_MIN_ZOOM}
              className={toolbarBtnClass}
              title="Zoom out"
              aria-label="Zoom out diagram"
            >
              <ZoomOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => dispatchViewer({ type: 'RESET_VIEW' })}
              disabled={!isInlineScaled}
              className="px-1.5 h-7 rounded-md font-mono text-[11px] tabular-nums text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark disabled:opacity-75 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default transition-colors"
              title="Reset zoom to 100%"
              aria-label={`Diagram zoom ${inlineZoomPercent}%, click to reset`}
            >
              {inlineZoomPercent}%
            </button>

            <button
              type="button"
              onClick={() => dispatchViewer({ type: 'ZOOM_IN' })}
              disabled={inlineScale >= INLINE_MAX_ZOOM}
              className={toolbarBtnClass}
              title="Zoom in"
              aria-label="Zoom in diagram"
            >
              <ZoomIn className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>

            {isInlineScaled && (
              <button
                type="button"
                onClick={() => dispatchViewer({ type: 'RESET_VIEW' })}
                className={toolbarBtnClass}
                title="Reset zoom"
                aria-label="Reset diagram zoom"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}

            <span
              aria-hidden="true"
              className="h-3.5 w-px bg-border-light dark:bg-border-dark mx-1"
            />

            <button
              type="button"
              onClick={() => dispatchViewer({ type: 'OPEN_EXPANDED' })}
              className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] font-medium text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark micro-press cursor-pointer transition-colors"
              title="Expand diagram"
              aria-label="Expand diagram to fullscreen"
            >
              <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Expand</span>
            </button>
          </div>
        </div>

        {/* Diagram viewport */}
        <div className="p-5 overflow-x-auto">
          <div
            className={`mermaid-svg-host flex justify-center ${
              isInlineScaled ? 'mermaid-svg-scaled' : ''
            }`}
            style={
              isInlineScaled
                ? {
                    width: `${inlineZoomPercent}%`,
                    minWidth: inlineScale > 1 ? `${inlineZoomPercent}%` : undefined,
                    marginInline: inlineScale < 1 ? 'auto' : undefined,
                  }
                : undefined
            }
            dangerouslySetInnerHTML={{ __html: state.svg }}
          />
        </div>
      </div>

      {/* Expanded Fullscreen Lightbox */}
      {viewer.mode === 'expanded' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Expanded Mermaid diagram"
            className="no-print fixed inset-0 z-50 flex flex-col bg-canvas-dark/80 backdrop-blur-xs p-3 sm:p-6 micro-backdrop-in"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                dispatchViewer({ type: 'CLOSE_EXPANDED' });
              }
            }}
          >
            <div className="relative flex flex-col w-full h-full max-w-7xl mx-auto rounded-2xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark shadow-2xl overflow-hidden micro-dialog-in">
              {/* Lightbox Header Controls */}
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 border-b border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark">
                <span
                  className="truncate text-xs font-medium text-text-primary-light dark:text-text-primary-dark"
                  title={diagramTitle ?? 'Diagram Viewer'}
                >
                  {diagramTitle ?? 'Diagram Viewer'}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => dispatchViewer({ type: 'ZOOM_OUT' })}
                    disabled={viewer.scale <= EXPANDED_MIN_ZOOM}
                    className={toolbarBtnClass}
                    title="Zoom out (-)"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  <button
                    type="button"
                    onClick={() => dispatchViewer({ type: 'RESET_VIEW' })}
                    className="px-2 h-7 rounded-md font-mono text-xs tabular-nums text-text-primary-light dark:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark cursor-pointer transition-colors"
                    title="Reset zoom & position (0)"
                    aria-label={`Zoom ${expandedZoomPercent}%, click to reset`}
                  >
                    {expandedZoomPercent}%
                  </button>

                  <button
                    type="button"
                    onClick={() => dispatchViewer({ type: 'ZOOM_IN' })}
                    disabled={viewer.scale >= EXPANDED_MAX_ZOOM}
                    className={toolbarBtnClass}
                    title="Zoom in (+)"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  <button
                    type="button"
                    onClick={() => dispatchViewer({ type: 'RESET_VIEW' })}
                    disabled={
                      viewer.scale === 1 && viewer.panX === 0 && viewer.panY === 0
                    }
                    className={toolbarBtnClass}
                    title="Reset view (0)"
                    aria-label="Reset view"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>

                  <span
                    aria-hidden="true"
                    className="h-4 w-px bg-border-light dark:bg-border-dark mx-1"
                  />

                  <button
                    type="button"
                    onClick={() => dispatchViewer({ type: 'CLOSE_EXPANDED' })}
                    className={toolbarBtnClass}
                    title="Close (Esc)"
                    aria-label="Close diagram viewer"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* Interactive Pan & Zoom Canvas */}
              <div
                ref={lightboxCanvasRef}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  dispatchViewer({
                    type: 'PAN_START',
                    clientX: event.clientX,
                    clientY: event.clientY,
                  });
                }}
                onPointerMove={(event) => {
                  if (!isPanning) return;
                  dispatchViewer({
                    type: 'PAN_MOVE',
                    clientX: event.clientX,
                    clientY: event.clientY,
                  });
                }}
                onPointerUp={() => dispatchViewer({ type: 'PAN_END' })}
                onPointerCancel={() => dispatchViewer({ type: 'PAN_END' })}
                className={`relative flex-1 overflow-hidden flex items-center justify-center p-6 sm:p-10 select-none touch-none ${
                  isPanning ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                <div
                  className="mermaid-lightbox-svg will-change-transform"
                  style={{
                    transform: `translate3d(${viewer.panX}px, ${viewer.panY}px, 0) scale(${viewer.scale})`,
                    transformOrigin: 'center center',
                    transition: isPanning ? 'none' : 'transform 140ms var(--ease-calm)',
                  }}
                  dangerouslySetInnerHTML={{ __html: state.svg }}
                />

                {/* Subtle interaction hint */}
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-surface-light/90 dark:bg-surface-dark/90 border border-border-light dark:border-border-dark text-[11px] text-text-muted-light dark:text-text-muted-dark shadow-xs whitespace-nowrap">
                  Drag to pan · Scroll to zoom · Esc to close
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
