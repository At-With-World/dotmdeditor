import React, { useEffect, useMemo, useReducer, useRef } from 'react';
import { ListFilter, RotateCcw, Search, X } from 'lucide-react';
import {
  getActiveFilterCount,
  INITIAL_TABLE_FILTER_STATE,
  matchesColumnFilters,
  tableFilterReducer,
} from '../domain/state-machines/table-filter.machine';

interface ExtractedTableRow {
  readonly element: React.ReactElement;
  readonly cellTexts: readonly string[];
}

interface ParsedTableStructure {
  readonly theadElement: React.ReactElement<{ children?: React.ReactNode }> | null;
  readonly tbodyElement: React.ReactElement<{ children?: React.ReactNode }> | null;
  readonly columnLabels: readonly string[];
  readonly bodyRows: readonly ExtractedTableRow[];
}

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

function getValidElements(
  children: React.ReactNode,
): React.ReactElement<{ children?: React.ReactNode }>[] {
  return React.Children.toArray(children).filter(
    (child): child is React.ReactElement<{ children?: React.ReactNode }> =>
      React.isValidElement(child),
  );
}

function isTagOrNamedComponent(
  element: React.ReactElement,
  tagName: string,
  displayName: string,
): boolean {
  if (element.type === tagName) return true;
  if (typeof element.type === 'function') {
    return (
      (element.type as { displayName?: string }).displayName === displayName
    );
  }
  return false;
}

function parseTableStructure(children: React.ReactNode): ParsedTableStructure {
  const topElements = getValidElements(children);

  let theadElement: React.ReactElement<{ children?: React.ReactNode }> | null =
    null;
  let tbodyElement: React.ReactElement<{ children?: React.ReactNode }> | null =
    null;

  for (const el of topElements) {
    if (!theadElement && isTagOrNamedComponent(el, 'thead', 'MarkdownThead')) {
      theadElement = el;
    } else if (
      !tbodyElement &&
      isTagOrNamedComponent(el, 'tbody', 'MarkdownTbody')
    ) {
      tbodyElement = el;
    }
  }

  const columnLabels: string[] = [];
  if (theadElement) {
    const headerRows = getValidElements(theadElement.props.children);
    const firstHeaderRow = headerRows[0];
    if (firstHeaderRow) {
      const headerCells = getValidElements(firstHeaderRow.props.children);
      headerCells.forEach((cell, idx) => {
        const label = extractPlainText(cell.props.children).trim();
        columnLabels.push(label || `Column ${idx + 1}`);
      });
    }
  }

  const bodyRows: ExtractedTableRow[] = [];
  if (tbodyElement) {
    const rowElements = getValidElements(tbodyElement.props.children);
    for (const rowEl of rowElements) {
      const cells = getValidElements(rowEl.props.children);
      const cellTexts = cells.map((cell) =>
        extractPlainText(cell.props.children).trim(),
      );
      bodyRows.push({ element: rowEl, cellTexts });
    }
  }

  return {
    theadElement,
    tbodyElement,
    columnLabels,
    bodyRows,
  };
}

export interface FilterableMarkdownTableProps {
  readonly children: React.ReactNode;
  readonly tableProps: React.TableHTMLAttributes<HTMLTableElement>;
  readonly sectionLevel?: string;
  readonly forceLight?: boolean;
}

