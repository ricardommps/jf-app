export function garminShareNavigation(input: {
  pendingKey: number | null;
  loading: boolean;
  authenticated: boolean;
  inAuth: boolean;
  pathname: string;
  navigatedKey: number;
  enteredKey: number;
}): "wait" | "login" | "open" | "entered" | "clear" {
  const {
    pendingKey,
    loading,
    authenticated,
    inAuth,
    pathname,
    navigatedKey,
    enteredKey,
  } = input;
  if (pendingKey == null || loading) return "wait";
  if (!authenticated) return inAuth ? "wait" : "login";
  if (inAuth) return "wait";
  const inFlow =
    pathname === "/garmin" ||
    pathname === "/garmin/activity" ||
    pathname.startsWith("/workout/runner-finish");
  if (enteredKey === pendingKey && !inFlow) return "clear";
  if (navigatedKey !== pendingKey && pathname !== "/garmin/activity")
    return "open";
  return inFlow ? "entered" : "wait";
}

export function authenticatedShareDestination(hasIncomingShare: boolean): "/garmin/activity" | "/(tabs)/(home)" {
  return hasIncomingShare ? "/garmin/activity" : "/(tabs)/(home)";
}
