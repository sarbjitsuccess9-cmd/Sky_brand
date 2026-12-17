// IPv4/IPv6 allow-list matching for ADMIN_ALLOWED_IPS ("203.0.113.7, 198.51.100.0/24, 2001:db8::/32"). Pure, so the proxy can use it.
function v4(s: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some((n) => n > 255)) return null;
  return ((p[0]! << 24) | (p[1]! << 16) | (p[2]! << 8) | p[3]!) >>> 0;
}
function v6(s: string): bigint | null {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(s);
  if (mapped) return null;
  if (!/^[0-9a-f:]+$/i.test(s) || !s.includes(":")) return null;
  const [head, tail] = s.split("::");
  if (s.split("::").length > 2) return null;
  const h = head ? head.split(":") : [];
  const t = tail !== undefined && tail ? tail.split(":") : [];
  const fill = s.includes("::") ? 8 - h.length - t.length : 0;
  if (fill < 0 || (!s.includes("::") && h.length !== 8)) return null;
  const parts = [...h, ...Array(fill).fill("0"), ...t];
  if (parts.length !== 8) return null;
  let out = 0n;
  for (const p of parts) {
    if (!/^[0-9a-f]{1,4}$/i.test(p)) return null;
    out = (out << 16n) | BigInt(parseInt(p, 16));
  }
  return out;
}
function norm(ip: string) {
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip.trim());
  return m ? m[1]! : ip.trim();
}

export function parseAllowList(raw: string | undefined): string[] {
  return (raw ?? "").split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
}

export function ipAllowed(ipIn: string, list: string[]): boolean {
  if (!list.length) return true;
  const ip = norm(ipIn);
  const a4 = v4(ip);
  const a6 = a4 === null ? v6(ip) : null;
  for (const rule of list) {
    const [base, bitsRaw] = norm(rule).split("/");
    if (!base) continue;
    const b4 = v4(base);
    if (b4 !== null && a4 !== null) {
      const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
      if (!(bits >= 0 && bits <= 32)) continue;
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      if ((a4 & mask) >>> 0 === (b4 & mask) >>> 0) return true;
      continue;
    }
    const b6 = v6(base);
    if (b6 !== null && a6 !== null) {
      const bits = bitsRaw === undefined ? 128 : Number(bitsRaw);
      if (!(bits >= 0 && bits <= 128)) continue;
      const shift = BigInt(128 - bits);
      if (a6 >> shift === b6 >> shift) return true;
    }
  }
  return false;
}
