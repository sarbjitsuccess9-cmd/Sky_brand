import { handleGatewayWebhook } from "@/features/gateways/webhook";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handleGatewayWebhook("cashfree", req);
}
