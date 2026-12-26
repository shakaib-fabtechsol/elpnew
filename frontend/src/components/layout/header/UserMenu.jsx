import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, Building2, ChevronDown, CreditCard, Compass, LifeBuoy, LogOut, MessageSquareText, Settings2, UserCircle } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormCell, FormGrid } from "@/components/shared/formFields";
import { cn } from "@/lib/utils";
import { signOut } from "@/lib/api/session";
import { useLanguage, LANGUAGES } from "@/lib/language/context";
import { useFirm, firmDisplayName } from "@/lib/firm/context";
import { can } from "@/lib/access";
import { canEditFirmSettings } from "@/lib/permissions";
import { messagesApi, clock } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";
import { runningTimer, secondsOf, timekeeper } from "@/lib/timekeeper";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { startTour } from "./Tour";

/**
 * The account menu (Global Header & Navigation 2.9): the person's photo or
 * initials, opening their name with the firm beneath, then Getting Started,
 * Personal Account & Settings, Firm Administration (only for those allowed),
 * Help & Resources, and Sign Out at the foot in red - each group set apart by
 * a thin rule. A language chosen here applies at once, to this person only.
 */
export function initials(name) {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] || "";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

const ITEM = "flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-2.5 text-[15px]/[20px] font-semibold text-primary transition-colors hover:bg-menu-hover focus:bg-menu-hover";
const GROUP = "px-2.5 pb-1 pt-0.5 text-[12px]/[16px] font-semibold uppercase tracking-wide text-muted-foreground";

