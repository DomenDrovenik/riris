import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createApiClient } from "../src/api-client.js";
import { loadConfig } from "../src/config.js";
import { RULES_URI } from "../src/resources.js";
import { createServer } from "../src/server.js";

const API_URL = "http://backend.test";

// Žeton z vlogo ADMIN (podpis ni pomemben, strežnik ga le dekodira).
const fakeToken = (n = 1) =>
  [
    "eyJhbGciOiJIUzI1NiJ9",
    Buffer.from(JSON.stringify({ id: 99, role: "ADMIN", n })).toString("base64url"),
    "podpis",
  ].join(".");

const json = (status, data) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
});

const sampleRequest = (overrides = {}) => ({
  id: 7,
  title: "Pralni stroj ne ožema",
  description: "Boben se ne vrti.",
  appliance_type: "WASHING_MACHINE",
  brand: "Gorenje",
  model: "WNEI84",
  status: "NEW",
  created_at: "2026-12-08T10:00:00.000Z",
  customer_id: 3,
  technician_id: null,
  ...overrides,
});

// Lažni backend: odgovori se izberejo po metodi in poti, vsi klici se zabeležijo.
const createFakeBackend = (routes) => {
  const calls = [];
  let logins = 0;

  const fetchImpl = async (url, options) => {
    const path = url.replace(API_URL, "");
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ method: options.method, path, body, auth: options.headers.Authorization });

    if (path === "/api/auth/login") {
      logins += 1;
      return json(200, { message: "Uporabnik obstaja.", token: fakeToken(logins) });
    }

    const handler = routes[`${options.method} ${path}`];
    return handler ? handler(body, calls) : json(404, { message: "Ni najdeno." });
  };

  return { fetchImpl, calls, logins: () => logins };
};

const connect = async (routes, credentials = { email: "agent@test.si", password: "geslo123" }) => {
  const backend = createFakeBackend(routes);
  const api = createApiClient({ apiUrl: API_URL, ...credentials, fetchImpl: backend.fetchImpl });
  const server = createServer(api);
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  return { client, backend };
};

const resultData = (result) => JSON.parse(result.content[0].text);

