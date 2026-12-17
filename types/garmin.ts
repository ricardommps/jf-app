export interface GarminStatus {
  configured: boolean;
  connected: boolean;
  status: "disconnected" | "connected" | "reconnect_required";
  permissions: string[];
  canImportActivities: boolean;
  canExportWorkouts: boolean;
  connectedAt: string | null;
  updatedAt: string | null;
}

export interface GarminDisconnectResult {
  connected: false;
  remoteRevoked: boolean;
}
