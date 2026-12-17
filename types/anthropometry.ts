export interface Protocol {
  code: string;
  version: string;
}
export interface Result {
  value: number | null;
  unit: string;
  status: string;
  reason: string | null;
  classification?: {
    code?: string;
    label: string;
    description?: string;
  } | null;
}
export interface PdfStatus {
  status: "not-requested" | "pending" | "ready" | "failed";
  downloadPath?: string | null;
}
export interface Assessment {
  id: number;
  version: number;
  status: "published";
  customer: { id: number; name: string };
  data: {
    assessmentDate: string;
    weightKg: number | null;
    heightCm: number | null;
    protocol: Protocol | null;
    perimetry: Record<string, number | null>;
    skinfolds: Record<string, number | null>;
    notes?: string | null;
    interpretation?: string | null;
    conclusion?: string | null;
  };
  results: Record<string, Result>;
  pdf: PdfStatus;
}
export interface HistoryItem {
  id: number;
  version: number;
  assessmentDate: string;
  status: "published";
  weightKg: number | null;
  protocol: Protocol | null;
  results: Record<string, Result>;
  pdf: PdfStatus;
}
export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface EvolutionPoint {
  assessmentId: number;
  version: number;
  assessmentDate: string;
  value: number | null;
  methodVersion: string | null;
}
export interface EvolutionSeries {
  seriesKey: string;
  points: EvolutionPoint[];
}
export interface EvolutionItem {
  metric: string;
  unit: string;
  series: EvolutionSeries[];
  summary: {
    assessmentCount: number;
    measuredCount: number;
    missingCount: number;
    first: EvolutionPoint | null;
    latest: EvolutionPoint | null;
    variation: {
      comparable: boolean;
      reason: string | null;
      absolute: number | null;
      absoluteUnit: string;
    };
  };
}
export interface EvolutionBatch {
  items: EvolutionItem[];
  pagination: Pagination;
}
export interface ProtocolCatalog {
  items: (Protocol & { name: string })[];
}