describe("MCP strežnik ServisDesk", () => {
  it("ponudi 5 orodij z opisi in shemami ter vir s pravili", async () => {
    const { client } = await connect({});

    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      "assign_request",
      "close_request",
      "get_request",
      "list_requests",
      "list_technicians",
    ]);

    for (const tool of tools) {
      assert.ok(tool.description.length > 20, `${tool.name} nima opisa`);
      assert.equal(tool.inputSchema.type, "object");
    }

    const listRequests = tools.find((tool) => tool.name === "list_requests");
    assert.deepEqual(listRequests.inputSchema.properties.status.enum, [
      "NEW",
      "ASSIGNED",
      "IN_PROGRESS",
      "RESOLVED",
      "CLOSED",
    ]);

    const { resources } = await client.listResources();
    assert.deepEqual(resources.map((resource) => resource.uri), [RULES_URI]);

    const { contents } = await client.readResource({ uri: RULES_URI });
    assert.match(contents[0].text, /RESOLVED → CLOSED/);
  });

  it("list_requests se prijavi in filtrira po statusu prek API-ja", async () => {
    const { client, backend } = await connect({
      "GET /api/requests?status=NEW": () => json(200, { requests: [sampleRequest()] }),
    });

    const result = await client.callTool({ name: "list_requests", arguments: { status: "NEW" } });

    assert.equal(result.isError, undefined);
    assert.deepEqual(resultData(result).requests.map((request) => request.id), [7]);
    assert.equal(backend.calls[0].path, "/api/auth/login");
    assert.equal(backend.calls[1].path, "/api/requests?status=NEW");
    assert.equal(backend.calls[1].auth, `Bearer ${fakeToken(1)}`);
  });

  it("list_requests zavrne neveljaven status, preden pokliče backend", async () => {
    const { client, backend } = await connect({});

    const result = await client.callTool({ name: "list_requests", arguments: { status: "new" } });

    assert.equal(result.isError, true);
    assert.equal(backend.calls.length, 0);
  });

  it("get_request vrne zahtevek in njegovo zgodovino", async () => {
    const { client } = await connect({
      "GET /api/requests/7": () => json(200, { request: sampleRequest() }),
      "GET /api/requests/7/history": () =>
        json(200, { history: [{ id: 1, old_status: null, new_status: "NEW" }] }),
    });

    const result = await client.callTool({ name: "get_request", arguments: { requestId: 7 } });
    const data = resultData(result);

    assert.equal(data.request.description, "Boben se ne vrti.");
    assert.equal(data.history[0].new_status, "NEW");
  });

  it("get_request zavrne neveljaven id", async () => {
    const { client, backend } = await connect({});

    const result = await client.callTool({ name: "get_request", arguments: { requestId: -1 } });

    assert.equal(result.isError, true);
    assert.equal(backend.calls.length, 0);
  });

  it("assign_request dodeli zahtevek v statusu NEW in pošlje komentar", async () => {
    const { client, backend } = await connect({
      "GET /api/requests/7": () => json(200, { request: sampleRequest() }),
      "PATCH /api/requests/7/assign": () =>
        json(200, {
          message: "Servisni zahtevek je bil uspešno dodeljen serviserju.",
          request: sampleRequest({ status: "ASSIGNED", technician_id: 2 }),
        }),
    });

    const result = await client.callTool({
      name: "assign_request",
      arguments: { requestId: 7, technicianId: 2, comment: "  Nujno  " },
    });

    assert.equal(resultData(result).request.status, "ASSIGNED");
    const patch = backend.calls.find((call) => call.method === "PATCH");
    assert.deepEqual(patch.body, { technicianId: 2, comment: "Nujno" });
  });

  it("assign_request ne dodeli zahtevka, ki ni v statusu NEW", async () => {
    const { client, backend } = await connect({
      "GET /api/requests/7": () => json(200, { request: sampleRequest({ status: "IN_PROGRESS" }) }),
    });

    const result = await client.callTool({
      name: "assign_request",
      arguments: { requestId: 7, technicianId: 2 },
    });

    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /IN_PROGRESS/);
    assert.equal(backend.calls.some((call) => call.method === "PATCH"), false);
  });

  it("close_request vrne sporočilo backenda, ko prehod ni dovoljen", async () => {
    const { client, backend } = await connect({
      "PATCH /api/requests/7/status": () =>
        json(400, { message: "Ta sprememba statusa ni dovoljena." }),
    });

    const result = await client.callTool({ name: "close_request", arguments: { requestId: 7 } });

    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /\(400\).*ni dovoljena/);
    assert.deepEqual(backend.calls.at(-1).body, { status: "CLOSED" });
  });

  it("ob poteku žetona (401) se enkrat ponovno prijavi", async () => {
    let first = true;
    const { client, backend } = await connect({
      "GET /api/users/technicians": () => {
        if (first) {
          first = false;
          return json(401, { message: "Neveljaven ali pretečen avtentikacijski žeton." });
        }
        return json(200, { technicians: [{ id: 2, first_name: "Marko" }] });
      },
    });

    const result = await client.callTool({ name: "list_technicians", arguments: {} });

    assert.equal(resultData(result).technicians[0].first_name, "Marko");
    assert.equal(backend.logins(), 2);
  });

  it("brez poverilnic vrne jasno napako in ne kliče backenda", async () => {
    const { client, backend } = await connect({}, { email: "", password: "" });

    const result = await client.callTool({ name: "list_technicians", arguments: {} });

    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /SERVISDESK_EMAIL/);
    assert.equal(backend.calls.length, 0);
  });

  it("nedosegljiv backend vrne razumljivo napako", async () => {
    const api = createApiClient({
      apiUrl: API_URL,
      email: "agent@test.si",
      password: "geslo123",
      fetchImpl: async () => {
        throw new TypeError("fetch failed");
      },
    });
    const server = createServer(api);
    const client = new Client({ name: "test", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const result = await client.callTool({ name: "list_technicians", arguments: {} });

    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /ni dosegljiv/);
  });
});

describe("nastavitve", () => {
  it("odstrani končno poševnico in uporabi privzeti URL", () => {
    assert.equal(loadConfig({ SERVISDESK_API_URL: "http://x.test/" }).apiUrl, "http://x.test");
    assert.equal(loadConfig({}).apiUrl, "http://localhost:3000");
  });

  it("zavrne neveljaven URL", () => {
    assert.throws(() => loadConfig({ SERVISDESK_API_URL: "ni-url" }), /ni veljaven URL/);
  });
});
