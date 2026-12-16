import { createFileRoute } from '@tanstack/react-router';
import {
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  MCP_SUPPORTED_PROTOCOL_VERSIONS,
  type JsonRpcResponse,
} from '../../application/mcp/mcp.use-cases';
import { authenticateApiRequest } from '../../infrastructure/auth/api-token-auth';
import { createServerContainer } from '../../server/container';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Authorization, X-API-Key, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'MCP-Protocol-Version',
  'Cache-Control': 'no-store',
};

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': MCP_SUPPORTED_PROTOCOL_VERSIONS[0],
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function getBaseOrigin(request: Request): string {
  try {
    return new URL(request.url).origin;
  } catch {
    return 'https://dotmdeditor.atwithworld.com';
  }
}

export const Route = createFileRoute('/api/mcp')({
  server: {
    handlers: {
      OPTIONS: async () => {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      },

      GET: async () => {
        // Per MCP Streamable HTTP spec, servers that do not offer a standalone SSE stream return 405
        return jsonResponse(
          {
            name: MCP_SERVER_NAME,
            version: MCP_SERVER_VERSION,
            transport: 'streamable-http',
            message:
              'Send JSON-RPC 2.0 MCP requests via HTTP POST with Authorization: Bearer <API_TOKEN>.',
          },
          405,
          { Allow: 'POST, OPTIONS' },
        );
      },

      POST: async ({ request }: { request: Request }) => {
        const container = createServerContainer();
        const actor = await authenticateApiRequest(request, container.apiTokens);
        if (!actor) {
          return jsonResponse(
            {
              jsonrpc: '2.0',
              id: null,
              error: {
                code: -32001,
                message:
                  'Unauthorized: provide a valid API token via "Authorization: Bearer dmd_...". Generate one in dotmdeditor under MCP / API.',
              },
            },
            401,
            { 'WWW-Authenticate': 'Bearer realm="dotmdeditor-mcp"' },
          );
        }

        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return jsonResponse(
            {
              jsonrpc: '2.0',
              id: null,
              error: {
                code: -32700,
                message: 'Parse error: invalid JSON body.',
              },
            },
            400,
          );
        }

        const baseOrigin = getBaseOrigin(request);

        // Support JSON-RPC batch requests as well as single requests
        if (Array.isArray(payload)) {
          if (payload.length === 0) {
            return jsonResponse(
              {
                jsonrpc: '2.0',
                id: null,
                error: {
                  code: -32600,
                  message: 'Invalid Request: empty JSON-RPC batch.',
                },
              },
              400,
            );
          }

          if (payload.length > 20) {
            return jsonResponse(
              {
                jsonrpc: '2.0',
                id: null,
                error: {
                  code: -32600,
                  message: 'Invalid Request: batch size exceeds limit of 20.',
                },
              },
              400,
            );
          }

          const responses: JsonRpcResponse[] = [];
          for (const item of payload) {
            const res = await container.mcp.handleJsonRpcMessage(
              actor,
              baseOrigin,
              item,
            );
            if (res !== null) {
              responses.push(res);
            }
          }

          if (responses.length === 0) {
            return new Response(null, { status: 202, headers: CORS_HEADERS });
          }
          return jsonResponse(responses, 200);
        }

        const response = await container.mcp.handleJsonRpcMessage(
          actor,
          baseOrigin,
          payload,
        );
        if (response === null) {
          return new Response(null, { status: 202, headers: CORS_HEADERS });
        }

        return jsonResponse(response, 200);
      },
    },
  },
});
