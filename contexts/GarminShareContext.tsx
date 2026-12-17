import { garminShareNavigation } from "@/utils/garmin-share-navigation";
import { useSession } from "@/contexts/Authentication";
import {
  parseGarminActivityLink,
  GarminActivityError,
} from "@/utils/garmin-activity";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSegments } from "expo-router";
import { useIncomingShare } from "@/contexts/IncomingShareContext";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

type PendingShare = { key: number; url: string | null; error: string | null };
const Context = createContext<{
  pending: PendingShare | null;
  receive: (text: string) => void;
  clear: () => void;
}>({ pending: null, receive: () => {}, clear: () => {} });
export const useGarminShare = () => useContext(Context);
export function GarminShareProvider({ children }: PropsWithChildren) {
  const { session, isLoading } = useSession();
  const customerId = session?.user.id;
  const { hasShareIntent, shareIntent, resetShareIntent, finishShareFlow } =
    useIncomingShare();
  const router = useRouter(),
    pathname = usePathname(),
    segments = useSegments(),
    cache = useQueryClient();
  const [pending, setPending] = useState<PendingShare | null>(null);
  const sequence = useRef(0),
    navigated = useRef(0),
    previousOwner = useRef<number | undefined>(customerId);
  const lastShare = useRef<unknown>(null);
  const enteredFlow = useRef(0);
  const clear = useCallback(() => {
    setPending(null);
    finishShareFlow();
  }, [finishShareFlow]);
  const receive = useCallback((text: string) => {
    let url: string | null = null,
      error: string | null = null;
    try {
      url = parseGarminActivityLink(text).url;
    } catch (e) {
      error =
        e instanceof GarminActivityError
          ? e.message
          : "Compartilhe um link de atividade do Garmin Connect.";
    }
    setPending({ key: ++sequence.current, url, error });
  }, []);
  useEffect(() => {
    if (isLoading) return;
    if (
      previousOwner.current !== undefined &&
      previousOwner.current !== customerId
    ) {
      clear();
      cache.removeQueries({ queryKey: ["garmin-activities"] });
    }
    previousOwner.current = customerId;
  }, [isLoading, customerId, clear, cache]);
  useEffect(() => {
    if (!hasShareIntent) {
      lastShare.current = null;
      return;
    }
    if (lastShare.current === shareIntent) return;
    lastShare.current = shareIntent;
    receive([shareIntent.text, shareIntent.webUrl].filter(Boolean).join("\n"));
    resetShareIntent();
  }, [hasShareIntent, shareIntent, receive, resetShareIntent]);
  useEffect(() => {
    const action = garminShareNavigation({
      pendingKey: pending?.key ?? null,
      loading: isLoading,
      authenticated: !!session,
      inAuth: segments[0] === "(auth)",
      pathname,
      navigatedKey: navigated.current,
      enteredKey: enteredFlow.current,
    });
    if (action === "login") router.replace("/(auth)/(login)" as any);
    if (action === "open" && pending) {
      navigated.current = pending.key;
      router.push("/garmin/activity" as any);
    }
    if (action === "entered" && pending) {
      navigated.current = pending.key;
      enteredFlow.current = pending.key;
    }
    if (action === "clear") clear();
  }, [pending, isLoading, session, segments, pathname, router, clear]);
  return (
    <Context.Provider value={{ pending, receive, clear }}>
      {children}
    </Context.Provider>
  );
}
