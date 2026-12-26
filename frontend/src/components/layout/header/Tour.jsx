import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";

/**
 * Tour SADEED (Global Header 2.9, Getting Started): a short walk through the
 * header, one tool at a time. A tool that is in the More menu on this screen
 * is skipped rather than pointed at blindly.
 */
const STEPS = [
  { target: "logo", title: "SADEED", text: "Your firm's name sits beside SADEED's mark. The mark always brings you back to your landing page." },
  { target: "sections", title: "Main Navigation", text: "Six sections: Today for your daily work, then Litigation, Legal Services, Finance, Administration, and My Workspace - your own pages, in your own order." },
  { target: "search", title: "Search", text: "Search the whole system - cases, clients, documents, tasks and more. Press Ctrl + K from any page." },
  { target: "timekeeper", title: "Timekeeper", text: "Record time on a file. Click the clock to start or manage timers; click the running timer to pause it, and again to resume." },
  { target: "ai", title: "SADEED AI", text: "Research, drafting and analysis - and creating anything, with AI (Smart Create) or with the standard forms (Manual Create)." },
  { target: "tools", title: "Tasks, Inbox and Calendar", text: "Your tasks and follow-ups, your correspondence, and today's schedule, each one click away." },
  { target: "notifications", title: "Notifications", text: "What has changed that you need to know. Reading a notification does not complete the task behind it." },
  { target: "account", title: "Your Account", text: "Your profile, personal settings and language, help, feedback, and signing out." },
  { target: "title", title: "Page Title and Tabs", text: "Each section's pages are the tabs on the right of the title. Opening a record shows that record's own tabs instead." },
];

const OPEN_EVENT = "sadeed:tour";
export const startTour = () => window.dispatchEvent(new Event(OPEN_EVENT));

const visibleTarget = (name) => {
  const element = document.querySelector('[data-tour="' + name + '"]');
  if (!element) return null;
  const box = element.getBoundingClientRect();
  return box.width && box.height ? element : null;
};

export default function Tour() {
  const [index, setIndex] = useState(-1);
  const [box, setBox] = useState(null);
  const steps = index >= 0 ? STEPS.filter((step) => visibleTarget(step.target)) : [];
  const step = steps[index];

  useEffect(() => {
    const open = () => setIndex(0);
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  useLayoutEffect(() => {
    if (!step) return undefined;
    const place = () => setBox(visibleTarget(step.target)?.getBoundingClientRect() || null);
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [step]);

  useEffect(() => {
    if (!step) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setIndex(-1);
      if (event.key === "ArrowRight") setIndex((now) => Math.min(now + 1, steps.length - 1));
      if (event.key === "ArrowLeft") setIndex((now) => Math.max(now - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, steps.length]);

  if (!step || !box) return null;
  const width = Math.min(340, window.innerWidth - 16);
  const left = Math.min(Math.max(8, box.left + box.width / 2 - width / 2), window.innerWidth - width - 8);
  const below = box.bottom + 12 + 180 < window.innerHeight;
  const top = below ? box.bottom + 12 : Math.max(8, box.top - 12 - 180);

  return createPortal(
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="absolute rounded-lg ring-[9999px] ring-black/45" style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }} />
      <div className="absolute rounded-xl border border-container-border bg-white p-4 text-primary shadow-xl" style={{ left, top, width }}>
        <p className="text-xs font-semibold text-primary/60">
          {index + 1} of {steps.length}
        </p>
        <h2 id="tour-title" className="mt-1 text-base font-bold">
          {step.title}
        </h2>
        <p className="mt-1 text-sm text-primary/80">{step.text}</p>
        <div className="mt-4 flex items-center gap-2">
          <Button type="button" variant="cancel" size="sm" onClick={() => setIndex(-1)}>
            Skip
          </Button>
          {index > 0 && (
            <Button type="button" variant="outline" size="sm" className="ms-auto" onClick={() => setIndex(index - 1)}>
              Back
            </Button>
          )}
          <Button type="button" size="sm" autoFocus className={index > 0 ? "" : "ms-auto"} onClick={() => (index + 1 < steps.length ? setIndex(index + 1) : setIndex(-1))}>
            {index + 1 < steps.length ? "Next" : "Done"}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
