export type ColumnFilters = Readonly<Record<number, string>>;

export type TableFilterState =
  | {
      readonly status: 'closed';
      readonly filters: ColumnFilters;
    }
  | {
      readonly status: 'open';
      readonly filters: ColumnFilters;
    };

export type TableFilterAction =
  | { readonly type: 'OPEN' }
  | { readonly type: 'CLOSE' }
  | { readonly type: 'TOGGLE' }
  | {
      readonly type: 'SET_COLUMN_FILTER';
      readonly columnIndex: number;
      readonly query: string;
    }
  | {
      readonly type: 'CLEAR_COLUMN_FILTER';
      readonly columnIndex: number;
    }
  | { readonly type: 'RESET_ALL' }
  | {
      readonly type: 'SYNC_COLUMN_COUNT';
      readonly columnCount: number;
    };

export const INITIAL_TABLE_FILTER_STATE: TableFilterState = {
  status: 'closed',
  filters: {},
};

export function getActiveFilterCount(filters: ColumnFilters): number {
  let count = 0;
  for (const value of Object.values(filters)) {
    if (value.trim().length > 0) {
      count += 1;
    }
  }
  return count;
}

export function hasActiveFilters(filters: ColumnFilters): boolean {
  return getActiveFilterCount(filters) > 0;
}

export function matchesColumnFilters(
  rowCells: readonly string[],
  filters: ColumnFilters,
): boolean {
  for (const [key, rawQuery] of Object.entries(filters)) {
    const needle = rawQuery.trim().toLowerCase();
    if (!needle) continue;
    const colIndex = Number(key);
    const cellText = (rowCells[colIndex] ?? '').toLowerCase();
    if (!cellText.includes(needle)) {
      return false;
    }
  }
  return true;
}

function omitColumnFilter(
  filters: ColumnFilters,
  columnIndex: number,
): ColumnFilters {
  if (!(columnIndex in filters)) {
    return filters;
  }
  const next: Record<number, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    const idx = Number(key);
    if (idx !== columnIndex) {
      next[idx] = value;
    }
  }
  return next;
}

export function tableFilterReducer(
  state: TableFilterState,
  action: TableFilterAction,
): TableFilterState {
  switch (action.type) {
    case 'OPEN':
      if (state.status === 'open') return state;
      return { status: 'open', filters: state.filters };

    case 'CLOSE':
      if (state.status === 'closed') return state;
      return { status: 'closed', filters: state.filters };

    case 'TOGGLE':
      return state.status === 'open'
        ? { status: 'closed', filters: state.filters }
        : { status: 'open', filters: state.filters };

    case 'SET_COLUMN_FILTER': {
      if (state.status !== 'open') return state;
      if (!Number.isInteger(action.columnIndex) || action.columnIndex < 0) {
        return state;
      }
      if (action.query.length === 0) {
        const nextFilters = omitColumnFilter(state.filters, action.columnIndex);
        if (nextFilters === state.filters) return state;
        return { ...state, filters: nextFilters };
      }
      if (state.filters[action.columnIndex] === action.query) {
        return state;
      }
      return {
        ...state,
        filters: {
          ...state.filters,
          [action.columnIndex]: action.query,
        },
      };
    }

    case 'CLEAR_COLUMN_FILTER': {
      const nextFilters = omitColumnFilter(state.filters, action.columnIndex);
      if (nextFilters === state.filters) return state;
      return { ...state, filters: nextFilters };
    }

    case 'RESET_ALL': {
      if (Object.keys(state.filters).length === 0) return state;
      return { ...state, filters: {} };
    }

    case 'SYNC_COLUMN_COUNT': {
      const safeCount = Math.max(0, Math.floor(action.columnCount));
      let changed = false;
      const next: Record<number, string> = {};
      for (const [key, value] of Object.entries(state.filters)) {
        const idx = Number(key);
        if (idx >= 0 && idx < safeCount) {
          next[idx] = value;
        } else {
          changed = true;
        }
      }
      if (!changed) return state;
      return { ...state, filters: next };
    }

    default:
      return state;
  }
}
