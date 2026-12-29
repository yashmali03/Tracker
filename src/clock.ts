// Storage and comparisons use local HH:mm. Convert only at the UI boundary.
export function clockLabel(time?: string) {
  if (!time) return "";
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return time;
  const hour = Number(match[1]) % 24;
  return (hour % 12 || 12) + ":" + match[2] + (hour >= 12 ? " PM" : " AM");
}

export function wallTime(hour: number, minute: string, period: string) {
  return (
    String((hour % 12) + (period === "PM" ? 12 : 0)).padStart(2, "0") +
    ":" +
    minute
  );
}
