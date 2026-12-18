// Tool definitions only (no server code): shared by the MCP server (server) and WebMCP (browser).
export type ToolDef = {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[]; additionalProperties: false };
  annotations: { readOnlyHint: true; openWorldHint: false; idempotentHint: true; destructiveHint: false };
};

const RO = { readOnlyHint: true, openWorldHint: false, idempotentHint: true, destructiveHint: false } as const;

export const TOOLS: ToolDef[] = [
  {
    name: "get_site_info",
    title: "About Sky Brand",
    description: "What Sky Brand is, who it is for, and the main public pages (shop, business engine, plans, ideas, services, blog, FAQ, opportunities).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: RO,
  },
  {
    name: "search_products",
    title: "Search products and services",
    description: "Search the Sky Brand marketplace for products and services. Returns name, price in INR, seller and a link for each match.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for, e.g. 'solar kit' or 'bulk cotton fabric'.", minLength: 2, maxLength: 80 },
        limit: { type: "integer", description: "How many results (1-10, default 5).", minimum: 1, maximum: 10 },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: RO,
  },
  {
    name: "list_plans",
    title: "Business Engine plans and prices",
    description: "The Sky Brand Business Engine plans (Spark to Empire) with price in INR, billing period and what each includes.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: RO,
  },
  {
    name: "search_business_types",
    title: "Business ideas and types",
    description: "Find business types a person can start with Sky Brand (name, sector, startup cost band, link). Leave the query empty for featured ones.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional words such as 'food', 'solar', 'salon'.", maxLength: 60 },
        limit: { type: "integer", minimum: 1, maximum: 15, description: "How many (default 8)." },
      },
      additionalProperties: false,
    },
    annotations: RO,
  },
  {
    name: "search_articles",
    title: "Guides, blog posts and answers",
    description: "Search Sky Brand's published guides, blog posts and Q&A for how-to answers about selling online, B2B, GST basics and starting a business in India.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Topic or question.", minLength: 2, maxLength: 80 },
        limit: { type: "integer", minimum: 1, maximum: 10, description: "How many (default 5)." },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: RO,
  },
];
