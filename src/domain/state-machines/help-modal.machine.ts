import type { GuideCategoryId } from '../services/markdown-guide.ts';

export type HelpModalState =
  | {
      readonly status: 'closed';
      readonly lastCategory: GuideCategoryId;
    }
  | {
      readonly status: 'open';
      readonly activeCategory: GuideCategoryId;
      readonly searchQuery: string;
    };

export type HelpModalAction =
  | { readonly type: 'OPEN'; readonly category?: GuideCategoryId }
  | { readonly type: 'CLOSE' }
  | { readonly type: 'TOGGLE'; readonly category?: GuideCategoryId }
  | { readonly type: 'SELECT_CATEGORY'; readonly category: GuideCategoryId }
  | { readonly type: 'SET_SEARCH_QUERY'; readonly query: string }
  | { readonly type: 'CLEAR_SEARCH' };

export const INITIAL_HELP_MODAL_STATE: HelpModalState = {
  status: 'closed',
  lastCategory: 'quotations',
};

export function helpModalReducer(
  state: HelpModalState,
  action: HelpModalAction,
): HelpModalState {
  switch (action.type) {
    case 'OPEN':
      return {
        status: 'open',
        activeCategory:
          action.category ??
          (state.status === 'open' ? state.activeCategory : state.lastCategory),
        searchQuery: state.status === 'open' ? state.searchQuery : '',
      };

    case 'CLOSE':
      if (state.status === 'closed') {
        return state;
      }
      return {
        status: 'closed',
        lastCategory: state.activeCategory,
      };

    case 'TOGGLE':
      if (state.status === 'open') {
        return {
          status: 'closed',
          lastCategory: state.activeCategory,
        };
      }
      return {
        status: 'open',
        activeCategory: action.category ?? state.lastCategory,
        searchQuery: '',
      };

    case 'SELECT_CATEGORY':
      if (state.status !== 'open') {
        return state;
      }
      return {
        ...state,
        activeCategory: action.category,
        searchQuery: '',
      };

    case 'SET_SEARCH_QUERY':
      if (state.status !== 'open') {
        return state;
      }
      return {
        ...state,
        searchQuery: action.query,
      };

    case 'CLEAR_SEARCH':
      if (state.status !== 'open') {
        return state;
      }
      return {
        ...state,
        searchQuery: '',
      };
  }
}
