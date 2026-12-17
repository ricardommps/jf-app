/* global __dirname */
// Run: node --test scripts/test-garmin.cjs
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
      esModuleInterop: true,
    },
  }).outputText;
  const module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(root);
  const original = module.require.bind(module);
  module.require = (name) =>
    Object.hasOwn(mocks, name) ? mocks[name] : original(name);
  module._compile(output, filename);
  return module.exports;
}
const utils = load("utils/garmin.ts");
const state = "x".repeat(43);
const authUrl = `https://connect.garmin.com/oauth2Confirm?response_type=code&client_id=test&state=${state}&code_challenge=${state}&code_challenge_method=S256`;
const status = {
  configured: true,
  connected: true,
  status: "connected",
  permissions: ["ACTIVITY_EXPORT", "WORKOUT_IMPORT"],
  canImportActivities: true,
  canExportWorkouts: true,
  connectedAt: "2026-12-16T12:00:00.000Z",
  updatedAt: "2026-12-16T12:00:00.000Z",
};
const disconnected = {
  ...status,
  connected: false,
  status: "disconnected",
  permissions: [],
  canImportActivities: false,
  canExportWorkouts: false,
  connectedAt: null,
  updatedAt: null,
};

function flow(browserResult, apiStatus = status, options = {}) {
  const calls = [];
  const module = load("services/garmin-authorization.ts", {
    "@/utils/garmin": utils,
    "@/services/garmin.service": {
      getGarminConnectUrl: async () => {
        calls.push("connect");
        return { url: authUrl };
      },
      getGarminStatus: async () => {
        calls.push("status");
        if (options.statusFailure)
          throw new utils.GarminConnectionError("connection_failed");
        return apiStatus;
      },
    },
    "expo-web-browser": {
      openAuthSessionAsync: async (url, callback) => {
        calls.push({ url, callback });
        if (options.browserError) throw new Error("PRIVATE_BROWSER_ERROR");
        if (options.onBrowser) options.onBrowser();
        return browserResult;
      },
    },
  });
  return { ...module, calls };
}

function apiService(api) {
  return load("services/garmin.service.ts", {
    "@/config/axios": api,
    "@/utils/garmin": utils,
  });
}

test("opens only the Garmin authorization URL with PKCE", () => {
  assert.equal(utils.validateGarminAuthorizationUrl(authUrl), authUrl);
  for (const url of [
    authUrl.replace("https:", "http:"),
    authUrl.replace("connect.garmin.com", "connect.garmin.com.evil.test"),
    authUrl.replace("S256", "plain"),
    authUrl + "&client_secret=private",
    "https://evil.test/auth",
  ])
    assert.throws(() => utils.validateGarminAuthorizationUrl(url));
});

test("accepts only the app Garmin return route and explicit provider", () => {
  assert.equal(
    utils.parseGarminReturn("jfapp:///garmin?provider=garmin&connected=true")
      .connected,
    true,
  );
  assert.equal(
    utils.parseGarminReturn("jfapp://garmin?provider=garmin&connected=false")
      .connected,
    false,
  );
  for (const url of [
    "https://evil.test/garmin?provider=garmin",
    "jfapp:///strava-success?provider=garmin",
    "jfapp:///garmin?provider=other",
  ])
    assert.throws(() => utils.parseGarminReturn(url));
});

test("verifies callback success using fresh API state", async () => {
  const testFlow = flow({
    type: "success",
    url: "jfapp:///garmin?provider=garmin&connected=true",
  });
  const result = await testFlow.authorizeGarmin(() => true);
  assert.equal(result.outcome, "connected");
  assert.deepEqual(result.status, status);
  assert.deepEqual(testFlow.calls, [
    "connect",
    { url: authUrl, callback: "jfapp:///garmin" },
    "status",
  ]);
});

test("forged success cannot mark a disconnected account as connected", async () => {
  const testFlow = flow(
    { type: "success", url: "jfapp:///garmin?provider=garmin&connected=true" },
    disconnected,
  );
  assert.equal(
    (await testFlow.authorizeGarmin(() => true)).outcome,
    "not_connected",
  );
});

test("a status failure cannot fall back to the callback success claim", async () => {
  const testFlow = flow(
    { type: "success", url: "jfapp:///garmin?provider=garmin&connected=true" },
    status,
    { statusFailure: true },
  );
  await assert.rejects(testFlow.authorizeGarmin(() => true));
});

test("denial keeps the existing connection state but reports the refused attempt", async () => {
  const testFlow = flow({
    type: "success",
    url: "jfapp:///garmin?provider=garmin&connected=false&reason=access_denied",
  });
  const result = await testFlow.authorizeGarmin(() => true);
  assert.equal(result.outcome, "not_connected");
  assert.equal(result.reason, "access_denied");
  assert.equal(result.status.connected, true);
});

