/* global __dirname */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module"),
  ts = require("typescript");
const root = path.resolve(__dirname, "..");
function load(relative, mocks = {}) {
  const file = path.join(root, relative),
    module = new Module(file);
  module.filename = file;
  module.paths = Module._nodeModulePaths(root);
  const original = module.require.bind(module);
  module.require = (name) =>
    Object.hasOwn(mocks, name) ? mocks[name] : original(name);
  module._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  return module.exports;
}
const utils = load("utils/garmin-activity.ts"),
  types = load("types/garmin-activity.ts"),
  nav = load("utils/garmin-share-navigation.ts");
const id = "aaaaaaaa-1111-4111-8111-111111111111";
const metrics = Object.fromEntries(
  [
    "distanceMeters",
    "timerSeconds",
    "elapsedSeconds",
    "movingSeconds",
    "paceSecondsPerKm",
    "averageHeartRate",
    "maxHeartRate",
    "ascentMeters",
    "averageCadence",
    "calories",
    "startLatitude",
    "startLongitude",
  ].map((k) => [k, null]),
);
const activity = {
  id,
  providerActivityId: "12345678901",
  name: "Synthetic run",
  type: "RUNNING",
  startedAt: "2026-12-16T10:00:00.000Z",
  date: "2026-12-16",
  deviceName: "Synthetic watch",
  attribution: "Garmin Synthetic watch",
  metrics,
  recordedRpe: null,
  workoutFeel: null,
  fileStatus: "not_received",
  ready: true,
  prefill: {
    distanceInMeters: null,
    durationInSeconds: null,
    paceInSeconds: null,
    rpe: null,
    executionDay: "2026-12-16T10:00:00.000Z",
    link: "https://connect.garmin.com/modern/activity/12345678901",
    comments: null,
  },
};
const today = {
  id,
  source: "workouts",
  title: "Synthetic workout",
  date: "2026-12-16",
  overdue: false,
};
const candidates = {
  items: [today],
  total: 1,
  sameDayCount: 1,
  overdueCount: 0,
  autoSelect: today,
  page: 1,
  pageSize: 30,
};
function service(response, fail) {
  const calls = [];
  const api = {
    post: async (...args) => {
      calls.push(["post", ...args]);
      if (fail) throw fail;
      return { data: response };
    },
    get: async (...args) => {
      calls.push(["get", ...args]);
      if (fail) throw fail;
      return { data: response };
    },
  };
  return {
    calls,
    ...load("services/garmin-activities.service.ts", {
      "@/config/axios": { default: api, __esModule: true },
      "@/types/garmin-activity": types,
      "@/utils/garmin-activity": utils,
    }),
  };
}
test("shared text is normalized and share credentials never reach the API", async () => {
  const s = service({ status: "pending_sync", retryAfterSeconds: 10 });
  await s.resolveGarminActivity(
    "Veja minha corrida! https://connect.garmin.com/modern/activity/12345678901?share_unique_id=private",
  );
  assert.deepEqual(s.calls[0].slice(0, 3), [
    "post",
    "/api/v2/garmin/activities/resolve",
    { sharedText: activity.prefill.link },
  ]);
  assert.equal(JSON.stringify(s.calls).includes("private"), false);
});
test("ambiguous and unsafe shared URLs are rejected before network access", async () => {
  for (const link of [
    "http://connect.garmin.com/modern/activity/12",
    "https://connect.garmin.com.evil.com/modern/activity/12",
    "https://127.0.0.1/modern/activity/12",
    "https://connect.garmin.com/modern/activity/12 https://connect.garmin.com/modern/activity/13",
  ]) {
    const s = service({});
    await assert.rejects(s.resolveGarminActivity(link));
    assert.equal(s.calls.length, 0);
  }
});
test("the backend contract preserves missing measures and distinguishes zero from missing RPE", () => {
  const parsed = types.garminResolveSchema.parse({
    status: "ready",
    activity,
    candidates,
  });
  assert.equal(parsed.activity.prefill.rpe, null);
  assert.equal(parsed.activity.metrics.distanceMeters, null);
  assert.equal(
    types.garminActivitySchema.parse({
      ...activity,
      recordedRpe: 0,
      prefill: { ...activity.prefill, rpe: 0 },
    }).prefill.rpe,
    0,
  );
  assert.equal(
    types.garminActivitySchema.parse({
      ...activity,
      recordedRpe: 6.5,
      workoutFeel: 80,
    }).recordedRpe,
    6.5,
  );
});
test("only a single same-day candidate can be selected automatically", () => {
  assert.equal(utils.canAutoSelect(candidates), true);
  assert.equal(
    utils.canAutoSelect({ ...candidates, total: 2, overdueCount: 1 }),
    false,
  );
  assert.equal(
    utils.canAutoSelect({
      ...candidates,
      sameDayCount: 0,
      autoSelect: { ...today, overdue: true },
    }),
    false,
  );
  assert.equal(
    utils.canAutoSelect({ ...candidates, total: 0, autoSelect: null }),
    false,
  );
});
test("dates near midnight and overdue dates are displayed without UTC date shifts", () => {
  assert.equal(utils.formatGarminDate("2026-12-31"), "31/12/2026");
  assert.equal(utils.formatGarminDate("2027-01-01"), "01/01/2027");
  assert.equal(utils.formatGarminDate(null), "Data não informada");
});
test("navigation includes only identifiers and workout labels, never Garmin measures or share tokens", () => {
  const params = utils.candidateToFinishParams(id, today);
  assert.deepEqual(params, {
    id,
    outdoor: "true",
    garminActivityId: id,
    workoutSource: "workouts",
    title: today.title,
  });
});
const values = {
  rpe: 6.5,
  comments: "Synthetic note",
  distanceInMeters: 1000,
  durationInSeconds: 2230,
  paceInSeconds: 343,
};
test("untouched pickers preserve the original Garmin precision and PSE", () => {
  assert.deepEqual(
    utils.garminFinalizationPayload(id, "workouts", activity, values, {}),
    {
      workoutId: id,
      workoutSource: "workouts",
      comments: values.comments,
      outdoor: true,
    },
  );
});
test("edited form values convert legacy km*100 and MMSS to canonical API units", () => {
  assert.deepEqual(
    utils.garminFinalizationPayload(id, "workouts", activity, values, {
      rpe: true,
      distanceInMeters: true,
      durationInSeconds: true,
      paceInSeconds: true,
    }),
    {
      workoutId: id,
      workoutSource: "workouts",
      comments: values.comments,
      outdoor: true,
      rpe: 6.5,
      distanceMeters: 10000,
      timerSeconds: 2230,
      paceSecondsPerKm: 223,
    },
  );
});
test("explicit clearing and zero remain distinct, including a clear before the FIT arrives", () => {
  const base = {
    ...values,
    rpe: null,
    distanceInMeters: null,
    durationInSeconds: null,
    paceInSeconds: null,
  };
  const p = utils.garminFinalizationPayload(id, "workouts", activity, base, {
    rpe: true,
    distanceInMeters: true,
    durationInSeconds: true,
    paceInSeconds: true,
  });
  assert.equal(p.rpe, null);
  assert.equal(p.distanceMeters, null);
  assert.equal(p.timerSeconds, null);
  assert.equal(p.paceSecondsPerKm, null);
  assert.equal(
    utils.garminFinalizationPayload(
      id,
      "workouts",
      activity,
      { ...base, rpe: 0 },
      { rpe: true },
    ).rpe,
    0,
  );
});
test("candidate pagination is sent to the server and does not send customer identifiers", async () => {
  const s = service({ ...candidates, page: 2 });
  await s.getGarminCandidates(id, 2);
  assert.deepEqual(s.calls[0][2].params, { page: 2, pageSize: 30 });
});
test("finalization uses the dedicated Garmin endpoint and recognizes idempotent replies", async () => {
  const s = service({ finishedId: 12, alreadyFinalized: true });
  const payload = { workoutId: "12", workoutSource: "workout", rpe: null };
  assert.equal(
    (await s.finalizeGarminActivity(id, payload)).alreadyFinalized,
    true,
  );
  assert.deepEqual(s.calls[0].slice(0, 3), [
    "post",
    `/api/v2/garmin/activities/${id}/finalize`,
    payload,
  ]);
});
test("malformed API responses never populate the form", async () => {
  const s = service({ ...activity, recordedRpe: 70 });
  await assert.rejects(
    s.getGarminActivity(id),
    (e) => e.code === "invalid_response",
  );
});
test("API errors are sanitized without provider data or Axios request payloads", async () => {
  for (const [status, code] of [
    [409, "conflict"],
    [403, "session_changed"],
    [404, "not_found"],
    [503, "unavailable"],
    [500, "network"],
  ]) {
    const s = service(null, {
      response: { status, data: { message: "sensitive Garmin data" } },
      config: { data: { secret: "private" } },
    });
    await assert.rejects(s.getGarminActivity(id), (e) => {
      assert.equal(e.code, code);
      assert.equal(JSON.stringify(e).includes("sensitive"), false);
      assert.equal(JSON.stringify(e).includes("private"), false);
      return true;
    });
  }
});
const base = {
  pendingKey: 1,
  loading: false,
  authenticated: true,
  inAuth: false,
  pathname: "/",
  navigatedKey: 0,
  enteredKey: 0,
};
test("cold share waits for session hydration and login redirect before navigation", () => {
  assert.equal(nav.garminShareNavigation({ ...base, loading: true }), "wait");
  assert.equal(
    nav.garminShareNavigation({ ...base, authenticated: false }),
    "login",
  );
  assert.equal(
    nav.garminShareNavigation({ ...base, authenticated: false, inAuth: true }),
    "wait",
  );
  assert.equal(nav.garminShareNavigation({ ...base, inAuth: true }), "wait");
  assert.equal(nav.garminShareNavigation(base), "open");
});
test("an in-flight navigation does not clear the pending share before the screen is entered", () => {
  assert.equal(nav.garminShareNavigation({ ...base, navigatedKey: 1 }), "wait");
  assert.equal(
    nav.garminShareNavigation({
      ...base,
      navigatedKey: 1,
      pathname: "/garmin/activity",
    }),
    "entered",
  );
});
test("connection and finishing preserve the pending share, while leaving the flow clears it", () => {
  for (const pathname of [
    "/garmin",
    "/garmin/activity",
    "/workout/runner-finish",
  ])
    assert.equal(
      nav.garminShareNavigation({
        ...base,
        navigatedKey: 1,
        enteredKey: 1,
        pathname,
      }),
      "entered",
    );
  assert.equal(
    nav.garminShareNavigation({ ...base, navigatedKey: 1, enteredKey: 1 }),
    "clear",
  );
  assert.equal(
    nav.garminShareNavigation({
      ...base,
      pendingKey: 2,
      navigatedKey: 1,
      enteredKey: 1,
    }),
    "open",
  );
});

