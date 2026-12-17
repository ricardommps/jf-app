import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { getEvolution } from "@/services/anthropometry.service";
import {
  categories,
  date,
  measured,
  number,
  palette as c,
  skinfolds,
  timeline,
  variation,
  variationReason,
} from "@/utils/anthropometry";
import EvolutionChart from "./evolution-chart";
import { Action, Card, MetricPicker, State, styles } from "./ui";

export default function EvolutionPanel({
  customerId,
  metricKey,
  last,
  onMetric,
  onLast,
}: {
  customerId: number;
  metricKey: string;
  last: 2 | undefined;
  onMetric: (key: string) => void;
  onLast: (last: 2 | undefined) => void;
}) {
  const category =
    categories.find((group) =>
      group.metrics.some((metric) => metric.key === metricKey),
    ) ?? categories[0];
  const metric =
    category.metrics.find((metric) => metric.key === metricKey) ??
    category.metrics[0];
  const metrics = category.metrics.map((metric) => metric.key);
  const query = useQuery({
    queryKey: [
      "anthropometry",
      customerId,
      "evolution",
      category.key,
      last ?? "all",
    ],
    queryFn: ({ signal }) => getEvolution(metrics, last, signal),
    staleTime: 30_000,
    retry: 1,
  });
  const item = query.data?.find((item) => item.metric === metric.key);
  const history = timeline(item).reverse();
  const reason = variationReason(item);
  return (
    <>
      <Text style={styles.title} accessibilityRole="header">
        Evolução corporal
      </Text>
      <Text style={styles.muted}>
        Acompanhe suas medidas ao longo do tempo.
      </Text>
      <View style={styles.grid}>
        {categories.map((group) => (
          <View key={group.key} style={styles.cell}>
            <Action
              variant="outline"
              stretch
              label={group.label}
              selected={group.key === category.key}
              onPress={() => onMetric(group.metrics[0].key)}
            />
          </View>
        ))}
      </View>
      <Text style={styles.muted}>
        {category.key === "skinfolds"
          ? "Selecione a dobra cutânea"
          : "Selecione o indicador"}
      </Text>
      <MetricPicker
        items={category.metrics}
        value={metric.key}
        onChange={onMetric}
      />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Action
            variant="outline"
            label="Todas"
            selected={!last}
            onPress={() => onLast(undefined)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Action
            variant="outline"
            label="Últimas 2"
            selected={last === 2}
            onPress={() => onLast(2)}
          />
        </View>
      </View>
      {query.isPending ? (
        <State loading title="Carregando evolução" />
      ) : query.isError ? (
        <State
          title="Não foi possível carregar a evolução"
          description="Confira sua conexão e tente novamente."
          onRetry={() => void query.refetch()}
        />
      ) : !item || item.summary.assessmentCount === 0 ? (
        <State title="Nenhuma avaliação neste período" />
      ) : (
        <>
          <Card>
            <Text style={styles.muted}>
              Última medida · {date(item.summary.latest?.assessmentDate)}
            </Text>
            <Text style={styles.value}>
              {number(item.summary.latest?.value)}{" "}
              <Text style={styles.muted}>{metric.unit}</Text>
            </Text>
            <View style={[styles.row, { flexWrap: "wrap" }]}>
              <Text style={styles.muted}>Variação no período</Text>
              <Text style={[styles.heading, { color: c.accent }]}>
                {variation(item)}
              </Text>
            </View>
            {reason && <Text style={styles.muted}>{reason}</Text>}
          </Card>
          <EvolutionChart item={item} label={metric.label} unit={metric.unit} />
          <Card>
            <Text style={styles.heading}>Histórico · {metric.label}</Text>
            {history.map((point) => (
              <View
                style={styles.dividerRow}
                key={`${point.assessmentId}:${point.version}`}
              >
                <Text style={styles.muted}>{date(point.assessmentDate)}</Text>
                <Text style={[styles.text, { fontWeight: "700" }]}>
                  {measured(point.value)
                    ? `${number(point.value)} ${metric.unit}`
                    : "Não medida"}
                </Text>
              </View>
            ))}
          </Card>
          {category.key === "skinfolds" && (
            <Card>
              <Text style={styles.heading}>Todas as dobras cutâneas</Text>
              {skinfolds.map((fold) => {
                const reading = query.data?.find(
                  (item) => item.metric === fold.key,
                );
                return (
                  <Pressable
                    key={fold.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver evolução de ${fold.label}`}
                    accessibilityState={{ selected: fold.key === metric.key }}
                    onPress={() => onMetric(fold.key)}
                    style={styles.dividerRow}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={[
                          styles.text,
                          fold.key === metric.key && { color: c.accent },
                        ]}
                      >
                        {fold.label}
                      </Text>
                      <Text style={styles.muted}>
                        {measured(reading?.summary.latest?.value)
                          ? `${number(reading?.summary.latest?.value)} mm · ${date(reading?.summary.latest?.assessmentDate)}`
                          : "Não medida"}
                      </Text>
                    </View>
                    <Text style={[styles.text, { color: c.accent }]}>
                      {variation(reading)}
                    </Text>
                    <ChevronRight size={16} color={c.accent} />
                  </Pressable>
                );
              })}
            </Card>
          )}
        </>
      )}
    </>
  );
}
