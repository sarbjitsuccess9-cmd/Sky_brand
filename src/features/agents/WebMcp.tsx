"use client";
import { useEffect } from "react";
import { TOOLS } from "./toolDefs";

// WebMCP: registers Sky Brand's read-only public tools with in-browser agents (navigator.modelContext) on page load.
// Execution goes through the same /api/mcp endpoint as external MCP clients, so there is one implementation and nothing personal.
type Registration = { unregister?: () => void } | void;
type ModelContext = { registerTool?: (t: unknown) => Registration; provideContext?: (c: unknown) => Registration };

async function call(name: string, args: unknown) {
  const res = await fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args ?? {} } }) });
  const j = (await res.json().catch(() => null)) as { result?: unknown; error?: { message?: string } } | null;
  if (j?.result) return j.result;
  return { content: [{ type: "text", text: j?.error?.message || "The lookup failed. Please try again." }], isError: true };
}

export function WebMcp() {
  useEffect(() => {
    let done = false;
    const regs: Registration[] = [];
    const tools = TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: true }, execute: (args: unknown) => call(t.name, args) }));
    const attempt = () => {
      if (done) return true;
      const mc = (navigator as unknown as { modelContext?: ModelContext }).modelContext;
      if (!mc) return false;
      try {
        if (typeof mc.registerTool === "function") tools.forEach((t) => regs.push(mc.registerTool!(t)));
        else if (typeof mc.provideContext === "function") regs.push(mc.provideContext({ tools }));
        else return false;
        done = true;
        return true;
      } catch {
        return false;
      }
    };
    let tries = 0;
    const timer = window.setInterval(() => { if (attempt() || ++tries >= 6) window.clearInterval(timer); }, tries === 0 ? 0 : 1000);
    attempt();
    return () => {
      window.clearInterval(timer);
      regs.forEach((r) => { try { r?.unregister?.(); } catch { /* already gone */ } });
    };
  }, []);
  return null;
}
