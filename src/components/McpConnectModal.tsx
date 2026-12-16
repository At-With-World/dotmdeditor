import React, { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  isApiTokenExpired,
  type ApiTokenExpiryOption,
  type ApiTokenScope,
} from '../domain/entities/api-token';
import {
  apiTokensModalReducer,
  createInitialApiTokensModalState,
  type McpClientConfigTab,
} from '../domain/state-machines/api-tokens-modal.machine';
import { useClipboardCopy } from '../lib/use-clipboard';
import {
  createApiTokenFn,
  listApiTokensFn,
  revokeApiTokenFn,
} from '../server/api-token.functions';

interface McpConnectModalProps {
  readonly isOpen: boolean;
  readonly isOnline: boolean;
  readonly onClose: () => void;
  readonly onToast: (type: 'success' | 'error', message: string) => void;
}

const SCOPE_OPTIONS: ReadonlyArray<{
  readonly value: ApiTokenScope;
  readonly label: string;
  readonly description: string;
}> = [
  {
    value: 'docs:read',
    label: 'Read docs & folders',
    description: 'List, read, and search notes',
  },
  {
    value: 'docs:write',
    label: 'Create & edit docs',
    description: 'Create, upsert, update notes & folders',
  },
  {
    value: 'shares:write',
    label: 'Create share links',
    description: 'Generate public read-only links',
  },
];

const EXPIRY_OPTIONS: ReadonlyArray<{
  readonly value: ApiTokenExpiryOption;
  readonly label: string;
}> = [
  { value: 'never', label: 'Never expires' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: '1y', label: '1 year' },
];

const CONFIG_TABS: ReadonlyArray<{
  readonly id: McpClientConfigTab;
  readonly label: string;
}> = [
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'claude-desktop', label: 'Claude Desktop' },
  { id: 'curl', label: 'cURL Test' },
];

function formatDateShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function buildConfigSnippet(
  tab: McpClientConfigTab,
  mcpUrl: string,
  tokenValue: string,
): string {
  switch (tab) {
    case 'antigravity':
      return JSON.stringify(
        {
          mcpServers: {
            dotmdeditor: {
              serverUrl: mcpUrl,
              headers: {
                Authorization: `Bearer ${tokenValue}`,
              },
            },
          },
        },
        null,
        2,
      );
    case 'claude-code':
      return `claude mcp add --transport http dotmdeditor ${mcpUrl} \\\n  --header "Authorization: Bearer ${tokenValue}"`;
    case 'claude-desktop':
      return JSON.stringify(
        {
          mcpServers: {
            dotmdeditor: {
              command: 'npx',
              args: [
                '-y',
                'mcp-remote',
                mcpUrl,
                '--header',
                `Authorization: Bearer ${tokenValue}`,
              ],
            },
          },
        },
        null,
        2,
      );
    case 'curl':
      return `curl -X POST ${mcpUrl} \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${tokenValue}" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;
  }
}

export const McpConnectModal: React.FC<McpConnectModalProps> = ({
  isOpen,
  isOnline,
  onClose,
  onToast,
}) => {
  const [state, dispatch] = useReducer(
    apiTokensModalReducer,
    undefined,
    createInitialApiTokensModalState,
  );
  const tokenCopy = useClipboardCopy();
  const snippetCopy = useClipboardCopy();
  const requestIdRef = useRef(0);
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  const mcpUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/api/mcp`;
    }
    return 'https://dotmdeditor.atwithworld.com/api/mcp';
  }, []);

  const loadTokens = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    dispatch({ type: 'OPEN' });
    try {
      const tokens = await listApiTokensFn();
      if (requestIdRef.current !== reqId) return;
      dispatch({ type: 'LOAD_SUCCESS', tokens });
    } catch (err: unknown) {
      if (requestIdRef.current !== reqId) return;
      const message =
        err instanceof Error ? err.message : 'Failed to load API tokens.';
      dispatch({ type: 'LOAD_FAILURE', message });
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void loadTokens();
    } else {
      dispatch({ type: 'CLOSE' });
      tokenCopy.reset();
      snippetCopy.reset();
    }
  }, [isOpen, loadTokens, tokenCopy.reset, snippetCopy.reset]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state.status !== 'ready' || state.isCreating) return;

    const trimmedName = state.createForm.name.trim();
    if (!trimmedName) {
      dispatch({
        type: 'CREATE_FAILURE',
        message: 'Please enter a name for this token (e.g., "Antigravity" or "Claude Code").',
      });
      return;
    }

    dispatch({ type: 'CREATE_START' });
    try {
      const created = await createApiTokenFn({
        data: {
          name: trimmedName,
          scopes: [...state.createForm.scopes],
          expiry: state.createForm.expiry,
        },
      });
      dispatch({ type: 'CREATE_SUCCESS', created });
      tokenCopy.reset();
      snippetCopy.reset();
      onToastRef.current('success', `API token "${created.token.name}" created.`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to create API token.';
      dispatch({ type: 'CREATE_FAILURE', message });
    }
  };

  const handleRevokeToken = async (tokenId: string, tokenName: string) => {
    if (state.status !== 'ready' || state.revokingTokenId !== null) return;

    dispatch({ type: 'REVOKE_START', tokenId });
    try {
      const result = await revokeApiTokenFn({ data: { tokenId } });
      dispatch({
        type: 'REVOKE_SUCCESS',
        tokenId,
        revokedAt: result.revokedAt,
      });
      onToastRef.current('success', `Revoked token "${tokenName}".`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to revoke API token.';
      dispatch({ type: 'REVOKE_FAILURE', message });
    }
  };

  if (!isOpen || state.status === 'closed') {
    return null;
  }

  const tokenPlaceholder =
    state.status === 'ready' && state.newlyCreatedToken
      ? state.newlyCreatedToken.plaintextToken
      : '<YOUR_API_TOKEN>';

  const activeSnippet =
    state.status === 'ready'
      ? buildConfigSnippet(state.activeConfigTab, mcpUrl, tokenPlaceholder)
      : '';

  const nowMs = Date.now();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-connect-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-light dark:border-border-dark flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-500 dark:text-accent-soft flex items-center justify-center shrink-0">
              <Plug className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2
                id="mcp-connect-modal-title"
                className="text-sm font-semibold text-text-primary-light dark:text-text-primary-dark truncate"
              >
                Connect AI Agents (MCP)
              </h2>
              <p className="text-xs text-text-muted-light dark:text-text-muted-dark truncate">
                Let Antigravity, Claude Code, or Claude Desktop create &amp; edit your Markdown docs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-text-secondary-light dark:text-text-secondary-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark micro-press cursor-pointer"
            aria-label="Close MCP settings"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {state.status === 'loading' && (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-text-muted-light dark:text-text-muted-dark">
              <Loader2 className="w-5 h-5 animate-spin text-brand-500" strokeWidth={1.5} />
              <span>Loading API tokens...</span>
            </div>
          )}

          {state.status === 'error' && (
            <div className="rounded-xl border border-error/30 bg-red-50/70 dark:bg-red-950/30 p-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-error">
                  Could not load API tokens
                </p>
                <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
                  {state.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadTokens()}
                className="h-8 px-3 rounded-lg text-xs font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {state.status === 'ready' && (
            <>
              {/* Newly created plaintext token (shown once) */}
              {state.newlyCreatedToken && (
                <div className="rounded-xl border border-success/40 bg-emerald-500/8 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-success">
                      <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>
                        Token &ldquo;{state.newlyCreatedToken.token.name}&rdquo; created — copy it now
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'DISMISS_NEW_TOKEN' })}
                      className="text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark cursor-pointer"
                      aria-label="Dismiss new token notice"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark">
                    For your security, this plaintext token will not be shown again. The setup snippets below are pre-filled with it.
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-xs font-mono text-text-primary-light dark:text-text-primary-dark truncate select-all">
                      {state.newlyCreatedToken.plaintextToken}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        void tokenCopy.copy(state.newlyCreatedToken!.plaintextToken)
                      }
                      className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 micro-press cursor-pointer shrink-0"
                    >
                      {tokenCopy.copied ? (
                        <>
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>Copy token</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Create new API token form */}
              <form
                onSubmit={(e) => void handleCreateToken(e)}
                className="rounded-xl border border-border-light dark:border-border-dark bg-canvas-light/60 dark:bg-canvas-dark/40 p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-text-primary-light dark:text-text-primary-dark">
                  <KeyRound className="w-3.5 h-3.5 text-brand-500" strokeWidth={1.75} />
                  <span>Generate Personal Access Token</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={state.createForm.name}
                    onChange={(e) =>
                      dispatch({ type: 'SET_NAME', name: e.target.value })
                    }
                    placeholder="e.g. Antigravity, Claude Code"
                    maxLength={80}
                    disabled={!isOnline || state.isCreating}
                    className="sm:col-span-2 h-9 px-3 rounded-lg border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-xs text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                    aria-label="Token name"
                  />
                  <select
                    value={state.createForm.expiry}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_EXPIRY',
                        expiry: e.target.value as ApiTokenExpiryOption,
                      })
                    }
                    disabled={!isOnline || state.isCreating}
                    className="h-9 px-2.5 rounded-lg border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark text-xs text-text-primary-light dark:text-text-primary-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                    aria-label="Token expiration"
                  >
                    {EXPIRY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SCOPE_OPTIONS.map((opt) => {
                    const checked = state.createForm.scopes.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-brand-500/50 bg-brand-500/6'
                            : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            dispatch({ type: 'TOGGLE_SCOPE', scope: opt.value })
                          }
                          disabled={!isOnline || state.isCreating}
                          className="mt-0.5 accent-brand-500"
                        />
                        <span className="min-w-0">
                          <span className="block font-medium text-text-primary-light dark:text-text-primary-dark">
                            {opt.label}
                          </span>
                          <span className="block text-[11px] text-text-muted-light dark:text-text-muted-dark">
                            {opt.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                {state.inlineError && (
                  <div className="flex items-center gap-1.5 text-xs text-error">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{state.inlineError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={!isOnline || state.isCreating}
                    className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 disabled:opacity-45 micro-press cursor-pointer"
                  >
                    {state.isCreating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{state.isCreating ? 'Generating...' : 'Generate token'}</span>
                  </button>
                </div>
              </form>

              {/* MCP Client Configuration Snippets */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary-light dark:text-text-primary-dark">
                    <Terminal className="w-3.5 h-3.5 text-brand-500" strokeWidth={1.75} />
                    <span>MCP Endpoint Setup</span>
                  </div>
                  <code className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark">
                    {mcpUrl}
                  </code>
                </div>

                <div className="flex items-center gap-1 border-b border-border-light dark:border-border-dark">
                  {CONFIG_TABS.map((tab) => {
                    const isActive = state.activeConfigTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          dispatch({ type: 'SET_CONFIG_TAB', tab: tab.id });
                          snippetCopy.reset();
                        }}
                        className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                          isActive
                            ? 'border-brand-500 text-text-primary-light dark:text-text-primary-dark'
                            : 'border-transparent text-text-muted-light dark:text-text-muted-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative">
                  <pre className="p-3 pr-20 rounded-xl bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-[11px] leading-relaxed font-mono text-text-primary-light dark:text-text-primary-dark overflow-x-auto">
                    <code>{activeSnippet}</code>
                  </pre>
                  <button
                    type="button"
                    onClick={() => void snippetCopy.copy(activeSnippet)}
                    className="absolute top-2.5 right-2.5 h-7 px-2.5 inline-flex items-center gap-1 rounded-md text-[11px] font-medium border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark micro-press cursor-pointer"
                  >
                    {snippetCopy.copied ? (
                      <>
                        <Check className="w-3 h-3 text-success" strokeWidth={2} />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" strokeWidth={1.5} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-text-muted-light dark:text-text-muted-dark">
                  Available MCP tools: <code className="font-mono">list_folders</code>,{' '}
                  <code className="font-mono">create_folder</code>,{' '}
                  <code className="font-mono">list_documents</code>,{' '}
                  <code className="font-mono">get_document</code>,{' '}
                  <code className="font-mono">search_documents</code>,{' '}
                  <code className="font-mono">create_document</code>,{' '}
                  <code className="font-mono">upsert_document</code>,{' '}
                  <code className="font-mono">update_document</code>,{' '}
                  <code className="font-mono">create_share_link</code>.
                </p>
              </div>

              {/* Existing Tokens List */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-text-primary-light dark:text-text-primary-dark">
                  Your API Tokens ({state.tokens.length})
                </h3>
                {state.tokens.length === 0 ? (
                  <p className="text-xs text-text-muted-light dark:text-text-muted-dark py-3 text-center rounded-xl border border-dashed border-border-light dark:border-border-dark">
                    No API tokens yet. Generate one above to connect Antigravity or Claude.
                  </p>
                ) : (
                  <div className="divide-y divide-border-light dark:divide-border-dark rounded-xl border border-border-light dark:border-border-dark overflow-hidden">
                    {state.tokens.map((token) => {
                      const isRevoked = token.revokedAt !== null;
                      const isExpired =
                        !isRevoked && isApiTokenExpired(token.expiresAt, nowMs);
                      const isRevoking = state.revokingTokenId === token.id;

                      return (
                        <div
                          key={token.id}
                          className="px-3.5 py-2.5 bg-surface-light dark:bg-surface-dark flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-xs font-medium truncate ${
                                  isRevoked || isExpired
                                    ? 'line-through text-text-muted-light dark:text-text-muted-dark'
                                    : 'text-text-primary-light dark:text-text-primary-dark'
                                }`}
                              >
                                {token.name}
                              </span>
                              <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark">
                                {token.tokenPrefix}...
                              </code>
                              {isRevoked ? (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-red-500/10 text-error">
                                  Revoked
                                </span>
                              ) : isExpired ? (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-warning">
                                  Expired
                                </span>
                              ) : (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 text-success">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-[11px] text-text-muted-light dark:text-text-muted-dark">
                              <span>{token.scopes.join(', ')}</span>
                              <span>·</span>
                              <span>Created {formatDateShort(token.createdAt)}</span>
                              {token.lastUsedAt && (
                                <>
                                  <span>·</span>
                                  <span>Last used {formatDateShort(token.lastUsedAt)}</span>
                                </>
                              )}
                              {token.expiresAt && !isRevoked && (
                                <>
                                  <span>·</span>
                                  <span>Expires {formatDateShort(token.expiresAt)}</span>
                                </>
                              )}
                            </div>
                          </div>

                          {!isRevoked && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleRevokeToken(token.id, token.name)
                              }
                              disabled={!isOnline || state.revokingTokenId !== null}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-error hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45 micro-press cursor-pointer shrink-0"
                              title="Revoke token immediately"
                            >
                              {isRevoking ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                              )}
                              <span>Revoke</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
