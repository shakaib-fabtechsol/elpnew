import { useNavigate } from "react-router-dom";
import { formatValue, hrefOf } from "./format";

/**
 * The dashboard's charts, drawn as plain SVG in SADEED's colours. Every bar,
 * column and slice that carries a link opens the records behind it (Part
 * III 10.2), by mouse or keyboard.
 */
const PALETTE = ["#354F6B", "#E8A15B", "#6B9AC4", "#8FB996", "#B8C7D6", "#C77C8E"];

function useOpen() {
  const navigate = useNavigate();
  return (link) => {
    const href = hrefOf(link);
    if (href) navigate(href);
  };
}

/** Horizontal bars: one per point of the first series. */
function Bars({ chart }) {
  const open = useOpen();
  const points = chart.series?.[0]?.points || [];
  const max = Math.max(1, ...points.map((p) => Number(p.value) || 0));
  return (
    <ul className="space-y-2.5">
      {points.map((p) => {
        const Row = p.link ? "button" : "div";
        return (
          <li key={p.label}>
            <Row
              type={p.link ? "button" : undefined}
              onClick={p.link ? () => open(p.link) : undefined}
              className="block w-full rounded text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex justify-between gap-2 text-sm">
                <span className={p.link ? "text-record-link hover:underline" : "text-primary"}>{p.label}</span>
                <span className="numeric-value font-semibold text-primary">{formatValue(p.value, chart.format)}</span>
              </span>
              <span className="mt-1 block h-2.5 rounded-full bg-slate-100">
                <span className="block h-2.5 rounded-full bg-[#354F6B]" style={{ width: Math.max(2, ((Number(p.value) || 0) / max) * 100) + "%" }} />
              </span>
            </Row>
          </li>
        );
      })}
    </ul>
  );
}

/** Columns (one group per label, a column per series) or a line per series. */
function Trend({ chart, line }) {
  const open = useOpen();
  const series = chart.series || [];
  const labels = series[0]?.points?.map((p) => p.label) || [];
  const max = Math.max(1, ...series.flatMap((s) => s.points.map((p) => Number(p.value) || 0)));
  const W = 560;
  const H = 200;
  const pad = 28;
  const step = labels.length ? (W - pad * 2) / labels.length : 0;
  const y = (v) => H - pad - ((Number(v) || 0) / max) * (H - pad * 2);
  const groupW = step * 0.7;
  const colW = series.length ? groupW / series.length : 0;
  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-52 w-full" role="img" aria-label={chart.title}>
        <line x1={pad} y1={H - pad} x2={W - pad / 2} y2={H - pad} stroke="#E2E8F0" />
        {[0.5, 1].map((f) => (
          <line key={f} x1={pad} y1={y(max * f)} x2={W - pad / 2} y2={y(max * f)} stroke="#F1F5F9" />
        ))}
        {series.map((s, si) =>
          line ? (
            <polyline
              key={s.name}
              fill="none"
              stroke={PALETTE[si % PALETTE.length]}
              strokeWidth="2.5"
              strokeDasharray={si ? "6 4" : undefined}
              points={s.points.map((p, i) => `${pad + step * i + step / 2},${y(p.value)}`).join(" ")}
            />
          ) : (
            s.points.map((p, i) => {
              const x = pad + step * i + (step - groupW) / 2 + colW * si;
              return (
                <rect
                  key={s.name + p.label}
                  x={x}
                  y={y(p.value)}
                  width={Math.max(2, colW - 3)}
                  height={Math.max(0, H - pad - y(p.value))}
                  rx="3"
                  fill={PALETTE[si % PALETTE.length]}
                  className={p.link ? "cursor-pointer" : undefined}
                  onClick={p.link ? () => open(p.link) : undefined}
                >
                  <title>{`${s.name} · ${p.label}: ${formatValue(p.value, chart.format)}`}</title>
                </rect>
              );
            })
          )
        )}
        {line &&
          series.map((s, si) =>
            s.points.map((p, i) => (
              <circle key={s.name + p.label} cx={pad + step * i + step / 2} cy={y(p.value)} r="3.5" fill={PALETTE[si % PALETTE.length]}>
                <title>{`${s.name} · ${p.label}: ${formatValue(p.value, chart.format)}`}</title>
              </circle>
            ))
          )}
        {labels.map((label, i) => (
          <text key={label} x={pad + step * i + step / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#5B6B7C">
            {label}
          </text>
        ))}
      </svg>
      <Legend series={series} />
    </div>
  );
}

function Legend({ series }) {
  if (series.length < 2) return null;
  return (
    <p className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {series.map((s, i) => (
        <span key={s.name} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
          {s.name}
        </span>
      ))}
    </p>
  );
}

/** A ring with each part's share; the parts are listed beside it as links. */
function Donut({ chart }) {
  const open = useOpen();
  const points = chart.series?.[0]?.points || [];
  const total = points.reduce((sum, p) => sum + (Number(p.value) || 0), 0);
  const C = 2 * Math.PI * 15.9;
  // Each slice starts where the one before ended, from twelve o'clock.
  const slices = points.reduce((list, p) => {
    const len = total ? ((Number(p.value) || 0) / total) * C : 0;
    const start = list.length ? list[list.length - 1].start - list[list.length - 1].len : C / 4;
    return [...list, { p, len, start }];
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 42 42" className="size-36 shrink-0" role="img" aria-label={chart.title + ": " + formatValue(total, chart.format)}>
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="#EEF2F6" strokeWidth="6" />
        {total > 0 &&
          slices.map(({ p, len, start }, i) => (
            <circle
              key={p.label}
              cx="21"
              cy="21"
              r="15.9"
              fill="none"
              stroke={PALETTE[i % PALETTE.length]}
              strokeWidth="6"
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={start}
            />
          ))}
        <text x="21" y="23" textAnchor="middle" fontSize="7" fontWeight="700" fill="#1F2A37">
          {chart.format === "money" ? "" : formatValue(total, chart.format)}
        </text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {points.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
            {p.link ? (
              <button type="button" onClick={() => open(p.link)} className="truncate text-start text-record-link hover:underline">
                {p.label}
              </button>
            ) : (
              <span className="truncate text-primary">{p.label}</span>
            )}
            <span className="numeric-value ms-auto font-semibold text-primary">{formatValue(p.value, chart.format)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Chart({ chart }) {
  const empty = !(chart.series || []).some((s) => s.points?.some((p) => Number(p.value)));
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-container-border bg-card p-4">
      <h3 className="text-sm font-bold text-primary">{chart.title}</h3>
      {empty ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Nothing recorded for this period.</p>
      ) : chart.type === "donut" ? (
        <Donut chart={chart} />
      ) : chart.type === "bars" ? (
        <Bars chart={chart} />
      ) : (
        <Trend chart={chart} line={chart.type === "line"} />
      )}
    </section>
  );
}
