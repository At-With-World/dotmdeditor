import React, { useEffect, useId, useReducer } from 'react';
import { AlertCircle } from 'lucide-react';
import type { ThemeMode } from '../domain/entities/ui';
import {
  INITIAL_MERMAID_RENDER_STATE,
  mermaidRenderReducer,
} from '../domain/state-machines/mermaid-render.machine';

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

  useEffect(() => {
    let cancelled = false;
    const trimmed = chart.trim();

    if (!trimmed) {
      dispatch({ type: 'RESET_EMPTY' });
      return;
    }

    async function renderChart() {
      dispatch({ type: 'RENDER_START' });
      const renderId = `mermaid-${uniqueId}-${Date.now()}`;
      try {
        const mermaidModule = await import('mermaid');
        const mermaid = mermaidModule.default;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          theme: theme === 'dark' ? 'dark' : 'neutral',
          fontFamily: 'Instrument Sans, system-ui, sans-serif',
        });

        await mermaid.parse(trimmed);
        const { svg } = await mermaid.render(renderId, trimmed);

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
      } finally {
        if (typeof document !== 'undefined') {
          document.getElementById(renderId)?.remove();
          document.getElementById(`d${renderId}`)?.remove();
        }
      }
    }

    void renderChart();

    return () => {
      cancelled = true;
    };
  }, [chart, theme, uniqueId]);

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

  return (
    <div
      data-mermaid-status="rendered"
      data-section-level={sectionLevel}
      className="pdf-avoid-break my-6 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark p-5 overflow-x-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: state.svg }}
    />
  );
};
