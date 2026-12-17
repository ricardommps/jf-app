import Header from "@/components/header";
import AssessmentSummary from "@/components/anthropometry/assessment-summary";
import EvolutionPanel from "@/components/anthropometry/evolution-panel";
import { Action, Card, State, styles } from "@/components/anthropometry/ui";
import { useLatestAnthropometry } from "@/hooks/useAnthropometry";
import {
  getAssessment,
  getAssessmentHistory,
  getProtocolCatalog,
} from "@/services/anthropometry.service";
import {
  date,
  number,
  palette as c,
  protocolName,
} from "@/utils/anthropometry";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Tab = "summary" | "history" | "evolution";
export default function AnthropometryScreen() {
  const latest = useLatestAnthropometry();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>("summary");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [metric, setMetric] = useState("bodyFatPercentage");
  const [last, setLast] = useState<2 | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const enabled = !!latest.customerId && latest.hasAssessment;
  const catalog = useQuery({
    queryKey: ["anthropometry-protocols", latest.customerId],
    queryFn: ({ signal }) => getProtocolCatalog(signal),
    enabled,
    staleTime: 300_000,
    retry: 1,
  });
  const previous = selectedId !== null && selectedId !== latest.data?.id;
  const detail = useQuery({
    queryKey: ["anthropometry", latest.customerId, "detail", selectedId],
    queryFn: ({ signal }) => getAssessment(selectedId!, signal),
    enabled: enabled && previous && tab === "summary",
    staleTime: 30_000,
    retry: 1,
  });
  const history = useInfiniteQuery({
    queryKey: ["anthropometry", latest.customerId, "history"],
    queryFn: ({ pageParam, signal }) => getAssessmentHistory(pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (page) =>
      page.pagination.page < page.pagination.totalPages
        ? page.pagination.page + 1
        : undefined,
    enabled: enabled && tab === "history",
    staleTime: 30_000,
    retry: 1,
  });
  const assessment = previous ? detail.data : latest.data;
  const resetScroll = () => scroll.current?.scrollTo({ y: 0, animated: true });
  const chooseMetric = (key: string) => {
    setMetric(key);
    setTab("evolution");
    resetScroll();
  };
  const showLatest = () => {
    setSelectedId(null);
    setTab("summary");
    resetScroll();
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      await client.invalidateQueries({
        queryKey: ["anthropometry", latest.customerId],
      });
    } finally {
      setRefreshing(false);
    }
  };

  if (!latest.isSessionLoading && !latest.customerId)
    return <Redirect href="/(auth)/(login)" />;
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <StatusBar barStyle="light-content" backgroundColor={c.background} />
      <Header
        title="Avaliação antropométrica"
        backRoute="/(tabs)/(menu)"
        appearance="anthropometry"
      />
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 32,
          gap: 18,
          width: "100%",
          maxWidth: 440,
          alignSelf: "center",
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={c.accent}
            colors={[c.primary]}
          />
        }
      >
        <View style={[styles.row, { gap: 8 }]} accessibilityRole="tablist">
          {(
            [
              { key: "summary", label: "Resumo" },
              { key: "history", label: "Histórico" },
              { key: "evolution", label: "Evolução" },
            ] as const
          ).map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item.key }}
              onPress={() => {
                setTab(item.key);
                if (item.key === "summary") setSelectedId(null);
                resetScroll();
              }}
              style={[
                styles.button,
                { flex: 1, minHeight: 44, paddingHorizontal: 6 },
                tab === item.key && styles.selected,
              ]}
            >
              <Text style={[styles.text, { textAlign: "center" }]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
        {latest.isSessionLoading || latest.isPending ? (
          <State loading title="Carregando avaliação" />
        ) : latest.isError ? (
          <State
            title="Não foi possível carregar as avaliações"
            description="Confira sua conexão e tente novamente."
            onRetry={() => void latest.refetch()}
          />
        ) : !latest.hasAssessment ? (
          <State
            title="Nenhuma avaliação disponível"
            description="Suas avaliações aparecerão aqui quando forem publicadas pela assessoria."
          />
        ) : tab === "summary" ? (
          previous && detail.isPending ? (
            <State loading title="Carregando avaliação" />
          ) : previous && detail.isError ? (
            <>
              <State
                title="Avaliação indisponível"
                description="Ela pode ter sido atualizada pela assessoria. Tente novamente ou volte à última avaliação."
                onRetry={() => void detail.refetch()}
              />
              <Action label="Voltar à última avaliação" onPress={showLatest} />
            </>
          ) : assessment ? (
            <AssessmentSummary
              key={`${assessment.id}:${assessment.version}`}
              assessment={assessment}
              catalog={catalog.data}
              previous={previous}
              onLatest={showLatest}
              onMetric={chooseMetric}
            />
          ) : null
        ) : tab === "history" ? (
          <>
            <Text style={styles.title} accessibilityRole="header">
              Histórico de avaliações
            </Text>
            {history.isPending ? (
              <State loading title="Carregando histórico" />
            ) : history.isError && !history.data ? (
              <State
                title="Não foi possível carregar o histórico"
                onRetry={() => void history.refetch()}
              />
            ) : !history.data?.pages[0]?.items.length ? (
              <State title="Nenhuma avaliação disponível" />
            ) : (
              <>
                {history.data.pages
                  .flatMap((page) => page.items)
                  .filter((item) => item.status === "published")
                  .map((item) => (
                    <Pressable
                      key={`${item.id}:${item.version}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Ver avaliação de ${date(item.assessmentDate)}`}
                      onPress={() => {
                        setSelectedId(item.id);
                        setTab("summary");
                        resetScroll();
                      }}
                    >
                      <Card>
                        <View style={styles.row}>
                          <Text style={styles.heading}>
                            {date(item.assessmentDate)}
                          </Text>
                          <Text style={{ color: c.success }}>Concluída</Text>
                        </View>
                        <View
                          style={[
                            styles.row,
                            { flexWrap: "wrap", alignItems: "flex-start" },
                          ]}
                        >
                          {[
                            {
                              label: "Massa corporal",
                              value: item.weightKg,
                              unit: "kg",
                            },
                            {
                              label: "Gordura corporal",
                              value:
                                item.results.bodyFatPercentage?.status ===
                                "ready"
                                  ? item.results.bodyFatPercentage.value
                                  : null,
                              unit: "%",
                            },
                            {
                              label: "Massa livre de gordura",
                              value:
                                item.results.fatFreeMassKg?.status === "ready"
                                  ? item.results.fatFreeMassKg.value
                                  : null,
                              unit: "kg",
                            },
                          ].map((metric) => (
                            <View
                              key={metric.label}
                              style={{ flex: 1, minWidth: 85, gap: 4 }}
                            >
                              <Text style={styles.muted}>{metric.label}</Text>
                              <Text
                                style={[styles.text, { fontWeight: "700" }]}
                              >
                                {number(metric.value)} {metric.unit}
                              </Text>
                            </View>
                          ))}
                        </View>
                        <Text style={styles.muted}>
                          Protocolo: {protocolName(item.protocol, catalog.data)}
                        </Text>
                        <Text style={[styles.text, { color: c.accent }]}>
                          Ver avaliação ›
                        </Text>
                      </Card>
                    </Pressable>
                  ))}
                {history.isFetchNextPageError && (
                  <Text style={styles.muted}>
                    Não foi possível carregar mais avaliações. Tente novamente.
                  </Text>
                )}
                {history.hasNextPage && (
                  <Action
                    label={
                      history.isFetchingNextPage
                        ? "Carregando…"
                        : "Carregar mais avaliações"
                    }
                    disabled={history.isFetchingNextPage}
                    onPress={() => void history.fetchNextPage()}
                  />
                )}
              </>
            )}
          </>
        ) : latest.customerId ? (
          <EvolutionPanel
            customerId={latest.customerId}
            metricKey={metric}
            last={last}
            onMetric={chooseMetric}
            onLast={setLast}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
