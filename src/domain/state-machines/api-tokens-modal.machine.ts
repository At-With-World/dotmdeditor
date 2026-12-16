import {
  DEFAULT_API_TOKEN_SCOPES,
  type ApiTokenExpiryOption,
  type ApiTokenScope,
  type ApiTokenSummary,
  type CreatedApiToken,
} from '../entities/api-token.ts';

export type McpClientConfigTab =
  | 'antigravity'
  | 'claude-code'
  | 'claude-desktop'
  | 'curl';

export interface ApiTokenCreateForm {
  readonly name: string;
  readonly scopes: readonly ApiTokenScope[];
  readonly expiry: ApiTokenExpiryOption;
}

export type ApiTokensModalState =
  | { readonly status: 'closed' }
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | {
      readonly status: 'ready';
      readonly tokens: readonly ApiTokenSummary[];
      readonly createForm: ApiTokenCreateForm;
      readonly isCreating: boolean;
      readonly revokingTokenId: string | null;
      readonly newlyCreatedToken: CreatedApiToken | null;
      readonly activeConfigTab: McpClientConfigTab;
      readonly inlineError: string | null;
    };

export type ApiTokensModalEvent =
  | { readonly type: 'OPEN' }
  | { readonly type: 'CLOSE' }
  | { readonly type: 'LOAD_SUCCESS'; readonly tokens: readonly ApiTokenSummary[] }
  | { readonly type: 'LOAD_FAILURE'; readonly message: string }
  | { readonly type: 'SET_NAME'; readonly name: string }
  | { readonly type: 'TOGGLE_SCOPE'; readonly scope: ApiTokenScope }
  | { readonly type: 'SET_EXPIRY'; readonly expiry: ApiTokenExpiryOption }
  | { readonly type: 'SET_CONFIG_TAB'; readonly tab: McpClientConfigTab }
  | { readonly type: 'CREATE_START' }
  | { readonly type: 'CREATE_SUCCESS'; readonly created: CreatedApiToken }
  | { readonly type: 'CREATE_FAILURE'; readonly message: string }
  | { readonly type: 'DISMISS_NEW_TOKEN' }
  | { readonly type: 'REVOKE_START'; readonly tokenId: string }
  | { readonly type: 'REVOKE_SUCCESS'; readonly tokenId: string; readonly revokedAt: string }
  | { readonly type: 'REVOKE_FAILURE'; readonly message: string }
  | { readonly type: 'CLEAR_INLINE_ERROR' };

export const INITIAL_API_TOKEN_CREATE_FORM: ApiTokenCreateForm = {
  name: '',
  scopes: [...DEFAULT_API_TOKEN_SCOPES],
  expiry: 'never',
};

export function createInitialApiTokensModalState(): ApiTokensModalState {
  return { status: 'closed' };
}

export function apiTokensModalReducer(
  state: ApiTokensModalState,
  event: ApiTokensModalEvent,
): ApiTokensModalState {
  switch (event.type) {
    case 'OPEN':
      return { status: 'loading' };

    case 'CLOSE':
      return { status: 'closed' };

    case 'LOAD_SUCCESS':
      if (state.status === 'closed') return state;
      return {
        status: 'ready',
        tokens: event.tokens,
        createForm:
          state.status === 'ready'
            ? state.createForm
            : INITIAL_API_TOKEN_CREATE_FORM,
        isCreating: false,
        revokingTokenId: null,
        newlyCreatedToken:
          state.status === 'ready' ? state.newlyCreatedToken : null,
        activeConfigTab:
          state.status === 'ready' ? state.activeConfigTab : 'antigravity',
        inlineError: null,
      };

    case 'LOAD_FAILURE':
      if (state.status === 'closed') return state;
      return { status: 'error', message: event.message };

    case 'SET_NAME':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        createForm: { ...state.createForm, name: event.name },
        inlineError: null,
      };

    case 'TOGGLE_SCOPE': {
      if (state.status !== 'ready') return state;
      const exists = state.createForm.scopes.includes(event.scope);
      let nextScopes: ApiTokenScope[];
      if (exists) {
        nextScopes = state.createForm.scopes.filter((s) => s !== event.scope);
        // Always keep at least one scope selected
        if (nextScopes.length === 0) return state;
      } else {
        nextScopes = [...state.createForm.scopes, event.scope];
        // Writing docs or shares implies reading docs is helpful; keep user choice intact
      }
      return {
        ...state,
        createForm: { ...state.createForm, scopes: nextScopes },
        inlineError: null,
      };
    }

    case 'SET_EXPIRY':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        createForm: { ...state.createForm, expiry: event.expiry },
        inlineError: null,
      };

    case 'SET_CONFIG_TAB':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        activeConfigTab: event.tab,
      };

    case 'CREATE_START':
      if (state.status !== 'ready' || state.isCreating) return state;
      return {
        ...state,
        isCreating: true,
        inlineError: null,
      };

    case 'CREATE_SUCCESS':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        isCreating: false,
        tokens: [event.created.token, ...state.tokens],
        createForm: {
          ...INITIAL_API_TOKEN_CREATE_FORM,
          scopes: [...state.createForm.scopes],
          expiry: state.createForm.expiry,
        },
        newlyCreatedToken: event.created,
        inlineError: null,
      };

    case 'CREATE_FAILURE':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        isCreating: false,
        inlineError: event.message,
      };

    case 'DISMISS_NEW_TOKEN':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        newlyCreatedToken: null,
      };

    case 'REVOKE_START':
      if (state.status !== 'ready' || state.revokingTokenId !== null) return state;
      return {
        ...state,
        revokingTokenId: event.tokenId,
        inlineError: null,
      };

    case 'REVOKE_SUCCESS':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        revokingTokenId: null,
        tokens: state.tokens.map((t) =>
          t.id === event.tokenId ? { ...t, revokedAt: event.revokedAt } : t,
        ),
        newlyCreatedToken:
          state.newlyCreatedToken?.token.id === event.tokenId
            ? null
            : state.newlyCreatedToken,
      };

    case 'REVOKE_FAILURE':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        revokingTokenId: null,
        inlineError: event.message,
      };

    case 'CLEAR_INLINE_ERROR':
      if (state.status !== 'ready') return state;
      return {
        ...state,
        inlineError: null,
      };
  }
}
