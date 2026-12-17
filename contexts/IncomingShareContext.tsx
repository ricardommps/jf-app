import {
  startIncomingShareReceiver,
  type IncomingShareModule,
} from "@/services/incoming-share-receiver";
import {
  ShareIntentModule,
  parseShareIntent,
  type ShareIntent,
} from "expo-share-intent";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Linking, Platform } from "react-native";

const empty: ShareIntent = {
  text: null,
  webUrl: null,
  type: null,
  files: null,
};
const Context = createContext({
  hasShareIntent: false,
  shareIntent: empty,
  isHandlingShare: false,
  resetShareIntent: () => {},
  finishShareFlow: () => {},
});
export const useIncomingShare = () => useContext(Context);
export function IncomingShareProvider({ children }: PropsWithChildren) {
  const [incoming, setIncoming] = useState<ShareIntent | null>(null),
    [handling, setHandling] = useState(false);
  const receiver = useRef<ReturnType<typeof startIncomingShareReceiver> | null>(
    null,
  );
  useEffect(() => {
    if (Platform.OS === "web" || !ShareIntentModule) return;
    const instance = startIncomingShareReceiver({
      module: ShareIntentModule as IncomingShareModule,
      platform: Platform.OS,
      initialURL: () => Linking.getInitialURL(),
      onURL: (handler) =>
        Linking.addEventListener("url", (e) => handler(e.url)),
      onActive: (handler) =>
        AppState.addEventListener("change", (state) => {
          if (state === "active") handler();
        }),
      decode: (value) =>
        parseShareIntent(value as Parameters<typeof parseShareIntent>[0], {
          debug: false,
          scheme: "jfapp",
        }),
      receive: (share) => {
        setIncoming(share);
        setHandling(true);
      },
      error: () => {
        setIncoming({ ...empty, text: "" });
        setHandling(true);
      },
    });
    receiver.current = instance;
    return () => {
      instance.dispose();
      receiver.current = null;
    };
  }, []);
  const resetShareIntent = useCallback(() => {
    receiver.current?.consume();
    setIncoming(null);
  }, []);
  const finishShareFlow = useCallback(() => {
    receiver.current?.finish();
    setIncoming(null);
    setHandling(false);
  }, []);
  return (
    <Context.Provider
      value={{
        hasShareIntent: incoming !== null,
        shareIntent: incoming ?? empty,
        isHandlingShare: handling,
        resetShareIntent,
        finishShareFlow,
      }}
    >
      {children}
    </Context.Provider>
  );
}
