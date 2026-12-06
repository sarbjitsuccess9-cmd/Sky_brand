// Tests live-chat routing against the real code in src/features/support (pure rule + SQL engine).
//   node --env-file-if-exists=.env.local scripts/chat-routing-test.mjs      (uses DB_* like db-migrate; test rows use staff ids ≥ 910000)
// Real staff presence rows are set to "away" while it runs and restored afterwards. Everything it creates is deleted.
import { register } from "node:module";
import assert from "node:assert/strict";
import mysql from "mysql2/promise";
register("./mlmbiz-ts-hook.mjs", import.meta.url);
const { chooseStaff, queueEta } = await import("../src/features/support/assign.ts");
const R = await import("../src/features/support/routing-core.ts");
const { chooseForRequest } = await import("../src/features/support/assign.ts");
const RQ = await import("../src/features/support/requests-core.ts");

const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1", port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "", database: process.env.DB_NAME ?? "skybrand", charset: "utf8mb4", connectionLimit: 12,
});
const adapt = (c) => ({ query: async (sql, p = []) => (await c.query(sql, p))[0], exec: async (sql, p = []) => { const r = (await c.query(sql, p))[0]; return { affectedRows: r.affectedRows, insertId: r.insertId }; } });
const tx = async (fn) => { const c = await pool.getConnection(); try { await c.beginTransaction(); const r = await fn(adapt(c)); await c.commit(); return r; } catch (e) { await c.rollback(); throw e; } finally { c.release(); } };
const q = async (sql, p = []) => (await pool.query(sql, p))[0];

const A = 910001, B = 910002, C = 910003, D = 910004, E = 910005, F = 910006, G = 910008;
const TOPIC = "zz-test";
let passed = 0;
const ok = (name) => { passed++; console.log(`  ✓ ${name}`); };

const mk = async (team = "general") => (await q("INSERT INTO sky_chat_threads (topic, team, name, phone, guest_token) VALUES (?, ?, 'Test', '9000000000', 'zz')", [TOPIC, team])).insertId;
const staff = (id, status = "online", { max = 3, teams = "", ago = 0 } = {}) =>
  q("INSERT INTO staff_presence (staff_id, status, last_seen, max_chats, teams) VALUES (?, ?, NOW() - INTERVAL ? SECOND, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), last_seen = VALUES(last_seen), max_chats = VALUES(max_chats), teams = VALUES(teams), last_assigned_at = NULL", [id, status, ago, max, teams]);
const held = async (id) => Number((await q("SELECT COUNT(*) n FROM sky_chat_threads WHERE assigned_admin = ? AND status = 'assigned' AND topic = ?", [id, TOPIC]))[0].n);
const thread = async (id) => (await q("SELECT * FROM sky_chat_threads WHERE id = ?", [id]))[0];
const clean = async () => {
  const ids = (await q("SELECT id FROM sky_chat_threads WHERE topic = ?", [TOPIC])).map((r) => r.id);
  if (ids.length) { await q("DELETE FROM sky_chat_events WHERE thread_id IN (?)", [ids]); await q("DELETE FROM sky_chat_threads WHERE id IN (?)", [ids]); }
  await q("DELETE FROM sky_callback_requests WHERE topic = ?", [TOPIC]);
  const rids = (await q("SELECT id FROM sky_requests WHERE topic = ?", [TOPIC])).map((r) => r.id);
  if (rids.length) { await q("DELETE FROM sky_request_events WHERE request_id IN (?)", [rids]); await q("DELETE FROM sky_requests WHERE id IN (?)", [rids]); }
  await q("DELETE FROM staff_role_assignments WHERE staff_id >= 910000");
  await q("DELETE FROM staff_presence WHERE staff_id >= 910000");
};

