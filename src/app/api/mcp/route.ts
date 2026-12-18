import { allowShared, clientIp } from "@/lib/rateLimit";
import { handleRpc } from "@/features/agents/mcp";

export const dynamic = "force-dynamic";

// Public, read-only MCP endpoint (Streamable HTTP, JSON responses). See src/features/agents and /.well-known/mcp/server-card.json.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Max-Age": "86400",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS } });

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
export const GET = () => new Response("This is an MCP endpoint: send JSON-RPC with POST. Server card: /.well-known/mcp/server-card.json", { status: 405, headers: { Allow: "POST, OPTIONS", ...CORS } });

export async function POST(req: Request) {
  if (!(await allowShared(`mcp:${await clientIp()}`, 90, 60_000))) return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Too many requests. Slow down and retry in a minute." } }, 429);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 20_000) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const batch = Array.isArray(body) ? body.slice(0, 10) : [body];
  const out = (await Promise.all(batch.map((m) => handleRpc(m as never, "sky-brand")))).filter((r) => r !== null);
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return json(Array.isArray(body) ? out : out[0]);
}
