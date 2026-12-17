import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Flame,
  Info,
  Lightbulb,
  Link2,
  MessageSquareWarning,
} from 'lucide-react';
import {
  tokenizeCode,
  type CodeTokenType,
} from '../domain/services/code-highlight';
import {
  parseFrontmatter,
  resolveHeadingAnchorTarget,
  slugifyHeading,
} from '../domain/services/markdown';
import { rehypeHeadingSections } from '../domain/services/rehype-heading-sections';
import { remarkUnderline } from '../domain/services/remark-underline';
import { useClipboardCopy } from '../lib/use-clipboard';
import { FilterableMarkdownTable } from './FilterableMarkdownTable';
import { MermaidDiagram } from './MermaidDiagram';
import type { ThemeMode } from '../domain/entities/ui';

const TOKEN_CLASSES: Record<CodeTokenType, string> = {
  plain: 'text-[#efebe4]',
  comment: 'text-[#8c8378] italic',
  string: 'text-[#98c379]',
  keyword: 'text-[#e07a3f] font-medium',
  number: 'text-[#d19a66]',
  function: 'text-[#61afef]',
  operator: 'text-[#c9b9a6]',
  punctuation: 'text-[#a89f94]',
  tag: 'text-[#e06c75]',
  attr: 'text-[#d19a66]',
  property: 'text-[#61afef]',
  boolean: 'text-[#c678dd]',
};

interface CodeBlockProps {
  readonly code: string;
  readonly language?: string;
  readonly sectionLevel?: string;
}

const FencedCodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language,
  sectionLevel,
}) => {
  const { copied, copy } = useClipboardCopy(1800);
  const tokens = useMemo(() => tokenizeCode(code, language), [code, language]);

  return (
    <div
      data-section-level={sectionLevel}
      className="pdf-code-block pdf-avoid-break group/code relative my-5 rounded-xl bg-canvas-dark text-text-primary-dark overflow-hidden border border-border-dark/60"
    >
      <div className="pdf-code-header flex items-center justify-between px-3.5 py-2 border-b border-border-dark/70 bg-surface-dark/70 text-[11px] text-text-muted-dark select-none">
        <span className="font-mono lowercase tracking-wide">
          {language ?? 'code'}
        </span>
        <button
          type="button"
          onClick={() => void copy(code)}
          className={`no-print inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium micro-press cursor-pointer transition-opacity duration-150 ${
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
        <code className="font-mono">
          {tokens.map((token, idx) => (
            <span key={idx} className={`code-tok-${token.type} ${TOKEN_CLASSES[token.type]}`}>
              {token.value}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
};

type CalloutKind = 'NOTE' | 'TIP' | 'IMPORTANT' | 'WARNING' | 'CAUTION';

const CALLOUT_STYLES: Record<
  CalloutKind,
  {
    readonly label: string;
    readonly container: string;
    readonly title: string;
    readonly icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }
> = {
  NOTE: {
    label: 'Note',
    container: 'border-sky-500/40 bg-sky-50/70 dark:bg-sky-950/25',
    title: 'text-sky-700 dark:text-sky-300',
    icon: Info,
  },
  TIP: {
    label: 'Tip',
    container: 'border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/25',
    title: 'text-emerald-700 dark:text-emerald-300',
    icon: Lightbulb,
  },
  IMPORTANT: {
    label: 'Important',
    container: 'border-violet-500/40 bg-violet-50/70 dark:bg-violet-950/25',
    title: 'text-violet-700 dark:text-violet-300',
    icon: MessageSquareWarning,
  },
  WARNING: {
    label: 'Warning',
    container: 'border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25',
    title: 'text-amber-700 dark:text-amber-300',
    icon: AlertTriangle,
  },
  CAUTION: {
    label: 'Caution',
    container: 'border-red-500/40 bg-red-50/70 dark:bg-red-950/25',
    title: 'text-red-700 dark:text-red-300',
    icon: Flame,
  },
};

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainText).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return '';
}

function parseGitHubCallout(children: React.ReactNode): {
  readonly kind: CalloutKind;
  readonly rest: React.ReactNode;
} | null {
  const items = React.Children.toArray(children);
  const firstIdx = items.findIndex((child) => {
    if (typeof child === 'string') return child.trim().length > 0;
    return true;
  });
  if (firstIdx === -1) return null;

  const first = items[firstIdx];
  if (!React.isValidElement<{ children?: React.ReactNode }>(first)) return null;

  const pChildren = React.Children.toArray(first.props.children);
  const firstText = pChildren[0];
  if (typeof firstText !== 'string') return null;

  const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|\s+)?/.exec(
    firstText,
  );
  if (!match) return null;

  const kind = match[1] as CalloutKind;
  const remainderFirstText = firstText.slice(match[0].length);
  const nextPChildren = [
    ...(remainderFirstText ? [remainderFirstText] : []),
    ...pChildren.slice(1),
  ];

  const nextItems = [...items];
  if (nextPChildren.length > 0) {
    nextItems[firstIdx] = React.cloneElement(first, {}, ...nextPChildren);
  } else {
    nextItems.splice(firstIdx, 1);
  }

  return { kind, rest: nextItems };
}

function extractFencedCodeFromPre(children: React.ReactNode): {
  readonly code: string;
  readonly language?: string;
} | null {
  const childArray = React.Children.toArray(children);
  const first = childArray[0];
  if (!React.isValidElement<{ className?: string; children?: React.ReactNode }>(first)) {
    return null;
  }
  const className = first.props.className ?? '';
  const match = /language-([\w-]+)/.exec(className);
  const language = match?.[1]?.toLowerCase();
  const raw = extractPlainText(first.props.children).replace(/\n$/, '');
  return { code: raw, language };
}

function findAnchorTargetElement(
  container: HTMLElement | null,
  targetId: string,
): HTMLElement | null {
  const normalizedSlug = slugifyHeading(targetId);

  if (container) {
    const candidates = container.querySelectorAll<HTMLElement>('[id]');
    for (const el of candidates) {
      if (el.id === targetId) {
        return el;
      }
    }
    if (normalizedSlug && normalizedSlug !== targetId) {
      for (const el of candidates) {
        if (el.id === normalizedSlug) {
          return el;
        }
      }
    }
  }

  if (typeof document !== 'undefined') {
    const byId = document.getElementById(targetId);
    if (byId) return byId;
    if (normalizedSlug && normalizedSlug !== targetId) {
      return document.getElementById(normalizedSlug);
    }
  }

  return null;
}

interface HeadingAnchorLinkProps {
  readonly id: string;
  readonly label: string;
  readonly isActive?: boolean;
  readonly onNavigate: (id: string) => boolean;
}

const HeadingAnchorLink: React.FC<HeadingAnchorLinkProps> = ({
  id,
  label,
  isActive = false,
  onNavigate,
}) => {
  const { copied, copy } = useClipboardCopy(1800);

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onNavigate(id);
    if (typeof window !== 'undefined') {
      const url = `${window.location.origin}${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`;
      void copy(url);
    }
  };

  return (
    <a
      href={`#${encodeURIComponent(id)}`}
      onClick={handleClick}
      aria-label={copied ? 'Heading link copied' : `Copy link to ${label}`}
      title={copied ? 'Link copied' : 'Copy link to heading'}
      className={`heading-anchor no-print not-prose inline-flex items-center justify-center align-middle ml-2 p-1 rounded-md transition-opacity duration-150 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
        copied
          ? 'opacity-100 text-success dark:text-emerald-400 bg-emerald-500/10'
          : isActive
            ? 'opacity-100 text-brand-500 dark:text-accent-soft hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
            : 'opacity-50 sm:opacity-0 sm:group-hover/heading:opacity-100 text-text-muted-light dark:text-text-muted-dark hover:text-brand-500 dark:hover:text-accent-soft hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
      }`}
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 micro-check-draw" strokeWidth={2} />
      ) : (
        <Link2 className="w-3.5 h-3.5" strokeWidth={1.75} />
      )}
    </a>
  );
};

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

