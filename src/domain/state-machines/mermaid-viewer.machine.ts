/**
 * Explicit Finite State Machine for Mermaid diagram inline zoom and
 * fullscreen lightbox (expand + zoom + pan) interactions.
 */

export const INLINE_MIN_ZOOM = 0.5;
export const INLINE_MAX_ZOOM = 3;
export const EXPANDED_MIN_ZOOM = 0.25;
export const EXPANDED_MAX_ZOOM = 4;
export const MERMAID_ZOOM_STEP = 0.25;

export type MermaidPanInteraction =
  | { readonly kind: 'idle' }
  | {
      readonly kind: 'panning';
      readonly startX: number;
      readonly startY: number;
      readonly originPanX: number;
      readonly originPanY: number;
    };

export type MermaidViewerState =
  | {
      readonly mode: 'inline';
      readonly scale: number;
    }
  | {
      readonly mode: 'expanded';
      readonly scale: number;
      readonly panX: number;
      readonly panY: number;
      readonly interaction: MermaidPanInteraction;
    };

export type MermaidViewerEvent =
  | { readonly type: 'ZOOM_IN' }
  | { readonly type: 'ZOOM_OUT' }
  | { readonly type: 'ZOOM_BY'; readonly delta: number }
  | { readonly type: 'RESET_VIEW' }
  | { readonly type: 'OPEN_EXPANDED' }
  | { readonly type: 'CLOSE_EXPANDED' }
  | { readonly type: 'PAN_START'; readonly clientX: number; readonly clientY: number }
  | { readonly type: 'PAN_MOVE'; readonly clientX: number; readonly clientY: number }
  | { readonly type: 'PAN_END' };

export const INITIAL_MERMAID_VIEWER_STATE: MermaidViewerState = {
  mode: 'inline',
  scale: 1,
};

function clampScale(value: number, min: number, max: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(max, Math.max(min, rounded));
}

export function mermaidViewerReducer(
  state: MermaidViewerState,
  event: MermaidViewerEvent,
): MermaidViewerState {
  switch (event.type) {
    case 'ZOOM_IN': {
      const nextScale =
        state.mode === 'inline'
          ? clampScale(state.scale + MERMAID_ZOOM_STEP, INLINE_MIN_ZOOM, INLINE_MAX_ZOOM)
          : clampScale(state.scale + MERMAID_ZOOM_STEP, EXPANDED_MIN_ZOOM, EXPANDED_MAX_ZOOM);
      return nextScale === state.scale ? state : { ...state, scale: nextScale };
    }

    case 'ZOOM_OUT': {
      const nextScale =
        state.mode === 'inline'
          ? clampScale(state.scale - MERMAID_ZOOM_STEP, INLINE_MIN_ZOOM, INLINE_MAX_ZOOM)
          : clampScale(state.scale - MERMAID_ZOOM_STEP, EXPANDED_MIN_ZOOM, EXPANDED_MAX_ZOOM);
      return nextScale === state.scale ? state : { ...state, scale: nextScale };
    }

    case 'ZOOM_BY': {
      const nextScale =
        state.mode === 'inline'
          ? clampScale(state.scale + event.delta, INLINE_MIN_ZOOM, INLINE_MAX_ZOOM)
          : clampScale(state.scale + event.delta, EXPANDED_MIN_ZOOM, EXPANDED_MAX_ZOOM);
      return nextScale === state.scale ? state : { ...state, scale: nextScale };
    }

    case 'RESET_VIEW': {
      if (state.mode === 'inline') {
        return state.scale === 1 ? state : { mode: 'inline', scale: 1 };
      }
      return {
        mode: 'expanded',
        scale: 1,
        panX: 0,
        panY: 0,
        interaction: { kind: 'idle' },
      };
    }

    case 'OPEN_EXPANDED': {
      if (state.mode === 'expanded') {
        return state;
      }
      return {
        mode: 'expanded',
        scale: 1,
        panX: 0,
        panY: 0,
        interaction: { kind: 'idle' },
      };
    }

    case 'CLOSE_EXPANDED': {
      if (state.mode === 'inline') {
        return state;
      }
      return {
        mode: 'inline',
        scale: 1,
      };
    }

    case 'PAN_START': {
      if (state.mode !== 'expanded') {
        return state;
      }
      return {
        ...state,
        interaction: {
          kind: 'panning',
          startX: event.clientX,
          startY: event.clientY,
          originPanX: state.panX,
          originPanY: state.panY,
        },
      };
    }

    case 'PAN_MOVE': {
      if (state.mode !== 'expanded' || state.interaction.kind !== 'panning') {
        return state;
      }
      return {
        ...state,
        panX: state.interaction.originPanX + (event.clientX - state.interaction.startX),
        panY: state.interaction.originPanY + (event.clientY - state.interaction.startY),
      };
    }

    case 'PAN_END': {
      if (state.mode !== 'expanded' || state.interaction.kind !== 'panning') {
        return state;
      }
      return {
        ...state,
        interaction: { kind: 'idle' },
      };
    }
  }
}
