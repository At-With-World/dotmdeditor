import type { DocumentShareInfo, ShareExpiryOption } from '../entities/share';

/**
 * Explicit Finite State Machine for the Share Modal lifecycle.
 *
 * Replaces 8 independent `useState` flags (`shareInfo`, `isLoading`, `loadError`,
 * `reloadNonce`, `isMutating`, `expiry`, `copied`, `confirmRotate`) so impossible
 * states (e.g. confirming rotation while private, or loading + error simultaneously)
 * are unrepresentable at the type level.
 */

export type ShareModalState =
  | {
      readonly status: 'loading';
      readonly expiry: ShareExpiryOption;
      readonly allowDownload: boolean;
      readonly allowDownloadPdf: boolean;
    }
  | {
      readonly status: 'load_error';
      readonly error: string;
      readonly expiry: ShareExpiryOption;
      readonly allowDownload: boolean;
      readonly allowDownloadPdf: boolean;
    }
  | {
      readonly status: 'private';
      readonly expiry: ShareExpiryOption;
      readonly allowDownload: boolean;
      readonly allowDownloadPdf: boolean;
      readonly isMutating: boolean;
    }
  | {
      readonly status: 'shared';
      readonly shareInfo: DocumentShareInfo;
      readonly expiry: ShareExpiryOption;
      readonly allowDownload: boolean;
      readonly allowDownloadPdf: boolean;
      readonly substate: 'idle' | 'confirming_rotate' | 'mutating';
    };

export type ShareModalEvent =
  | { readonly type: 'LOAD_START' }
  | { readonly type: 'LOAD_SUCCESS'; readonly shareInfo: DocumentShareInfo | null }
  | { readonly type: 'LOAD_FAILURE'; readonly error: string }
  | { readonly type: 'SET_EXPIRY'; readonly expiry: ShareExpiryOption }
  | { readonly type: 'SET_ALLOW_DOWNLOAD'; readonly allowDownload: boolean }
  | { readonly type: 'SET_ALLOW_DOWNLOAD_PDF'; readonly allowDownloadPdf: boolean }
  | { readonly type: 'MUTATION_START' }
  | { readonly type: 'SHARE_ENABLED'; readonly shareInfo: DocumentShareInfo }
  | { readonly type: 'SHARE_UPDATED'; readonly shareInfo: DocumentShareInfo }
  | { readonly type: 'SHARE_REVOKED' }
  | { readonly type: 'MUTATION_FAILURE' }
  | { readonly type: 'REQUEST_ROTATE_CONFIRM' }
  | { readonly type: 'CANCEL_ROTATE_CONFIRM' };

export function createInitialShareModalState(): ShareModalState {
  return {
    status: 'loading',
    expiry: 'never',
    allowDownload: false,
    allowDownloadPdf: false,
  };
}

export function shareModalReducer(
  state: ShareModalState,
  event: ShareModalEvent,
): ShareModalState {
  switch (event.type) {
    case 'LOAD_START':
      return {
        status: 'loading',
        expiry: state.expiry,
        allowDownload: state.allowDownload,
        allowDownloadPdf: state.allowDownloadPdf,
      };

    case 'LOAD_SUCCESS':
      if (event.shareInfo && event.shareInfo.isActive) {
        return {
          status: 'shared',
          shareInfo: event.shareInfo,
          expiry: state.expiry,
          allowDownload: event.shareInfo.allowDownload,
          allowDownloadPdf: event.shareInfo.allowDownloadPdf,
          substate: 'idle',
        };
      }
      return {
        status: 'private',
        expiry: state.expiry,
        allowDownload: false,
        allowDownloadPdf: false,
        isMutating: false,
      };

    case 'LOAD_FAILURE':
      return {
        status: 'load_error',
        error: event.error,
        expiry: state.expiry,
        allowDownload: state.allowDownload,
        allowDownloadPdf: state.allowDownloadPdf,
      };

    case 'SET_EXPIRY':
      return { ...state, expiry: event.expiry };

    case 'SET_ALLOW_DOWNLOAD':
      return { ...state, allowDownload: event.allowDownload };

    case 'SET_ALLOW_DOWNLOAD_PDF':
      return { ...state, allowDownloadPdf: event.allowDownloadPdf };

    case 'MUTATION_START':
      if (state.status === 'private') {
        return { ...state, isMutating: true };
      }
      if (state.status === 'shared') {
        return { ...state, substate: 'mutating' };
      }
      return state;

    case 'SHARE_ENABLED':
    case 'SHARE_UPDATED':
      return {
        status: 'shared',
        shareInfo: event.shareInfo,
        expiry: state.expiry,
        allowDownload: event.shareInfo.allowDownload,
        allowDownloadPdf: event.shareInfo.allowDownloadPdf,
        substate: 'idle',
      };

    case 'SHARE_REVOKED':
      return {
        status: 'private',
        expiry: state.expiry,
        allowDownload: false,
        allowDownloadPdf: false,
        isMutating: false,
      };

    case 'MUTATION_FAILURE':
      if (state.status === 'private') {
        return { ...state, isMutating: false };
      }
      if (state.status === 'shared') {
        return {
          ...state,
          allowDownload: state.shareInfo.allowDownload,
          allowDownloadPdf: state.shareInfo.allowDownloadPdf,
          substate: 'idle',
        };
      }
      return state;

    case 'REQUEST_ROTATE_CONFIRM':
      if (state.status === 'shared' && state.substate === 'idle') {
        return { ...state, substate: 'confirming_rotate' };
      }
      return state;

    case 'CANCEL_ROTATE_CONFIRM':
      if (state.status === 'shared' && state.substate === 'confirming_rotate') {
        return { ...state, substate: 'idle' };
      }
      return state;
  }
}
