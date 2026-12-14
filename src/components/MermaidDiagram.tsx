import React, { useEffect, useId, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type { ThemeMode } from '../shared/types';

interface MermaidDiagramProps {
  readonly chart: string;
  readonly theme: ThemeMode;
}

export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({ chart, theme }) => {
  const uniqueId = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderChart() {
      try {
        const mermaidModule = await import('mermaid');
        const mermaid = mermaidModule.default;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'neutral',
          fontFamily: 'Instrument Sans, system-ui, sans-serif',
        });

        const { svg: renderedSvg } = await mermaid.render(
          `mermaid-${uniqueId}-${Date.now()}`,
          chart.trim(),
        );

        if (!cancelled) {
          setSvg(renderedSvg);
          setError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Check the diagram text and try again.');
          setSvg('');
        }
      }
    }

    if (chart.trim()) {
      void renderChart();
    } else {
      setSvg('');
      setError(null);
    }

    return () => {
      cancelled = true;
    };
  }, [chart, theme, uniqueId]);

  if (error) {
    return (
      <div className="my-6 rounded-xl border border-error/30 bg-canvas-light dark:bg-canvas-dark p-4 text-xs text-text-secondary-light dark:text-text-secondary-dark">
        <div className="flex items-center gap-2 font-medium text-error mb-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>Could not draw this diagram</span>
        </div>
        <pre className="whitespace-pre-wrap font-mono text-xs text-text-muted-light dark:text-text-muted-dark">
          {error}
        </pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="my-6 h-28 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark flex items-center justify-center text-xs text-text-muted-light dark:text-text-muted-dark">
        Drawing diagram
      </div>
    );
  }

  return (
    <div
      className="my-6 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark p-5 overflow-x-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
