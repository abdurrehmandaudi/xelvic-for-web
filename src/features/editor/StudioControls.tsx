import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";

export function StudioMenu({ title, label, children, align = "right" }: {
  title: string;
  label: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const node = menu.current;
    if (!node) return;
    const dismiss = (event: Event) => {
      if (node.open && !node.contains(event.target as Node)) node.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && node.open) {
        node.open = false;
        node.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details className="studio-menu" ref={menu}>
      <summary title={title} aria-label={title}>{label}<ChevronDown size={13} /></summary>
      <div className="studio-popup" data-align={align}>
        <div className="studio-heading">
          {title}
          <button type="button" aria-label={`Close ${title}`} onClick={() => { if (menu.current) menu.current.open = false; }}><X size={16} /></button>
        </div>
        {children}
      </div>
    </details>
  );
}

type Channel = {
  name: string;
  value?: number;
  disabled?: boolean;
  onChange: (gain: number) => void;
};

export function StudioMixer({ channels }: { channels: Channel[] }) {
  return (
    <div className="studio-mixer">
      {channels.map(({ name, value, disabled, onChange }) => (
        <label key={name}>
          {name}
          <output>{value == null ? "—" : value === 0 ? "−∞ dB" : `${(20 * Math.log10(value)).toFixed(1)} dB`}</output>
          <input
            type="range" min={0} max={1} step={0.01} value={value ?? 0}
            aria-label={`${name} fader`} aria-orientation="vertical"
            disabled={disabled || value == null}
            onChange={event => onChange(event.currentTarget.valueAsNumber)}
          />
        </label>
      ))}
    </div>
  );
}
