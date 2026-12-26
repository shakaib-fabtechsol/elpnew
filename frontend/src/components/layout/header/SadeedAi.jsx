import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BarChart3, Briefcase, CalendarPlus, ChevronRight, Clock, FilePen, FileSearch, History, LayoutGrid, ListPlus, Maximize2, MessageSquarePlus, Minimize2, Scale, Send, Sparkles, X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { sadeedAiApi } from "@/lib/api/modules/header";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { CHOICES, SmartAddPanel, SmartRequestPanel } from "../SmartActions";
import { AppointmentForm, MessageForm, TaskForm } from "./quickForms";

/**
 * SADEED AI (Global Header & Navigation 2.4): every AI capability from one
 * button, with the two ways of creating anything.
 *
 *   Smart Create   in plain words, or from the documents themselves: SADEED
 *                  drafts it, the person reviews it, and only then is it saved
 *   Manual Create  the standard forms, no AI involved - so it keeps working
 *                  when the AI does not (criterion 7)
 *
 * Opened from the header it is tied to no file (criterion 8); a file is
 * named by the person when the request needs one. It opens as a window and
 * can be made full screen. Anywhere else in SADEED can open it with a
 * question already asked: askSadeedAi("...").
 */
const OPEN_EVENT = "sadeed:ask-ai";
export function askSadeedAi(question = "", capability = null) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { question, capability } }));
}

const CAPABILITY_GROUPS = [
  { key: "legal", label: "Legal Work", items: [["legal-research", "Legal Research"], ["legal-drafting", "Legal Drafting"], ["judgment-analysis", "Judgment Analysis"]] },
  { key: "cases", label: "Case & Documents", items: [["case-intelligence", "Case Intelligence"], ["document-intelligence", "Document Intelligence"], ["legal-risk", "Legal Risk Analysis"]] },
  { key: "business", label: "Business & Compliance", items: [["business-intelligence", "Business Intelligence"], ["conflict-check", "Conflict Check"]] },
];
const SUGGESTED = [
  { icon: Scale, title: "Legal Research", note: "Find laws, precedents and legal insights.", capability: "legal-research", prompt: "Help me research: " },
  { icon: FilePen, title: "Draft Document", note: "Create legal documents (memos, petitions, replies).", capability: "legal-drafting", prompt: "Draft a " },
  { icon: FileSearch, title: "Analyze Documents", note: "Extract key information, risks and next actions.", capability: "document-intelligence", prompt: "Analyse this document: " },
  { icon: BarChart3, title: "Generate Report", note: "Create case, task or performance reports.", capability: "business-intelligence", prompt: "Prepare a report on " },
];
const NOT_AVAILABLE = "SADEED AI is not available right now. Manual Create and every page of SADEED still work as usual.";

