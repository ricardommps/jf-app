import { useSession } from "@/contexts/Authentication";
import { authorizeGarmin } from "@/services/garmin-authorization";
import {
  disconnectGarmin,
  getGarminStatus,
  refreshGarminStatus,
} from "@/services/garmin.service";
import { GarminConnectionError } from "@/utils/garmin";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

export const garminStatusKey = (customerId: number | undefined) => [
  "garmin",
  customerId,
  "status",
];

export function useGarmin() {
  const { session, isLoading: isSessionLoading } = useSession();
  const customerId = session?.user.id;
  const owner = useRef(customerId);
  owner.current = customerId;
  useEffect(() => {
    owner.current = customerId;
    return () => {
      owner.current = undefined;
    };
  }, [customerId]);
  const cache = useQueryClient();
  const active = !!customerId && !isSessionLoading;
  const status = useQuery({
    queryKey: garminStatusKey(customerId),
    queryFn: ({ signal }) => getGarminStatus(signal),
    enabled: active,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const { refetch } = status;
  useFocusEffect(
    useCallback(() => {
      if (active) void refetch();
    }, [active, refetch]),
  );
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active" && active) void refetch();
    });
    return () => listener.remove();
  }, [active, refetch]);

  const assertOwner = (id: number) => {
    if (!id || owner.current !== id)
      throw new GarminConnectionError("session_changed");
  };
  const connect = useMutation({
    retry: false,
    mutationFn: async (id: number) => {
      assertOwner(id);
      const result = await authorizeGarmin(() => owner.current === id);
      return { id, ...result };
    },
    onSuccess: async ({ id, status: result }) => {
      await cache.cancelQueries({ queryKey: garminStatusKey(id) });
      if (owner.current === id) cache.setQueryData(garminStatusKey(id), result);
    },
  });
  const disconnect = useMutation({
    retry: false,
    mutationFn: async (id: number) => {
      assertOwner(id);
      const result = await disconnectGarmin();
      assertOwner(id);
      return { id, ...result };
    },
    onSuccess: async ({ id }) => {
      await cache.cancelQueries({ queryKey: garminStatusKey(id) });
      if (owner.current === id) {
        // Remove stale connected data even if the following status request fails.
        cache.setQueryData(garminStatusKey(id), {
          configured: true,
          connected: false,
          status: "disconnected",
          permissions: [],
          canImportActivities: false,
          canExportWorkouts: false,
          connectedAt: null,
          updatedAt: null,
        });
        await cache.invalidateQueries({ queryKey: garminStatusKey(id) });
      }
    },
  });
  const refresh = useMutation({
    retry: false,
    mutationFn: async (id: number) => {
      assertOwner(id);
      const result = await refreshGarminStatus();
      assertOwner(id);
      return { id, result };
    },
    onSuccess: async ({ id, result }) => {
      await cache.cancelQueries({ queryKey: garminStatusKey(id) });
      if (owner.current === id) cache.setQueryData(garminStatusKey(id), result);
    },
  });

  return { customerId, isSessionLoading, status, connect, disconnect, refresh };
}
