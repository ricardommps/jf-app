import { useGarminShare } from "@/contexts/GarminShareContext";
import Header from "@/components/header";
import { Button, ButtonSpinner, ButtonText } from "@/components/ui/button";
import { useGarmin } from "@/hooks/useGarmin";
import { GarminConnectionError, garminErrorMessage } from "@/utils/garmin";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  CheckCircle2,
  Circle,
  Link2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const GARMIN_ACCOUNT_URL =
  "https://connect.garmin.com/modern/settings/accountInformation";
const PRIVACY_URL = "https://jfassessoria.vercel.app/privacy/";
type Notice = { kind: "info" | "error" | "success"; text: string };
const scalar = (value?: string | string[]) =>
  Array.isArray(value) ? value[0] : value;

function Permission({ enabled, title }: { enabled: boolean; title: string }) {
  return (
    <View style={styles.permission}>
      {enabled ? (
        <CheckCircle2 size={21} color="#37DEBC" />
      ) : (
        <Circle size={21} color="#8390A4" />
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.permissionTitle}>{title}</Text>
        <Text style={styles.secondary}>
          {enabled ? "Autorizado" : "Não autorizado"}
        </Text>
      </View>
    </View>
  );
}

export default function GarminConnectionScreen() {
  const router = useRouter();
  const { pending } = useGarminShare();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    provider?: string | string[];
    connected?: string | string[];
    reason?: string | string[];
  }>();
  const { customerId, isSessionLoading, status, connect, disconnect, refresh } =
    useGarmin();
  const [notice, setNotice] = useState<Notice | null>(null);
  const actionLock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const notify = (value: Notice | null) => {
    if (mounted.current) setNotice(value);
  };
  const provider = scalar(params.provider);
  const callbackConnected = scalar(params.connected);
  const callbackReason = scalar(params.reason);
  useEffect(() => {
    if (provider === "garmin" && callbackConnected === "false") {
      setNotice({ kind: "error", text: garminErrorMessage(callbackReason) });
    }
    // Success is derived exclusively from fresh API status, not deep-link parameters.
  }, [provider, callbackConnected, callbackReason]);

  const busy = connect.isPending || disconnect.isPending || refresh.isPending;
  const data = status.data;
  const connected = data?.connected === true;
  const verified = !status.isPending && !status.isError && !status.isFetching;

  const handleError = (error: unknown) =>
    notify({
      kind: "error",
      text:
        error instanceof GarminConnectionError
          ? error.message
          : garminErrorMessage(),
    });

  const handleConnect = async () => {
    if (!customerId || busy || actionLock.current) return;
    if (
      Platform.OS === "web" ||
      Constants.executionEnvironment === ExecutionEnvironment.StoreClient
    ) {
      notify({ kind: "info", text: garminErrorMessage("unsupported_client") });
      return;
    }
    actionLock.current = true;
    notify(null);
    try {
      const result = await connect.mutateAsync(customerId);
      if (result.outcome === "connected") {
        notify({
          kind: "success",
          text: "Sua conta Garmin foi conectada com sucesso.",
        });
      } else if (result.outcome === "cancelled") {
        notify({
          kind: "info",
          text: result.status.connected
            ? "Autorização encerrada. Sua conexão atual foi mantida."
            : "Conexão cancelada. Você pode tentar novamente quando quiser.",
        });
      } else {
        notify({
          kind: "error",
          text: garminErrorMessage(result.reason ?? undefined),
        });
      }
    } catch (error) {
      handleError(error);
    } finally {
      actionLock.current = false;
    }
  };

  const performDisconnect = async () => {
    if (!customerId || busy || actionLock.current) return;
    actionLock.current = true;
    notify(null);
    try {
      const result = await disconnect.mutateAsync(customerId);
      notify({
        kind: "info",
        text: result.remoteRevoked
          ? "Sua conta Garmin foi desconectada."
          : "A conexão foi removida da Foltz. Para concluir a revogação, remova também a Foltz dos aplicativos conectados nas configurações do Garmin Connect.",
      });
    } catch (error) {
      handleError(error);
    } finally {
      actionLock.current = false;
    }
  };

  const handleDisconnect = () =>
    Alert.alert(
      "Desconectar Garmin Connect?",
      "A Foltz deixará de sincronizar com sua conta Garmin. Você poderá conectar novamente quando quiser.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Desconectar",
          style: "destructive",
          onPress: () => void performDisconnect(),
        },
      ],
    );

  const handleRefresh = async () => {
    if (!customerId || busy || actionLock.current) return;
    actionLock.current = true;
    notify(null);
    try {
      await refresh.mutateAsync(customerId);
    } catch (error) {
      handleError(error);
    } finally {
      actionLock.current = false;
    }
  };

  const openLink = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      notify({
        kind: "error",
        text: "Não foi possível abrir o link. Tente novamente.",
      });
    }
  };

  return (
    <View style={styles.screen}>
      <Header title="Garmin Connect" backRoute="/(tabs)/(menu)" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={styles.brand}>
          <Image
            source={require("@/assets/images/garmin/garmin-connect.png")}
            accessibilityLabel="Garmin Connect"
            style={styles.brandImage}
            resizeMode="contain"
          />
          <Text accessibilityRole="header" style={styles.title}>
            Garmin Connect
          </Text>
          <Text style={[styles.description, { textAlign: "center" }]}>
            Conecte sua conta Garmin à Foltz e gerencie suas permissões de
            compartilhamento.
          </Text>
        </View>

        {isSessionLoading ? (
          <ActivityIndicator
            accessibilityLabel="Carregando sua conta"
            color="#37DEBC"
          />
        ) : !customerId ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Entre na sua conta Foltz</Text>
            <Text style={styles.description}>
              Faça login para consultar ou conectar sua conta Garmin.
            </Text>
            <Button
              className="h-auto min-h-12 py-3"
              size="xl"
              onPress={() => router.replace("/(auth)/(login)" as never)}
            >
              <ButtonText style={{ textAlign: "center", flexShrink: 1 }}>
                Entrar
              </ButtonText>
            </Button>
          </View>
        ) : (
          <>
            {notice && (
              <View
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[
                  styles.notice,
                  notice.kind === "error" && styles.errorNotice,
                ]}
              >
                <Text style={styles.noticeText}>{notice.text}</Text>
              </View>
            )}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Link2 size={23} color="#37DEBC" />
                <Text style={styles.cardTitle}>Sua conexão</Text>
              </View>
              {status.isPending || status.isFetching ? (
                <View style={styles.permission}>
                  <ActivityIndicator color="#37DEBC" />
                  <Text style={styles.description}>Confirmando conexão…</Text>
                </View>
              ) : status.isError ? (
                <>
                  <Text style={styles.description}>
                    {status.error instanceof GarminConnectionError
                      ? status.error.message
                      : "Não foi possível consultar sua conexão. Verifique sua internet e tente novamente."}
                  </Text>
                  <Button
                    className="h-auto min-h-12 py-3"
                    variant="outline"
                    size="xl"
                    onPress={() => void status.refetch()}
                    isDisabled={busy}
                  >
                    <ButtonText style={{ textAlign: "center", flexShrink: 1 }}>
                      Tentar novamente
                    </ButtonText>
                  </Button>
                </>
              ) : (
                <>
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[styles.status, connected && styles.connected]}
                  >
                    {connected
                      ? "Conta conectada"
                      : data?.status === "reconnect_required"
                        ? "Conecte novamente"
                        : "Conta não conectada"}
                  </Text>
                  <Text style={styles.description}>
                    {connected
                      ? "Sua conta Garmin está vinculada à sua conta Foltz."
                      : data?.status === "reconnect_required"
                        ? "Sua autorização precisa ser renovada. Conecte novamente para continuar."
                        : "Autorize a conexão no ambiente seguro da Garmin. Sua senha Garmin não é compartilhada com a Foltz."}
                  </Text>
                  {connected && (
                    <>
                      <Text style={styles.permissionHeading}>
                        Permissões autorizadas
                      </Text>
                      <Permission
                        enabled={data?.canImportActivities ?? false}
                        title="Compartilhar atividades realizadas"
                      />
                      <Permission
                        enabled={data?.canExportWorkouts ?? false}
                        title="Receber treinos no Garmin Connect"
                      />
                      {(!data?.canImportActivities ||
                        !data?.canExportWorkouts) && (
                        <Text style={styles.secondary}>
                          Você pode revisar as permissões nas configurações do
                          Garmin Connect e depois atualizar o status aqui.
                        </Text>
                      )}
                    </>
                  )}
                  {data?.configured === false && (
                    <Text style={styles.description}>
                      A conexão está temporariamente indisponível. Tente
                      novamente mais tarde.
                    </Text>
                  )}
                  {!connected && (
                    <Button
                      className="h-auto min-h-12 py-3"
                      size="xl"
                      isDisabled={busy || !data?.configured}
                      onPress={() => void handleConnect()}
                      accessibilityLabel="Conectar Garmin Connect"
                    >
                      {connect.isPending && <ButtonSpinner color="#FFFFFF" />}
                      <ButtonText
                        style={{ textAlign: "center", flexShrink: 1 }}
                      >
                        {connect.isPending ? "Conectando…" : "Conectar Garmin"}
                      </ButtonText>
                    </Button>
                  )}
                </>
              )}
              {connected && verified && (
                <>
                  <Button
                    className="h-auto min-h-12 py-3"
                    variant="outline"
                    size="xl"
                    isDisabled={busy}
                    onPress={() => void handleRefresh()}
                  >
                    {refresh.isPending ? (
                      <ButtonSpinner color="#FFFFFF" />
                    ) : (
                      <RefreshCw size={18} color="#FFFFFF" />
                    )}
                    <ButtonText style={{ textAlign: "center", flexShrink: 1 }}>
                      {refresh.isPending
                        ? "Atualizando…"
                        : "Atualizar permissões"}
                    </ButtonText>
                  </Button>
                  <Button
                    className="h-auto min-h-12 py-3"
                    variant="outline"
                    action="negative"
                    size="xl"
                    isDisabled={busy}
                    onPress={handleDisconnect}
                  >
                    {disconnect.isPending && <ButtonSpinner color="#FCA5A5" />}
                    <ButtonText style={{ textAlign: "center", flexShrink: 1 }}>
                      {disconnect.isPending
                        ? "Desconectando…"
                        : "Desconectar Garmin"}
                    </ButtonText>
                  </Button>
                </>
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <ShieldCheck size={23} color="#37DEBC" />
                <Text style={styles.cardTitle}>Você controla seus dados</Text>
              </View>
              <Text style={styles.description}>
                A conexão é opcional. Você escolhe quais permissões autorizar e
                pode desconectar sua conta a qualquer momento.
              </Text>
              <Button
                className="h-auto min-h-12 py-3"
                variant="outline"
                size="xl"
                isDisabled={busy}
                onPress={() => void openLink(GARMIN_ACCOUNT_URL)}
              >
                <ButtonText style={{ textAlign: "center", flexShrink: 1 }}>
                  Permissões na Garmin
                </ButtonText>
              </Button>
              <Button
                className="h-auto min-h-12 py-3"
                variant="link"
                onPress={() => void openLink(PRIVACY_URL)}
              >
                <ButtonText style={{ textAlign: "center", flexShrink: 1 }}>
                  Política de Privacidade
                </ButtonText>
              </Button>
            </View>
            <Text style={styles.footnote}>
              Compartilhe uma corrida do Garmin Connect com o Foltz para preencher sua finalização. O envio de treinos prescritos será disponibilizado em uma próxima atualização.
            </Text>
          </>
        )}
        {connected && data?.canImportActivities && (
          <Button
            variant="outline"
            onPress={() => router.push("/garmin/activity" as any)}
          >
            <ButtonText>
              {pending
                ? "Continuar com a atividade compartilhada"
                : "Finalizar corrida com link Garmin"}
            </ButtonText>
          </Button>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#07111C" },
  content: {
    padding: 24,
    gap: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  brand: { alignItems: "center", gap: 14, paddingVertical: 12 },
  brandImage: { width: 76, height: 76 },
  title: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700",
    color: "#F7F8FA",
    textAlign: "center",
  },
  card: {
    backgroundColor: "#111E2D",
    borderColor: "#253346",
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    gap: 16,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardTitle: {
    flex: 1,
    color: "#F7F8FA",
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "700",
  },
  description: { color: "#B4BFCE", fontSize: 16, lineHeight: 24 },
  secondary: { color: "#92A0B7", fontSize: 14, lineHeight: 21 },
  status: { color: "#CBD5E1", fontSize: 20, lineHeight: 28, fontWeight: "700" },
  connected: { color: "#37DEBC" },
  permissionHeading: { color: "#F7F8FA", fontSize: 15, fontWeight: "600" },
  permission: { flexDirection: "row", alignItems: "center", gap: 12 },
  permissionTitle: { color: "#F7F8FA", fontSize: 15, lineHeight: 22 },
  notice: {
    backgroundColor: "#12302F",
    borderWidth: 1,
    borderColor: "#2F6A60",
    borderRadius: 14,
    padding: 16,
  },
  errorNotice: { backgroundColor: "#351C24", borderColor: "#7F384A" },
  noticeText: { color: "#F7F8FA", fontSize: 15, lineHeight: 23 },
  footnote: {
    color: "#92A0B7",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
});
