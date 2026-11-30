import "server-only";
import { query } from "@/lib/db";

export type RegType = { id: number; name: string; code: string; description: string | null; is_mandatory: number; threshold_amount: number | null; price: number };
export type Filing = {
  id: number;
  registration_type_id: number;
  type_name: string;
  code: string;
  registration_number: string | null;
  document_path: string | null;
  status: "pending" | "approved" | "rejected" | "completed";
  submitted_at: string;
  approved_at: string | null;
  notes: string | null;
};

export async function listRegTypes(): Promise<RegType[]> {
  return query<RegType>("SELECT id, name, code, description, is_mandatory, threshold_amount, price FROM registration_types WHERE is_active = 1 ORDER BY is_mandatory DESC, id");
}

export async function listFilings(uid: number): Promise<Filing[]> {
  return query<Filing>(
    `SELECT r.id, r.registration_type_id, t.name AS type_name, t.code, r.registration_number, r.document_path, r.status, r.submitted_at, r.approved_at, r.notes
     FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id
     WHERE r.user_id = ? ORDER BY r.submitted_at DESC`,
    [uid],
  );
}
