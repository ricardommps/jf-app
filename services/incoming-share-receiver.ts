import type { ShareIntent } from "expo-share-intent";

type Subscription = { remove: () => void };
export interface IncomingShareModule {
  addListener: (
    event: "onChange" | "onError",
    handler: (event: { value: string }) => void,
  ) => Subscription;
  getShareIntent: (url: string) => unknown;
  clearShareIntent: (key: string) => unknown;
}
export function startIncomingShareReceiver(options: {
  module: IncomingShareModule;
  platform: string;
  initialURL: () => Promise<string | null>;
  onURL: (handler: (url: string) => void) => Subscription;
  onActive: (handler: () => void) => Subscription;
  decode: (value: unknown) => ShareIntent;
  receive: (share: ShareIntent) => void;
  error: () => void;
}) {
  let disposed = false,
    active = false,
    previousText = "",
    latestURL: string | null = null;
  const read = () => {
    if (disposed) return;
    const url = options.platform === "android" ? "" : latestURL;
    if (
      url == null ||
      (options.platform === "ios" && !/^jfapp:\/\/dataUrl=/i.test(url))
    )
      return;
    try {
      Promise.resolve(options.module.getShareIntent(url)).catch(() => {
        if (!disposed) options.error();
      });
    } catch {
      if (!disposed) options.error();
    }
  };
  // Android can emit as soon as getShareIntent is called: subscribe BEFORE reading.
  const changed = options.module.addListener("onChange", (event) => {
    if (disposed) return;
    try {
      const share = options.decode(event.value);
      const fingerprint = [share.text, share.webUrl].filter(Boolean).join("\n");
      if (active && fingerprint === previousText) return;
      previousText = fingerprint;
      active = true;
      options.receive(share);
    } catch {
      options.error();
    }
  });
  const failed = options.module.addListener("onError", () => {
    if (!disposed) options.error();
  });
  const linked = options.onURL((url) => {
    latestURL = url;
    read();
  });
  const foreground = options.onActive(read);
  if (options.platform === "android") read();
  else
    void options
      .initialURL()
      .then((url) => {
        if (!disposed) {
          latestURL = url;
          read();
        }
      })
      .catch(() => {});
  const clearNative = () => {
    try {
      Promise.resolve(options.module.clearShareIntent("jfappShareKey")).catch(
        () => {},
      );
    } catch {}
  };
  return {
    consume: clearNative,
    finish: () => {
      active = false;
      previousText = "";
      clearNative();
    },
    dispose: () => {
      disposed = true;
      changed.remove();
      failed.remove();
      linked.remove();
      foreground.remove();
    },
  };
}
