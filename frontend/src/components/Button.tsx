import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "soft" | "danger";
};

export function Button({ variant = "primary", className = "", ...rest }: Props) {
  return <button type="button" className={`btn btn--${variant} ${className}`} {...rest} />;
}
