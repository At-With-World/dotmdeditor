import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  Copy,
  CornerDownLeft,
  FileCode2,
  GitBranch,
  Keyboard,
  Quote,
  Search,
  Sigma,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../domain/entities/ui';
import {
  GUIDE_CATEGORIES,
  filterGuideExamples,
  filterGuideShortcuts,
  type GuideCategoryId,
  type GuideExampleItem,
  type GuideShortcutItem,
} from '../domain/services/markdown-guide';
import type {
  HelpModalAction,
  HelpModalState,
} from '../domain/state-machines/help-modal.machine';
import { useClipboardCopy } from '../lib/use-clipboard';
import { MarkdownPreview } from './MarkdownPreview';

interface HelpModalProps {
  readonly state: HelpModalState;
  readonly dispatch: React.Dispatch<HelpModalAction>;
  readonly theme: ThemeMode;
  readonly canInsert: boolean;
  readonly onInsertSnippet?: (markdown: string) => void;
}

const CATEGORY_ICONS: Record<
  GuideCategoryId,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  quotations: Quote,
  diagrams: GitBranch,
  math: Sigma,
  advanced: FileCode2,
  shortcuts: Keyboard,
};

interface ExampleCardProps {
  readonly item: GuideExampleItem;
  readonly theme: ThemeMode;
  readonly canInsert: boolean;
  readonly onInsert?: (markdown: string) => void;
}

