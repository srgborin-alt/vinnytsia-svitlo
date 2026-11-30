import { formatDuration, formatTime } from "@/lib/time";
import type { Outage } from "@/lib/types";

interface Props {
  outages: Outage[];
}

interface Segment {
  start: number;
  end: number;
  off: boolean;
  possible: boolean;
}

function segments(outages: Outage[]): Segment[] {
  const result: Segment[] = [];
  let cursor = 0;
  for (const outage of [...outages].sort((a, b) => a.start - b.start)) {
    if (outage.start > cursor) result.push({ start: cursor, end: outage.start, off: false, possible: false });
    result.push({ start: outage.start, end: outage.end, off: true, possible: Boolean(outage.possible) });
    cursor = Math.max(cursor, outage.end);
  }
  if (cursor < 24 * 60) result.push({ start: cursor, end: 24 * 60, off: false, possible: false });
  return result;
}

export default function IntervalList({ outages }: Props) {
  return (
    <div className="interval-list">
      {segments(outages).map((segment) => (
        <div key={`${segment.start}-${segment.end}`} className={`interval ${segment.off ? "interval--off" : "interval--on"}`}>
          <span className="interval__time">
            {formatTime(segment.start)} – {formatTime(segment.end)}
          </span>
          <span className="interval__state">
            {segment.off ? (segment.possible ? "Можливе відключення" : "Без світла") : "Світло є"}
          </span>
          <span className="interval__duration">{formatDuration(segment.end - segment.start)}</span>
        </div>
      ))}
    </div>
  );
}