export default function SadeedAi() {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [view, setView] = useState({ name: "home" });
  const [draftText, setDraftText] = useState("");

  useEffect(() => {
    const onAsk = (event) => {
      const { question, capability } = event.detail || {};
      setOpen(true);
      setView(question ? { name: "chat", seed: question, capability, conversation: null } : { name: "home" });
    };
    window.addEventListener(OPEN_EVENT, onAsk);
    return () => window.removeEventListener(OPEN_EVENT, onAsk);
  }, []);

  const close = () => {
    setOpen(false);
    setView({ name: "home" });
    setDraftText("");
  };
  const home = () => setView({ name: "home" });
  // A half-written form must not vanish on a stray click outside.
  const busyView = ["manual-form", "smart-request", "smart-docs", "smart-review"].includes(view.name);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="SADEED AI – research, drafting, analysis, and creating anything with or without AI"
        data-tour="ai"
        className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#C9DAEC] px-4 text-sm font-bold text-[#354F6B] transition-colors hover:bg-[#D9E6F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Sparkles className="size-4 text-[#2563EB]" aria-hidden="true" />
        SADEED AI
      </button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent
          hideClose
          className={cn("flex max-w-none flex-col gap-0 overflow-hidden p-0", full ? "h-[100dvh] w-screen rounded-none" : "max-h-[92vh] w-[min(1100px,96vw)]")}
          onInteractOutside={(event) => busyView && event.preventDefault()}
        >
          <div className="flex items-center gap-3 border-b border-container-border px-6 py-4">
            {view.name !== "home" && (
              <button type="button" onClick={home} className="rounded-md p-1.5 hover:bg-menu-hover" aria-label="Back to SADEED AI">
                <ArrowLeft className="size-5 rtl:rotate-180" aria-hidden="true" />
              </button>
            )}
            <Sparkles className="size-9 shrink-0 text-[#2563EB]" aria-hidden="true" />
            <div className="min-w-0">
              <DialogTitle className="text-2xl font-bold text-primary">SADEED AI</DialogTitle>
              <DialogDescription className="text-sm text-primary/75">Your Intelligent Legal Assistant</DialogDescription>
            </div>
            <div className="ms-auto flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setView({ name: "history" })}>
                <History className="size-4" aria-hidden="true" /> History
              </Button>
              <button type="button" onClick={() => setFull((now) => !now)} className="rounded-md border border-container-border p-2 hover:bg-menu-hover" aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"}>
                {full ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
              </button>
              <button type="button" onClick={close} className="rounded-md p-2 hover:bg-menu-hover" aria-label="Close SADEED AI">
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {view.name === "home" && <Home onView={setView} draftText={draftText} setDraftText={setDraftText} />}
            {view.name === "chat" && <Chat key={(view.conversation?.id || "new") + (view.seed || "")} seed={view.seed} prefill={view.prefill} capability={view.capability} conversation={view.conversation} />}
            {view.name === "history" && <HistoryList onOpen={(conversation) => setView({ name: "chat", conversation })} />}
            {view.name === "smart" && <SmartCreate onView={setView} onClose={close} />}
            {view.name === "smart-review" && <SmartReview draft={view.draft} text={view.text} onBack={() => setView({ name: "smart" })} onDone={close} />}
            {view.name === "smart-docs" && <SmartAddPanel onClose={close} only={["employee", "client"]} />}
            {view.name === "smart-request" && <SmartRequestPanel onClose={close} />}
            {view.name === "manual" && <ManualCreate onView={setView} onClose={close} />}
            {view.name === "manual-form" && <ManualForm kind={view.kind} onDone={close} onCancel={() => setView({ name: "manual" })} />}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Home({ onView, draftText, setDraftText }) {
  const [group, setGroup] = useState(null);
  const ask = (event) => {
    event.preventDefault();
    if (draftText.trim()) onView({ name: "chat", seed: draftText.trim(), conversation: null });
  };
  return (
    <div className="space-y-6 px-6 py-6">
      <div className="grid gap-4 md:grid-cols-2">
        <button type="button" onClick={() => onView({ name: "smart" })} className="group flex items-center gap-4 rounded-xl border border-[#BFD5EC] bg-[#EDF5FC] p-5 text-start hover:border-[#354F6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Sparkles className="size-9 shrink-0 text-[#2563EB]" aria-hidden="true" />
          <span className="flex-1">
            <span className="block text-xl font-bold text-primary">Smart Create</span>
            <span className="text-sm text-primary/75">Create requests, records, tasks and more using natural language or documents. You review everything before it is saved.</span>
          </span>
          <ChevronRight className="size-5 shrink-0 rtl:rotate-180" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onView({ name: "manual" })} className="group flex items-center gap-4 rounded-xl border border-container-border bg-white p-5 text-start hover:border-[#354F6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <FilePen className="size-9 shrink-0 text-[#354F6B]" aria-hidden="true" />
          <span className="flex-1">
            <span className="block text-xl font-bold text-primary">Manual Create</span>
            <span className="text-sm text-primary/75">Create using standard SADEED forms, without AI.</span>
          </span>
          <ChevronRight className="size-5 shrink-0 rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>

      <section>
        <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-primary">Suggested Actions</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SUGGESTED.map((one) => (
            <button
              key={one.title}
              type="button"
              onClick={() => {
                setDraftText(one.prompt);
                onView({ name: "chat", seed: "", capability: one.capability, prefill: one.prompt, conversation: null });
              }}
              className="flex items-start gap-3 rounded-xl border border-container-border p-4 text-start hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <one.icon className="size-7 shrink-0 text-[#354F6B]" aria-hidden="true" />
              <span>
                <span className="block font-bold text-primary">{one.title}</span>
                <span className="text-xs text-primary/70">{one.note}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-container-border p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-lg font-bold text-primary">
            <LayoutGrid className="size-6" aria-hidden="true" /> Explore Capabilities
          </span>
          <div className="flex flex-wrap items-center" role="tablist" aria-label="Capabilities">
            {CAPABILITY_GROUPS.map((one, index) => (
              <span key={one.key} className="flex items-center">
                {index > 0 && <span aria-hidden="true" className="mx-1 h-4 w-px bg-container-border" />}
                <button type="button" role="tab" aria-selected={group === one.key} onClick={() => setGroup(group === one.key ? null : one.key)} className={cn("rounded-md px-3 py-1 text-sm", group === one.key ? "bg-[#354F6B] font-semibold text-white" : "hover:bg-menu-hover")}>
                  {one.label}
                </button>
              </span>
            ))}
          </div>
        </div>
        {group && (
          <div className="mt-3 flex flex-wrap gap-2">
            {CAPABILITY_GROUPS.find((one) => one.key === group).items.map(([key, label]) => (
              <button key={key} type="button" onClick={() => onView({ name: "chat", seed: "", capability: key, conversation: null })} className="inline-flex items-center gap-1.5 rounded-full border border-container-border px-3 py-1.5 text-sm hover:bg-menu-hover">
                <Sparkles className="size-3.5 text-[#2563EB]" aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        )}
      </section>

      <form onSubmit={ask} className="flex items-center gap-3 rounded-xl border-2 border-[#BFD5EC] px-4 py-2 focus-within:border-[#354F6B]">
        <Sparkles className="size-5 shrink-0 text-[#2563EB]" aria-hidden="true" />
        <input value={draftText} onChange={(event) => setDraftText(event.target.value)} placeholder="Ask SADEED anything…" aria-label="Ask SADEED anything" className="h-10 flex-1 bg-transparent text-base text-primary outline-none placeholder:text-primary/50" />
        <Button type="submit" size="icon" disabled={!draftText.trim()} aria-label="Ask">
          <ArrowRight className="size-5 rtl:rotate-180" aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}

function capabilityLabel(key) {
  for (const group of CAPABILITY_GROUPS) {
    const found = group.items.find(([one]) => one === key);
    if (found) return found[1];
  }
  return null;
}

/** A conversation with SADEED AI. A new one starts tied to no file. */
function Chat({ seed, prefill = "", capability, conversation: initial }) {
  const [conversation, setConversation] = useState(initial || null);
  const [messages, setMessages] = useState(initial?.messages || []);
  const [text, setText] = useState(prefill);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const end = useRef(null);
  const asked = useRef(false);

  // An old conversation from History: its messages, loaded.
  useEffect(() => {
    if (!initial?.id || initial.messages) return;
    sadeedAiApi.conversation(initial.id).then((row) => {
      setConversation(row);
      setMessages(row.messages || []);
    });
  }, [initial]);

  const send = async (question) => {
    if (!question.trim() || busy) return;
    setBusy(true);
    setProblem("");
    setMessages((now) => [...now, { role: "user", text: question }]);
    setText("");
    try {
      const data = await sadeedAiApi.ask(question, conversation?.id, capability);
      if (!data.available) {
        setProblem(NOT_AVAILABLE);
        setMessages((now) => now.slice(0, -1));
        setText(question);
      } else {
        setConversation(data.conversation);
        setMessages(data.conversation.messages);
      }
    } catch (error) {
      setProblem(error?.message || NOT_AVAILABLE);
      setMessages((now) => now.slice(0, -1));
      setText(question);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (seed && !asked.current) {
      asked.current = true;
      send(seed);
    }
    // Only the question it was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [messages, busy]);

  return (
    <div className="flex h-full min-h-[420px] flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-container-border px-6 py-2 text-xs text-primary/70">
        {capability && <span className="rounded-full bg-[#DCEAF7] px-2.5 py-0.5 font-semibold text-[#354F6B]">{capabilityLabel(capability)}</span>}
        <span>{conversation?.fileNo ? "Linked to file " + conversation.fileNo : "Not linked to any file. Name the file in your question when it matters."}</span>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {!messages.length && !busy && <p className="py-10 text-center text-sm text-primary/60">Ask a question to start. SADEED AI gives guidance for you to review; it is not legal advice.</p>}
        {messages.map((message, index) => (
          <div key={index} className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm", message.role === "user" ? "bg-[#354F6B] text-white" : "bg-[#F1F5F9] text-primary")}>{message.text}</div>
          </div>
        ))}
        {busy && <p className="text-sm text-primary/60">SADEED AI is thinking…</p>}
        {problem && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-800">
            {problem}
          </p>
        )}
        <div ref={end} />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(text);
        }}
        className="flex items-end gap-3 border-t border-container-border px-6 py-3"
      >
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send(text);
            }
          }}
          rows={2}
          autoFocus
          placeholder="Ask SADEED anything…"
          aria-label="Your question"
          className="min-h-0 flex-1 resize-none"
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          <Send className="size-4" aria-hidden="true" /> Send
        </Button>
      </form>
    </div>
  );
}

function HistoryList({ onOpen }) {
  const [state, setState] = useState({ status: "loading", rows: [] });
  useEffect(() => {
    sadeedAiApi
      .conversations()
      .then((rows) => setState({ status: "ready", rows }))
      .catch(() => setState({ status: "failed", rows: [] }));
  }, []);
  if (state.status === "loading") return <p className="px-6 py-10 text-center text-sm text-primary/60">Loading…</p>;
  if (state.status === "failed") return <p className="px-6 py-10 text-center text-sm text-primary/60">Your history could not be loaded.</p>;
  if (!state.rows.length) return <p className="px-6 py-10 text-center text-sm text-primary/60">No conversations yet.</p>;
  return (
    <ul className="divide-y divide-container-border">
      {state.rows.map((row) => (
        <li key={row.id}>
          <button type="button" onClick={() => onOpen(row)} className="flex w-full items-center gap-3 px-6 py-3 text-start hover:bg-menu-hover">
            <Clock className="size-4 shrink-0 text-primary/60" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{row.title}</span>
            {row.fileNo && <span className="rounded bg-[#DCEAF7] px-2 text-xs font-semibold">{row.fileNo}</span>}
            <span className="text-xs text-primary/60">{new Date(row.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Smart Create: say it in plain words, or hand over the documents. */
function SmartCreate({ onView }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const draft = async (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setProblem("");
    try {
      const data = await sadeedAiApi.smartCreate(text.trim());
      if (!data.available) setProblem(NOT_AVAILABLE + " Use Manual Create instead.");
      else if (data.draft.kind === "unknown") setProblem("SADEED could not tell what to create from that. Try naming it: a task, an appointment, or a message to a colleague.");
      else onView({ name: "smart-review", draft: data.draft, text: text.trim() });
    } catch (error) {
      setProblem(error?.message || NOT_AVAILABLE);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6 px-6 py-6">
      <form onSubmit={draft} className="space-y-3">
        <label htmlFor="smart-text" className="block text-lg font-bold text-primary">
          What would you like to create?
        </label>
        <Textarea id="smart-text" autoFocus rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="e.g. Remind me to file the appeal on M4587 by Thursday, high priority. Or: Hearing at the Commercial Court tomorrow 9 to 10 on M4587." />
        {problem && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-800">
            {problem}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={busy || !text.trim()}>
            <Sparkles className="size-4" aria-hidden="true" /> {busy ? "Drafting…" : "Draft it"}
          </Button>
        </div>
      </form>
      <div>
        <p className="mb-3 text-sm font-bold uppercase tracking-wide text-primary/60">Or from documents</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => onView({ name: "smart-docs" })} className="flex items-center gap-3 rounded-xl border border-container-border p-4 text-start hover:bg-menu-hover">
            <FileSearch className="size-7 text-[#354F6B]" aria-hidden="true" />
            <span>
              <span className="block font-bold">Employee or Client from documents</span>
              <span className="text-xs text-primary/70">Upload the papers; SADEED reads them and fills in the form.</span>
            </span>
          </button>
          {CURRENT_USER.employeeId && (
            <button type="button" onClick={() => onView({ name: "smart-request" })} className="flex items-center gap-3 rounded-xl border border-container-border p-4 text-start hover:bg-menu-hover">
              <ListPlus className="size-7 text-[#354F6B]" aria-hidden="true" />
              <span>
                <span className="block font-bold">Request</span>
                <span className="text-xs text-primary/70">Leave, financing, allowance and other requests, with their papers read for you.</span>
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The draft, in the ordinary form, for the person to check and complete before anything is saved. */
function SmartReview({ draft, text, onBack, onDone }) {
  const forms = { task: TaskForm, appointment: AppointmentForm, message: MessageForm };
  const Form = forms[draft.kind];
  return (
    <div className="space-y-4 px-6 py-6">
      <div className="rounded-lg bg-[#EDF5FC] px-4 py-3 text-sm">
        <p className="font-semibold">Review before saving</p>
        <p className="text-primary/75">&ldquo;{text}&rdquo;</p>
        {draft.missing?.length > 0 && <p className="mt-1 text-primary/75">Still needed: {draft.missing.join(", ")}.</p>}
      </div>
      {Form ? (
        <Form initial={draft} viaAi onSaved={onDone} onCancel={onBack} />
      ) : (
        <div className="space-y-3 text-sm">
          <p>Time already worked is recorded with the Timekeeper: start a timer on the file from the clock in the header, or ask your manager to amend an entry.</p>
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
        </div>
      )}
    </div>
  );
}

const MANUAL = [
  { key: "task", title: "New Task or Follow-up", note: "Something to do, for you or a colleague.", icon: ListPlus, form: true },
  { key: "appointment", title: "New Appointment", note: "A hearing, meeting or appointment at a set time.", icon: CalendarPlus, form: true },
  { key: "message", title: "New Internal Message", note: "Write to a colleague in SADEED.", icon: MessageSquarePlus, form: true },
  { key: "request", title: "New Request", note: "Leave, financing, allowances and other requests.", icon: Briefcase, request: true },
];

/** Manual Create: the standard forms, with no AI anywhere in them. */
function ManualCreate({ onView, onClose }) {
  const navigate = useNavigate();
  const records = CHOICES.filter((one) => one.allowed());
  return (
    <div className="space-y-5 px-6 py-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MANUAL.filter((one) => !one.request || CURRENT_USER.employeeId).map((one) => (
          <button key={one.key} type="button" onClick={() => onView(one.request ? { name: "smart-request" } : { name: "manual-form", kind: one.key })} className="flex items-start gap-3 rounded-xl border border-container-border p-4 text-start hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <one.icon className="size-7 shrink-0 text-[#354F6B]" aria-hidden="true" />
            <span>
              <span className="block font-bold text-primary">{one.title}</span>
              <span className="text-xs text-primary/70">{one.note}</span>
            </span>
          </button>
        ))}
        {records.map((one) => (
          <button
            key={one.key}
            type="button"
            onClick={() => {
              onClose();
              navigate(one.to);
            }}
            className="flex items-start gap-3 rounded-xl border border-container-border p-4 text-start hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <one.icon className="size-7 shrink-0 text-[#354F6B]" aria-hidden="true" />
            <span>
              <span className="block font-bold text-primary">{one.title}</span>
              <span className="text-xs text-primary/70">{one.note}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-xs text-primary/60">Each of these can also be created from its own page. A time entry is started from the Timekeeper, the clock in the header.</p>
    </div>
  );
}

function ManualForm({ kind, onDone, onCancel }) {
  const Form = { task: TaskForm, appointment: AppointmentForm, message: MessageForm }[kind];
  return (
    <div className="px-6 py-6">
      <Form onSaved={onDone} onCancel={onCancel} />
    </div>
  );
}
