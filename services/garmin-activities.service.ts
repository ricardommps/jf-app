import api from "@/config/axios";
import {
  garminActivitySchema,
  garminCandidatesSchema,
  garminResolveSchema,
  type GarminActivity,
  type GarminCandidates,
  type GarminResolveResult,
  type GarminFinalizeInput,
} from "@/types/garmin-activity";
import {
  GarminActivityError,
  parseGarminActivityLink,
} from "@/utils/garmin-activity";
import { z } from "zod";

const base = "/api/v2/garmin/activities";
const config = (signal?: AbortSignal) => ({
  signal,
  skipNetworkErrorHandler: true,
});
function failure(error: unknown): never {
  if (error instanceof GarminActivityError) throw error;
  const status = (error as { response?: { status?: number } })?.response
    ?.status;
  throw new GarminActivityError(
    status === 401 || status === 403
      ? "session_changed"
      : status === 409
        ? "conflict"
        : status === 404
          ? "not_found"
          : status === 503
            ? "unavailable"
            : "network",
  );
}
function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new GarminActivityError("invalid_response");
  return result.data;
}
export async function resolveGarminActivity(
  text: string,
  signal?: AbortSignal,
): Promise<GarminResolveResult> {
  const link = parseGarminActivityLink(text);
  try {
    const { data } = await api.post(
      `${base}/resolve`,
      { sharedText: link.url },
      config(signal),
    );
    return parse(garminResolveSchema, data);
  } catch (e) {
    return failure(e);
  }
}
export async function getGarminActivity(
  id: string,
  signal?: AbortSignal,
): Promise<GarminActivity> {
  try {
    const { data } = await api.get(`${base}/${id}`, config(signal));
    return parse(garminActivitySchema, data);
  } catch (e) {
    return failure(e);
  }
}
export async function getGarminCandidates(
  id: string,
  page = 1,
  signal?: AbortSignal,
): Promise<GarminCandidates> {
  try {
    const { data } = await api.get(`${base}/${id}/candidates`, {
      ...config(signal),
      params: { page, pageSize: 30 },
    });
    return parse(garminCandidatesSchema, data);
  } catch (e) {
    return failure(e);
  }
}
export async function finalizeGarminActivity(
  id: string,
  payload: GarminFinalizeInput,
) {
  try {
    const { data } = await api.post(
      `${base}/${id}/finalize`,
      payload,
      config(),
    );
    return parse(
      z.object({
        finishedId: z.number().int().positive(),
        alreadyFinalized: z.boolean(),
      }),
      data,
    );
  } catch (e) {
    return failure(e);
  }
}
