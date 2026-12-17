import {
  getGarminConnectUrl,
  getGarminStatus,
} from "@/services/garmin.service";
import type { GarminStatus } from "@/types/garmin";
import {
  GARMIN_RETURN_URI,
  GarminConnectionError,
  parseGarminReturn,
} from "@/utils/garmin";
import * as WebBrowser from "expo-web-browser";

export interface GarminAuthorizationResult {
  outcome: "connected" | "cancelled" | "not_connected";
  status: GarminStatus;
  reason?: string | null;
}

export async function authorizeGarmin(
  isCurrentSession: () => boolean,
): Promise<GarminAuthorizationResult> {
  const assertSession = () => {
    if (!isCurrentSession()) throw new GarminConnectionError("session_changed");
  };
  assertSession();
  const { url } = await getGarminConnectUrl();
  assertSession();
  const result = await WebBrowser.openAuthSessionAsync(url, GARMIN_RETURN_URI);
  assertSession();
  const callback =
    result.type === "success" ? parseGarminReturn(result.url) : null;
  if (!callback && result.type !== "cancel" && result.type !== "dismiss")
    throw new GarminConnectionError("invalid_return");
  // Always fetch fresh server state: callback query parameters are untrusted.
  const status = await getGarminStatus();
  assertSession();
  if (callback) {
    return {
      outcome:
        callback.connected && status.connected ? "connected" : "not_connected",
      status,
      reason: callback.reason,
    };
  }
  return { outcome: "cancelled", status };
}
