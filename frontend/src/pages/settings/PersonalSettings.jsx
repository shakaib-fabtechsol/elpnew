import { Link } from "react-router-dom";
import { Bell, Globe, Home, KeyRound, LayoutGrid, Lock, SlidersHorizontal } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/shared/PageHeader";
import { useLanguage, LANGUAGES } from "@/lib/language/context";
import { usePreference } from "@/lib/preferences";
import { LANDING_KEY, LANDINGS } from "@/lib/landing";
import { MANDATORY_NOTE, MUTED_KEY, OPTIONAL_CATEGORIES } from "@/lib/notifications/categories";
import { canEditFirmSettings } from "@/lib/permissions";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * Personal Settings (Global Header 2.9 and 9.10): what belongs to the person
 * alone - their language, the page SADEED opens on, which non-critical
 * notifications they see, and My Workspace. All of it kept on the server, so
 * it follows them to another device and changes nobody else's.
 */
function Block({ icon, title, note, children }) {
  const Icon = icon;
  return (
    <section className="rounded-[10px] border border-container-border bg-white">
      <header className="border-b border-container-border px-4 py-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-primary">
          <Icon strokeWidth={1.75} className="size-5" aria-hidden="true" /> {title}
        </h2>
        {note && <p className="mt-0.5 text-sm text-primary/70">{note}</p>}
      </header>
      <div className="space-y-3 px-4 py-4">{children}</div>
    </section>
  );
}

const Radio = ({ name, value, checked, onChange, children }) => (
  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-primary">
    <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="size-4 accent-[#354F6B]" />
    {children}
  </label>
);

export default function PersonalSettings() {
  const { language, setLanguage } = useLanguage();
  const [landing, setLanding] = usePreference(LANDING_KEY, "today");
  const [muted, setMuted] = usePreference(MUTED_KEY, []);
  const list = Array.isArray(muted) ? muted : [];
  const toggle = (key, on) => setMuted(on ? list.filter((one) => one !== key) : [...list, key]);

  return (
    <div className="space-y-4">
      <PageHeader icon={SlidersHorizontal} title="Personal Settings" note="Your own preferences. They follow you to any device and do not change anybody else's." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Block icon={Globe} title="Language" note="Changes at once, for you only.">
          {LANGUAGES.map((one) => (
            <Radio key={one.code} name="language" value={one.code} checked={language === one.code} onChange={setLanguage}>
              {one.label}
            </Radio>
          ))}
        </Block>

        <Block icon={Home} title="Landing Page" note="The page SADEED opens on when you sign in. My Workspace's own first tab is set in My Workspace.">
          {LANDINGS.map((one) => (
            <Radio key={one.key} name="landing" value={one.key} checked={landing === one.key} onChange={setLanding}>
              {one.label}
            </Radio>
          ))}
        </Block>

        <Block icon={Bell} title="Notifications" note="Turn off the notifications you do not need.">
          {OPTIONAL_CATEGORIES.map((one) => (
            <label key={one.key} className="flex items-start justify-between gap-4">
              <span>
                <span className="block text-sm font-semibold text-primary">{one.label}</span>
                <span className="text-xs text-primary/65">{one.note}</span>
              </span>
              <Switch checked={!list.includes(one.key)} onCheckedChange={(on) => toggle(one.key, on)} aria-label={one.label} />
            </label>
          ))}
          <p className="flex items-start gap-2 rounded-md bg-[#F8FAFC] px-3 py-2 text-xs text-primary/75">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {MANDATORY_NOTE}
          </p>
        </Block>

        <Block icon={LayoutGrid} title="My Workspace" note="Pick, order and reset the pages in My Workspace.">
          <Button asChild variant="outline">
            <Link to="/workspace?customise=1">Customise My Workspace</Link>
          </Button>
        </Block>

        <Block icon={KeyRound} title="Password & Security">
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/settings/password">Change Password</Link>
            </Button>
          </div>
        </Block>

        {canEditFirmSettings(CURRENT_USER.role) && (
          <Block icon={SlidersHorizontal} title="System Settings" note="Settings that apply to the whole firm.">
            <Button asChild variant="outline">
              <Link to="/settings/system">Open System Settings</Link>
            </Button>
          </Block>
        )}
      </div>
    </div>
  );
}