const realPresence = await q("SELECT staff_id, status FROM staff_presence WHERE staff_id < 910000 AND status = 'online'");
await q("UPDATE staff_presence SET status = 'away' WHERE staff_id < 910000 AND status = 'online'");
await clean();
try {
  console.log("pure rule (assign.ts)");
  const c = (staffId, openCount, o = {}) => ({ staffId, openCount, max: 3, teams: [], lastAssignedAt: null, ...o });
  assert.equal(chooseStaff([], "x"), null); ok("nobody live → null");
  assert.deepEqual(chooseStaff([c(1, 2), c(2, 1)], "x"), { staffId: 2, overloaded: false, reason: "team-room" }); ok("fewest open chats wins");
  assert.equal(chooseStaff([c(1, 1, { lastAssignedAt: 500 }), c(2, 1, { lastAssignedAt: 100 })], "x").staffId, 2); ok("tie → idle longest (round-robin)");
  assert.equal(chooseStaff([c(1, 0, { teams: ["billing"] }), c(2, 2, { teams: ["mlm"] })], "mlm").staffId, 2); ok("team member with room beats an emptier other-team agent");
  assert.equal(chooseStaff([c(1, 3, { teams: ["mlm"] }), c(2, 1, { teams: ["billing"] })], "mlm").staffId, 2); ok("team full → any live staff with room");
  const full = chooseStaff([c(1, 3), c(2, 4), c(3, 3, { lastAssignedAt: 9 })], "x"); assert.equal(full.overloaded, true); assert.equal(full.staffId, 1); ok("everyone full → lowest count, flagged overloaded");
  assert.equal(queueEta(1), "a couple of minutes"); assert.equal(queueEta(4), "12 minutes"); ok("queue ETA");

  console.log("3-chat cap and overload fallback (DB)");
  await staff(A); await staff(B);
  const ids = []; for (let i = 0; i < 6; i++) { const id = await mk(); ids.push(id); await R.assignThread(tx, id); }
  assert.equal(await held(A), 3); assert.equal(await held(B), 3); ok("6 chats → 3 each, nobody over the cap");
  assert.equal((await q("SELECT COUNT(*) n FROM sky_chat_threads WHERE topic = ? AND overloaded = 1", [TOPIC]))[0].n, 0); ok("none flagged overloaded");
  const t7 = await mk(); const r7 = await R.assignThread(tx, t7);
  assert.equal(r7.result, "assigned"); assert.equal(r7.overloaded, true); assert.equal((await thread(t7)).overloaded, 1); ok("7th chat (all full) → assigned over capacity, flagged");
  const t8 = await mk(); const r8 = await R.assignThread(tx, t8);
  assert.equal(await held(A) + await held(B), 8); assert.notEqual(r8.staffId, r7.staffId); ok("8th chat goes to the one with the LOWEST count (4/4)");

  console.log("claim override");
  await staff(C);
  const stolen = ids[0]; const before = (await thread(stolen)).assigned_admin;
  assert.ok((await R.claimThread(tx, stolen, C)).ok); const ct = await thread(stolen);
  assert.equal(ct.assigned_admin, C); assert.equal(ct.claimed, 1); assert.notEqual(before, C); ok("a staff member who Picks a chat wins it");
  const fresh = await mk(); await R.assignThread(tx, fresh); // C has 1 chat, A/B are full → C gets it (fewest)
  assert.equal((await thread(fresh)).assigned_admin, C); ok("auto-assign respects the new counts after a claim");
  await clean();

  console.log("queueing + auto-assign when staff goes live");
  const q1 = await mk(), q2 = await mk();
  assert.equal((await R.assignThread(tx, q1)).result, "queued"); assert.equal((await R.assignThread(tx, q2)).result, "queued");
  assert.equal((await thread(q1)).status, "queued"); assert.equal(await R.queuePosition(adapt(await pool.getConnection()), q2), 2); ok("nobody live → queued, positions #1 and #2");
  assert.equal(Number((await q("SELECT COUNT(*) n FROM sky_callback_requests WHERE topic = ?", [TOPIC]))[0].n), 2); ok("call-back fallback created for each waiting chat");
  assert.equal(Number((await q("SELECT COUNT(*) n FROM sky_chat_messages WHERE thread_id = ? AND sender = 'bot'", [q1]))[0].n) >= 1, true); ok("bot told the customer what is happening");
  await R.setPresence(adapt(await pool.getConnection()), D, "online"); await R.maintain(tx);
  assert.equal(await held(D), 2); assert.equal((await thread(q1)).status, "assigned"); ok("staff goes online → both queued chats assigned automatically");

  console.log("offline reassignment");
  await clean();
  await staff(E); await staff(F, "online", { max: 3 });
  const e1 = await mk(), e2 = await mk(); await q("UPDATE staff_presence SET last_assigned_at = NOW() WHERE staff_id = ?", [F]);
  await R.assignThread(tx, e1); await R.assignThread(tx, e2);
  await q("UPDATE sky_chat_threads SET assigned_admin = ?, status = 'assigned' WHERE id IN (?, ?)", [E, e1, e2]); // force E to hold them
  await q("UPDATE staff_presence SET last_seen = NOW() - INTERVAL 90 SECOND WHERE staff_id = ?", [E]); await R.maintain(tx);
  assert.equal(await held(E), 2); ok("90 s without heartbeat → not live but chats stay (under 2 minutes)");
  await q("UPDATE staff_presence SET last_seen = NOW() - INTERVAL 150 SECOND WHERE staff_id = ?", [E]); await R.maintain(tx);
  assert.equal(await held(E), 0); assert.equal(await held(F), 2); ok("2+ minutes missed → E's chats move to the live colleague");
  assert.equal(Number((await q("SELECT COUNT(*) n FROM sky_chat_events WHERE kind = 'reassigned' AND staff_id = ?", [E]))[0].n), 2); ok("reassignments are logged in sky_chat_events");
  await staff(E, "offline"); const e3 = await mk(); await R.assignThread(tx, e3); await q("UPDATE sky_chat_threads SET assigned_admin = ?, status = 'assigned' WHERE id = ?", [E, e3]); await R.maintain(tx);
  assert.equal(await held(E), 0); ok("choosing Offline hands chats over immediately");

  console.log("transfer, close, concurrency");
  const tr = await mk(); await R.assignThread(tx, tr); const owner = (await thread(tr)).assigned_admin; const other = owner === F ? E : F; await staff(E);
  assert.ok((await R.transferThread(tx, tr, owner, { staffId: other })).ok); assert.equal((await thread(tr)).assigned_admin, other); ok("transfer to another live staff member");
  await staff(C, "away"); assert.equal((await R.transferThread(tx, tr, owner, { staffId: C })).ok, false); ok("cannot transfer to someone who isn't live");
  const before2 = await held(F) + await held(E); await R.closeThread(tx, tr, other, "done", "billing");
  assert.equal(await held(F) + await held(E), before2 - 1); ok("closing frees a slot");
  await clean(); await staff(A, "online"); await staff(B, "online");
  const many = []; for (let i = 0; i < 6; i++) many.push(await mk());
  await Promise.all(many.map((id) => R.assignThread(tx, id)));
  assert.equal(await held(A), 3); assert.equal(await held(B), 3); ok("6 simultaneous assignments → exactly 3 + 3 (no double booking)");

  console.log("role-based requests (contact registry)");
  const rc = (staffId, openCount, o = {}) => ({ staffId, openCount, max: 2, cities: [], states: [], onlineOk: true, lastAssignedAt: null, ...o });
  assert.equal(chooseForRequest([rc(1, 0, { cities: ["mumbai"] })], { mode: "in_person", city: "Pune" }), null); ok("pure: in-person needs someone in that city");
  assert.equal(chooseForRequest([rc(1, 0, { cities: ["pune"] }), rc(2, 0, { onlineOk: false })], { mode: "online" }).staffId, 1); ok("pure: online skips staff who can't work online");
  assert.equal(chooseForRequest([rc(1, 2, { cities: ["pune"] }), rc(2, 3, { cities: ["pune"] })], { mode: "in_person", city: " PUNE " }).overloaded, true); ok("pure: city match is case-insensitive; all full → overloaded lowest");
  await clean();
  const asg = (id, role, o = {}) => q("INSERT INTO staff_role_assignments (staff_id, role_key, max_open, cities, online_ok) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE max_open = VALUES(max_open), cities = VALUES(cities), online_ok = VALUES(online_ok), is_active = 1", [id, role, o.max ?? 2, o.cities ?? "", o.online ?? 1]);
  const req = (role, o = {}) => RQ.createRequest(tx, { kind: "request_form", topic: TOPIC, roleKey: role, name: "Test", mode: "online", ...o });
  const heldReq = async (id) => Number((await q("SELECT COUNT(*) n FROM sky_requests WHERE assigned_staff = ? AND topic = ? AND status IN ('assigned','in_progress')", [id, TOPIC]))[0].n);
  await asg(A, "zz_ca"); await asg(B, "zz_ca"); await asg(C, "zz_motivator", { cities: "pune", online: 1 }); await asg(D, "zz_motivator", { cities: "mumbai", online: 0 }); await asg(E, "zz_influencer");

  const docs = []; for (let i = 0; i < 4; i++) docs.push(await req("zz_ca"));
  assert.ok(docs.every((d) => d.result === "assigned" && [A, B].includes(d.staffId))); assert.equal(await heldReq(A), 2); assert.equal(await heldReq(B), 2); ok("documentation requests go only to CAs, 2 each (cap)");
  const d5 = await req("zz_ca"); assert.equal(d5.overloaded, true); assert.equal((await q("SELECT overloaded FROM sky_requests WHERE id = ?", [d5.id]))[0].overloaded, 1); ok("5th request: everyone full → lowest count, flagged overloaded");
  assert.equal((await req("zz_influencer")).staffId, E); ok("influencer request → influencer manager");
  assert.equal((await req("zz_motivator", { kind: "meeting", mode: "in_person", city: "Pune" })).staffId, C); ok("in-person meeting in Pune → the Pune motivator");
  assert.equal((await req("zz_motivator", { kind: "meeting", mode: "in_person", city: "Mumbai" })).staffId, D); ok("in-person meeting in Mumbai → the Mumbai motivator");
  assert.equal((await req("zz_motivator", { kind: "meeting", mode: "online" })).staffId, C); ok("online meeting → motivator who works online (not the in-person-only one)");
  const chennai = await req("zz_motivator", { kind: "meeting", mode: "in_person", city: "Chennai" });
  assert.equal(chennai.result, "queued"); assert.equal((await q("SELECT status FROM sky_requests WHERE id = ?", [chennai.id]))[0].status, "requested"); ok("meeting in a city nobody serves → queued, not mis-assigned");
  await asg(F, "zz_motivator", { cities: "chennai" }); assert.equal(await RQ.drainRequests(tx) >= 1, true);
  assert.equal((await q("SELECT assigned_staff FROM sky_requests WHERE id = ?", [chennai.id]))[0].assigned_staff, F); ok("a Chennai motivator is added → the waiting meeting is assigned automatically");

  const none = await req("zz_nobody"); assert.equal(none.result, "queued"); await asg(G, "zz_nobody"); await RQ.drainRequests(tx);
  assert.equal((await q("SELECT assigned_staff FROM sky_requests WHERE id = ?", [none.id]))[0].assigned_staff, G); ok("role with nobody → queued; once someone holds the role it is assigned");

  await asg(910007, "zz_cb"); const cb = await req("zz_cb", { kind: "callback" }); assert.equal(cb.result, "queued"); ok("call-back (needs live staff) with the role-holder offline → queued");
  await staff(910007, "online"); await RQ.drainRequests(tx); assert.equal((await q("SELECT assigned_staff FROM sky_requests WHERE id = ?", [cb.id]))[0].assigned_staff, 910007); ok("role-holder goes online → call-back assigned");

  const owner0 = docs[0].staffId, before0 = await heldReq(owner0); assert.ok(await RQ.setRequestStatus(tx, docs[0].id, "in_progress", owner0)); assert.ok(await RQ.setRequestStatus(tx, docs[0].id, "done", owner0, "filed")); assert.equal(await heldReq(owner0), before0 - 1); ok("finishing a request frees capacity");
  assert.equal(Number((await q("SELECT COUNT(*) n FROM sky_request_events WHERE request_id = ?", [docs[0].id]))[0].n) >= 3, true); ok("request events logged (created, assigned, status…)");
  await clean(); await staff(A, "online"); await staff(B, "online"); await asg(A, "zz_ca", { max: 3 }); await asg(B, "zz_ca", { max: 3 });
  const par = await Promise.all(Array.from({ length: 6 }, () => req("zz_ca"))); assert.equal(await heldReq(A), 3); assert.equal(await heldReq(B), 3); assert.ok(par.every((x) => x.result === "assigned")); ok("6 simultaneous requests → exactly 3 + 3");
  console.log(`\nAll ${passed} checks passed.`);
} finally {
  await clean();
  for (const r of realPresence) await q("UPDATE staff_presence SET status = 'online' WHERE staff_id = ?", [r.staff_id]);
  await pool.end();
}
