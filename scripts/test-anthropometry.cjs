/* global __dirname */
// Run with: node --test scripts/test-anthropometry.cjs
// TypeScript's installed compiler loads the pure module and injects API/native boundaries.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
function load(relative, mocks = {}) {
  const filename = path.join(root, relative);
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(root);
  const originalRequire = module.require.bind(module);
  module.require = (name) =>
    Object.hasOwn(mocks, name) ? mocks[name] : originalRequire(name);
  module._compile(output, filename);
  return module.exports;
}
const utils = load("utils/anthropometry.ts");
function point(id, value, methodVersion = "direct-measurement-v1") {
  return {
    assessmentId: id,
    version: 1,
    assessmentDate: `2026-0${id}-01`,
    value,
    methodVersion,
  };
}
function item(
  series,
  variation = {
    comparable: true,
    absolute: -4,
    absoluteUnit: "mm",
    reason: null,
  },
) {
  return {
    metric: "skinfolds.triceps",
    unit: "mm",
    series,
    summary: {
      assessmentCount: 3,
      measuredCount: 2,
      missingCount: 1,
      first: point(1, 10),
      latest: point(3, 6),
      variation,
    },
  };
}
test("all nine skinfolds and fifteen perimetry measurements match API identifiers", () => {
  assert.equal(utils.skinfolds.length, 9);
  assert.equal(utils.perimetry.length, 15);
  assert.equal(utils.perimetry.filter((m) => m.key.includes("hip")).length, 1);
  assert.ok(utils.skinfolds.find((m) => m.key === "skinfolds.midaxillary"));
  assert.ok(utils.skinfolds.find((m) => m.key === "skinfolds.calf"));
});
test("missing measurements remain null; zero is a valid number", () => {
  assert.equal(utils.measured(null), false);
  assert.equal(utils.measured(undefined), false);
  assert.equal(utils.measured(NaN), false);
  assert.equal(utils.measured(0), true);
  assert.equal(utils.number(null), "—");
});
test("a missing reading in another method group interrupts the chart line", () => {
  const data = item([
    { seriesKey: "known", points: [point(3, 6), point(1, 10)] },
    { seriesKey: "unknown", points: [point(2, null, null)] },
  ]);
  const points = utils.timeline(data);
  assert.deepEqual(
    points.map((p) => p.value),
    [10, null, 6],
  );
  assert.deepEqual(
    utils.chartSegments(points).map((s) => s.length),
    [1, 1],
  );
});
test("intermediate incompatible method prevents connecting first and last", () => {
  const points = utils.timeline(
    item([
      { seriesKey: "a", points: [point(1, 10), point(3, 6)] },
      { seriesKey: "b", points: [point(2, 8)] },
    ]),
  );
  assert.deepEqual(
    utils.chartSegments(points).map((s) => s.length),
    [1, 1, 1],
  );
});
test("same compatible method connects consecutive readings; unknown methods stay isolated", () => {
  assert.deepEqual(
    utils
      .chartSegments(
        utils.timeline(
          item([
            {
              seriesKey: "a",
              points: [point(1, 10), point(2, 8), point(3, 6)],
            },
          ]),
        ),
      )
      .map((s) => s.length),
    [3],
  );
  assert.deepEqual(
    utils
      .chartSegments(
        utils.timeline(
          item([
            { seriesKey: "a", points: [point(1, 10, null), point(2, 8, null)] },
          ]),
        ),
      )
      .map((s) => s.length),
    [1, 1],
  );
});
test("body-fat delta uses server comparison in percentage points and never invents comparisons", () => {
  assert.equal(
    utils.variation(
      item([], {
        comparable: true,
        absolute: -3.9,
        absoluteUnit: "percentage-points",
        reason: null,
      }),
    ),
    "-3,9 p.p.",
  );
  assert.equal(
    utils.variation(
      item([], {
        comparable: false,
        absolute: null,
        absoluteUnit: "mm",
        reason: "INSUFFICIENT_DATA",
      }),
    ),
    "—",
  );
  assert.equal(
    utils.variation(
      item([], {
        comparable: true,
        absolute: 0,
        absoluteUnit: "mm",
        reason: null,
      }),
    ),
    "0 mm",
  );
  assert.equal(
    utils.variation(
      item([], {
        comparable: true,
        absolute: 2,
        absoluteUnit: "mm",
        reason: null,
      }),
    ),
    "+2 mm",
  );
});
test("pagination merges method groups without mutating responses and timeline deduplicates", () => {
  const first = item([{ seriesKey: "a", points: [point(1, 10)] }]);
  const second = item([
    { seriesKey: "a", points: [point(1, 10), point(3, 6)] },
    { seriesKey: "b", points: [point(2, null)] },
  ]);
  const merged = utils.mergeEvolution([
    { items: [first] },
    { items: [second] },
  ]);
  assert.deepEqual(
    utils.timeline(merged[0]).map((p) => p.value),
    [10, null, 6],
  );
  assert.equal(first.series[0].points.length, 1);
  assert.equal(merged[0].summary, first.summary);
});
test("protocol label resolves exact historical catalog version; PDF filename is safe", () => {
  const protocol = { code: "guedes-1985", version: "historical" };
  assert.equal(
    utils.protocolName(protocol, {
      items: [{ ...protocol, name: "Nome histórico" }],
    }),
    "Nome histórico",
  );
  assert.equal(utils.protocolName(null), "Não informado");
  assert.equal(
    utils.pdfFilename("Josué / Cabral", "2026-12-09", 2),
    "avaliacao-antropometrica-josue-cabral-data-2026-12-09-v2.pdf",
  );
});
function service(mockApi, directory = {}) {
  let selectedDirectory;
  class MockDirectory {
    constructor() {
      return selectedDirectory;
    }
    static async pickDirectoryAsync() {
      selectedDirectory = await directory.pickDirectoryAsync();
      return { uri: "content://chosen-directory" };
    }
  }
  return load("services/anthropometry.service.ts", {
    "@/config/axios": { __esModule: true, default: mockApi },
    "@/utils/anthropometry": utils,
    "expo-file-system": { Directory: MockDirectory },
  });
}
test("evolution fetches every page and forwards last=2 and cancellation without customer selector", async () => {
  const calls = [],
    signal = new AbortController().signal;
  const api = {
    post: async (url, body, options) => {
      calls.push({ url, body, options });
      return {
        data: {
          items: [
            item([
              { seriesKey: "a", points: [point(body.page, 10 - body.page)] },
            ]),
          ],
          pagination: { totalPages: 2 },
        },
      };
    },
  };
  const result = await service(api).getEvolution(
    ["skinfolds.triceps"],
    2,
    signal,
  );
  assert.equal(calls.length, 2);
  assert.deepEqual(
    calls.map((c) => c.body.page),
    [1, 2],
  );
  assert.ok(
    calls.every(
      (c) =>
        c.url.endsWith("/me/evolution/batch") &&
        c.body.last === 2 &&
        !("customerId" in c.body) &&
        c.options.signal === signal,
    ),
  );
  assert.equal(utils.timeline(result[0]).length, 2);
});
test("Todas omits last, instead of misusing pageSize as a latest filter", async () => {
  let sent;
  await service({
    post: async (_, body) => {
      sent = body;
      return { data: { items: [], pagination: { totalPages: 0 } } };
    },
  }).getEvolution(["weightKg"]);
  assert.equal(Object.hasOwn(sent, "last"), false);
  assert.equal(sent.pageSize, 100);
});
const pdfFixture = {
  id: 8,
  version: 2,
  customer: { name: "Josué Cabral" },
  data: { assessmentDate: "2026-12-09" },
};
function pdfApi(calls = []) {
  return {
    get: async (url, config) => {
      calls.push({ url, config });
      return {
        data: url.endsWith("/file")
          ? new TextEncoder().encode("%PDF-1.7 test").buffer
          : { status: "ready", downloadPath: "https://untrusted.invalid/file" },
      };
    },
  };
}
test("PDF is saved directly in the selected directory through the authenticated API", async () => {
  const calls = [];
  let written = false;
  const directory = {
    pickDirectoryAsync: async () => ({
      list: () => [],
      createFile: (filename, mime) => {
        assert.equal(
          filename,
          "avaliacao-antropometrica-josue-cabral-data-2026-12-09-v2.pdf",
        );
        assert.equal(mime, "application/pdf");
        return {
          uri: "content://chosen/document.pdf",
          write: (bytes) => {
            assert.ok(bytes instanceof Uint8Array);
            written = true;
          },
        };
      },
    }),
  };
  const saved = await service(pdfApi(calls), directory).downloadAssessmentPdf(
    pdfFixture,
  );
  assert.equal(written, true);
  assert.equal(saved.uri, "content://chosen/document.pdf");
  assert.equal(calls[1].url, "/api/v2/anthropometry/me/assessments/8/pdf/file");
  assert.equal(calls[1].config.responseType, "arraybuffer");
});
test("PDF downloads preserve files with the same name", async () => {
  const original =
    "avaliacao-antropometrica-josue-cabral-data-2026-12-09-v2.pdf";
  const directory = {
    pickDirectoryAsync: async () => ({
      list: () => [
        { name: original },
        { name: original.replace(".pdf", " (2).pdf") },
      ],
      createFile: (filename) => ({ uri: filename, write() {} }),
    }),
  };
  const saved = await service(pdfApi(), directory).downloadAssessmentPdf(
    pdfFixture,
  );
  assert.equal(saved.filename, original.replace(".pdf", " (3).pdf"));
});
test("canceling the native folder picker does not save or report a download", async () => {
  for (const code of ["ERR_FILE_PICKING_CANCELLED", "ERR_PICKER_CANCELLED"]) {
    const saved = await service(pdfApi(), {
      pickDirectoryAsync: async () => {
        throw { code };
      },
    }).downloadAssessmentPdf(pdfFixture);
    assert.equal(saved, null);
  }
});
test("a failed write removes the incomplete PDF and returns a useful message", async () => {
  let deleted = false;
  const directory = {
    pickDirectoryAsync: async () => ({
      list: () => [],
      createFile: () => ({
        exists: true,
        write: () => {
          throw new Error("disk full");
        },
        delete: () => {
          deleted = true;
        },
      }),
    }),
  };
  await assert.rejects(
    () => service(pdfApi(), directory).downloadAssessmentPdf(pdfFixture),
    /Não foi possível salvar/,
  );
  assert.equal(deleted, true);
});
test("an invalid PDF is rejected before opening the folder picker", async () => {
  let opened = false;
  const api = {
    get: async (url) => ({
      data: url.endsWith("/file")
        ? new TextEncoder().encode("not a PDF").buffer
        : { status: "ready", downloadPath: "/file" },
    }),
  };
  await assert.rejects(
    () =>
      service(api, {
        pickDirectoryAsync: async () => {
          opened = true;
        },
      }).downloadAssessmentPdf(pdfFixture),
    /PDF válido/,
  );
  assert.equal(opened, false);
});
test("pending PDF produces a useful message without requesting a file", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      service({
        get: async () => {
          calls++;
          return { data: { status: "pending" } };
        },
      }).downloadAssessmentPdf({ id: 8 }),
    /ainda não está disponível/,
  );
  assert.equal(calls, 1);
});
test("menu availability is scoped to the authenticated student and published assessment", () => {
  let session = { user: { id: 2 } },
    data = null,
    captured;
  const { useLatestAnthropometry } = load("hooks/useAnthropometry.ts", {
    "@/contexts/Authentication": {
      useSession: () => ({ session, isLoading: false }),
    },
    "@/services/anthropometry.service": { getLatestAssessment() {} },
    "@tanstack/react-query": {
      useQuery: (options) => {
        captured = options;
        return { data, refetch() {} };
      },
    },
    "expo-router": { useFocusEffect() {} },
    react: { useCallback: (fn) => fn },
  });
  assert.equal(useLatestAnthropometry().hasAssessment, false);
  data = { status: "draft" };
  assert.equal(useLatestAnthropometry().hasAssessment, false);
  data = { status: "published" };
  assert.equal(useLatestAnthropometry().hasAssessment, true);
  assert.deepEqual(captured.queryKey, ["anthropometry", 2, "latest"]);
  session = null;
  assert.equal(useLatestAnthropometry().hasAssessment, false);
  assert.equal(captured.enabled, false);
});
test("tabs navigate from history to an earlier summary, individual evolution and latest summary", () => {
  const React = require("react");
  const slots = [];
  let cursor = 0;
  const latestAssessment = {
    id: 3,
    version: 1,
    status: "published",
    data: { assessmentDate: "2026-03-01" },
    customer: { name: "Teste" },
  };
  const oldAssessment = { ...latestAssessment, id: 2 };
  const oldHistory = {
    id: 2,
    version: 1,
    status: "published",
    assessmentDate: "2026-02-01",
    results: {},
    weightKg: 70,
    protocol: null,
  };
  const mockedReact = {
    ...React,
    useState: (initial) => {
      const slot = cursor++;
      if (!(slot in slots)) slots[slot] = initial;
      return [
        slots[slot],
        (next) => {
          slots[slot] = typeof next === "function" ? next(slots[slot]) : next;
        },
      ];
    },
    useRef: () => ({ current: { scrollTo() {} } }),
  };
  const module = load("app/anthropometry/index.tsx", {
    react: mockedReact,
    "react-native": Object.fromEntries(
      [
        "Pressable",
        "RefreshControl",
        "ScrollView",
        "StatusBar",
        "Text",
        "View",
      ].map((k) => [k, k]),
    ),
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@/components/header": { __esModule: true, default: "Header" },
    "@/components/anthropometry/assessment-summary": {
      __esModule: true,
      default: "AssessmentSummary",
    },
    "@/components/anthropometry/evolution-panel": {
      __esModule: true,
      default: "EvolutionPanel",
    },
    "@/components/anthropometry/ui": {
      Action: "Action",
      Card: "Card",
      State: "State",
      styles: {},
    },
    "@/hooks/useAnthropometry": {
      useLatestAnthropometry: () => ({
        customerId: 2,
        hasAssessment: true,
        data: latestAssessment,
      }),
    },
    "@/services/anthropometry.service": {},
    "@/utils/anthropometry": utils,
    "@tanstack/react-query": {
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
      useQuery: (options) =>
        options.queryKey[2] === "detail"
          ? { data: oldAssessment }
          : { data: { items: [] } },
      useInfiniteQuery: () => ({ data: { pages: [{ items: [oldHistory] }] } }),
    },
    "expo-router": { Redirect: "Redirect" },
  });
  const render = () => {
    cursor = 0;
    return module.default();
  };
  function all(element) {
    if (!element || typeof element !== "object") return [];
    if (Array.isArray(element)) return element.flatMap(all);
    return [element, ...all(element.props?.children)];
  }
  let tree = render();
  all(tree)
    .find(
      (e) =>
        e.type === "Pressable" &&
        e.props.children?.props?.children === "Histórico",
    )
    .props.onPress();
  tree = render();
  all(tree)
    .find((e) => e.props?.accessibilityLabel === "Ver avaliação de 01/02/2026")
    .props.onPress();
  tree = render();
  let summary = all(tree).find((e) => e.type === "AssessmentSummary");
  assert.equal(summary.props.previous, true);
  assert.equal(summary.props.assessment.id, 2);
  summary.props.onMetric("skinfolds.calf");
  tree = render();
  assert.equal(
    all(tree).find((e) => e.type === "EvolutionPanel").props.metricKey,
    "skinfolds.calf",
  );
  all(tree)
    .find(
      (e) =>
        e.type === "Pressable" &&
        e.props.children?.props?.children === "Resumo",
    )
    .props.onPress();
  tree = render();
  summary = all(tree).find((e) => e.type === "AssessmentSummary");
  assert.equal(summary.props.previous, false);
  assert.equal(summary.props.assessment.id, 3);
});

