import { SettingsForm } from "@/components/settings/settings-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireContext } from "@/lib/auth";
import { getProfile } from "@/lib/services/profile";

export async function SettingsContent() {
  const ctx = await requireContext();
  const profile = await getProfile(ctx);
  return (
    <div className="max-w-2xl space-y-6">
      <SettingsForm profile={profile} />
      <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Account</h2>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted text-sm">
            Signed in as <span className="text-fg font-medium">{ctx.email}</span>
          </p>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="secondary">
              Sign out
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
