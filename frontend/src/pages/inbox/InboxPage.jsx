import PageHeader from "@/components/shared/PageHeader";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link2, Mail, MessageCircle, PenSquare, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { messagesApi } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";
import { MessageForm } from "@/components/layout/header/quickForms";

/**
 * The Inbox (Global Header 2.6): one place for the firm's correspondence,
 * internal kept apart from external. Internal messages are written and read
 * here; email and WhatsApp arrive once the firm connects those accounts.
 * A message can be tied to a client, case or legal service.
 */
const CHANNELS = [
  { key: "internal", label: "Internal", icon: Users },
  { key: "email", label: "Email", icon: Mail },
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
];
const RELATED = { client: "Client", case: "Case", service: "Legal Service" };

export default function InboxPage() {
  const [params, setParams] = useSearchParams();
  const [channel, setChannel] = useState("internal");
  const [box, setBox] = useState("inbox");
  const [state, setState] = useState({ status: "loading", messages: [], channels: null });
  const [writing, setWriting] = useState(false);
  const [linking, setLinking] = useState(null);
  const openId = Number(params.get("message")) || null;

  const load = useCallback(() => {
    messagesApi
      .list({ channel, box })
      .then((data) => setState({ status: "ready", messages: data.messages, channels: data.channels }))
      .catch(() => setState((now) => ({ ...now, status: "failed" })));
  }, [channel, box]);
  useEffect(() => load(), [load]);

  const open = state.messages.find((one) => one.id === openId) || null;
  useEffect(() => {
    if (open && !open.read && box === "inbox") {
      messagesApi.read(open.id).then((row) => setState((now) => ({ ...now, messages: now.messages.map((one) => (one.id === row.id ? row : one)) }))).catch(() => {});
    }
  }, [open, box]);

  const external = channel !== "internal";
  const connected = state.channels?.[channel]?.connected;

  return (
    <div className="space-y-4">
      <PageHeader icon={Mail} title="Inbox" note="Internal messages, and email and WhatsApp once connected." />
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Kind of correspondence" className="flex rounded-lg border border-container-border bg-white p-1">
          {CHANNELS.map((one) => (
            <button key={one.key} type="button" role="tab" aria-selected={channel === one.key} onClick={() => setChannel(one.key)} className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold", channel === one.key ? "bg-[#354F6B] text-white" : "text-primary hover:bg-menu-hover")}>
              <one.icon className="size-4" aria-hidden="true" /> {one.label}
            </button>
          ))}
        </div>
        {!external && (
          <div role="tablist" aria-label="Box" className="flex rounded-lg border border-container-border bg-white p-1">
            {["inbox", "sent"].map((one) => (
              <button key={one} type="button" role="tab" aria-selected={box === one} onClick={() => setBox(one)} className={cn("rounded-md px-3 py-1.5 text-sm font-semibold capitalize", box === one ? "bg-[#DCEAF7] text-[#354F6B]" : "text-primary hover:bg-menu-hover")}>
                {one}
              </button>
            ))}
          </div>
        )}
        {!external && (
          <Button type="button" className="ms-auto" onClick={() => setWriting(true)}>
            <PenSquare className="size-4" aria-hidden="true" /> New Message
          </Button>
        )}
      </div>

      {external && !connected && (
        <p className="rounded-[10px] border border-container-border bg-white px-4 py-3 text-sm text-primary">{state.channels?.[channel]?.note || "Not connected yet."} Messages will appear here once it is connected; nothing is lost in the meantime.</p>
      )}

      <div className="grid min-h-[420px] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="overflow-hidden rounded-[10px] border border-container-border bg-white">
          {state.status === "loading" && <p className="px-4 py-8 text-center text-sm text-primary/60">Loading…</p>}
          {state.status === "failed" && <p className="px-4 py-8 text-center text-sm text-primary/60">The Inbox could not be loaded.</p>}
          {state.status === "ready" && !state.messages.length && <p className="px-4 py-8 text-center text-sm text-primary/60">No messages.</p>}
          <ul className="divide-y divide-container-border">
            {state.messages.map((message) => (
              <li key={message.id}>
                <button type="button" onClick={() => setParams({ message: message.id })} className={cn("flex w-full gap-3 px-4 py-3 text-start hover:bg-menu-hover", openId === message.id && "bg-[#DCEAF7]")}>
                  <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", !message.read && box === "inbox" ? "bg-[#354F6B]" : "bg-transparent")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("flex items-center gap-2 text-sm", !message.read && box === "inbox" && "font-bold")}>
                      <span className="truncate">{box === "sent" ? "To " + message.to : message.from}</span>
                      <span className="ms-auto shrink-0 text-xs font-normal text-primary/60">{new Date(message.sentAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                    </span>
                    <span className="block truncate text-sm text-primary/80">{message.subject || "(no subject)"}</span>
                    <span className="block truncate text-xs text-primary/60">{message.body}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[10px] border border-container-border bg-white">
          {!open ? (
            <p className="px-4 py-16 text-center text-sm text-primary/60">Choose a message to read it.</p>
          ) : (
            <article className="space-y-4 p-5">
              <header className="space-y-1 border-b border-container-border pb-3">
                <h2 className="text-lg font-bold text-primary">{open.subject || "(no subject)"}</h2>
                <p className="text-sm text-primary/70">
                  From <span className="font-semibold">{open.from}</span> to <span className="font-semibold">{open.to}</span> · {new Date(open.sentAt).toLocaleString("en-GB")}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                  {open.relatedType ? (
                    <span className="rounded-full bg-[#DCEAF7] px-2.5 py-0.5 font-semibold text-[#354F6B]">
                      {RELATED[open.relatedType]}: {open.relatedRef}
                    </span>
                  ) : (
                    <span className="text-primary/60">Not linked to a record.</span>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={() => setLinking(open)}>
                    <Link2 className="size-4" aria-hidden="true" /> {open.relatedType ? "Change link" : "Link to a record"}
                  </Button>
                </div>
              </header>
              <p className="whitespace-pre-wrap text-sm text-primary">{open.body}</p>
            </article>
          )}
        </section>
      </div>

      <Dialog open={writing} onOpenChange={setWriting}>
        <DialogContent className="w-[95vw] max-w-5xl">
          <DialogHeader>
            <DialogTitle>New Internal Message</DialogTitle>
            <DialogDescription>To a colleague in SADEED.</DialogDescription>
          </DialogHeader>
          {writing && (
            <MessageForm
              onSaved={() => {
                setWriting(false);
                setBox("sent");
              }}
              onCancel={() => setWriting(false)}
            />
          )}
        </DialogContent>
      </Dialog>
      <LinkDialog
        message={linking}
        onClose={() => setLinking(null)}
        onSaved={(row) => {
          setLinking(null);
          setState((now) => ({ ...now, messages: now.messages.map((one) => (one.id === row.id ? row : one)) }));
        }}
      />
    </div>
  );
}

function LinkDialog({ message, onClose, onSaved }) {
  const [type, setType] = useState("");
  const [ref, setRef] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the message opened, read into the form
    setType(message?.relatedType || "");
    setRef(message?.relatedRef || "");
  }, [message]);
  if (!message) return null;
  const save = async (event) => {
    event.preventDefault();
    try {
      onSaved(await messagesApi.associate(message.id, type, ref));
    } catch (error) {
      notify(error?.message || "The link could not be saved.", "error");
    }
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Link to a record</DialogTitle>
          <DialogDescription>Tie this message to a client, case or legal service.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Kind of record" className="h-9 rounded-md border border-field-border bg-white px-3 text-sm">
              <option value="">Not linked</option>
              <option value="client">Client</option>
              <option value="case">Case</option>
              <option value="service">Legal Service</option>
            </select>
            <Input value={ref} onChange={(event) => setRef(event.target.value)} disabled={!type} placeholder="File or client number" aria-label="Reference" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="cancel" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={Boolean(type) && !ref.trim()}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
