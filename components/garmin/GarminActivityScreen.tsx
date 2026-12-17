import Header from "@/components/header";
import { Button, ButtonText } from "@/components/ui/button";
import { useSession } from "@/contexts/Authentication";
import { useGarminShare } from "@/contexts/GarminShareContext";
import { useGarmin } from "@/hooks/useGarmin";
import {
  getGarminCandidates,
  resolveGarminActivity,
} from "@/services/garmin-activities.service";
import type {
  GarminCandidate,
  GarminResolveResult,
} from "@/types/garmin-activity";
import {
  candidateToFinishParams,
  canAutoSelect,
  formatGarminDate,
  GarminActivityError,
} from "@/utils/garmin-activity";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { Redirect, useRouter } from "expo-router";
import { CalendarDays, ChevronRight } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function GarminActivityScreen() {
  const router = useRouter(),
    focused = useIsFocused();
  const { session, isLoading } = useSession();
  const ownerId = session?.user.id;
  const owner = useRef(ownerId);
  owner.current = ownerId;
  const { pending, receive, clear } = useGarminShare();
  const { status } = useGarmin();
  const [input, setInput] = useState("");
  const [retry, setRetry] = useState(0);
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setForeground(state === "active"),
    );
    return () => sub.remove();
  }, []);
  const eligible =
    !!ownerId &&
    !isLoading &&
    status.data?.connected &&
    status.data.canImportActivities;
  const resolution = useQuery({
    queryKey: ["garmin-activities", ownerId, "resolve", pending?.key, retry],
    queryFn: async ({ signal }) => {
      const result = await resolveGarminActivity(pending!.url!, signal);
      if (owner.current !== ownerId)
        throw new GarminActivityError("session_changed");
      return result;
    },
    enabled: !!eligible && !!pending?.url && focused && foreground,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (q) =>
      q.state.data?.status === "pending_sync" &&
      q.state.dataUpdateCount < 6 &&
      focused &&
      foreground
        ? Math.max(10000, q.state.data.retryAfterSeconds * 1000)
        : false,
  });
  const result: GarminResolveResult | undefined = resolution.data;
  const ready = result?.status === "ready" ? result : null;
  const activityId = ready?.activity.id;
  const candidates = useInfiniteQuery({
    queryKey: [
      "garmin-activities",
      ownerId,
      activityId,
      "candidates",
      pending?.key,
    ],
    queryFn: ({ pageParam, signal }) =>
      getGarminCandidates(activityId!, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (page) =>
      page.page * page.pageSize < page.total ? page.page + 1 : undefined,
    enabled: !!eligible && !!activityId && focused && foreground,
    initialData: ready
      ? { pages: [ready.candidates], pageParams: [1] }
      : undefined,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const navigating = useRef<string | null>(null);
  const choose = (candidate: GarminCandidate) => {
    if (
      !activityId ||
      !ownerId ||
      owner.current !== ownerId ||
      navigating.current === activityId
    )
      return;
    navigating.current = activityId;
    router.replace({
      pathname: "/workout/runner-finish",
      params: candidateToFinishParams(activityId, candidate),
    } as any);
  };
  useEffect(() => {
    const first = candidates.data?.pages[0];
    if (
      focused &&
      first &&
      !candidates.isFetching &&
      !candidates.isError &&
      canAutoSelect(first)
    )
      choose(first.autoSelect);
  });
  if (isLoading)
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  if (!session) return <Redirect href={"/(auth)/(login)" as any} />;
  const rows = candidates.data?.pages.flatMap((p) => p.items) ?? [];
  const close = () => {
    clear();
    router.replace("/(tabs)/(home)" as any);
  };
  const error =
    pending?.error ??
    (resolution.error instanceof GarminActivityError
      ? resolution.error.message
      : null);
  const openFinished = () => {
    if (result?.status !== "already_finalized") return;
    clear();
    router.replace({
      pathname: "/activitie-details",
      params: { finishedId: String(result.finishedId), source: "history" },
    } as any);
  };
  return (
    <View style={styles.screen}>
      <Header title="Atividade Garmin" />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Finalizar uma corrida</Text>
        <Text style={styles.secondary}>
          Escolha o treino que você realizou. Confira os dados antes de salvar.
        </Text>
        {!pending?.url && (
          <View style={styles.card}>
            <Text style={styles.heading}>Link do Garmin Connect</Text>
            <TextInput
              accessibilityLabel="Link da atividade Garmin"
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Cole o link da atividade"
              placeholderTextColor="#9297A3"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={5000}
            />
            <Button
              variant="outline"
              onPress={() => receive(input)}
              isDisabled={!input.trim()}
            >
              <ButtonText>Consultar atividade</ButtonText>
            </Button>
          </View>
        )}
        {error && (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
            {pending?.url && (
              <Button variant="outline" onPress={() => setRetry((n) => n + 1)}>
                <ButtonText>Tentar novamente</ButtonText>
              </Button>
            )}
          </View>
        )}
        {status.isPending && (
          <ActivityIndicator
            color="#FFFFFF"
            accessibilityLabel="Consultando conexão Garmin"
          />
        )}
        {status.isError && (
          <View style={styles.card}>
            <Text style={styles.secondary}>
              Não foi possível consultar sua conexão Garmin.
            </Text>
            <Button variant="outline" onPress={() => void status.refetch()}>
              <ButtonText>Tentar novamente</ButtonText>
            </Button>
          </View>
        )}
        {status.data && !eligible && (
          <View style={styles.card}>
            <Text style={styles.heading}>
              {status.data.connected
                ? "Autorize suas atividades"
                : "Conecte sua conta Garmin"}
            </Text>
            <Text style={styles.secondary}>
              Para preencher o treino, conecte a conta usada na corrida e
              autorize o acesso às atividades.
            </Text>
            <Button
              variant="outline"
              onPress={() => router.push("/garmin" as any)}
            >
              <ButtonText>Configurar Garmin</ButtonText>
            </Button>
          </View>
        )}
        {eligible &&
          pending?.url &&
          resolution.isPending &&
          !resolution.isError && (
            <View style={styles.card}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.secondary}>Consultando sua atividade…</Text>
            </View>
          )}
        {result?.status === "pending_sync" && (
          <View style={styles.card}>
            <Text style={styles.heading}>Aguardando a Garmin</Text>
            <Text style={styles.secondary}>
              O link foi recebido. Aguarde a atividade sincronizar no Garmin
              Connect. Depois da sincronização, a Garmin precisa enviar os dados
              ao Foltz.
            </Text>
            {resolution.isFetching && <ActivityIndicator color="#FFFFFF" />}
            <Button
              variant="outline"
              onPress={() => setRetry((n) => n + 1)}
              isDisabled={resolution.isFetching}
            >
              <ButtonText>Consultar novamente</ButtonText>
            </Button>
          </View>
        )}
        {result?.status === "unsupported_activity" && (
          <View style={styles.card}>
            <Text style={styles.heading}>Essa atividade não é uma corrida</Text>
            <Text style={styles.secondary}>
              Compartilhe uma atividade de corrida para finalizar seu treino.
            </Text>
          </View>
        )}
        {result?.status === "already_finalized" && (
          <View style={styles.card}>
            <Text style={styles.heading}>Atividade já vinculada</Text>
            <Text style={styles.secondary}>
              Você já utilizou esta atividade para finalizar um treino.
            </Text>
            <Button variant="outline" onPress={openFinished}>
              <ButtonText>Ver treino finalizado</ButtonText>
            </Button>
          </View>
        )}
        {ready && (
          <>
            <View style={styles.card}>
              <Text style={styles.heading}>
                {ready.activity.name ?? "Corrida"}
              </Text>
              <Text style={styles.secondary}>
                Realizada em {formatGarminDate(ready.activity.date)}
              </Text>
              <Text style={styles.attribution}>
                {ready.activity.attribution}
              </Text>
            </View>
            {candidates.isError ? (
              <View style={styles.card}>
                <Text style={styles.error}>
                  Não foi possível atualizar os treinos disponíveis.
                </Text>
                <Button
                  variant="outline"
                  onPress={() => void candidates.refetch()}
                >
                  <ButtonText>Atualizar treinos</ButtonText>
                </Button>
              </View>
            ) : null}
            {candidates.isFetching && !rows.length ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : null}
            {!candidates.isFetching && !candidates.isError && !rows.length && (
              <View style={styles.card}>
                <Text style={styles.heading}>Nenhum treino pendente</Text>
                <Text style={styles.secondary}>
                  Não há treino de corrida disponível até a data desta
                  atividade.
                </Text>
              </View>
            )}
            {[false, true].map((overdue) => {
              const group = rows.filter((row) => row.overdue === overdue);
              if (!group.length) return null;
              return (
                <View key={String(overdue)} style={styles.group}>
                  <Text style={styles.heading}>
                    {overdue
                      ? "Treinos atrasados"
                      : "Treinos do dia da atividade"}
                  </Text>
                  {overdue && (
                    <Text style={styles.secondary}>
                      Selecione o treino atrasado que você realizou nesta
                      corrida.
                    </Text>
                  )}
                  {group.map((candidate) => (
                    <TouchableOpacity
                      key={`${candidate.source}:${candidate.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Finalizar ${candidate.title ?? "corrida"} de ${formatGarminDate(candidate.date)}`}
                      onPress={() => choose(candidate)}
                      style={styles.choice}
                      activeOpacity={0.7}
                    >
                      <CalendarDays color="#AAB3C2" size={21} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.heading}>
                          {candidate.title ?? "Corrida"}
                        </Text>
                        <Text style={styles.secondary}>
                          {formatGarminDate(candidate.date)}
                          {overdue ? " · Atrasado" : ""}
                        </Text>
                      </View>
                      <ChevronRight color="#FFFFFF" size={23} />
                    </TouchableOpacity>
                  ))}
                </View>
              );
            })}
            {candidates.hasNextPage && (
              <Button
                variant="outline"
                onPress={() => void candidates.fetchNextPage()}
                isDisabled={candidates.isFetching}
              >
                <ButtonText>
                  {candidates.isFetchingNextPage
                    ? "Carregando…"
                    : "Ver mais treinos"}
                </ButtonText>
              </Button>
            )}
          </>
        )}
        <Button variant="outline" onPress={close}>
          <ButtonText>Fechar</ButtonText>
        </Button>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  content: { padding: 20, paddingBottom: 40, gap: 18 },
  center: {
    flex: 1,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: "baloo-bold", fontSize: 26, color: "#FFFFFF" },
  heading: { fontFamily: "baloo-semibold", fontSize: 18, color: "#FFFFFF" },
  secondary: {
    fontFamily: "baloo-regular",
    fontSize: 16,
    lineHeight: 23,
    color: "#AAB3C2",
  },
  card: { backgroundColor: "#171B22", borderRadius: 16, padding: 18, gap: 12 },
  input: {
    color: "#FFFFFF",
    fontSize: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#646C7A",
    borderRadius: 10,
  },
  error: { color: "#FFA0A0", fontSize: 16, lineHeight: 23 },
  attribution: { color: "#FFFFFF", fontSize: 14 },
  group: { gap: 12 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#737D8E",
    backgroundColor: "#171B22",
    minHeight: 82,
  },
});
