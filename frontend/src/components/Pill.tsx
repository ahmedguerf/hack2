import type { ReactNode } from "react";

type Props = { tone?: "white" | "ink" | "soft" | "mist" | "sky"; children: ReactNode };

export function Pill({ tone = "white", children }: Props) {
  return <span className={`pill ${tone === "white" ? "" : `pill--${tone}`}`}>{children}</span>;
}
