import { Award, Briefcase, CalendarDays, Compass, Flame, Footprints, Handshake, Heart, Leaf, MapPin, Megaphone, MessageCircle, Presentation, Users, UsersRound } from "lucide-react";

const MAP = { footprints: Footprints, "message-circle": MessageCircle, briefcase: Briefcase, presentation: Presentation, leaf: Leaf, flame: Flame, users: Users, heart: Heart, handshake: Handshake, megaphone: Megaphone, "map-pin": MapPin, compass: Compass, calendar: CalendarDays, "users-round": UsersRound };

export function BadgeIcon({ name, size = 24 }: { name: string; size?: number }) {
  const C = MAP[name as keyof typeof MAP] ?? Award;
  return <C size={size} />;
}
