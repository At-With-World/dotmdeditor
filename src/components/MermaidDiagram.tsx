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
          theme: theme === 'dark' ? 'dark' : 'default',
          fontFamily: 'Inter, system-ui, sans-serif',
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
          setError(err instanceof Error ? err.message : 'Failed to render Mermaid diagram');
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
      <div className="my-4 rounded-xl border border-error/40 bg-red-50/70 dark:bg-red-950/30 p-4 text-xs text-red-700 dark:text-red-300">
        <div className="flex items-center gap-2 font-semibold mb-1">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Mermaid Diagram Syntax Error</span>
        </div>
        <pre className="whitespace-pre-wrap font-mono text-[11px] opacity-90">{error}</pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="my-4 h-32 rounded-xl bg-surface-muted-light dark:bg-surface-muted-dark animate-pulse flex items-center justify-center text-xs text-text-secondary-light dark:text-text-secondary-dark">
        Rendering Mermaid diagram...
      </div>
    );
  }

  return (
    <div
      className="my-4 rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-surface-dark p-4 overflow-x-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
