import api from "@/config/axios";
import {
  GarminConnectionError,
  validateGarminAuthorizationUrl,
} from "@/utils/garmin";
import type { GarminDisconnectResult, GarminStatus } from "@/types/garmin";
import { z } from "zod";

const base = "/api/v2/garmin";
const statusSchema = z.object({
  configured: z.boolean(),
  connected: z.boolean(),
  status: z.enum(["disconnected", "connected", "reconnect_required"]),
  permissions: z.array(z.string()),
  canImportActivities: z.boolean(),
  canExportWorkouts: z.boolean(),
  connectedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
});
const config = (signal?: AbortSignal) => ({
  signal,
  skipNetworkErrorHandler: true,
});

function failure(error: unknown): never {
  if (error instanceof GarminConnectionError) throw error;
  const status = (error as { response?: { status?: number } })?.response
    ?.status;
  if (status === 401 || status === 403)
    throw new GarminConnectionError("session_changed");
  throw new GarminConnectionError(
    status === 404 || status === 503 ? "unavailable" : "connection_failed",
  );
}
function parseStatus(value: unknown): GarminStatus {
  const result = statusSchema.safeParse(value);
  if (!result.success) throw new GarminConnectionError("invalid_response");
  return result.data;
}

export async function getGarminStatus(
  signal?: AbortSignal,
): Promise<GarminStatus> {
  try {
    const { data } = await api.get(`${base}/status`, config(signal));
    return parseStatus(data);
  } catch (error) {
    return failure(error);
  }
}

export async function getGarminConnectUrl(): Promise<{
  url: string;
  expiresAt: string;
}> {
  try {
    const { data } = await api.post(`${base}/connect`, undefined, config());
    const result = z
      .object({ url: z.string(), expiresAt: z.string().datetime() })
      .safeParse(data);
    if (
      !result.success ||
      new Date(result.data.expiresAt).getTime() <= Date.now()
    )
      throw new GarminConnectionError("invalid_response");
    validateGarminAuthorizationUrl(result.data.url);
    return result.data;
  } catch (error) {
    return failure(error);
  }
}

export async function refreshGarminStatus(): Promise<GarminStatus> {
  try {
    const { data } = await api.post(`${base}/refresh`, undefined, config());
    return parseStatus(data);
  } catch (error) {
    return failure(error);
  }
}

export async function disconnectGarmin(): Promise<GarminDisconnectResult> {
  try {
    const { data } = await api.delete(`${base}/disconnect`, config());
    const result = z
      .object({ connected: z.literal(false), remoteRevoked: z.boolean() })
      .safeParse(data);
    if (!result.success) throw new GarminConnectionError("invalid_response");
    return result.data;
  } catch (error) {
    return failure(error);
  }
}
