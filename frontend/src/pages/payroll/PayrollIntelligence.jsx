import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { payrollApi } from "@/lib/api/modules/payroll";
import { can } from "@/lib/access";
import { amountValue } from "@/lib/money";
import { cn } from "@/lib/utils";

const LOOK = {
  error: "bg-red-600",
  warning: "bg-amber-500",
  info: "bg-blue-600",
};

const signed = (value) => (value > 0 ? "+" : "") + amountValue(value);

/**
 * Payroll Intelligence (Part V 19.16). The findings, the month-on-month
 * explanation and the cost trend come from the payroll engine; the AI, when
 * asked, only reads them back in plain words and answers management's
 * questions, citing the findings (F1, F2...) it rests on.
 */
export default function PayrollIntelligence({ month, version }) {
  const [reading, setReading] = useState(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [ai, setAi] = useState(null);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const mayAsk = can("salaries.approve");

  useEffect(() => {
    let live = true;
    setAi(null);
    setFailed(false);
    payrollApi
      .intelligence(month)
      .then((next) => live && setReading(next))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [month, version]);

  const explain = async (withQuestion) => {
    setAsking(true);
    try {
      setAi(await payrollApi.explain(month, withQuestion ? question.trim() : null));
    } catch (e) {
      setAi({ available: false, error: e.message });
    } finally {
      setAsking(false);
    }
  };

  if (failed) return null;
  if (!reading) return null;

  const findings = reading.findings || [];
  const shown = all ? findings : findings.slice(0, 6);
  const d = reading.differences;
  const byId = Object.fromEntries(findings.map((f) => [f.id, f]));

  return (
    <section aria-label="Payroll intelligence" className="rounded-[10px] border border-container-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Sparkles className="size-5 text-violet-600" aria-hidden="true" />
        <h3 className="text-sm font-bold text-primary">Payroll Intelligence</h3>
        <span className="text-xs text-muted-foreground">
          {findings.length ? findings.length + " finding(s)" : "No findings"} · figures from the payroll engine
        </span>
        <Button type="button" size="sm" variant="outline" className="ms-auto" disabled={asking} onClick={() => explain(false)}>
          {asking ? "Reading..." : "Explain with AI"}
        </Button>
      </div>

      {ai && (
        <div className="mb-4 rounded-lg border border-violet-100 bg-violet-50/50 p-3 text-sm">
          {!ai.available ? (
            <p className="text-muted-foreground">{ai.error || "AI is not available right now - the findings below are the payroll engine's own."}</p>
          ) : (
            <>
              {ai.summary && <p className="text-primary">{ai.summary}</p>}
              {ai.points?.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {ai.points.map((point, i) => (
                    <li key={i} className="flex flex-wrap items-baseline gap-1.5">
                      <span className="text-primary">• {point.text}</span>
                      {point.refs.map((ref) => (
                        <span key={ref} title={byId[ref]?.text} className="rounded bg-white px-1.5 text-xs font-semibold text-violet-700">
                          {ref}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
              {ai.answer && (
                <p className="mt-2 border-t border-violet-100 pt-2 text-primary">
                  <span className="font-semibold">Q: {ai.question}</span>
                  <br />
                  {ai.answer}
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Read by AI ({ai.engine}) from the findings below. It does not calculate pay.</p>
            </>
          )}
        </div>
      )}

      {mayAsk && (
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) explain(true);
          }}
        >
          <Input
            aria-label="Ask about this payroll"
            placeholder="Ask about this payroll, e.g. why is net pay higher than last month?"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={asking || !question.trim()}>
            Ask
          </Button>
        </form>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          {findings.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No unusual changes, duplicate payments, social protection mismatches, compliance issues or unmatched bank transfers.
            </p>
          ) : (
            <ul className="space-y-2">
              {shown.map((f) => (
                <li key={f.id} className="flex items-start gap-2 text-sm">
                  <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", LOOK[f.level] || LOOK.info)} />
                  <span>
                    <span className="me-1.5 text-xs font-semibold text-muted-foreground">{f.id}</span>
                    <span className="me-1.5 rounded bg-muted px-1.5 text-xs text-primary">{f.area}</span>
                    <span className="font-semibold text-primary">{f.title}: </span>
                    <span className="text-primary">{f.text} </span>
                    {f.link && (
                      <Link to={f.link.href} className="text-record-link hover:underline">
                        {f.link.label}
                      </Link>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {findings.length > 6 && (
            <button type="button" onClick={() => setAll((now) => !now)} className="mt-2 text-sm font-semibold text-record-link hover:underline">
              {all ? "Show Less" : "View All"}
            </button>
          )}
        </div>

        <div className="space-y-4 text-sm">
          {d && (
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Why net pay moved since {d.previousLabel}</h4>
              <p className="numeric-value font-semibold text-primary">{signed(d.change)} OMR</p>
              <dl className="mt-1 space-y-0.5 text-xs">
                {[
                  ["Joined (" + d.joined.count + ")", d.joined.net],
                  ["Left (" + d.left.count + ")", d.left.net],
                  ["Pay changes (" + d.changed.count + ")", d.changed.net],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="numeric-value text-primary">{signed(value)}</dd>
                  </div>
                ))}
              </dl>
              {d.largest.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs">
                  {d.largest.map((row) => (
                    <li key={row.employeeId} className="flex justify-between gap-2">
                      <span className="text-primary" title={row.reasons.join(", ")}>
                        {row.name}
                      </span>
                      <span className={cn("numeric-value", row.change > 0 ? "text-emerald-700" : "text-red-600")}>{signed(row.change)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {reading.trend?.length > 1 && (
            <div>
              <h4 className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase text-muted-foreground">
                <TrendingUp className="size-3.5" aria-hidden="true" /> Payroll cost
              </h4>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="text-start font-normal">Month</th>
                    <th className="text-end font-normal">Staff</th>
                    <th className="text-end font-normal">Gross</th>
                    <th className="text-end font-normal">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {reading.trend.map((row) => (
                    <tr key={row.month} className={cn(row.month === month && "font-semibold")}>
                      <td className="text-primary">{row.label}</td>
                      <td className="numeric-value text-end text-primary">{row.employees}</td>
                      <td className="numeric-value text-end text-primary">{amountValue(row.gross)}</td>
                      <td className="numeric-value text-end text-primary">{amountValue(row.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
