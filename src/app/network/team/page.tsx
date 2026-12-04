import { MapPin } from "lucide-react";
import { requireRole } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { directTeam, statesCovered } from "@/features/mlm/queries";
import { stateCode, stateName } from "@/features/mlm/states";
import { StatesMap } from "@/features/mlm/components/StatesMap";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Team & states" };

export default async function TeamPage() {
  const s = await requireRole("network", "/network/team");
  const [team, states] = await Promise.all([directTeam(s.uid), statesCovered(s.uid)]);
  const total = states.reduce((t, x) => t + x.members, 0);
  return (
    <>
      <PageTitle eyebrow="Team & states" title="Your reach across" accent="India." />
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Glass>
          <p className="text-[13px] text-white/60">
            {total} people in your network across {states.filter((x) => x.state).length} states. Brighter tiles = more of your team.
          </p>
          <div className="mt-5">
            <StatesMap data={states} />
          </div>
        </Glass>
        <Glass>
          <h2 className="font-display text-xl font-bold">States & cities</h2>
          <ul className="mt-3 space-y-2">
            {states.length === 0 && <li className="py-6 text-center text-white/55">Your first team members will appear here.</li>}
            {states.map((x) => (
              <li key={x.state ?? "unknown"} className="rounded-2xl bg-white/5 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{x.state ? stateName(stateCode(x.state) ?? x.state) : "State not set"}</span>
                  <span className="rounded-full bg-glow/15 px-2.5 py-0.5 text-[12px] font-bold text-glow">{x.members}</span>
                </div>
                {x.cities.length > 0 && <p className="mt-1 text-[12px] text-white/50">{x.cities.join(" · ")}</p>}
              </li>
            ))}
          </ul>
        </Glass>
      </div>
      <Glass className="mt-5">
        <h2 className="font-display text-xl font-bold">Joined with your referral ID</h2>
        <div className="no-scrollbar mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[13.5px]">
            <thead className="text-[11px] uppercase tracking-wider text-white/45">
              <tr>
                <th className="py-2">Member</th>
                <th>Where</th>
                <th>Leg</th>
                <th>Level</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {team.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-white/55">Nobody has joined with your ID yet.</td>
                </tr>
              )}
              {team.map((t) => (
                <tr key={t.id}>
                  <td className="py-3">
                    <p className="font-semibold">{t.name}</p>
                    <p className="font-mono text-[11px] text-white/45">{t.code}</p>
                  </td>
                  <td className="text-white/70">
                    <MapPin className="mr-1 inline size-3" />
                    {[t.city, stateName(t.state)].filter(Boolean).join(", ")}
                  </td>
                  <td>{t.side === "L" ? <span className="text-glow">Left</span> : <span className="text-[#c4b5fd]">Right</span>}</td>
                  <td>{t.depth}</td>
                  <td className="text-white/60">{formatDate(t.joinedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Glass>
    </>
  );
}
