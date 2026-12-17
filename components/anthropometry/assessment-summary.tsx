import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import type { Assessment, ProtocolCatalog } from "@/types/anthropometry";
import { downloadAssessmentPdf } from "@/services/anthropometry.service";
import {
  composition,
  date,
  indices,
  indicatorClassification,
  measured,
  number,
  palette as c,
  perimetry,
  protocolName,
  skinfolds,
} from "@/utils/anthropometry";
import { Accordion, Action, Card, styles } from "./ui";

export default function AssessmentSummary({
  assessment: a,
  catalog,
  previous,
  onLatest,
  onMetric,
}: {
  assessment: Assessment;
  catalog?: ProtocolCatalog;
  previous: boolean;
  onLatest: () => void;
  onMetric: (key: string) => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const downloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const saved = await downloadAssessmentPdf(a);
      if (saved)
        Alert.alert(
          "PDF baixado",
          `Salvo como ${saved.filename} na pasta escolhida.`,
        );
    } catch (error) {
      Alert.alert(
        "Relatório em PDF",
        error instanceof Error
          ? error.message
          : "Não foi possível baixar o PDF. Tente novamente.",
      );
    } finally {
      setDownloading(false);
    }
  };
  return (
    <>
      <Text style={styles.title} accessibilityRole="header">
        {previous ? "Avaliação anterior" : "Última avaliação"}
      </Text>
      <View style={[styles.row, { flexWrap: "wrap" }]}>
        <Text style={[styles.muted, { flexShrink: 1 }]}>
          {date(a.data.assessmentDate)} · {a.customer.name}
        </Text>
        <Text style={{ color: c.success, fontSize: 14 }}>Concluída</Text>
      </View>
      {previous && (
        <Action label="Voltar à última avaliação" onPress={onLatest} />
      )}
      <View style={styles.grid}>
        {composition.slice(0, 4).map((metric) => {
          const value =
            metric.key === "weightKg"
              ? a.data.weightKg
              : a.results[metric.key]?.status === "ready"
                ? a.results[metric.key]?.value
                : null;
          return (
            <View
              key={metric.key}
              style={[
                styles.card,
                styles.cell,
                { minHeight: 92, justifyContent: "space-between" },
              ]}
            >
              <Text style={styles.muted}>{metric.label}</Text>
              <Text style={styles.value}>
                {number(value)}{" "}
                <Text style={[styles.muted, { fontSize: 17 }]}>
                  {metric.unit}
                </Text>
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.heading} accessibilityRole="header">
        Indicadores antropométricos
      </Text>
      <View style={styles.grid}>
        {indices.map((metric) => (
          <View
            key={metric.key}
            style={[
              styles.card,
              { flexGrow: 1, flexBasis: "28%", minWidth: 82, padding: 13 },
            ]}
          >
            <Text style={styles.muted}>{metric.label}</Text>
            <Text style={[styles.value, { fontSize: 25 }]}>
              {number(
                a.results[metric.key]?.status === "ready"
                  ? a.results[metric.key]?.value
                  : null,
              )}
            </Text>
            {indicatorClassification(metric.key, a.results[metric.key]) && (
              <View
                style={{
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: c.line,
                  backgroundColor: c.control,
                  paddingHorizontal: 6,
                  paddingVertical: 5,
                }}
              >
                <Text
                  style={{
                    color: c.text,
                    fontSize: 13,
                    lineHeight: 18,
                    fontWeight: "600",
                  }}
                >
                  {indicatorClassification(metric.key, a.results[metric.key])}
                </Text>
              </View>
            )}
          </View>
        ))}
      </View>
      {[
        { title: "Perimetria", metrics: perimetry, values: a.data.perimetry },
        {
          title: "Dobras cutâneas",
          metrics: skinfolds,
          values: a.data.skinfolds,
        },
      ].map((group) => (
        <Accordion key={group.title} title={group.title} subtitle="Ver medidas">
          {group.metrics.map((metric) => {
            const value = group.values[metric.key.split(".")[1]];
            return (
              <Pressable
                key={metric.key}
                accessibilityRole="button"
                accessibilityLabel={`${metric.label}, ${measured(value) ? `${number(value)} ${metric.unit}` : "Não medida"}. Ver evolução`}
                onPress={() => onMetric(metric.key)}
                style={styles.dividerRow}
              >
                <Text style={[styles.text, { flex: 1 }]}>{metric.label}</Text>
                <Text style={[styles.text, { color: c.accent }]}>
                  {measured(value)
                    ? `${number(value)} ${metric.unit}`
                    : "Não medida"}
                </Text>
                <ChevronRight size={17} color={c.accent} />
              </Pressable>
            );
          })}
        </Accordion>
      ))}
      <Accordion title="Protocolo e conclusão">
        <Text style={styles.muted}>Protocolo</Text>
        <Text style={styles.text}>
          {protocolName(a.data.protocol, catalog)}
        </Text>
        <Text style={styles.muted}>Interpretação</Text>
        <Text style={styles.text}>
          {a.data.interpretation || "Não informada"}
        </Text>
        <Text style={styles.muted}>Conclusão</Text>
        <Text style={styles.text}>{a.data.conclusion || "Não informada"}</Text>
        {a.data.notes ? (
          <>
            <Text style={styles.muted}>Observações</Text>
            <Text style={styles.text}>{a.data.notes}</Text>
          </>
        ) : null}
      </Accordion>
      <Card>
        <Text style={styles.heading}>Relatório completo · PDF</Text>
        <Action
          label={downloading ? "Baixando PDF…" : "Baixar PDF"}
          onPress={() => void downloadPdf()}
          disabled={downloading}
        />
      </Card>
    </>
  );
}
