import "server-only";
import { emitEvent } from "@/features/automation/emit"; // AU: user.registered
import { recordMembership } from "@/features/programs/queries";
import { randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { hashPassword } from "@/lib/password";

// Shopper accounts = client_list.

export type Customer = {
  id: number;
  code: string;
  firstname: string;
  lastname: string;
  email: string;
  contact: string;
  address: string;
  password: string;
  google_id: string | null;
  avatar: string | null;
  status: number;
};

export async function findCustomerByEmail(email: string) {
  return one<Customer>("SELECT * FROM client_list WHERE email = ? AND delete_flag = 0 LIMIT 1", [email.toLowerCase()]);
}
export async function findCustomerByGoogle(googleId: string) {
  return one<Customer>("SELECT * FROM client_list WHERE google_id = ? AND delete_flag = 0 LIMIT 1", [googleId]);
}
export async function getCustomer(id: number) {
  return one<Customer>("SELECT * FROM client_list WHERE id = ? AND delete_flag = 0 LIMIT 1", [id]);
}

export async function createCustomer(input: {
  firstname: string;
  lastname?: string;
  email: string;
  contact?: string;
  password?: string | null;
  googleId?: string | null;
  avatar?: string | null;
}): Promise<number> {
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const { insertId } = await exec(
    `INSERT INTO client_list (code, firstname, lastname, gender, contact, address, email, password, google_id, avatar, status)
     VALUES (?, ?, ?, '', ?, '', ?, ?, ?, ?, 1)`,
    [
      `TMP-${randomBytes(6).toString("hex")}`,
      input.firstname.trim(),
      (input.lastname ?? "").trim(),
      (input.contact ?? "").trim(),
      input.email.trim().toLowerCase(),
      pass,
      input.googleId ?? null,
      input.avatar ?? null,
    ],
  );
  await exec("UPDATE client_list SET code = ? WHERE id = ?", [`CL${1000 + insertId}`, insertId]);
  await recordMembership({ role: "customer", accountId: insertId, email: input.email, mobile: input.contact });
  await emitEvent("user.registered", { userRole: "customer", userId: insertId, name: String(input.firstname).trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "customer", id: insertId });
  return insertId;
}
