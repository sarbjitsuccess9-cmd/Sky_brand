import { absUrl } from "@/features/seo/site";
import { TOOLS } from "@/features/agents/tools";
import { MCP_VERSION } from "@/features/agents/mcp";

export const dynamic = "force-dynamic";

// MCP Server Card (SEP-1649): lets agents discover the MCP server without a human giving them its URL.
export function GET() {
  const endpoint = absUrl("/api/mcp");
  const card = {
    $schema: "https://modelcontextprotocol.io/schemas/server-card.json",
    name: "sky-brand",
    title: "Sky Brand public data",
    version: MCP_VERSION,
    description: "Read-only access to Sky Brand's public catalogue, Business Engine plans, business ideas and guides (India, prices in INR). No login needed.",
    protocolVersion: "2025-06-18",
    serverInfo: { name: "sky-brand", title: "Sky Brand public data", version: MCP_VERSION },
    endpoint,
    transport: { type: "streamable-http", endpoint },
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false },
    tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description })),
    documentationUrl: absUrl("/llms.txt"),
    iconUrl: absUrl("/icons/icon-192.png"),
    vendor: { name: "Sky Brand", url: absUrl("/") },
  };
  return new Response(JSON.stringify(card, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=3600", "Access-Control-Allow-Origin": "*" } });
}
