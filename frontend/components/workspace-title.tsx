import type { ReactNode } from "react";
import { Sculpture } from "./sculpture";
import { Search, X } from "lucide-react";

const sections = {
  Studio: ["01", "Document research"],
  Library: ["02", "Document collection"],
  Discover: ["03", "Academic search"],
  History: ["04", "Research archive"],
};
type Section = keyof typeof sections;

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
          <span>{index}</span>
          {label}
        </div>
        <h1>
          {upload ? "Upload" : section}
          <i aria-hidden="true" />
        </h1>
        <p>{children}</p>
      </div>
      <Sculpture name={section} />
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
