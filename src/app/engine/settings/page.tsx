import { CheckCircle2, LogOut } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { AccountForm, PasswordForm } from "@/features/engine/settings/SettingsForms";
import { logoutAction } from "@/features/auth/actions";
import { googleEnabled } from "@/lib/env";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { me } = await getEngine();
  const google = Boolean(me.google_id);
  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" description={`Business ID ${me.user_id} · on Sky since ${formatDate((me as unknown as { registration_date?: string }).registration_date ?? me.subscription_start_date)}`} />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="space-y-5">
          <Panel title="Your details">
            <AccountForm name={me.name} mobile={me.mobile} email={me.email} />
          </Panel>
          <Panel title="Password" description={google ? "You can sign in with Google or set a password too." : "Change the password you use to sign in."}>
            <PasswordForm googleOnly={google} />
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Google sign-in">
            {google ? (
              <p className="flex items-center gap-2 text-[14px]">
                <CheckCircle2 className="size-5 text-ok" /> Linked to your Google account
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-[14px] text-muted">Link Google for one-tap sign-in on the web and the Sky app. We match your Google email ({me.email}).</p>
                {googleEnabled() ? (
                  <a href="/api/auth/google?as=business&next=/engine/settings" className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink">
                    Link Google account
                  </a>
                ) : (
                  <Badge tone="muted">Google sign-in is being set up</Badge>
                )}
              </div>
            )}
          </Panel>
          <Panel title="Sign out">
            <p className="mb-3 text-[13px] text-muted">Signs you out on this device.</p>
            <form action={logoutAction}>
              <button className="inline-flex h-10 items-center gap-2 rounded-full border border-sale/30 px-4 text-[13px] font-semibold text-sale hover:bg-sale/5">
                <LogOut className="size-4" /> Sign out
              </button>
            </form>
          </Panel>
        </div>
      </div>
    </>
  );
}
