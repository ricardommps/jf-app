import type {
  EvolutionItem,
  EvolutionPoint,
  Protocol,
  ProtocolCatalog,
  Result,
} from "../types/anthropometry";

export const palette = {
  background: "#090B16",
  card: "#1B1D32",
  control: "#202238",
  primary: "#6425E9",
  text: "#F5F4FF",
  secondary: "#A8A9BF",
  accent: "#C4B5FD",
  line: "#34354B",
  success: "#64D6A3",
};
export const composition = [
  { key: "weightKg", label: "Massa corporal", unit: "kg" },
  { key: "bodyFatPercentage", label: "Gordura corporal", unit: "%" },
  { key: "fatFreeMassKg", label: "Massa livre de gordura", unit: "kg" },
  { key: "fatMassKg", label: "Massa gorda", unit: "kg" },
  { key: "bodyDensity", label: "Densidade corporal", unit: "g/cm³" },
];
export const perimetry = [
  ["shoulders", "Ombros"],
  ["chest", "Peitoral"],
  ["abdomen", "Abdômen"],
  ["waist", "Cintura"],
  ["hip", "Quadril"],
  ["neck", "Pescoço"],
  ["wrist", "Punho"],
  ["rightArmContracted", "Braço direito contraído"],
  ["leftArmContracted", "Braço esquerdo contraído"],
  ["rightArmRelaxed", "Braço direito relaxado"],
  ["leftArmRelaxed", "Braço esquerdo relaxado"],
  ["rightThigh", "Coxa direita"],
  ["leftThigh", "Coxa esquerda"],
  ["rightCalf", "Panturrilha direita"],
  ["leftCalf", "Panturrilha esquerda"],
].map(([key, label]) => ({ key: `perimetry.${key}`, label, unit: "cm" }));
export const skinfolds = [
  ["triceps", "Tríceps"],
  ["biceps", "Bíceps"],
  ["chest", "Peitoral"],
  ["subscapular", "Subescapular"],
  ["midaxillary", "Axilar média"],
  ["suprailiac", "Suprailíaca"],
  ["abdominal", "Abdominal"],
  ["thigh", "Coxa"],
  ["calf", "Panturrilha medial"],
].map(([key, label]) => ({ key: `skinfolds.${key}`, label, unit: "mm" }));
export const indices = [
  { key: "bmi", label: "IMC", unit: "kg/m²" },
  { key: "waistHipRatio", label: "RCQ", unit: "" },
  { key: "waistHeightRatio", label: "RCE", unit: "" },
];
export const categories = [
  { key: "composition", label: "Composição corporal", metrics: composition },
  { key: "perimetry", label: "Perimetria", metrics: perimetry },
  { key: "skinfolds", label: "Dobras cutâneas", metrics: skinfolds },
  { key: "indices", label: "Índices antropométricos", metrics: indices },
];
export function measured(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
export function number(value: number | null | undefined, digits = 2): string {
  return measured(value)
    ? value.toLocaleString("pt-BR", { maximumFractionDigits: digits })
    : "—";
}
export function date(value?: string | null): string {
  return value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
}
export function shortDate(value: string): string {
  const months = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  return `${months[Number(value.slice(5, 7)) - 1]}/${value.slice(2, 4)}`;
}
export function protocolName(
  protocol: Protocol | null,
  catalog?: ProtocolCatalog,
): string {
  if (!protocol) return "Não informado";
  return (
    catalog?.items.find(
      (item) =>
        item.code === protocol.code && item.version === protocol.version,
    )?.name ??
    {
      "jackson-pollock-3": "Jackson & Pollock — 3 dobras",
      "jackson-pollock-7": "Jackson & Pollock — 7 dobras",
      "guedes-1985": "Guedes (1985)",
      "petroski-1995": "Petroski (1995)",
    }[protocol.code] ??
    "Protocolo indisponível"
  );
}
export function timeline(
  item?: EvolutionItem,
): (EvolutionPoint & { seriesKey: string })[] {
  const unique = new Map<string, EvolutionPoint & { seriesKey: string }>();
  for (const series of item?.series ?? [])
    for (const point of series.points) {
      unique.set(`${point.assessmentId}:${point.version}`, {
        ...point,
        seriesKey: series.seriesKey,
      });
    }
  return [...unique.values()].sort(
    (a, b) =>
      a.assessmentDate.localeCompare(b.assessmentDate) ||
      a.assessmentId - b.assessmentId ||
      a.version - b.version,
  );
}
// Keep absent readings in the timeline: they interrupt the line, even across method groups.
export function chartSegments(
  points: ReturnType<typeof timeline>,
): ReturnType<typeof timeline>[] {
  const segments: ReturnType<typeof timeline>[] = [];
  let current: ReturnType<typeof timeline> = [];
  for (const point of points) {
    if (!measured(point.value)) {
      current = [];
      continue;
    }
    if (
      !current.length ||
      current[current.length - 1].seriesKey !== point.seriesKey ||
      !point.methodVersion
    ) {
      current = [];
      segments.push(current);
    }
    current.push(point);
    if (!point.methodVersion) current = [];
  }
  return segments;
}
export function variation(item?: EvolutionItem): string {
  const v = item?.summary.variation;
  if (!v?.comparable || !measured(v.absolute)) return "—";
  const unit =
    v.absoluteUnit === "percentage-points"
      ? "p.p."
      : v.absoluteUnit === "ratio"
        ? ""
        : v.absoluteUnit === "kg/m2"
          ? "kg/m²"
          : v.absoluteUnit === "g/cm3"
            ? "g/cm³"
            : v.absoluteUnit;
  return `${v.absolute > 0 ? "+" : ""}${number(v.absolute)}${unit ? ` ${unit}` : ""}`;
}
export function variationReason(item?: EvolutionItem): string | null {
  const reason = item?.summary.variation.reason;
  if (!reason) return null;
  if (reason === "INSUFFICIENT_DATA")
    return "São necessárias duas medidas registradas no período para comparar.";
  if (reason === "INCOMPATIBLE_METHODS")
    return "Os métodos utilizados no período são diferentes. Os valores não são comparáveis.";
  return "Não foi possível comparar os valores deste período com segurança.";
}
export function mergeEvolution(
  pages: { items: EvolutionItem[] }[],
): EvolutionItem[] {
  const merged = new Map<string, EvolutionItem>();
  for (const page of pages)
    for (const item of page.items) {
      const existing = merged.get(item.metric);
      if (!existing) {
        merged.set(item.metric, {
          ...item,
          series: item.series.map((s) => ({ ...s, points: [...s.points] })),
        });
        continue;
      }
      for (const series of item.series) {
        const target = existing.series.find(
          (s) => s.seriesKey === series.seriesKey,
        );
        if (target) target.points.push(...series.points);
        else existing.series.push({ ...series, points: [...series.points] });
      }
    }
  return [...merged.values()];
}
export function pdfFilename(
  name: string,
  assessmentDate: string,
  version: number,
): string {
  const slug =
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 120) || "aluno";
  return `avaliacao-antropometrica-${slug}-data-${assessmentDate}-v${version}.pdf`;
}

// Present the frozen API classification; never recalculate clinical thresholds here.
export function indicatorClassification(
  metric: string,
  result?: Result,
): string | null {
  if (
    !indices.some((item) => item.key === metric) ||
    result?.status !== "ready" ||
    !measured(result.value)
  )
    return null;
  const classification = result.classification;
  if (!classification?.label) return null;
  if (metric === "waistHeightRatio") {
    const labels: Record<string, string> = {
      "lower-risk": "Baixo risco",
      attention: "Risco aumentado",
    };
    return labels[classification.code ?? ""] ?? classification.label;
  }
  if (metric === "waistHipRatio") {
    const labels: Record<string, string> = {
      low: "Baixo risco",
      moderate: "Risco moderado",
      high: "Alto risco",
      "very-high": "Risco muito elevado",
    };
    return labels[classification.code ?? ""] ?? classification.label;
  }
  return classification.label;
}
