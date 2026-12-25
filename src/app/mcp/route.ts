import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getAuthenticatedUser } from "@/lib/auth";
import { createTwiggyMcpServer } from "@/lib/mcp-server";

export const dynamic = "force-dynamic";

async function handleMcpRequest(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Unauthorized: provide Authorization: Bearer <token> from /api/eval/token or /api/auth/login",
        },
        id: null,
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  const server = createTwiggyMcpServer(user);
  await server.connect(transport);
  return transport.handleRequest(req);
}

export async function POST(req: Request) {
  return handleMcpRequest(req);
}

export async function GET(req: Request) {
  return handleMcpRequest(req);
}

export async function DELETE(req: Request) {
  return handleMcpRequest(req);
}
