export type ScheduleCadence = "daily" | "weekly" | "biweekly";

export const SCHEDULE_OPTIONS: {
  value: ScheduleCadence;
  label: string;
  hint: string;
}[] = [
  { value: "daily", label: "Daily", hint: "Once every day" },
  { value: "weekly", label: "Weekly", hint: "Once every week" },
  { value: "biweekly", label: "Biweekly", hint: "Once every two weeks" },
];

export function scheduleLabel(cadence: ScheduleCadence): string {
  if (cadence === "weekly") return "Weekly";
  if (cadence === "biweekly") return "Biweekly";
  return "Daily";
}