interface MarkdownPreviewProps {
  readonly rawContent: string;
  readonly theme: ThemeMode;
  readonly forceLight?: boolean;
  readonly enableHeadingLinks?: boolean;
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

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  rawContent,
  theme,
  forceLight = false,
  enableHeadingLinks = true,
}) => {
  const effectiveTheme: ThemeMode = forceLight ? 'light' : theme;
  const effectiveHeadingLinks = enableHeadingLinks && !forceLight;
  const articleRef = useRef<HTMLElement | null>(null);
  const scrolledHashRef = useRef<string | null>(null);
  const [activeAnchorId, setActiveAnchorId] = useState<string | null>(null);
  const parsed = useMemo(() => parseFrontmatter(rawContent), [rawContent]);
  const detailEntries = useMemo(
    () => Object.entries(parsed.frontmatter),
    [parsed.frontmatter],
  );

  const navigateToHeading = useCallback(
    (targetId: string, updateHistory = true): boolean => {
      const targetEl = findAnchorTargetElement(articleRef.current, targetId);
      if (!targetEl) return false;

      const resolvedId = targetEl.id || targetId;
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveAnchorId(resolvedId);

      if (updateHistory && effectiveHeadingLinks && typeof window !== 'undefined') {
        const nextHash = `#${encodeURIComponent(resolvedId)}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}${nextHash}`,
          );
        }
        scrolledHashRef.current = resolvedId;
      }

      return true;
    },
    [effectiveHeadingLinks],
  );

  useEffect(() => {
    if (!effectiveHeadingLinks || typeof window === 'undefined') {
      setActiveAnchorId(null);
      return;
    }

    const scrollFromLocationHash = (forceScroll: boolean) => {
      const target = resolveHeadingAnchorTarget(window.location.hash);
      if (!target) {
        scrolledHashRef.current = null;
        setActiveAnchorId(null);
        return;
      }
      if (!forceScroll && scrolledHashRef.current === target) {
        return;
      }
      window.requestAnimationFrame(() => {
        if (navigateToHeading(target, false)) {
          scrolledHashRef.current = target;
        }
      });
    };

    scrollFromLocationHash(false);

    const handleHashChange = () => {
      scrollFromLocationHash(true);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [effectiveHeadingLinks, navigateToHeading, parsed.bodyContent]);

  const renderHeading = (
    Tag: HeadingTag,
    {
      children,
      id,
      className,
      node: _node,
      ...props
    }: React.HTMLAttributes<HTMLHeadingElement> & { readonly node?: unknown },
  ) => {
    const plainText = extractPlainText(children).trim();
    const resolvedId = id || slugifyHeading(plainText) || undefined;
    const isActiveAnchor =
      effectiveHeadingLinks && Boolean(resolvedId && activeAnchorId === resolvedId);
    const mergedClassName = className ? `group/heading ${className}` : 'group/heading';
    return (
      <Tag
        id={resolvedId}
        data-heading-active={isActiveAnchor ? 'true' : undefined}
        className={mergedClassName}
        {...props}
      >
        <span className="heading-text">
          <span className="heading-label">{children}</span>
          {effectiveHeadingLinks && resolvedId && (
            <HeadingAnchorLink
              id={resolvedId}
              label={plainText || resolvedId}
              isActive={isActiveAnchor}
              onNavigate={(targetId) => navigateToHeading(targetId, true)}
            />
          )}
        </span>
      </Tag>
    );
  };

  // Keep stable component identities so interactive table filter state survives re-renders
  const MarkdownTable = useMemo(() => {
    const TableComponent: React.FC<
      React.TableHTMLAttributes<HTMLTableElement> & {
        readonly 'data-section-level'?: string;
        readonly node?: unknown;
      }
    > = ({ children, 'data-section-level': sectionLevel, node: _node, ...tableProps }) => (
      <FilterableMarkdownTable
        tableProps={tableProps}
        sectionLevel={typeof sectionLevel === 'string' ? sectionLevel : undefined}
        forceLight={forceLight}
      >
        {children}
      </FilterableMarkdownTable>
    );
    TableComponent.displayName = 'MarkdownTable';
    return TableComponent;
  }, [forceLight]);

  const MarkdownThead = useMemo(() => {
    const TheadComponent: React.FC<
      React.HTMLAttributes<HTMLTableSectionElement> & { readonly node?: unknown }
    > = ({ children, node: _node, ...props }) => (
      <thead
        className={
          forceLight
            ? 'bg-canvas-light border-b border-border-light'
            : 'bg-canvas-light dark:bg-canvas-dark border-b border-border-light dark:border-border-dark'
        }
        {...props}
      >
        {children}
      </thead>
    );
    TheadComponent.displayName = 'MarkdownThead';
    return TheadComponent;
  }, [forceLight]);

  return (
    <div className="space-y-8">
      {parsed.hasFrontmatter && (
        <div
          className={`pdf-avoid-break rounded-xl border p-4 ${
            forceLight
              ? 'border-border-light bg-canvas-light'
              : 'border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark'
          }`}
        >
          {parsed.frontmatterError ? (
            <div className="flex items-start gap-2 text-xs text-error">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span>{parsed.frontmatterError}</span>
            </div>
          ) : detailEntries.length > 0 ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
              {detailEntries.map(([key, value]) => (
                <div key={key} className="space-y-1">
                  <dt
                    className={
                      forceLight
                        ? 'text-text-muted-light'
                        : 'text-text-muted-light dark:text-text-muted-dark'
                    }
                  >
                    {formatDetailLabel(key)}
                  </dt>
                  <dd
                    className={`break-words ${
                      forceLight
                        ? 'text-text-primary-light'
                        : 'text-text-primary-light dark:text-text-primary-dark'
                    }`}
                  >
                    {Array.isArray(value) ? (
                      <div className="flex flex-wrap gap-1.5">
                        {value.map((item, idx) => (
                          <span
                            key={`${key}-${idx}`}
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs ${
                              forceLight
                                ? 'bg-surface-muted-light text-text-secondary-light'
                                : 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark'
                            }`}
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
            <p
              className={`text-xs ${
                forceLight
                  ? 'text-text-muted-light'
                  : 'text-text-muted-light dark:text-text-muted-dark'
              }`}
            >
              No details added yet
            </p>
          )}
        </div>
      )}

      {parsed.bodyContent.trim() ? (
        <article
          ref={articleRef}
          data-force-light={forceLight ? 'true' : undefined}
          className={`prose prose-stone ${
            forceLight ? '' : 'dark:prose-invert'
          } prose-editorial max-w-none prose-p:leading-relaxed prose-a:text-brand-500 ${
            forceLight ? '' : 'dark:prose-a:text-accent-soft'
          } hover:prose-a:underline prose-blockquote:border-l-brand-500/60 ${
            forceLight ? '' : 'dark:prose-blockquote:border-l-accent-soft/60'
          } prose-blockquote:not-italic prose-pre:bg-canvas-dark prose-pre:text-text-primary-dark prose-pre:rounded-xl prose-code:before:content-none prose-code:after:content-none`}
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath, remarkUnderline]}
            rehypePlugins={[rehypeKatex, rehypeHeadingSections]}
            components={{
              h1(props) {
                return renderHeading('h1', props);
              },
              h2(props) {
                return renderHeading('h2', props);
              },
              h3(props) {
                return renderHeading('h3', props);
              },
              h4(props) {
                return renderHeading('h4', props);
              },
              h5(props) {
                return renderHeading('h5', props);
              },
              h6(props) {
                return renderHeading('h6', props);
              },
              u({ children, ...props }) {
                return (
                  <u className="underline underline-offset-4 decoration-1" {...props}>
                    {children}
                  </u>
                );
              },
              a({ href, children, onClick, ...props }) {
                const isExternal =
                  typeof href === 'string' &&
                  (href.startsWith('http://') || href.startsWith('https://'));
                const anchorTarget = resolveHeadingAnchorTarget(href);

                const handleClick = anchorTarget
                  ? (event: React.MouseEvent<HTMLAnchorElement>) => {
                      onClick?.(event);
                      if (event.defaultPrevented) return;
                      if (navigateToHeading(anchorTarget, true)) {
                        event.preventDefault();
                      }
                    }
                  : onClick;

                return (
                  <a
                    href={href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    onClick={handleClick}
                    {...props}
                  >
                    {children}
                  </a>
                );
              },
              img({ src, alt, title, ...props }) {
                return (
                  <img
                    src={src}
                    alt={alt ?? ''}
                    title={title}
                    loading={forceLight ? 'eager' : 'lazy'}
                    className={`pdf-avoid-break rounded-xl max-w-full h-auto border ${
                      forceLight
                        ? 'border-border-light'
                        : 'border-border-light dark:border-border-dark'
                    }`}
                    {...props}
                  />
                );
              },
              blockquote({ children, ...props }) {
                const sectionLevel = (props as Record<string, unknown>)[
                  'data-section-level'
                ] as string | undefined;
                const callout = parseGitHubCallout(children);
                if (callout) {
                  const style = CALLOUT_STYLES[callout.kind];
                  const Icon = style.icon;
                  return (
                    <div
                      data-section-level={sectionLevel}
                      className={`pdf-avoid-break not-prose my-5 rounded-xl border-l-4 border px-4 py-3 text-sm ${style.container}`}
                    >
                      <div
                        className={`flex items-center gap-2 font-medium text-xs uppercase tracking-wider mb-1.5 ${style.title}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                        <span>{style.label}</span>
                      </div>
                      <div className="prose prose-stone dark:prose-invert prose-sm max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                        {callout.rest}
                      </div>
                    </div>
                  );
                }

                return <blockquote {...props}>{children}</blockquote>;
              },
              table: MarkdownTable,
              thead: MarkdownThead,
              th({ children, style, ...props }) {
                return (
                  <th
                    style={style}
                    className={`px-4 py-2.5 font-semibold text-xs uppercase tracking-wide ${
                      forceLight
                        ? 'text-text-secondary-light'
                        : 'text-text-secondary-light dark:text-text-secondary-dark'
                    }`}
                    {...props}
                  >
                    {children}
                  </th>
                );
              },
              td({ children, style, ...props }) {
                return (
                  <td
                    style={style}
                    className={`px-4 py-2.5 border-t ${
                      forceLight
                        ? 'border-border-light'
                        : 'border-border-light dark:border-border-dark'
                    }`}
                    {...props}
                  >
                    {children}
                  </td>
                );
              },
              input({ type, checked, ...props }) {
                if (type === 'checkbox') {
                  return (
                    <input
                      type="checkbox"
                      checked={Boolean(checked)}
                      readOnly
                      className="mr-2 align-middle accent-brand-500 rounded pointer-events-none"
                      {...props}
                    />
                  );
                }
                return <input type={type} checked={checked} {...props} />;
              },
              pre({ children, ...props }) {
                const sectionLevel = (props as Record<string, unknown>)[
                  'data-section-level'
                ] as string | undefined;
                const extracted = extractFencedCodeFromPre(children);
                if (!extracted) {
                  return <pre {...props}>{children}</pre>;
                }
                if (extracted.language === 'mermaid') {
                  return (
                    <MermaidDiagram
                      chart={extracted.code}
                      theme={effectiveTheme}
                      sectionLevel={sectionLevel}
                    />
                  );
                }
                return (
                  <FencedCodeBlock
                    code={extracted.code}
                    language={extracted.language}
                    sectionLevel={sectionLevel}
                  />
                );
              },
              code({ children, ...props }) {
                return (
                  <code
                    className={`rounded-md px-1.5 py-0.5 text-[0.875em] font-mono ${
                      forceLight
                        ? 'bg-surface-muted-light text-text-primary-light'
                        : 'bg-surface-muted-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark'
                    }`}
                    {...props}
                  >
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
        <p
          className={`text-sm ${
            forceLight
              ? 'text-text-muted-light'
              : 'text-text-muted-light dark:text-text-muted-dark'
          }`}
        >
          Your formatted note will appear here as you write.
        </p>
      )}
    </div>
  );
};
