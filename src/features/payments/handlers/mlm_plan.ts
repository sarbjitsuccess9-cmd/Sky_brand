import "server-only";

// Stub — owned by the MLM workstream (fork I). Replace with the real quote() + fulfil() for joining/upgrading an MLM plan.
export default async function fulfil(_refId: string, _payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {}
