"use client";

import { useActionState, useState } from "react";
import { Select } from "@/components/ui/Form";
import { ChimeToggle } from "@/components/ui/BrandLoader";
import { LANGUAGES, NOTIFY_KEYS, TAGGING, THEMES, TREE_VISIBILITY, VISIBILITY, type NotifyKey } from "../schemas";
import { savePrefsAction, savePrivacyAction } from "../actions";
import type { MemberProfile } from "../queries";
import { Card, SaveRow, SwitchRow } from "./kit";

export function PrivacyCard({ p }: { p: MemberProfile }) {
  const [state, action, pending] = useActionState(savePrivacyAction, undefined);
  const [v, setV] = useState(p.privacy);
  return (
    <Card title="Who can see what" note="These choices apply to the people in your downline. Sky staff and your sponsor always see the basics needed to run the network.">
      <form action={action}>
        <label className="mb-1.5 block text-[13px] font-medium" htmlFor="pv-prof">
          Who will be able to see your profile?
        </label>
        <Select id="pv-prof" name="profile_visibility" value={v.profile} onChange={(e) => setV({ ...v, profile: e.target.value })}>
          {VISIBILITY.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <label className="mb-1.5 mt-3 block text-[13px] font-medium" htmlFor="pv-tag">
          Who can tag you?
        </label>
        <Select id="pv-tag" name="tag_permission" value={v.tag} onChange={(e) => setV({ ...v, tag: e.target.value })}>
          {TAGGING.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <div className="mt-2 divide-y divide-line">
          <SwitchRow name="show_email" label="Show your e-mail" hint="On your profile card, to the people allowed to see it." checked={v.showEmail} onChange={(x) => setV({ ...v, showEmail: x })} />
          <SwitchRow name="allow_follow" label="Permit users to follow you" checked={v.allowFollow} onChange={(x) => setV({ ...v, allowFollow: x })} />
          <SwitchRow name="show_photo" label="Show my profile photo" hint="Otherwise they see your initial." checked={v.showPhoto} onChange={(x) => setV({ ...v, showPhoto: x })} />
          <SwitchRow name="show_name" label="Show my full name" hint="Off shows only your member ID." checked={v.showName} onChange={(x) => setV({ ...v, showName: x })} />
          <SwitchRow name="show_city" label="Show my city" checked={v.showCity} onChange={(x) => setV({ ...v, showCity: x })} />
          <SwitchRow name="show_phone" label="Show my phone number" hint="Handy for your team, but off is safer." checked={v.showPhone} onChange={(x) => setV({ ...v, showPhone: x })} />
        </div>
        <label className="mb-1.5 mt-4 block text-[13px] font-medium" htmlFor="pv-tree">
          Who can see my tree and team
        </label>
        <Select id="pv-tree" name="tree_visibility" value={v.tree} onChange={(e) => setV({ ...v, tree: e.target.value })}>
          {TREE_VISIBILITY.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <div className="mt-4">
          <SaveRow pending={pending} state={state} label="Save privacy" />
        </div>
      </form>
    </Card>
  );
}

export function PrefsCard({ p }: { p: MemberProfile }) {
  const [state, action, pending] = useActionState(savePrefsAction, undefined);
  const [n, setN] = useState<Record<NotifyKey, boolean>>(p.notify);
  return (
    <Card title="Language, theme & alerts" note="Language and theme are saved to your account; alerts decide what Sky sends you.">
      <form action={action}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium" htmlFor="pr-lang">
              Language
            </label>
            <Select id="pr-lang" name="language" defaultValue={p.language}>
              {LANGUAGES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium" htmlFor="pr-theme">
              Theme
            </label>
            <Select id="pr-theme" name="theme" defaultValue={p.theme}>
              {THEMES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="mt-3 divide-y divide-line">
          {NOTIFY_KEYS.map(([k, l, ch]) => (
            <SwitchRow key={k} name={k} label={l} hint={ch} checked={n[k]} onChange={(x) => setN({ ...n, [k]: x })} />
          ))}
        </div>
        <div className="mt-3">
          <ChimeToggle />
        </div>
        <div className="mt-4">
          <SaveRow pending={pending} state={state} label="Save preferences" />
        </div>
      </form>
    </Card>
  );
}