export default function UserMenu() {
  const { language, setLanguage } = useLanguage();
  const { firmInfo } = useFirm();
  const firmName = firmDisplayName(firmInfo, language);
  const firmAdmin = canEditFirmSettings(CURRENT_USER.role) || can("firmSettings.edit");
  const [dialog, setDialog] = useState(null); // help | resources | feedback | subscription | signout

  const leave = () => {
    // A running timer is never left running unnoticed (2.3 F).
    if (runningTimer()) setDialog("signout");
    else signOut();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title="Your account, settings and help"
            data-tour="account"
            className="group ms-1 flex h-11 shrink-0 items-center gap-1.5 rounded-md px-1.5 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 data-[state=open]:bg-white/10"
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-white text-[13px] font-bold text-[#354F6B]">{initials(CURRENT_USER.name)}</span>
            <ChevronDown strokeWidth={1.75} aria-hidden="true" className="size-4 text-white transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
            <span className="sr-only">Account menu for {CURRENT_USER.name}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} collisionPadding={8} className="z-[60] max-h-[calc(100vh-80px)] w-[280px] overflow-y-auto rounded-container border border-container-border bg-card p-2 shadow-md">
          <div className="flex items-center gap-3 px-2.5 py-2">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#354F6B] text-sm font-bold text-white">{initials(CURRENT_USER.name)}</span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold text-primary">{CURRENT_USER.name}</span>
              {firmName && (
                <span dir="auto" className="block truncate text-xs text-muted-foreground">
                  {firmName}
                </span>
              )}
            </span>
          </div>

          <DropdownMenuSeparator className="my-1.5 bg-container-border" />
          <DropdownMenuLabel className={GROUP}>Getting Started</DropdownMenuLabel>
          <DropdownMenuItem className={ITEM} onSelect={() => setTimeout(startTour, 150)}>
            <Compass strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Tour SADEED
          </DropdownMenuItem>

          <DropdownMenuSeparator className="my-1.5 bg-container-border" />
          <DropdownMenuLabel className={GROUP}>Personal Account &amp; Settings</DropdownMenuLabel>
          <DropdownMenuItem asChild className="p-0">
            <Link to="/my-profile" className={ITEM}>
              <UserCircle strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> My Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="p-0">
            <Link to="/settings/personal" className={ITEM}>
              <Settings2 strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Personal Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 text-[13px] font-semibold text-primary/80">Language</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={language} onValueChange={setLanguage}>
            {LANGUAGES.map((option) => (
              <DropdownMenuRadioItem key={option.code} value={option.code} className="h-10 cursor-pointer rounded-[6px] pe-2.5 text-[15px] font-medium text-primary hover:bg-menu-hover focus:bg-menu-hover">
                <span aria-hidden="true" className="pointer-events-none absolute start-2 size-3.5 rounded-full border border-field-border" />
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>

          {firmAdmin && (
            <>
              <DropdownMenuSeparator className="my-1.5 bg-container-border" />
              <DropdownMenuLabel className={GROUP}>Firm Administration</DropdownMenuLabel>
              <DropdownMenuItem asChild className="p-0">
                <Link to="/settings/firm" className={ITEM}>
                  <Building2 strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Firm Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem className={ITEM} onSelect={() => setDialog("subscription")}>
                <CreditCard strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Manage Subscription
              </DropdownMenuItem>
            </>
          )}

          <DropdownMenuSeparator className="my-1.5 bg-container-border" />
          <DropdownMenuLabel className={GROUP}>Help &amp; Resources</DropdownMenuLabel>
          <DropdownMenuItem className={ITEM} onSelect={() => setDialog("help")}>
            <LifeBuoy strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Help &amp; Support
          </DropdownMenuItem>
          <DropdownMenuItem className={ITEM} onSelect={() => setDialog("resources")}>
            <BookOpen strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Resources
          </DropdownMenuItem>
          <DropdownMenuItem className={ITEM} onSelect={() => setDialog("feedback")}>
            <MessageSquareText strokeWidth={1.5} className="size-[18px] text-menu-icon" aria-hidden="true" /> Feedback
          </DropdownMenuItem>

          <DropdownMenuSeparator className="my-1.5 bg-container-border" />
          <DropdownMenuItem onSelect={leave} className={cn(ITEM, "text-[#EF4444] hover:bg-red-50 focus:bg-red-50 focus:text-[#EF4444]")}>
            <LogOut strokeWidth={1.5} className="size-[18px]" aria-hidden="true" /> Sign Out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <FeedbackDialog open={dialog === "feedback"} onClose={() => setDialog(null)} />
      <InfoDialog open={dialog === "help"} onClose={() => setDialog(null)} title="Help & Support">
        <p>For help with SADEED, ask your firm&apos;s SADEED administrator first: they can reset passwords and change access.</p>
        <p>To report a problem to the administrators, use Feedback and choose &ldquo;Issue report&rdquo; - it reaches their Inbox with the page you were on.</p>
        <Button type="button" variant="outline" onClick={() => setDialog("feedback")}>
          Report an issue
        </Button>
      </InfoDialog>
      <InfoDialog open={dialog === "resources"} onClose={() => setDialog(null)} title="Resources">
        <p>The tour walks through the header and its tools. User guides, documentation and instructional videos will be listed here as they are published.</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDialog(null);
            setTimeout(startTour, 150);
          }}
        >
          <Compass className="size-4" aria-hidden="true" /> Start the tour
        </Button>
      </InfoDialog>
      <InfoDialog open={dialog === "subscription"} onClose={() => setDialog(null)} title="Manage Subscription">
        <p>Subscription management is not set up yet. It will show the firm&apos;s SADEED plan, its users and its renewal here once the subscription plans are agreed.</p>
      </InfoDialog>
      <SignOutDialog open={dialog === "signout"} onClose={() => setDialog(null)} />
    </>
  );
}

function InfoDialog({ open, onClose, title, children }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm text-primary">{children}</div>
        <DialogFooter>
          <Button type="button" variant="cancel" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FeedbackDialog({ open, onClose }) {
  const { pathname } = useLocation();
  const [kind, setKind] = useState("suggestion");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => {
    setBody("");
    setKind("suggestion");
    setError("");
    setBusy(false);
    onClose();
  };
  const send = async (event) => {
    event.preventDefault();
    if (!body.trim()) return setError("Please fill in this field");
    setBusy(true);
    try {
      await messagesApi.feedback(kind, body.trim(), pathname);
      notify("Thank you - your feedback was sent to the administrators.", "success");
      close();
    } catch (problem) {
      notify(problem?.message || "Your feedback could not be sent.", "error");
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="w-[95vw] max-w-3xl">
        <DialogHeader>
          <DialogTitle>Feedback</DialogTitle>
          <DialogDescription>Suggestions, feedback and issue reports go to your firm&apos;s SADEED administrators.</DialogDescription>
        </DialogHeader>
        <form onSubmit={send} className="space-y-5" noValidate>
          <FormGrid>
            <Field id="feedback-kind" label="Type" required>
              <select id="feedback-kind" value={kind} onChange={(event) => setKind(event.target.value)} className="h-9 w-full rounded-md border border-field-border bg-white px-3 text-sm">
                <option value="suggestion">Suggestion</option>
                <option value="feedback">Feedback</option>
                <option value="issue">Issue report</option>
              </select>
            </Field>
            <FormCell span={4}>
              <Field id="feedback-body" label="Your message" required error={error}>
                <Textarea id="feedback-body" rows={5} autoFocus value={body} onChange={(event) => setBody(event.target.value)} />
              </Field>
            </FormCell>
          </FormGrid>
          <DialogFooter>
            <Button type="button" variant="cancel" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Send
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Signing out with a timer running: pause it first, or leave it running on purpose. */
function SignOutDialog({ open, onClose }) {
  const timer = runningTimer();
  const pauseAndLeave = async () => {
    try {
      if (timer) await timekeeper.pause(timer.id);
    } catch {
      return;
    }
    signOut();
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>A timer is still running</DialogTitle>
          <DialogDescription>
            {timer ? "The timer on " + timer.fileNo + " has run " + clock(secondsOf(timer), { long: true }) + ". " : ""}
            It keeps running on the server after you sign out unless you pause it.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button type="button" variant="cancel" onClick={onClose}>
            Stay signed in
          </Button>
          <Button type="button" variant="outline" onClick={() => signOut()}>
            Sign out, keep it running
          </Button>
          <Button type="button" onClick={pauseAndLeave}>
            Pause and sign out
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
