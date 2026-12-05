// Writes the downloadable SkyPlan files: public/mlm/sky-plan-template.json (annotated), public/mlm/examples/*.json, public/mlm/skyplan.schema.json.
//   node scripts/mlmbiz-planfile-gen.mjs
import { register } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
register("./mlmbiz-ts-hook.mjs", import.meta.url);
const PF = await import("../src/features/mlmbiz/engine/planfile/index.ts");
const dir = new URL("../public/mlm/", import.meta.url);
await mkdir(new URL("examples/", dir), { recursive: true });
await writeFile(new URL("sky-plan-template.json", dir), PF.skyPlanTemplateText() + "\n");
await writeFile(new URL("skyplan.schema.json", dir), JSON.stringify(PF.skyPlanJsonSchema(), null, 2) + "\n");
for (const e of PF.SKYPLAN_EXAMPLES) {
  const r = PF.parsePlanFile(JSON.stringify(e.file));
  if (!r.ok) throw new Error(`${e.id}: ${r.issues.map((i) => i.path + " " + i.text).join("; ")}`);
  await writeFile(new URL(`examples/${e.id}.json`, dir), JSON.stringify({ _help: e.title, ...e.file }, null, 2) + "\n");
}
console.log("written:", PF.SKYPLAN_EXAMPLES.length, "examples + template + schema in public/mlm/");
