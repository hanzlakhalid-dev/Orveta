import { clampNum } from "./safe-number";

export interface MeetingCostInput {
  attendees: number;
  hourlyWage: number;
}

/** Cost accrued so far, given elapsed milliseconds. */
export function calculateMeetingCost(input: MeetingCostInput, elapsedMs: number): number {
  const attendees = clampNum(input.attendees, 0, 100000);
  const hourlyWage = clampNum(input.hourlyWage, 0, 1e6);
  const hoursElapsed = clampNum(elapsedMs, 0, 1e12) / 3_600_000;
  return attendees * hourlyWage * hoursElapsed;
}

/** Combined cost-per-minute across every attendee, used for the "burn rate" stat. */
export function costPerMinute(input: MeetingCostInput): number {
  return (clampNum(input.attendees, 0, 100000) * clampNum(input.hourlyWage, 0, 1e6)) / 60;
}

export function costPerHour(input: MeetingCostInput): number {
  return clampNum(input.attendees, 0, 100000) * clampNum(input.hourlyWage, 0, 1e6);
}

/** Formats elapsed milliseconds as H:MM:SS (or M:SS under an hour). */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export const defaultMeetingCostInput: MeetingCostInput = {
  attendees: 6,
  hourlyWage: 55,
};
