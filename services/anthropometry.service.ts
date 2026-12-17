import api from "@/config/axios";
import type {
  Assessment,
  EvolutionBatch,
  HistoryItem,
  Pagination,
  PdfStatus,
  ProtocolCatalog,
} from "@/types/anthropometry";
import { mergeEvolution, pdfFilename } from "@/utils/anthropometry";
import { Directory } from "expo-file-system";

const base = "/api/v2/anthropometry";
const config = (signal?: AbortSignal) => ({
  signal,
  skipNetworkErrorHandler: true,
});
export async function getLatestAssessment(
  signal?: AbortSignal,
): Promise<Assessment | null> {
  const { data } = await api.get(`${base}/me/latest`, config(signal));
  return data.assessment;
}
export async function getAssessment(
  id: number,
  signal?: AbortSignal,
): Promise<Assessment> {
  const { data } = await api.get(
    `${base}/me/assessments/${id}`,
    config(signal),
  );
  return data.assessment;
}
export async function getAssessmentHistory(
  page: number,
  signal?: AbortSignal,
): Promise<{ items: HistoryItem[]; pagination: Pagination }> {
  const { data } = await api.get(`${base}/me/assessments`, {
    ...config(signal),
    params: { page, pageSize: 20 },
  });
  return data;
}
export async function getProtocolCatalog(
  signal?: AbortSignal,
): Promise<ProtocolCatalog> {
  const { data } = await api.get(`${base}/protocols`, {
    ...config(signal),
    params: { includeInactive: true },
  });
  return data;
}
export async function getEvolution(
  metrics: string[],
  last: 2 | undefined,
  signal?: AbortSignal,
) {
  const pages: EvolutionBatch[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const { data } = await api.post(
      `${base}/me/evolution/batch`,
      { metrics, ...(last ? { last } : {}), page, pageSize: 100 },
      config(signal),
    );
    const batch = data as EvolutionBatch;
    pages.push(batch);
    totalPages = batch.pagination.totalPages;
    page++;
  } while (page <= totalPages);
  return mergeEvolution(pages);
}
export async function downloadAssessmentPdf(
  assessment: Assessment,
): Promise<{ filename: string; uri: string } | null> {
  const { data } = await api.get(
    `${base}/me/assessments/${assessment.id}/pdf`,
    config(),
  );
  const pdf = data as PdfStatus;
  if (pdf.status !== "ready" || !pdf.downloadPath)
    throw new Error(
      "O PDF ainda não está disponível. Tente novamente mais tarde.",
    );
  // Always use our authenticated endpoint. Never forward the token to a returned external URL.
  const response = await api.get(
    `${base}/me/assessments/${assessment.id}/pdf/file`,
    {
      ...config(),
      responseType: "arraybuffer",
      headers: { Accept: "application/pdf" },
    },
  );
  const bytes = new Uint8Array(response.data);
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-")
    throw new Error("O arquivo recebido não é um PDF válido.");
  let directory: Directory;
  try {
    const selected = await Directory.pickDirectoryAsync();
    directory = new Directory(selected.uri);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (
      code === "ERR_FILE_PICKING_CANCELLED" ||
      code === "ERR_PICKER_CANCELLED"
    )
      return null;
    throw new Error(
      "Não foi possível acessar a pasta. Escolha um local onde seja permitido salvar arquivos.",
    );
  }
  const originalFilename = pdfFilename(
    assessment.customer.name,
    assessment.data.assessmentDate,
    assessment.version,
  );
  const names = new Set(directory.list().map((entry) => entry.name));
  let filename = originalFilename;
  for (let copy = 2; names.has(filename); copy++)
    filename = originalFilename.replace(/\.pdf$/, ` (${copy}).pdf`);
  const file = directory.createFile(filename, "application/pdf");
  try {
    file.write(bytes);
  } catch {
    try {
      if (file.exists) file.delete();
    } catch {
      /* Preserve the useful save error. */
    }
    throw new Error(
      "Não foi possível salvar o PDF. Verifique o espaço disponível e tente novamente.",
    );
  }
  return { filename, uri: file.uri };
}
