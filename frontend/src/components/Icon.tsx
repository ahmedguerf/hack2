export type IconName =
  | "help" | "shield" | "mic" | "users" | "heart"
  | "stethoscope" | "check" | "compass" | "lock"
  | "check-ink" | "mail" | "file" | "info" | "sparkle" | "shield-ink";

type Props = { name: IconName; size?: number };

export function Icon({ name, size = 16 }: Props) {
  return <img className="icon" src={`/assets/icon-${name}.svg`} width={size} height={size} alt="" />;
}
