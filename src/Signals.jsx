import { layers } from "./data";

export function Signals({ counts, browse }) {
  const rows = Object.entries(counts)
    .filter(([key, count]) => layers[key] && count > 0 && key !== "place")
    .sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, count]) => sum + count, 0);
  const max = rows[0]?.[1] || 1;
  return (
    <section className="signal-ledger">
      <div className="signal-hero">
        <span>CURRENT TIMELINE / LOADED SIGNALS</span>
        <strong>{total.toLocaleString()}</strong>
        <p>Records across {rows.length} layers</p>
      </div>
      <p className="signal-note">
        Counts reflect available sources and the current timeline. They include
        static assets and observations, not just incidents.
      </p>
      <div className="signal-grid">
        {rows.map(([key, count]) => {
          const [name, color, Icon] = layers[key];
          return (
            <button
              key={key}
              className="signal-row"
              onClick={() => browse(key)}
              style={{ "--signal-color": color }}
            >
              <Icon size={16} />
              <span className="signal-row-body">
                <strong>{name}</strong>
                <i style={{ width: `${Math.max(4, (count / max) * 100)}%` }} />
              </span>
              <b>{count.toLocaleString()}</b>
            </button>
          );
        })}
      </div>
      {!rows.length && <p>No records for this timeline selection.</p>}
    </section>
  );
}
