/**
 * Day links' line icons (spec 54 §5.4): a 24px grid, a 1.75px stroke and round
 * ends. Always beside a word, so they are hidden from a screen reader.
 */
const PATHS = {
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.75v2M12 19.25v2M2.75 12h2M19.25 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4",
  camera: "M3.5 8.5A1.5 1.5 0 0 1 5 7h2.6l1.5-2.25h5.8L16.4 7H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-9ZM12 16.25a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  list: "M9.5 6.5h11M9.5 12h11M9.5 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01",
  people: "M9 11.25a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.75 19.5c.5-3.2 3-5.25 6.25-5.25s5.75 2.05 6.25 5.25M15.75 4.6a3.5 3.5 0 0 1 0 6.3M18 14.75c1.75.8 2.95 2.5 3.25 4.75",
  pin: "M12 21s6.75-5.6 6.75-11.25a6.75 6.75 0 0 0-13.5 0C5.25 15.4 12 21 12 21ZM12 12.25a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  phone: "M8.4 4.25 10 8.2 8 9.9a11.6 11.6 0 0 0 6.1 6.1l1.7-2 3.95 1.6v3.15a1.5 1.5 0 0 1-1.6 1.5A15.6 15.6 0 0 1 3.75 5.85a1.5 1.5 0 0 1 1.5-1.6H8.4Z",
  message: "M12 4.5c-4.85 0-8.75 3.2-8.75 7.15 0 2.25 1.27 4.27 3.25 5.58L6 20.25l3.6-1.73c.77.18 1.57.28 2.4.28 4.85 0 8.75-3.2 8.75-7.15S16.85 4.5 12 4.5Z",
  clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2",
  help: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.75v5M12 16.1h.01",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  check: "m5 12.75 4.5 4.5L19 7.5",
  chevron: "m9.5 5.5 6.5 6.5-6.5 6.5",
  back: "M14.5 5.5 8 12l6.5 6.5",
  close: "M7 7l10 10M17 7 7 17",
  play: "M8 5.75v12.5L18.25 12 8 5.75Z",
  megaphone: "M4 10v4h3l8.5 4.25V5.75L7 10H4Zm4 4.25 1 4.5h2.25l-.9-3.5M18.5 9.5a3.75 3.75 0 0 1 0 5",
  bell: "M6.25 16.5V11a5.75 5.75 0 0 1 11.5 0v5.5l1.5 1.5H4.75l1.5-1.5ZM10 20.5h4",
  bag: "M5.5 8.5h13l1 11.75h-15l1-11.75ZM8.75 8.5V7.25a3.25 3.25 0 0 1 6.5 0V8.5",
  note: "M5 4.5h14v10.25L14.25 19.5H5v-15ZM14 19.25V14.5h4.75M8.5 8.5h7M8.5 12h4",
  handback: "M9 6 4.5 10.5 9 15M4.75 10.5H14a5.25 5.25 0 0 1 0 8.75h-2.5",
  share: "M12 15V3.75M8 7.5l4-3.75 4 3.75M7 11H5.75v9h12.5v-9H17",
  search: "M10.75 17a6.25 6.25 0 1 0 0-12.5 6.25 6.25 0 0 0 0 12.5ZM15.4 15.4l4.35 4.35",
  star: "m12 3.9 2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.7l-5 2.65.95-5.6L3.9 9.8 9.5 9 12 3.9Z",
  heart: "M12 19.75S4 15.1 4 9.4A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 8 2.2c0 5.7-8 10.35-8 10.35Z",
  file: "M6.5 3.75h7L18 8.25v12H6.5V3.75ZM13.25 4v4.5h4.5",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "more" ? 3 : name === "check" ? 2.5 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `dl-icon ${className}` : "dl-icon"}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** An icon on a round colour, as at the front of a row. */
export function Badge({ name, tone = "tint" }: { name: IconName; tone?: "tint" | "green" | "orange" | "red" | "grey" }) {
  return (
    <span aria-hidden className={`dl-badge ${tone}`}>
      <Icon name={name} size={20} />
    </span>
  );
}

/** A round tick: empty, or filled with a tick that draws itself. */
export function Tick({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={on ? "dl-tick on" : "dl-tick"}>
      {on ? <Icon name="check" size={16} /> : null}
    </span>
  );
}
