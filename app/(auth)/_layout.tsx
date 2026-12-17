import { useGarminShare } from "@/contexts/GarminShareContext";
import { useIncomingShare } from "@/contexts/IncomingShareContext";
import { authenticatedShareDestination } from "@/utils/garmin-share-navigation";
import React from "react";

import { useSession } from "@/contexts/Authentication";
import { Redirect, Stack } from "expo-router";

import AuthCheck from "@/components/auth/AuthCheck";

export default function RootLayout() {
  const { session, isLoading } = useSession();
  const { pending } = useGarminShare();
  const { isHandlingShare } = useIncomingShare();
  if (isLoading) {
    return <AuthCheck />;
  }

  if (session) {
    return <Redirect href={authenticatedShareDestination(!!pending || isHandlingShare) as any} />;
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
