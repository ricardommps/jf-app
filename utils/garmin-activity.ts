import type {
  GarminActivity,
  GarminCandidate,
  GarminFinalizeInput,
} from "@/types/garmin-activity";

export class GarminActivityError extends Error {
  constructor(public readonly code: string) {
    super(garminActivityErrorMessage(code));
    this.name = "GarminActivityError";
  }
}
export function garminActivityErrorMessage(code: string): string {
  switch (code) {
    case "invalid_link":
      return "Compartilhe ou cole um link de atividade do Garmin Connect.";
    case "multiple_links":
      return "Compartilhe somente uma atividade Garmin por vez.";
    case "session_changed":
      return "Sua sessão mudou. Entre novamente e compartilhe a atividade outra vez.";
    case "conflict":
      return "Essa atividade ou esse treino já foi finalizado ou não está mais disponível. Consulte novamente os treinos.";
    case "not_found":
      return "A atividade ou o treino não está disponível para sua conta Foltz.";
    case "unavailable":
      return "A importação Garmin ainda não está disponível. Tente novamente mais tarde.";
    case "invalid_response":
      return "Não foi possível confirmar os dados recebidos. Tente novamente.";
    default:
      return "Não foi possível consultar a atividade. Verifique sua internet e tente novamente.";
  }
}
export function parseGarminActivityLink(input: string): {
  url: string;
  providerActivityId: string;
} {
  if (input.length > 5000) throw new GarminActivityError("invalid_link");
  const ids = new Set<string>();
  for (const candidate of input.match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
    try {
      const url = new URL(candidate.replace(/[),.;\]]+$/, ""));
      if (
        url.protocol !== "https:" ||
        url.hostname !== "connect.garmin.com" ||
        url.port ||
        url.username ||
        url.password
      )
        continue;
      const match = url.pathname.match(
        /^\/(?:modern\/)?activity\/([1-9][0-9]{0,19})\/?$/,
      );
      if (match) ids.add(match[1]);
    } catch {
      /* Never fetch a URL received from another application. */
    }
  }
  if (ids.size !== 1)
    throw new GarminActivityError(ids.size ? "multiple_links" : "invalid_link");
  const providerActivityId = [...ids][0];
  return {
    url: `https://connect.garmin.com/modern/activity/${providerActivityId}`,
    providerActivityId,
  };
}
export function formatGarminDate(date: string | null): string {
  if (!date) return "Data não informada";
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "Data não informada";
}
export function candidateToFinishParams(
  activityId: string,
  candidate: GarminCandidate,
) {
  return {
    id: candidate.id,
    outdoor: "true",
    garminActivityId: activityId,
    workoutSource: candidate.source,
    title: candidate.title ?? "Corrida",
  };
}
export function canAutoSelect(candidates: {
  total: number;
  sameDayCount: number;
  autoSelect: GarminCandidate | null;
}): candidates is typeof candidates & { autoSelect: GarminCandidate } {
  return (
    candidates.total === 1 &&
    candidates.sameDayCount === 1 &&
    !!candidates.autoSelect &&
    !candidates.autoSelect.overdue
  );
}
export type GarminEditableValues = {
  rpe: number | null;
  comments: string;
  distanceInMeters: number | null;
  durationInSeconds: number | null;
  paceInSeconds: number | null;
};
export function garminFinalizationPayload(
  workoutId: string,
  source: GarminCandidate["source"],
  activity: GarminActivity,
  values: GarminEditableValues,
  dirty: Partial<Record<keyof GarminEditableValues, boolean>>,
): GarminFinalizeInput {
  const payload: GarminFinalizeInput = {
    workoutId,
    workoutSource: source,
    comments: values.comments,
    outdoor: activity.type !== "TREADMILL_RUNNING",
  };
  // Keep the provider's precision when the student has not edited the legacy pickers.
  if (dirty.rpe) payload.rpe = values.rpe;
  if (dirty.distanceInMeters)
    payload.distanceMeters =
      values.distanceInMeters == null ? null : values.distanceInMeters * 10;
  if (dirty.durationInSeconds) payload.timerSeconds = values.durationInSeconds;
  if (dirty.paceInSeconds)
    payload.paceSecondsPerKm =
      values.paceInSeconds == null
        ? null
        : Math.floor(values.paceInSeconds / 100) * 60 +
          (values.paceInSeconds % 100);
  return payload;
}