test("indicator labels explain API classifications without classifying body fat or missing results", () => {
  const ready = (code, label) => ({
    status: "ready",
    value: 0.49,
    classification: { code, label },
  });
  assert.equal(
    utils.indicatorClassification("bmi", ready("normal", "Peso normal")),
    "Peso normal",
  );
  assert.equal(
    utils.indicatorClassification(
      "waistHeightRatio",
      ready("lower-risk", "Menor risco"),
    ),
    "Baixo risco",
  );
  assert.equal(
    utils.indicatorClassification(
      "waistHipRatio",
      ready("moderate", "Moderado"),
    ),
    "Risco moderado",
  );
  assert.equal(
    utils.indicatorClassification("waistHipRatio", ready("low", "Baixo")),
    "Baixo risco",
  );
  assert.equal(
    utils.indicatorClassification(
      "waistHeightRatio",
      ready("attention", "Atenção"),
    ),
    "Risco aumentado",
  );
  assert.equal(
    utils.indicatorClassification("bodyFatPercentage", ready("low", "Baixo")),
    null,
  );
  assert.equal(
    utils.indicatorClassification("bmi", {
      ...ready("normal", "Peso normal"),
      status: "missing-input",
    }),
    null,
  );
  assert.equal(
    utils.indicatorClassification("bmi", {
      ...ready("normal", "Peso normal"),
      value: null,
    }),
    null,
  );
  assert.equal(
    utils.indicatorClassification("bmi", {
      status: "ready",
      value: 24.75,
      classification: null,
    }),
    null,
  );
});

test("every existing RCE and RCQ risk category explicitly says risco without changing stored data", () => {
  for (const [metric, code, label, expected] of [
    ["waistHeightRatio", "lower-risk", "Menor risco", "Baixo risco"],
    ["waistHeightRatio", "attention", "Atenção", "Risco aumentado"],
    ["waistHipRatio", "low", "Baixo", "Baixo risco"],
    ["waistHipRatio", "moderate", "Moderado", "Risco moderado"],
    ["waistHipRatio", "high", "Alto", "Alto risco"],
    ["waistHipRatio", "very-high", "Muito alto", "Risco muito elevado"],
  ]) {
    const result = {
      status: "ready",
      value: 0.8,
      classification: { code, label },
    };
    const before = JSON.stringify(result);
    assert.equal(utils.indicatorClassification(metric, result), expected);
    assert.equal(JSON.stringify(result), before);
  }
});
