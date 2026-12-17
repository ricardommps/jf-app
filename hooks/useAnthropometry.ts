import { useSession } from "@/contexts/Authentication";
import { getLatestAssessment } from "@/services/anthropometry.service";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

export function useLatestAnthropometry() {
  const { session, isLoading } = useSession();
  const customerId = session?.user.id;
  const query = useQuery({
    queryKey: ["anthropometry", customerId, "latest"],
    queryFn: ({ signal }) => getLatestAssessment(signal),
    enabled: !!customerId,
    staleTime: 30_000,
    retry: 1,
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      if (customerId) void refetch();
    }, [customerId, refetch]),
  );
  return {
    ...query,
    customerId,
    isSessionLoading: isLoading,
    hasAssessment: !!customerId && query.data?.status === "published",
  };
}
