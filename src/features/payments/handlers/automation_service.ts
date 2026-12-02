import "server-only";

// Runs once when a "automation_service" payment succeeds (see src/features/payments/types.ts). Owner workstream replaces this stub.
export default async function fulfil(_refId: string, _payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {}
