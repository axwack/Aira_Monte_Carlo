import Outcome, { outcomeFor } from "../Outcome";
import { withAlpha } from "../InfoModal";

// The words for engine/scenarioRuns.js SCENARIOS: change both together.
const DETAIL = {
  conservative: ["Inflation +1 point", "spending +10%", "15 points less in stocks after retirement"],
  base: ["Your plan as entered"],
  aggressive: ["Inflation −1 point", "spending −5%", "5 points more in stocks after retirement"],
};
const NAMES = { conservative: "Conservative", base: "Base", aggressive: "Aggressive" };

/** Conservative / Base / Aggressive cards. `rows` is runScenarios() output, or null before a run. */
export default function ScenarioTrio({ rows, hasSpendingSchedule }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginBottom: 8, lineHeight: 1.5 }}>
        <b style={{ color: "var(--text-secondary)" }}>Three Scenarios</b> change several assumptions at once,
        including spending. The cards below them change one thing at a time.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
        {Object.keys(NAMES).map((id) => {
          const row = rows?.find((r) => r.id === id);
          const rate = row?.ratePct == null ? null : row.ratePct / 100;
          const color = outcomeFor(rate)?.color || "var(--text-muted)";
          // A spending schedule overrides the single spend figure the engine scales.
          const detail = DETAIL[id].filter((d) => !(hasSpendingSchedule && d.startsWith("spending")));
          return (
            <div key={id} data-scenario={id} style={{
              background: withAlpha(color, "0d"), border: `1px solid ${withAlpha(color, "33")}`,
              borderRadius: 12, padding: "13px 15px",
            }}>
              <div style={{ fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-secondary)" }}>{NAMES[id]}</div>
              <div style={{ margin: "4px 0 2px" }}><Outcome rate={rate} /></div>
              <div style={{ fontSize: "var(--fs-h1)", fontWeight: 700, color, fontFamily: "var(--font-mono)", lineHeight: 1.2 }}>
                {rate == null ? "—" : `${row.ratePct.toFixed(1)}%`}
              </div>
              <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.5 }}>
                {detail.join(", ")}
              </div>
            </div>
          );
        })}
      </div>
      {hasSpendingSchedule && (
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 6 }}>
          Your spending schedule is used as entered in all three.
        </div>
      )}
    </div>
  );
}
