import { buildServer } from "./tools.mjs";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
export async function mcp(req, res, store, agent, origin) {
  const server = buildServer(store, agent, origin);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    transport.close().catch(() => {});
    server.close().catch(() => {});
  };
  res.once("close", close);
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } finally {
    close();
  }
}
