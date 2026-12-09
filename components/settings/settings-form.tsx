"use client";

import { LocateFixed } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage } from "@/lib/api-client";
import type { Profile } from "@/types/db";

const noopSubscribe = () => () => {};

export function SettingsForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { show } = useToast();
  const [saving, setSaving] = useState(false);
  const [v, setV] = useState({
    full_name: profile.full_name ?? "",
    timezone: profile.timezone,
    reminder_lead_days: profile.reminder_lead_days,
    notify_overdue: profile.notify_overdue,
  });

  const zones = useMemo(() => {
    const list = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return list.includes(v.timezone) ? list : [v.timezone, ...list];
  }, [v.timezone]);

  // Client-only: the server's timezone (UTC on most hosts) must not leak into the HTML.
  const browserZone = useSyncExternalStore(
    noopSubscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  );
  const dirty =
    v.full_name !== (profile.full_name ?? "") ||
    v.timezone !== profile.timezone ||
    v.reminder_lead_days !== profile.reminder_lead_days ||
    v.notify_overdue !== profile.notify_overdue;

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/profile", { method: "PATCH", json: { ...v, full_name: v.full_name.trim() || null } });
      show("Settings saved");
      router.refresh();
    } catch (err) {
      show(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Profile</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="full_name">
            <Input
              id="full_name"
              value={v.full_name}
              maxLength={120}
              onChange={(e) => setV({ ...v, full_name: e.target.value })}
            />
          </Field>
          <Field label="Timezone" htmlFor="timezone" hint="Used to work out “today”, “tomorrow” and when tasks become overdue.">
            <div className="flex gap-2">
              <Select id="timezone" value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replaceAll("_", " ")}
                  </option>
                ))}
              </Select>
              {browserZone && browserZone !== v.timezone && (
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={() => setV({ ...v, timezone: browserZone })}
                  title={`Use ${browserZone}`}
                  aria-label={`Use detected timezone ${browserZone}`}
                >
                  <LocateFixed className="size-4" />
                </Button>
              )}
            </div>
          </Field>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Reminders</h2>
        <p className="text-muted mt-0.5 text-[13px]">Shown in the notification area of the app.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Remind me before deadlines" htmlFor="lead">
            <Select
              id="lead"
              value={v.reminder_lead_days}
              onChange={(e) => setV({ ...v, reminder_lead_days: Number(e.target.value) })}
            >
              <option value={0}>Only on the day</option>
              <option value={1}>1 day before</option>
              <option value={2}>2 days before</option>
              <option value={3}>3 days before</option>
              <option value={7}>1 week before</option>
            </Select>
          </Field>
          <label className="border-line flex items-start gap-3 self-end rounded-lg border px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              checked={v.notify_overdue}
              onChange={(e) => setV({ ...v, notify_overdue: e.target.checked })}
              className="mt-0.5 size-4 accent-[var(--accent)]"
            />
            <span>
              <span className="text-fg font-medium">Overdue alerts</span>
              <span className="text-muted block text-[13px]">Notify me when a task passes its deadline.</span>
            </span>
          </label>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={saving} disabled={!dirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
