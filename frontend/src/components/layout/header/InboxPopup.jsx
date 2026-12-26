import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MessageCircle, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { messagesApi } from "@/lib/api/modules/header";
import HeaderPopup, { HeaderIcon, PopupFooterLink, PopupState } from "./HeaderPopup";

/**
 * Inbox (Global Header 2.6): the latest correspondence, internal kept apart
 * from external, unread marked. Email and WhatsApp arrive once the firm's
 * accounts are connected; until then the popup says they are not.
 *
 * The unread count is looked for every two minutes and when the window comes
 * back into view, so the icon is current without the popup being opened.
 */
const when = (iso) => {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export function useInboxSummary() {
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState("idle");
  const load = () => {
    setStatus((now) => (now === "ready" ? "ready" : "loading"));
    return messagesApi
      .summary()
      .then((data) => {
        setSummary(data);
        setStatus("ready");
      })
      .catch(() => setStatus((now) => (now === "ready" ? "ready" : "failed")));
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load of the unread count
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 2 * 60 * 1000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return { summary, status, load };
}

export default function InboxPopup() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("internal");
  const { summary, status, load } = useInboxSummary();
  const unread = (summary?.unread.internal || 0) + (summary?.unread.external || 0);
  const toggle = (next) => {
    setOpen(next);
    if (next) load();
  };
  const close = () => setOpen(false);
  const latest = (summary?.latest || []).filter((one) => (tab === "internal" ? one.channel === "internal" : one.channel !== "internal"));
  const external = summary?.channels;

  return (
    <HeaderPopup
      open={open}
      onOpenChange={toggle}
      title="Inbox"
      icon={Mail}
      trigger={<HeaderIcon icon={Mail} label="Inbox" hint="Email, WhatsApp and internal messages" dot={unread > 0} />}
      footer={<PopupFooterLink to="/inbox" onNavigate={close}>Open Inbox</PopupFooterLink>}
    >
      <div role="tablist" aria-label="Inbox" className="flex gap-1 border-b border-container-border px-3 py-2">
        {[
          { key: "internal", label: "Internal", icon: Users, count: summary?.unread.internal },
          { key: "external", label: "External", icon: MessageCircle, count: summary?.unread.external },
        ].map((one) => (
          <button
            key={one.key}
            type="button"
            role="tab"
            aria-selected={tab === one.key}
            onClick={() => setTab(one.key)}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold", tab === one.key ? "bg-[#354F6B] text-white" : "hover:bg-menu-hover")}
          >
            <one.icon className="size-4" aria-hidden="true" />
            {one.label}
            {one.count > 0 && <span className={cn("rounded-full px-1.5 text-[11px]", tab === one.key ? "bg-white/20" : "bg-[#DCEAF7]")}>{one.count}</span>}
          </button>
        ))}
      </div>

      {tab === "external" && external && !external.email.connected && !external.whatsapp.connected && (
        <p className="border-b border-container-border bg-[#F8FAFC] px-4 py-2.5 text-xs text-primary/75">
          Email and WhatsApp are not connected yet. They will appear here once the firm&apos;s accounts are connected.
        </p>
      )}

      {!latest.length ? (
        <PopupState status={status === "ready" ? "empty" : status} empty={tab === "internal" ? "No internal messages." : "No external messages."} onRetry={load} />
      ) : (
        <ul>
          {latest.map((message) => (
            <li key={message.id}>
              <Link to={"/inbox?message=" + message.id} onClick={close} className="flex gap-3 px-4 py-2.5 hover:bg-menu-hover focus-visible:bg-menu-hover focus-visible:outline-none">
                <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", message.read ? "bg-transparent" : "bg-[#354F6B]")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("flex items-center gap-2 text-sm", !message.read && "font-bold")}>
                    <span className="truncate">{message.from}</span>
                    <span className="ms-auto shrink-0 text-xs font-normal text-primary/60">{when(message.sentAt)}</span>
                  </span>
                  <span className="block truncate text-xs text-primary/70">
                    {!message.read && <span className="sr-only">Unread. </span>}
                    {message.subject || message.body}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HeaderPopup>
  );
}
