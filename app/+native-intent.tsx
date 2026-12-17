// The share provider reads the original iOS URL through expo-linking. Route the
// extension's transport URL to a real screen without passing its data to Router.
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  if (/^jfapp:\/\/dataUrl=/i.test(path)) return "/garmin/activity";
  return path;
}
