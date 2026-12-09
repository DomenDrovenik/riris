import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ApiError } from "./api-client.js";
import { RULES_MARKDOWN, RULES_URI, STATUSES } from "./resources.js";

const requestId = z
  .number()
  .int()
  .positive()
  .describe("ID servisnega zahtevka (celo pozitivno število).");

const comment = z
  .string()
  .trim()
  .min(1, "Komentar ne sme biti prazen.")
  .max(1000, "Komentar je lahko dolg največ 1000 znakov.")
  .optional()
  .describe("Neobvezen komentar, ki se shrani v zgodovino zahtevka.");

const ok = (data) => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
});

const fail = (message) => ({
  isError: true,
  content: [{ type: "text", text: message }],
});

// Napake backenda in poslovnih pravil vrne agentu kot rezultat z isError,
// da jih lahko prebere in ustrezno ukrepa (npr. izbere drug zahtevek).
const handle = (fn) => async (args) => {
  try {
    return await fn(args);
  } catch (error) {
    if (error instanceof ApiError) {
      const prefix = error.status ? `Napaka backenda (${error.status})` : "Napaka";
      return fail(`${prefix}: ${error.message}`);
    }

    console.error(error);
    return fail("Nepričakovana napaka v MCP strežniku.");
  }
};

const summarizeRequest = (request) => ({
  id: request.id,
  title: request.title,
  appliance: `${request.appliance_type} | ${request.brand} | ${request.model}`,
  status: request.status,
  created_at: request.created_at,
  customer_id: request.customer_id,
  technician_id: request.technician_id,
});

export const createServer = (api) => {
  const server = new McpServer({
    name: "servisdesk",
    version: "1.0.0",
  });

  server.registerResource(
    "pravila",
    RULES_URI,
    {
      title: "ServisDesk – podatkovni model in pravila",
      description:
        "Vloge, entitete, statusi zahtevkov, dovoljeni prehodi in pregled orodij. Preberi pred spreminjanjem zahtevkov.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: RULES_MARKDOWN }],
    }),
  );

  server.registerTool(
    "list_requests",
    {
      title: "Seznam servisnih zahtevkov",
      description:
        "Vrne servisne zahtevke (od najnovejšega), z id, naslovom, aparatom, statusom, datumom ter id stranke in serviserja. " +
        "Z argumentom status vrne samo zahtevke v tem statusu, npr. NEW za nedodeljene zahtevke. Ničesar ne spreminja.",
      inputSchema: {
        status: z
          .enum(STATUSES)
          .optional()
          .describe("Neobvezen filter po statusu (velike črke)."),
      },
      annotations: { readOnlyHint: true },
    },
    handle(async ({ status }) => {
      const query = status ? `?status=${encodeURIComponent(status)}` : "";
      const data = await api.get(`/api/requests${query}`);
      const requests = data.requests.map(summarizeRequest);

      return ok({ count: requests.length, filter: status || null, requests });
    }),
  );

  server.registerTool(
    "get_request",
    {
      title: "Podrobnosti in zgodovina zahtevka",
      description:
        "Vrne vse podatke enega servisnega zahtevka (tudi opis okvare) in njegovo zgodovino: " +
        "spremembe statusa, komentarje, kdo in kdaj. Ničesar ne spreminja.",
      inputSchema: { requestId },
      annotations: { readOnlyHint: true },
    },
    handle(async ({ requestId: id }) => {
      const { request } = await api.get(`/api/requests/${id}`);
      const { history } = await api.get(`/api/requests/${id}/history`);

      return ok({ request, history });
    }),
  );

  server.registerTool(
    "list_technicians",
    {
      title: "Seznam serviserjev",
      description:
        "Vrne vse serviserje (id, ime, priimek, e-pošta). Uporabi pred assign_request, da najdeš technicianId po imenu. Ničesar ne spreminja.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    handle(async () => {
      const { technicians } = await api.get("/api/users/technicians");

      return ok({ count: technicians.length, technicians });
    }),
  );

  server.registerTool(
    "assign_request",
    {
      title: "Dodeli zahtevek serviserju",
      description:
        "Dodeli servisni zahtevek serviserju in ga premakne v status ASSIGNED. " +
        "Dovoljeno samo za zahtevke v statusu NEW; technicianId dobiš z list_technicians. Spremeni podatke.",
      inputSchema: {
        requestId,
        technicianId: z
          .number()
          .int()
          .positive()
          .describe("ID serviserja iz list_technicians."),
        comment,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    handle(async ({ requestId: id, technicianId, comment: text }) => {
      // Backend pri /assign ne preveri trenutnega statusa (znana omejitev v AGENTS.md),
      // zato pravilo NEW → ASSIGNED uveljavi MCP strežnik.
      const { request } = await api.get(`/api/requests/${id}`);

      if (request.status !== "NEW") {
        return fail(
          `Zahtevka ${id} ni mogoče dodeliti: je v statusu ${request.status}, dodeliti je mogoče samo zahtevke v statusu NEW.`,
        );
      }

      const data = await api.patch(`/api/requests/${id}/assign`, {
        technicianId,
        ...(text ? { comment: text } : {}),
      });

      return ok({ message: data.message, request: summarizeRequest(data.request) });
    }),
  );

  server.registerTool(
    "close_request",
    {
      title: "Zapri rešen zahtevek",
      description:
        "Zapre servisni zahtevek (RESOLVED → CLOSED). Dovoljeno samo za zahtevke v statusu RESOLVED. Spremeni podatke.",
      inputSchema: { requestId, comment },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    handle(async ({ requestId: id, comment: text }) => {
      const data = await api.patch(`/api/requests/${id}/status`, {
        status: "CLOSED",
        ...(text ? { comment: text } : {}),
      });

      return ok({ message: data.message, request: summarizeRequest(data.request) });
    }),
  );

  return server;
};
