import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { parseFrontmatter } from '../domain/services/markdown';
import { useClipboardCopy } from '../lib/use-clipboard';
import { MermaidDiagram } from './MermaidDiagram';
import type { ThemeMode } from '../domain/entities/ui';

interface CodeBlockProps {
  readonly code: string;
  readonly language?: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

const FencedCodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language,
  className,
  children,
}) => {
  const { copied, copy } = useClipboardCopy(1800);

  return (
    <div className="group/code relative my-5 rounded-xl bg-canvas-dark text-text-primary-dark overflow-hidden border border-border-dark/60">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border-dark/70 bg-surface-dark/70 text-[11px] text-text-muted-dark select-none">
        <span className="font-mono lowercase tracking-wide">
          {language ?? 'code'}
        </span>
        <button
          type="button"
          onClick={() => void copy(code)}
          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium micro-press cursor-pointer transition-opacity duration-150 ${
            copied
              ? 'text-emerald-400 bg-emerald-500/10 opacity-100'
              : 'text-text-secondary-dark hover:text-text-primary-dark hover:bg-surface-muted-dark opacity-75 sm:opacity-0 sm:group-hover/code:opacity-100 focus-visible:opacity-100'
          }`}
          aria-label={copied ? 'Code copied' : 'Copy code'}
          title={copied ? 'Copied' : 'Copy code'}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 micro-check-draw" strokeWidth={2} />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="!my-0 !rounded-none !bg-transparent overflow-x-auto p-4 text-[13px] leading-relaxed">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
};

interface MarkdownPreviewProps {
  readonly rawContent: string;
  readonly theme: ThemeMode;
}

function formatDetailValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(', ');
  }
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value ?? '');
}

function formatDetailLabel(key: string): string {
  const spaced = key.replace(/[-_]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ rawContent, theme }) => {
  const parsed = useMemo(() => parseFrontmatter(rawContent), [rawContent]);
  const detailEntries = useMemo(
    () => Object.entries(parsed.frontmatter),
    [parsed.frontmatter],
  );

  return (
    <div className="space-y-8">
      {parsed.hasFrontmatter && (
        <div className="rounded-xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark p-4">
          {parsed.frontmatterError ? (
            <div className="flex items-start gap-2 text-xs text-error">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span>{parsed.frontmatterError}</span>
            </div>
          ) : detailEntries.length > 0 ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
              {detailEntries.map(([key, value]) => (
                <div key={key} className="space-y-1">
                  <dt className="text-text-muted-light dark:text-text-muted-dark">
                    {formatDetailLabel(key)}
                  </dt>
                  <dd className="text-text-primary-light dark:text-text-primary-dark break-words">
                    {Array.isArray(value) ? (
                      <div className="flex flex-wrap gap-1.5">
                        {value.map((item, idx) => (
                          <span
                            key={`${key}-${idx}`}
                            className="inline-flex items-center px-2 py-0.5 rounded-md text-xs bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark"
                          >
                            {String(item)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      formatDetailValue(value)
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-xs text-text-muted-light dark:text-text-muted-dark">
              No details added yet
            </p>
          )}
        </div>
      )}

      {parsed.bodyContent.trim() ? (
        <article className="prose prose-stone dark:prose-invert prose-editorial max-w-none prose-p:leading-relaxed prose-a:text-brand-500 dark:prose-a:text-accent-soft hover:prose-a:underline prose-blockquote:border-l-brand-500/60 dark:prose-blockquote:border-l-accent-soft/60 prose-blockquote:not-italic prose-pre:bg-canvas-dark prose-pre:text-text-primary-dark prose-pre:rounded-xl prose-code:before:content-none prose-code:after:content-none">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex]}
            components={{
              img({ src, alt, ...props }) {
                return (
                  <img
                    src={src}
                    alt={alt ?? ''}
                    loading="lazy"
                    className="rounded-xl max-w-full h-auto border border-border-light dark:border-border-dark"
                    {...props}
                  />
                );
              },
              pre({ children }) {
                return <>{children}</>;
              },
              code({ className, children, ...props }) {
                const match = /language-([\w-]+)/.exec(className ?? '');
                const language = match?.[1]?.toLowerCase();
                const codeString = String(children).replace(/\n$/, '');

                if (language === 'mermaid') {
                  return <MermaidDiagram chart={codeString} theme={theme} />;
                }

                const isInline = !className && !codeString.includes('\n');
                if (isInline) {
                  return (
                    <code
                      className="rounded-md bg-surface-muted-light dark:bg-surface-muted-dark px-1.5 py-0.5 text-[0.875em] font-mono text-text-primary-light dark:text-text-primary-dark"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                }

                return (
                  <FencedCodeBlock
                    code={codeString}
                    language={language}
                    className={className}
                  >
                    {children}
                  </FencedCodeBlock>
                );
              },
            }}
          >
            {parsed.bodyContent}
          </ReactMarkdown>
        </article>
      ) : (
        <p className="text-sm text-text-muted-light dark:text-text-muted-dark">
          Your formatted note will appear here as you write.
        </p>
      )}
    </div>
  );
};