test("native iOS transport opens the real activity route without changing OAuth routes", () => {
  const intent = load("app/+native-intent.tsx");
  assert.equal(
    intent.redirectSystemPath({
      path: "jfapp://dataUrl=synthetic-share-key",
      initial: true,
    }),
    "/garmin/activity",
  );
  const oauth = "jfapp:///garmin?provider=garmin&connected=true";
  assert.equal(
    intent.redirectSystemPath({ path: oauth, initial: false }),
    oauth,
  );
});
test("editing Garmin data marks the request private and excludes payloads from Sentry", async () => {
  const calls = [],
    captured = [];
  const finish = load("services/finished.service.ts", {
    "@/config/axios": {
      default: {
        put: async (...args) => {
          calls.push(args);
          throw new Error("synthetic request failure");
        },
      },
      __esModule: true,
    },
    "@sentry/react-native": {
      captureException: (...args) => captured.push(args),
    },
  });
  await assert.rejects(
    finish.updateFinished("12", {
      source: "garmin",
      rpe: 6.5,
      distanceInMeters: 1000,
    }),
  );
  assert.equal(calls[0][2].sensitiveData, true);
  assert.equal(calls[0][2].skipNetworkErrorHandler, true);
  assert.equal(captured.length, 0);
});

test("cold Android share is read only after listeners are registered, including synchronous native delivery", () => {
  const { startIncomingShareReceiver } = load(
    "services/incoming-share-receiver.ts",
  );
  const handlers = {},
    calls = [],
    received = [];
  const native = {
    addListener: (name, handler) => {
      handlers[name] = handler;
      calls.push(name);
      return {
        remove() {
          delete handlers[name];
        },
      };
    },
    getShareIntent: () => {
      calls.push("read");
      handlers.onChange({ value: { text: "synthetic" } });
    },
    clearShareIntent: () => {
      calls.push("clear");
    },
  };
  const receiver = startIncomingShareReceiver({
    module: native,
    platform: "android",
    initialURL: async () => null,
    onURL: () => ({ remove() {} }),
    onActive: () => ({ remove() {} }),
    decode: (value) => ({
      text: value.text,
      webUrl: null,
      files: null,
      type: "text",
    }),
    receive: (value) => received.push(value),
    error: () => assert.fail("unexpected error"),
  });
  assert.deepEqual(calls.slice(0, 3), ["onChange", "onError", "read"]);
  assert.equal(received.length, 1);
  receiver.consume();
  handlers.onChange({ value: { text: "synthetic" } });
  assert.equal(received.length, 1);
  receiver.finish();
  handlers.onChange({ value: { text: "synthetic" } });
  assert.equal(received.length, 2);
  receiver.dispose();
  assert.equal(handlers.onChange, undefined);
});
test("warm Android delivery survives foreground refresh without duplicating the same share", () => {
  const { startIncomingShareReceiver } = load(
    "services/incoming-share-receiver.ts",
  );
  const handlers = {},
    received = [];
  let foreground,
    reads = 0;
  const native = {
    addListener: (name, fn) => {
      handlers[name] = fn;
      return { remove() {} };
    },
    getShareIntent: () => {
      reads++;
      if (reads > 1) handlers.onChange({ value: { text: "same share" } });
    },
    clearShareIntent: () => {},
  };
  const receiver = startIncomingShareReceiver({
    module: native,
    platform: "android",
    initialURL: async () => null,
    onURL: () => ({ remove() {} }),
    onActive: (handler) => {
      foreground = handler;
      return { remove() {} };
    },
    decode: (value) => ({
      text: value.text,
      webUrl: null,
      files: null,
      type: "text",
    }),
    receive: (value) => received.push(value),
    error: () => assert.fail("unexpected error"),
  });
  handlers.onChange({ value: { text: "same share" } });
  foreground();
  assert.equal(received.length, 1);
  receiver.dispose();
});
test("Android launch plugin preserves both cold and warm text and normalizes CharSequence before React handles it", () => {
  const { patchGarminShareLaunch } = load("plugins/garmin-share-launch.js", {
    "@expo/config-plugins": { withMainActivity() {} },
  });
  const source =
    "package com.test\nimport android.os.Bundle\nclass MainActivity {\n override fun onCreate(savedInstanceState: Bundle?) {\n super.onCreate(null)\n }\n}\n";
  const patched = patchGarminShareLaunch(source);
  assert.ok(
    patched.includes("getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()"),
  );
  assert.ok(patched.includes("ExpoShareIntentSingleton.intent = incoming"));
  assert.ok(patched.includes("override fun onNewIntent(intent: Intent)"));
  assert.ok(
    patched.indexOf("preserveGarminShareIntent(intent)") <
      patched.indexOf("super.onCreate(null)"),
  );
  assert.equal(patchGarminShareLaunch(patched), patched);
});


