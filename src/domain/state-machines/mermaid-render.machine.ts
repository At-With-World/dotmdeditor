/**
 * Explicit Finite State Machine for Mermaid diagram asynchronous rendering.
 *
 * Fixes the ambiguity where `svg === ''` and `error === null` previously meant
 * both "loading" and "empty input" (causing empty mermaid blocks to stay stuck
 * on "Drawing diagram" forever).
 */

export type MermaidRenderState =
  | { readonly status: 'empty' }
  | { readonly status: 'rendering' }
  | { readonly status: 'rendered'; readonly svg: string }
  | { readonly status: 'error'; readonly message: string };

export type MermaidRenderEvent =
  | { readonly type: 'RESET_EMPTY' }
  | { readonly type: 'RENDER_START' }
  | { readonly type: 'RENDER_SUCCESS'; readonly svg: string }
  | { readonly type: 'RENDER_FAILURE'; readonly message: string };

export const INITIAL_MERMAID_RENDER_STATE: MermaidRenderState = { status: 'empty' };

export function mermaidRenderReducer(
  _state: MermaidRenderState,
  event: MermaidRenderEvent,
): MermaidRenderState {
  switch (event.type) {
    case 'RESET_EMPTY':
      return { status: 'empty' };
    case 'RENDER_START':
      return { status: 'rendering' };
    case 'RENDER_SUCCESS':
      return { status: 'rendered', svg: event.svg };
    case 'RENDER_FAILURE':
      return { status: 'error', message: event.message };
  }
}
