import type { ReactNode } from "react";
import { Search, X } from "lucide-react";

const sections = {
  Studio: ["01", "Document research"],
  Library: ["02", "Document collection"],
  Discover: ["03", "Academic search"],
  History: ["04", "Research archive"],
};
type Section = keyof typeof sections;

// Each diagram is built from a small set of paths. All layers remain legible
// in their resting position when animation is paused.
function Diagram({ section }: { section: Section }) {
  const sheets = section === "Library";
  const clock = section === "History";
  const globe = section === "Discover";
  return (
    <svg
      className="workspace-art"
      aria-hidden="true"
      viewBox="0 0 480 270"
      fill="none"
      stroke="currentColor"
    >
      <g className="draft-guides" strokeWidth=".65">
        <path
          strokeDasharray="3 7"
          d="M0 135H480M240 0V270M50 30L430 240M50 240L430 30"
        />
        {[35, 445].map((x) => (
          <path key={x} d={`M${x - 5} 135h10m-5 -5v10`} />
        ))}
      </g>
      <g className="art-float" transform="translate(240 135)">
        {sheets && (
          <g>
            {Array.from({ length: 11 }, (_, i) => (
              <g key={i} transform={`translate(0 ${i * 10 - 50})`}>
                <path
                  className="art-sheet"
                  style={{ animationDelay: -i * 0.26 + "s" }}
                  d="M-143 0L-12 -65L143 -5L12 62Z"
                  strokeWidth={i === 0 ? 1.7 : 1}
                  fill="var(--base)"
                  fillOpacity=".52"
                  opacity={1 - i * 0.064}
                />
              </g>
            )).reverse()}
            <path
              d="M-81 -51L-17 -82M-56 -42L28 -83M-32 -33L29 -63"
              opacity=".68"
            />
          </g>
        )}
        {clock && (
          <g>
            {Array.from({ length: 13 }, (_, i) => (
              <ellipse
                key={i}
                cx={i * 6 - 34}
                rx={84}
                ry={97}
                opacity={0.12 + i * 0.04}
              />
            ))}
            <g transform="translate(38 0) scale(.87 1)">
              {Array.from({ length: 60 }, (_, i) => (
                <path
                  key={i}
                  transform={"rotate(" + 6 * i + ")"}
                  d={i % 5 ? "M0 -85v4" : "M0 -85v11"}
                  opacity={i % 5 ? 0.38 : 1}
                />
              ))}
              <path d="M-42 -29L0 0L41 -51" strokeWidth="2" />
              <path className="clock-arm" d="M0 12V-73" />
              <circle r="4" fill="currentColor" />
            </g>
          </g>
        )}
        {globe && (
          <g transform="rotate(-21)">
            <circle r="101" strokeWidth="1.45" />
            {Array.from({ length: 7 }, (_, i) => (
              <ellipse key={i} ry="101" rx={i * 14 + 0.5} opacity=".43" />
            ))}
            {[-85, -64, -36, 0, 36, 64, 85].map((y) => (
              <path
                key={y}
                opacity=".42"
                d={`M${-Math.sqrt(10201 - y * y)} ${y}q${Math.sqrt(10201 - y * y)} ${(100 - Math.abs(y)) * 0.35} ${2 * Math.sqrt(10201 - y * y)} 0`}
              />
            ))}
            <ellipse rx="176" ry="31" opacity=".8" />
            <circle className="satellite" r="5" fill="currentColor" cx="176" />
          </g>
        )}
        {section === "Studio" && (
          <g>
            {Array.from({ length: 27 }, (_, i) => (
              <ellipse
                key={i}
                rx="142"
                ry="48"
                transform={`rotate(${i * 5 - 65})`}
                opacity={(0.19 + 0.8 * Math.pow(Math.cos(i * 0.12), 4)).toFixed(
                  3,
                )}
              />
            ))}
            <circle r="7" fill="currentColor" className="art-core" />
          </g>
        )}
      </g>
    </svg>
  );
}

export function WorkspaceTitle({
  section,
  children,
  upload = false,
}: {
  section: Section;
  children: ReactNode;
  upload?: boolean;
}) {
  const [index, label] = sections[section];
  return (
    <div className="workspace-title">
      <div>
        <div className="section-index">
          <span>{index} /</span>
          {label}
        </div>
        <h1>
          {upload ? "Upload" : section}
          <i aria-hidden="true" />
        </h1>
        <p>{children}</p>
      </div>
      <Diagram section={section} />
    </div>
  );
}

export function FindInWorkspace({
  value,
  change,
  placeholder,
}: {
  value: string;
  change: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="index-filter">
      <Search size={18} aria-hidden />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button
          className="icon"
          aria-label="Clear filter"
          onClick={() => change("")}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
