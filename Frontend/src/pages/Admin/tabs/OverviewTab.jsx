/**
 * Overview tab: headline numbers + 14-day questions/answers activity chart.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  HelpCircle,
  MessageSquare,
  MessageSquareDashed,
  ShieldCheck,
  UserX,
  Users,
} from "lucide-react";
import { adminService } from "../../../services/admin/admin.service.js";
import { ErrorState, LoadingState } from "../AdminUI.jsx";
import { useAdminData } from "../useAdminData.js";
import styles from "../Admin.module.css";

// Validated pair (brand orange + steel blue): passes CVD + contrast checks.
const SERIES = [
  { key: "questions", label: "Questions", color: "#ea580c" },
  { key: "answers", label: "Answers", color: "#4466a8" },
];

const formatDay = (isoDay) =>
  new Date(`${isoDay}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

function StatTile({ icon, label, value, hint }) {
  const Icon = icon;
  return (
    <div className={`${styles.card} ${styles.stat}`}>
      <div className={styles.statIcon}>
        <Icon size={20} aria-hidden />
      </div>
      <div>
        <p className={styles.statLabel}>{label}</p>
        <p className={styles.statValue}>{Number(value ?? 0).toLocaleString()}</p>
        {hint && <p className={styles.statHint}>{hint}</p>}
      </div>
    </div>
  );
}

/** Tracks an element's rendered width so the chart draws at real pixel size. */
function useElementWidth(ref, fallback = 720) {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(320, Math.round(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** Grouped bar chart drawn with plain SVG (no chart library needed). */
function ActivityChart({ data }) {
  const [hovered, setHovered] = useState(null);
  const containerRef = useRef(null);

  const width = useElementWidth(containerRef);
  const height = 240;
  const pad = { top: 12, right: 8, bottom: 28, left: 32 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxValue = useMemo(
    () => Math.max(1, ...data.flatMap((d) => [d.questions, d.answers])),
    [data],
  );
  // Round the axis up to a "nice" whole number with ~4 ticks.
  const step = Math.max(1, Math.ceil(maxValue / 4));
  const yMax = step * 4;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);

  const slot = plotW / data.length;
  const barW = Math.max(4, Math.min(18, (slot - 16) / 2));
  const gap = 2;
  const y = (value) => pad.top + plotH - (value / yMax) * plotH;

  /** Bar with 4px rounded top, square bottom on the baseline. */
  const barPath = (x, value) => {
    const top = y(value);
    const bottom = pad.top + plotH;
    const h = bottom - top;
    if (h <= 0) return "";
    const r = Math.min(4, h, barW / 2);
    return `M${x},${bottom} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${bottom} Z`;
  };

  const hoveredPoint = hovered === null ? null : data[hovered];

  return (
    <div className={styles.chart} ref={containerRef}>
      <svg
        className={styles.chartSvg}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Questions and answers posted per day over the last 14 days"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              className={styles.chartGrid}
              x1={pad.left}
              x2={width - pad.right}
              y1={y(t)}
              y2={y(t)}
            />
            <text
              className={styles.chartAxisText}
              x={pad.left - 8}
              y={y(t) + 4}
              textAnchor="end"
            >
              {t}
            </text>
          </g>
        ))}

        {data.map((d, i) => {
          const center = pad.left + slot * i + slot / 2;
          const x1 = center - barW - gap / 2;
          const x2 = center + gap / 2;
          return (
            <g key={d.date}>
              <rect
                className={`${styles.chartHit} ${hovered === i ? styles.chartHitActive : ""}`}
                x={pad.left + slot * i}
                y={pad.top}
                width={slot}
                height={plotH}
                rx={4}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              />
              <path d={barPath(x1, d.questions)} fill={SERIES[0].color} pointerEvents="none" />
              <path d={barPath(x2, d.answers)} fill={SERIES[1].color} pointerEvents="none" />
              {(i % 2 === 1 || width > 900) && (
                <text
                  className={styles.chartAxisText}
                  x={center}
                  y={height - 8}
                  textAnchor="middle"
                >
                  {formatDay(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hoveredPoint && (
        <div
          className={styles.chartTooltip}
          style={{
            left: `${((pad.left + slot * hovered + slot / 2) / width) * 100}%`,
          }}
        >
          <div className={styles.chartTooltipTitle}>{formatDay(hoveredPoint.date)}</div>
          {SERIES.map((s) => (
            <div key={s.key} className={styles.chartTooltipRow}>
              <span className={styles.legendSwatch} style={{ background: s.color }} />
              {s.label}: {hoveredPoint[s.key]}
            </div>
          ))}
        </div>
      )}

      {/* Same data as a table for screen readers */}
      <table className={styles.srOnly}>
        <caption>Daily activity, last 14 days</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Questions</th>
            <th>Answers</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.questions}</td>
              <td>{d.answers}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function OverviewTab() {
  const { data: stats, error, reload } = useAdminData(
    adminService.getStats,
    "Could not load statistics.",
  );

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!stats) return <LoadingState label="Loading statistics…" />;

  const t = stats.totals;
  const totalActivity = stats.activity.reduce((sum, d) => sum + d.questions + d.answers, 0);

  return (
    <>
      <div className={styles.statGrid}>
        <StatTile
          icon={Users}
          label="Members"
          value={t.totalUsers}
          hint={`+${t.newUsersThisWeek} this week`}
        />
        <StatTile
          icon={HelpCircle}
          label="Questions"
          value={t.totalQuestions}
          hint={`${t.unansweredQuestions} unanswered`}
        />
        <StatTile icon={MessageSquare} label="Answers" value={t.totalAnswers} />
        <StatTile icon={FileText} label="RAG documents" value={t.totalDocuments} />
        <StatTile icon={ShieldCheck} label="Staff members" value={t.staffMembers} />
        <StatTile icon={UserX} label="Suspended" value={t.suspendedUsers} />
      </div>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Community activity</h2>
            <p className={styles.cardSubtitle}>
              Questions and answers posted per day · last 14 days
            </p>
          </div>
          <div className={styles.legend} aria-hidden>
            {SERIES.map((s) => (
              <span key={s.key} className={styles.legendItem}>
                <span className={styles.legendSwatch} style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
        </div>
        <div className={styles.cardBody}>
          {totalActivity === 0 ? (
            <div className={styles.state}>
              <MessageSquareDashed size={28} className={styles.stateIcon} aria-hidden />
              <span>No questions or answers in the last 14 days.</span>
            </div>
          ) : (
            <ActivityChart data={stats.activity} />
          )}
        </div>
      </section>
    </>
  );
}