test("restoring an authenticated session routes an incoming share to Garmin instead of overwriting it with Home",()=>{
 assert.equal(nav.authenticatedShareDestination(true),"/garmin/activity");
 assert.equal(nav.authenticatedShareDestination(false),"/(tabs)/(home)");
 assert.equal(nav.garminShareNavigation({...base,pathname:"/garmin/activity",navigatedKey:0,enteredKey:0}),"entered");
});


test("actual authentication layout preserves the share during session restoration and does not redirect it to Home",()=>{
 for (const state of [{pending:{key:1},incoming:false},{pending:null,incoming:true},{pending:null,incoming:false}]) {
  const layout=load("app/(auth)/_layout.tsx",{
   "@/contexts/Authentication":{useSession:()=>({session:{user:{id:9001}},isLoading:false})},
   "@/contexts/GarminShareContext":{useGarminShare:()=>({pending:state.pending})},
   "@/contexts/IncomingShareContext":{useIncomingShare:()=>({isHandlingShare:state.incoming})},
   "@/utils/garmin-share-navigation":nav,
   "expo-router":{Redirect:()=>null,Stack:()=>null},
   "@/components/auth/AuthCheck":{default:()=>null,__esModule:true},
  });
  assert.equal(layout.default().props.href,state.pending||state.incoming?"/garmin/activity":"/(tabs)/(home)");
 }
});