const GuideExampleCard: React.FC<ExampleCardProps> = ({
  item,
  theme,
  canInsert,
  onInsert,
}) => {
  const { copied, copy } = useClipboardCopy(1600);

  return (
    <section className="rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark overflow-hidden">
      {/* Card Header */}
      <div className="px-4 py-3 border-b border-border-light dark:border-border-dark flex flex-wrap items-start justify-between gap-2 bg-canvas-light/60 dark:bg-canvas-dark/40">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-text-primary-light dark:text-text-primary-dark">
              {item.title}
            </h3>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[11px] bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark">
              {item.syntaxBadge}
            </span>
          </div>
          <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark leading-relaxed">
            {item.description}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void copy(item.markdown)}
            className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium border micro-press cursor-pointer transition-colors ${
              copied
                ? 'border-success/40 bg-emerald-500/10 text-success'
                : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
            }`}
            title="Copy markdown snippet"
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

          {canInsert && onInsert && (
            <button
              type="button"
              onClick={() => onInsert(item.markdown)}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 micro-press cursor-pointer transition-opacity"
              title="Insert into current note"
            >
              <CornerDownLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Insert</span>
            </button>
          )}
        </div>
      </div>

      {/* Side-by-side Markdown Source & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-border-light dark:divide-border-dark">
        <div className="p-4 bg-canvas-dark text-[#efebe4] flex flex-col">
          <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted-dark mb-2 select-none">
            Markdown
          </span>
          <pre className="m-0 overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-[#efebe4]">
            <code>{item.markdown}</code>
          </pre>
        </div>

        <div className="p-4 bg-surface-light dark:bg-surface-dark flex flex-col min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted-light dark:text-text-muted-dark mb-2 select-none">
            Live Preview
          </span>
          <div className="min-w-0 [&_.prose]:text-sm [&_.prose_p]:my-2 [&_.prose_pre]:my-2">
            <MarkdownPreview
              rawContent={item.markdown}
              theme={theme}
              enableHeadingLinks={false}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

const ShortcutRow: React.FC<{ readonly item: GuideShortcutItem }> = ({ item }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark">
    <div className="space-y-0.5 min-w-0">
      <div className="text-sm font-medium text-text-primary-light dark:text-text-primary-dark">
        {item.label}
      </div>
      <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
        {item.description}
      </p>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      {item.keys.map((keyLabel) => (
        <kbd
          key={keyLabel}
          className="inline-flex items-center justify-center min-w-[26px] h-6 px-2 rounded-md border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark font-mono text-[11px] font-medium text-text-primary-light dark:text-text-primary-dark shadow-[0_1px_0_rgba(0,0,0,0.06)]"
        >
          {keyLabel}
        </kbd>
      ))}
    </div>
  </div>
);

export const HelpModal: React.FC<HelpModalProps> = ({
  state,
  dispatch,
  theme,
  canInsert,
  onInsertSnippet,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isOpen = state.status === 'open';
  const activeCategory: GuideCategoryId =
    state.status === 'open' ? state.activeCategory : state.lastCategory;
  const searchQuery = state.status === 'open' ? state.searchQuery : '';

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dispatch({ type: 'CLOSE' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dispatch, isOpen]);

  // Reset content scroll when switching categories
  useEffect(() => {
    if (isOpen && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeCategory, isOpen]);

  const filteredExamples = useMemo(
    () => filterGuideExamples(activeCategory, searchQuery),
    [activeCategory, searchQuery],
  );

  const filteredShortcuts = useMemo(
    () => filterGuideShortcuts(activeCategory, searchQuery),
    [activeCategory, searchQuery],
  );

  const activeCategoryMeta = useMemo(
    () => GUIDE_CATEGORIES.find((cat) => cat.id === activeCategory) ?? GUIDE_CATEGORIES[0],
    [activeCategory],
  );

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const isSearching = searchQuery.trim().length > 0;
  const totalResults = filteredExamples.length + filteredShortcuts.length;

  const handleInsert = (markdown: string) => {
    if (!onInsertSnippet) return;
    onInsertSnippet(markdown);
    dispatch({ type: 'CLOSE' });
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-canvas-dark/65 backdrop-blur-xs micro-backdrop-in"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dispatch({ type: 'CLOSE' });
        }
      }}
    >
      <div className="w-full max-w-5xl h-[88vh] max-h-[820px] flex flex-col rounded-2xl border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark shadow-2xl overflow-hidden micro-dialog-in">
        {/* Modal Header */}
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-brand-500/12 dark:bg-accent-soft/15 text-brand-500 dark:text-accent-soft flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h2
                  id="help-modal-title"
                  className="font-serif text-lg font-medium text-text-primary-light dark:text-text-primary-dark leading-tight"
                >
                  Markdown Guide
                </h2>
                <p className="text-xs text-text-muted-light dark:text-text-muted-dark truncate">
                  Quotations, callouts, Mermaid diagrams, KaTeX math &amp; advanced syntax
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'CLOSE' })}
              className="sm:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark cursor-pointer"
              aria-label="Close Markdown Guide"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted-light dark:text-text-muted-dark pointer-events-none"
                strokeWidth={1.75}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) =>
                  dispatch({ type: 'SET_SEARCH_QUERY', query: e.target.value })
                }
                placeholder="Search syntax (e.g. warning, mermaid, math)..."
                aria-label="Search Markdown Guide"
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-border-light dark:border-border-dark bg-canvas-light dark:bg-canvas-dark text-xs text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'CLEAR_SEARCH' });
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-5 w-5 inline-flex items-center justify-center rounded text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'CLOSE' })}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark micro-press cursor-pointer"
              title="Close (Esc)"
              aria-label="Close Markdown Guide"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Mobile Category Tabs */}
        <div className="md:hidden shrink-0 border-b border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {GUIDE_CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICONS[category.id];
            const isActive = !isSearching && activeCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() =>
                  dispatch({ type: 'SELECT_CATEGORY', category: category.id })
                }
                className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-brand-500/12 dark:bg-accent-soft/15 text-brand-500 dark:text-accent-soft'
                    : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{category.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body: Desktop Sidebar + Scrollable Tutorial Content */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <nav
            aria-label="Guide sections"
            className="hidden md:flex flex-col w-56 shrink-0 border-r border-border-light dark:border-border-dark bg-surface-light/60 dark:bg-surface-dark/60 p-3 gap-1 overflow-y-auto"
          >
            {GUIDE_CATEGORIES.map((category) => {
              const Icon = CATEGORY_ICONS[category.id];
              const isActive = !isSearching && activeCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'SELECT_CATEGORY', category: category.id })
                  }
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-medium cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-brand-500/12 dark:bg-accent-soft/15 text-brand-500 dark:text-accent-soft'
                      : 'text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.65} />
                  <span className="truncate">{category.label}</span>
                </button>
              );
            })}

            <div className="mt-auto pt-4 px-2 text-[11px] text-text-muted-light dark:text-text-muted-dark leading-relaxed">
              Tip: Press <kbd className="font-mono px-1 py-0.5 rounded bg-surface-muted-light dark:bg-surface-muted-dark">⌘/</kbd> anytime to open or close this guide.
            </div>
          </nav>

          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5"
          >
            {/* Section Intro */}
            <div className="space-y-1">
              {isSearching ? (
                <>
                  <h3 className="font-serif text-base font-medium text-text-primary-light dark:text-text-primary-dark">
                    Search results for &ldquo;{searchQuery.trim()}&rdquo;
                  </h3>
                  <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
                    {totalResults === 0
                      ? 'No matching syntax examples found.'
                      : `Showing ${totalResults} matching ${totalResults === 1 ? 'item' : 'items'} across all sections.`}
                  </p>
                </>
              ) : (
                <>
                  <h3 className="font-serif text-base font-medium text-text-primary-light dark:text-text-primary-dark">
                    {activeCategoryMeta?.label}
                  </h3>
                  <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
                    {activeCategoryMeta?.description}
                  </p>
                </>
              )}
            </div>

            {totalResults === 0 ? (
              <div className="rounded-xl border border-dashed border-border-light dark:border-border-dark p-8 text-center space-y-3">
                <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
                  Try searching for <span className="font-mono">callout</span>,{' '}
                  <span className="font-mono">warning</span>,{' '}
                  <span className="font-mono">mermaid</span>,{' '}
                  <span className="font-mono">matrix</span>, or{' '}
                  <span className="font-mono">table</span>.
                </p>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'CLEAR_SEARCH' })}
                  className="h-8 px-3 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredExamples.map((item) => (
                  <GuideExampleCard
                    key={item.id}
                    item={item}
                    theme={theme}
                    canInsert={canInsert}
                    onInsert={handleInsert}
                  />
                ))}

                {filteredShortcuts.length > 0 && (
                  <div className="space-y-2.5">
                    {filteredShortcuts.map((shortcut) => (
                      <ShortcutRow key={shortcut.id} item={shortcut} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
