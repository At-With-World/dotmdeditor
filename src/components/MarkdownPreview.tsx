import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { AlertCircle, FileCode2 } from 'lucide-react';
import { parseFrontmatter } from '../lib/markdown';
import { MermaidDiagram } from './MermaidDiagram';
import type { ThemeMode } from '../shared/types';

interface MarkdownPreviewProps {
  readonly rawContent: string;
  readonly theme: ThemeMode;
}

function formatFrontmatterValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(', ');
  }
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value ?? '');
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ rawContent, theme }) => {
  const parsed = useMemo(() => parseFrontmatter(rawContent), [rawContent]);
  const frontmatterEntries = useMemo(
    () => Object.entries(parsed.frontmatter),
    [parsed.frontmatter],
  );

  return (
    <div className="space-y-6">
      {parsed.hasFrontmatter && (
        <div className="rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-500 mb-3">
            <FileCode2 className="w-4 h-4" />
            <span>YAML Frontmatter</span>
          </div>

          {parsed.frontmatterError ? (
            <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parsed.frontmatterError}</span>
            </div>
          ) : frontmatterEntries.length > 0 ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
              {frontmatterEntries.map(([key, value]) => (
                <div
                  key={key}
                  className="flex flex-col border-b border-border-light/60 dark:border-border-dark/60 pb-1.5"
                >
                  <dt className="font-mono text-[11px] uppercase tracking-wide text-text-secondary-light dark:text-text-secondary-dark">
                    {key}
                  </dt>
                  <dd className="font-medium text-text-primary-light dark:text-text-primary-dark break-words mt-0.5">
                    {Array.isArray(value) ? (
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {value.map((item, idx) => (
                          <span
                            key={`${key}-${idx}`}
                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-brand-500/10 text-brand-600 dark:text-brand-500 font-medium"
                          >
                            {String(item)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      formatFrontmatterValue(value)
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark italic">
              Empty frontmatter block
            </p>
          )}
        </div>
      )}

      {parsed.bodyContent.trim() ? (
        <article className="prose prose-slate dark:prose-invert max-w-none prose-headings:tracking-tight prose-a:text-brand-500 hover:prose-a:text-brand-600 prose-pre:bg-surface-dark prose-pre:text-text-primary-dark prose-pre:rounded-xl prose-code:before:content-none prose-code:after:content-none">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex]}
            components={{
              code({ className, children, ...props }) {
                const match = /language-(\w+)/.exec(className ?? '');
                const language = match?.[1]?.toLowerCase();
                const codeString = String(children).replace(/\n$/, '');

                if (language === 'mermaid') {
                  return <MermaidDiagram chart={codeString} theme={theme} />;
                }

                const isInline = !className && !codeString.includes('\n');
                if (isInline) {
                  return (
                    <code
                      className="rounded-md bg-surface-muted-light dark:bg-surface-muted-dark px-1.5 py-0.5 text-[0.85em] font-mono text-brand-600 dark:text-brand-500"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                }

                return (
                  <code className={className} {...props}>
                    {children}
                  </code>
                );
              },
            }}
          >
            {parsed.bodyContent}
          </ReactMarkdown>
        </article>
      ) : (
        <p className="text-sm italic text-text-secondary-light dark:text-text-secondary-dark">
          No content to preview yet. Start typing Markdown on the left...
        </p>
      )}
    </div>
  );
};