for (const type of ["cancel", "dismiss"]) {
  test(`browser ${type} is neutral and preserves server connection state`, async () => {
    const testFlow = flow({ type });
    const result = await testFlow.authorizeGarmin(() => true);
    assert.equal(result.outcome, "cancelled");
    assert.equal(result.status.connected, true);
  });
}

test("rejects an unexpected return URL without requesting or accepting status", async () => {
  const testFlow = flow({
    type: "success",
    url: "jfapp:///other?connected=true",
  });
  await assert.rejects(testFlow.authorizeGarmin(() => true));
  assert.equal(testFlow.calls.includes("status"), false);
});

test("signing out or changing account during authorization prevents reading another student's state", async () => {
  let current = true;
  const testFlow = flow(
    { type: "success", url: "jfapp:///garmin?provider=garmin&connected=true" },
    status,
    {
      onBrowser: () => {
        current = false;
      },
    },
  );
  await assert.rejects(
    testFlow.authorizeGarmin(() => current),
    (error) => error.code === "session_changed",
  );
  assert.equal(testFlow.calls.includes("status"), false);
});

test("does not start an authorization when the student is no longer authenticated", async () => {
  const testFlow = flow({ type: "cancel" });
  await assert.rejects(testFlow.authorizeGarmin(() => false));
  assert.deepEqual(testFlow.calls, []);
});

test("connect uses POST without client identifiers, secrets, redirect URI or customer body", async () => {
  const calls = [];
  const service = apiService({
    post: async (...args) => {
      calls.push(args);
      return {
        data: {
          url: authUrl,
          expiresAt: new Date(Date.now() + 600000).toISOString(),
        },
      };
    },
  });
  assert.equal((await service.getGarminConnectUrl()).url, authUrl);
  assert.equal(calls[0][0], "/api/v2/garmin/connect");
  assert.equal(calls[0][1], undefined);
  assert.equal(calls[0][2].skipNetworkErrorHandler, true);
});

test("expired authorization responses are rejected before opening the browser", async () => {
  const service = apiService({
    post: async () => ({
      data: { url: authUrl, expiresAt: "2000-01-01T00:00:00.000Z" },
    }),
  });
  await assert.rejects(
    service.getGarminConnectUrl(),
    (error) => error.code === "invalid_response",
  );
});

test("status response is validated and never exposes undocumented tokens", async () => {
  const service = apiService({
    get: async () => ({ data: { ...status, access_token: "PRIVATE" } }),
  });
  assert.equal((await service.getGarminStatus()).connected, true);
  assert.equal("access_token" in (await service.getGarminStatus()), false);
  await assert.rejects(
    apiService({
      get: async () => ({ data: { connected: true } }),
    }).getGarminStatus(),
  );
});

test("temporary backend errors are sanitized without leaking provider details", async () => {
  const service = apiService({
    get: async () => {
      throw {
        response: { status: 503, data: { secret: "PRIVATE" } },
        config: { headers: { Authorization: "PRIVATE" } },
      };
    },
  });
  await assert.rejects(
    service.getGarminStatus(),
    (error) =>
      error.code === "unavailable" && !error.message.includes("PRIVATE"),
  );
});

test("disconnect preserves remoteRevoked=false for instructions to finish revocation", async () => {
  let endpoint;
  const service = apiService({
    delete: async (url) => {
      endpoint = url;
      return { data: { connected: false, remoteRevoked: false } };
    },
  });
  assert.deepEqual(await service.disconnectGarmin(), {
    connected: false,
    remoteRevoked: false,
  });
  assert.equal(endpoint, "/api/v2/garmin/disconnect");
});

test("refresh returns fresh permissions without any Garmin tokens", async () => {
  let endpoint;
  const service = apiService({
    post: async (url) => {
      endpoint = url;
      return { data: disconnected };
    },
  });
  assert.equal((await service.refreshGarminStatus()).canExportWorkouts, false);
  assert.equal(endpoint, "/api/v2/garmin/refresh");
});

test("Garmin API, provider and OAuth return URLs are excluded from telemetry", () => {
  for (const url of [
    "/api/v2/garmin/connect",
    "https://jf-app-api.vercel.app/api/v2/garmin/status",
    authUrl,
    "https://apis.garmin.com/partner-gateway/rest/user/id",
    "jfapp:///garmin?provider=garmin&connected=true",
  ])
    assert.equal(utils.isGarminSensitiveUrl(url), true);
  assert.equal(utils.isGarminSensitiveUrl("/api/v2/strava/status"), false);
  assert.equal(utils.isGarminSensitiveUrl(undefined), false);
});
