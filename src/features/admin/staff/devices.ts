import "server-only";
import { createHash } from "node:crypto";
import { exec, one } from "@/lib/db";
import { uaClass } from "@/lib/session";
import { sendMail } from "@/features/auth/mail";
import { auditAs } from "../audit";

// New-device / new-network alert for staff sign-ins. A "device" is the browser family + OS plus the network prefix (/24 for IPv4, /48 for IPv6).
// The very first device is recorded silently; every later new one is written to the audit log and e-mailed to the account holder.
const prefix = (ip: string | null) => {
  if (!ip) return "?";
  if (ip.includes(".")) return ip.split(".").slice(0, 3).join(".");
  return ip.split(":").slice(0, 3).join(":");
};

export async function noteStaffDevice(user: { id: number; name: string; email: string }, ip: string | null, ua: string | null): Promise<{ isNew: boolean }> {
  try {
    const fp = createHash("sha256").update(`${prefix(ip)}|${uaClass(ua)}`).digest("hex");
    const known = await one<{ id: number }>("SELECT id FROM sky_staff_devices WHERE user_id = ? AND fingerprint = ?", [user.id, fp]);
    if (known) {
      await exec("UPDATE sky_staff_devices SET last_seen = NOW(), last_ip = ? WHERE id = ?", [ip, known.id]);
      return { isNew: false };
    }
    const any = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_staff_devices WHERE user_id = ?", [user.id]);
    await exec("INSERT IGNORE INTO sky_staff_devices (user_id, fingerprint, first_ip, last_ip, user_agent) VALUES (?,?,?,?,?)", [user.id, fp, ip, ip, (ua ?? "").slice(0, 255)]);
    if (Number(any?.n ?? 0) === 0) return { isNew: false };
    await auditAs({ id: user.id, name: user.name, email: user.email }, { action: "staff.new_device", module: "staff", targetType: "staff", targetId: user.id, detail: `Signed in from a new browser or network (${ip ?? "unknown address"})` });
    void sendMail({
      to: user.email,
      subject: "New sign-in to your Sky-brand staff account",
      text: `Hi ${user.name.split(/\s+/)[0] || "there"},\n\nYour staff account was just used from a browser or network we haven't seen before.\n\n  Address: ${ip ?? "unknown"}\n  Browser: ${(ua ?? "unknown").slice(0, 120)}\n  Time:    ${new Date().toUTCString()}\n\nIf this was you, nothing to do. If not, change your password at once and ask an Owner to sign you out everywhere.\n`,
    }).catch(() => undefined);
    return { isNew: true };
  } catch {
    return { isNew: false };
  }
}
