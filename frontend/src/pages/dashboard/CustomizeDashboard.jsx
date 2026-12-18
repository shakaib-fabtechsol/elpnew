import { useState } from "react";
import { ArrowDown, ArrowUp, Lock, SlidersHorizontal } from "lucide-react";
import WorkflowModal, { WorkflowCancel } from "@/components/shared/WorkflowModal";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { arrange, toSaved } from "./myWidgets";

/**
 * Customize My Dashboard (Part III 10.6): the widgets this user may see,
 * each switched on or off and moved up or down. The critical legal alerts
 * they are responsible for are listed first, locked - they stay pinned at
 * the top whatever is chosen here.
 *
 * Nothing changes until Save; Reset to default puts the list back as the
 * dashboard comes, still to be saved.
 */
export default function CustomizeDashboard({ open, onClose, saved, can, onSave }) {
  const { pinned, widgets } = arrange(saved, can);
  const [list, setList] = useState(widgets);
  const defaults = arrange(null, can).widgets;

  const same = (a, b) =>
    a.length === b.length && a.every((item, i) => item.widget.key === b[i].widget.key && item.shown === b[i].shown);
  const dirty = !same(list, widgets);
  const isDefault = same(list, defaults);

  const move = (index, by) =>
    setList((current) => {
      const next = [...current];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  const toggle = (index) =>
    setList((current) => current.map((item, i) => (i === index ? { ...item, shown: !item.shown } : item)));

  const save = () => {
    // The default arrangement is not kept as a choice, so a widget added
    // later takes its intended place rather than the end.
    const next = toSaved(isDefault ? [] : list, saved);
    onSave(next.order.length || next.hidden.length ? next : null);
    onClose();
  };

  return (
    <WorkflowModal
      open={open}
      onClose={onClose}
      size="medium"
      icon={SlidersHorizontal}
      title="Customize My Dashboard"
      description="Choose which widgets you see and in what order. Only widgets your role may see are listed."
      dirty={dirty}
      onDiscard={() => setList(widgets)}
      footer={
        <>
          <Button type="button" variant="link" className="me-auto" onClick={() => setList(defaults)} disabled={isDefault}>
            Reset to default
          </Button>
          <WorkflowCancel onClick={onClose} />
          <Button type="button" variant="navy" onClick={save} disabled={!dirty}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {pinned.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-primary">Critical legal alerts</h3>
            <p className="text-xs text-muted-foreground">
              Always shown at the top for the people responsible for them. They cannot be hidden or moved.
            </p>
            <ul className="divide-y divide-container-border rounded-md border border-container-border">
              {pinned.map((widget) => (
                <li key={widget.key} className="flex items-center gap-3 px-4 py-3">
                  <Lock className="size-4 shrink-0 text-primary/60" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{widget.label}</p>
                    <p className="text-xs text-muted-foreground">{widget.critical}</p>
                  </div>
                  <span className="text-xs font-semibold text-primary/70">Always shown</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-primary">Your widgets</h3>
          <ul className="divide-y divide-container-border rounded-md border border-container-border">
            {list.map((item, index) => (
              <li key={item.widget.key} className="flex items-center gap-3 px-4 py-2.5">
                <Switch
                  checked={item.shown}
                  onCheckedChange={() => toggle(index)}
                  aria-label={(item.shown ? "Hide " : "Show ") + item.widget.label}
                />
                <span className={"min-w-0 flex-1 text-sm " + (item.shown ? "font-medium" : "text-muted-foreground")}>
                  {item.widget.label}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={"Move " + item.widget.label + " up"}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => move(index, 1)}
                    disabled={index === list.length - 1}
                    aria-label={"Move " + item.widget.label + " down"}
                  >
                    <ArrowDown />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </WorkflowModal>
  );
}
