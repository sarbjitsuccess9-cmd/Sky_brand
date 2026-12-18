import "server-only";
import { TOOLS, ToolError, runTool } from "./tools";

// A tiny, dependency-free MCP server over Streamable HTTP (single JSON response per POST; no sessions, no SSE).
// Spec: https://modelcontextprotocol.io — we implement initialize, ping, tools/list, tools/call and ignore notifications.
export const MCP_VERSION = "1.0.0";
const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

type Req = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type Res = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const ok = (id: Req["id"], result: unknown): Res => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Req["id"], code: number, message: string): Res => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Returns a response object, or null for notifications (the HTTP layer answers 202). */
export async function handleRpc(msg: Req, serverName: string): Promise<Res | null> {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(msg?.id, -32600, "Invalid request");
  const isNote = msg.id === undefined || msg.id === null;
  switch (msg.method) {
    case "initialize": {
      const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
      return ok(msg.id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: serverName, title: "Sky Brand public data", version: MCP_VERSION },
        instructions: "Read-only access to Sky Brand's public catalogue, plans, business ideas and guides. No login is needed and nothing is changed by these tools.",
      });
    }
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) });
    case "tools/call": {
      const name = typeof msg.params?.name === "string" ? msg.params.name : "";
      const args = msg.params?.arguments && typeof msg.params.arguments === "object" ? (msg.params.arguments as Record<string, unknown>) : {};
      if (!TOOLS.some((t) => t.name === name)) return fail(msg.id, -32602, `Unknown tool: ${name || "(missing)"}`);
      try {
        return ok(msg.id, await runTool(name, args));
      } catch (e) {
        if (e instanceof ToolError) return ok(msg.id, { content: [{ type: "text", text: e.message }], isError: true });
        return ok(msg.id, { content: [{ type: "text", text: "The lookup failed. Please try again in a moment." }], isError: true });
      }
    }
    default:
      if (isNote || msg.method.startsWith("notifications/")) return null;
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