export const FilterableMarkdownTable: React.FC<FilterableMarkdownTableProps> = ({
  children,
  tableProps,
  sectionLevel,
  forceLight = false,
}) => {
  const parsed = useMemo(() => parseTableStructure(children), [children]);
  const columnCount = parsed.columnLabels.length;
  const totalRowCount = parsed.bodyRows.length;

  const [state, dispatch] = useReducer(
    tableFilterReducer,
    INITIAL_TABLE_FILTER_STATE,
  );
  const firstInputRef = useRef<HTMLInputElement>(null);
  const prevStatusRef = useRef(state.status);

  useEffect(() => {
    dispatch({ type: 'SYNC_COLUMN_COUNT', columnCount });
  }, [columnCount]);

  useEffect(() => {
    if (prevStatusRef.current === 'closed' && state.status === 'open') {
      firstInputRef.current?.focus();
    }
    prevStatusRef.current = state.status;
  }, [state.status]);

  const activeFilterCount = useMemo(
    () => getActiveFilterCount(state.filters),
    [state.filters],
  );
  const isFiltering = activeFilterCount > 0;

  const filteredRows = useMemo(() => {
    if (!isFiltering) return parsed.bodyRows;
    return parsed.bodyRows.filter((row) =>
      matchesColumnFilters(row.cellTexts, state.filters),
    );
  }, [isFiltering, parsed.bodyRows, state.filters]);

  // Fall back to a plain static table for print/PDF export or empty/headerless tables
  if (
    forceLight ||
    !parsed.theadElement ||
    !parsed.tbodyElement ||
    columnCount === 0 ||
    totalRowCount === 0
  ) {
    return (
      <div
        data-section-level={sectionLevel}
        className={`my-6 overflow-x-auto rounded-xl border ${
          forceLight
            ? 'border-border-light'
            : 'border-border-light dark:border-border-dark'
        }`}
      >
        <table className="!my-0 w-full border-collapse text-sm" {...tableProps}>
          {children}
        </table>
      </div>
    );
  }

  const isFilterBarOpen = state.status === 'open';
  const visibleRowCount = filteredRows.length;
  const rowWord = totalRowCount === 1 ? 'row' : 'rows';

  const filterRow = isFilterBarOpen ? (
    <tr
      key="__table-filter-row"
      className="no-print border-t border-border-light/80 dark:border-border-dark/80 bg-surface-light dark:bg-surface-dark"
    >
      {parsed.columnLabels.map((label, colIndex) => {
        const value = state.filters[colIndex] ?? '';
        const hasValue = value.length > 0;
        return (
          <th
            key={`filter-col-${colIndex}`}
            scope="col"
            className="px-2.5 py-2 font-normal normal-case tracking-normal align-middle"
          >
            <div className="relative flex items-center min-w-[7rem]">
              <Search
                className="pointer-events-none absolute left-2 w-3 h-3 text-text-muted-light dark:text-text-muted-dark"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                ref={colIndex === 0 ? firstInputRef : undefined}
                type="text"
                value={value}
                onChange={(e) =>
                  dispatch({
                    type: 'SET_COLUMN_FILTER',
                    columnIndex: colIndex,
                    query: e.target.value,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    if (hasValue) {
                      dispatch({
                        type: 'CLEAR_COLUMN_FILTER',
                        columnIndex: colIndex,
                      });
                    } else {
                      dispatch({ type: 'CLOSE' });
                    }
                  }
                }}
                placeholder={`Filter ${label}...`}
                aria-label={`Filter ${label}`}
                className={`w-full rounded-md border pl-6.5 py-1 text-xs font-normal leading-4 bg-canvas-light/80 dark:bg-canvas-dark/80 text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light/80 dark:placeholder:text-text-muted-dark/80 focus:outline-none focus:ring-1 focus:ring-brand-500/50 dark:focus:ring-accent-soft/50 transition-colors ${
                  hasValue
                    ? 'pr-6 border-brand-500/50 dark:border-accent-soft/50'
                    : 'pr-2 border-border-light dark:border-border-dark'
                }`}
              />
              {hasValue && (
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'CLEAR_COLUMN_FILTER',
                      columnIndex: colIndex,
                    })
                  }
                  className="absolute right-1.5 inline-flex items-center justify-center w-4 h-4 rounded text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark cursor-pointer transition-colors"
                  aria-label={`Clear ${label} filter`}
                  title={`Clear ${label} filter`}
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
            </div>
          </th>
        );
      })}
    </tr>
  ) : null;

  const enhancedThead = React.cloneElement(
    parsed.theadElement,
    {},
    parsed.theadElement.props.children,
    filterRow,
  );

  const enhancedTbody = React.cloneElement(
    parsed.tbodyElement,
    {},
    filteredRows.length > 0 ? (
      filteredRows.map((row) => row.element)
    ) : (
      <tr key="__table-empty-row">
        <td
          colSpan={columnCount}
          className="px-4 py-6 text-center text-xs border-t border-border-light dark:border-border-dark text-text-muted-light dark:text-text-muted-dark"
        >
          <div className="flex flex-col items-center justify-center gap-2">
            <span>No rows match the current filters.</span>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_ALL' })}
              className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-brand-500 dark:text-accent-soft hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark micro-press cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
              <span>Reset filters</span>
            </button>
          </div>
        </td>
      </tr>
    ),
  );

  return (
    <div
      data-section-level={sectionLevel}
      className="group/table my-6 rounded-xl border border-border-light dark:border-border-dark overflow-hidden"
    >
      {/* Compact table toolbar (hidden in print/PDF) */}
      <div className="no-print not-prose flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border-light/70 dark:border-border-dark/70 bg-canvas-light/70 dark:bg-canvas-dark/70">
        <span className="text-[11px] font-mono tabular-nums text-text-muted-light dark:text-text-muted-dark">
          {isFiltering ? (
            <>
              <span className="font-semibold text-brand-500 dark:text-accent-soft">
                {visibleRowCount}
              </span>
              <span>
                {' '}
                / {totalRowCount} {rowWord}
              </span>
            </>
          ) : (
            <span>
              {totalRowCount} {rowWord}
            </span>
          )}
        </span>

        <div className="flex items-center gap-1.5">
          {isFiltering && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_ALL' })}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark micro-press cursor-pointer transition-colors"
              title="Reset all column filters"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => dispatch({ type: 'TOGGLE' })}
            aria-expanded={isFilterBarOpen}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium micro-press cursor-pointer transition-colors ${
              isFilterBarOpen || isFiltering
                ? 'bg-brand-500/10 dark:bg-accent-soft/15 text-brand-600 dark:text-accent-soft'
                : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark'
            }`}
            title={isFilterBarOpen ? 'Hide column filters' : 'Filter columns'}
          >
            <ListFilter className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Filter</span>
            {isFiltering && (
              <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-brand-500 dark:bg-accent-soft text-[10px] font-semibold text-white dark:text-canvas-dark tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="!my-0 w-full border-collapse text-sm" {...tableProps}>
          {enhancedThead}
          {enhancedTbody}
        </table>
      </div>
    </div>
  );
};
