// Vir servisdesk://pravila – kontekst za agenta: podatkovni model, statusi, prehodi in vloge.
// Usklajeno z db/init.sql in backend/src/routes/request.js (glej »Podvojeni enumi« v AGENTS.md).

export const STATUSES = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];

export const RULES_URI = "servisdesk://pravila";

export const RULES_MARKDOWN = `# ServisDesk – podatkovni model in pravila

ServisDesk je aplikacija za prijavo in obravnavo servisnih zahtevkov za gospodinjske aparate.

## Vloge
- **CUSTOMER** (stranka): ustvari zahtevek, vidi samo svoje zahtevke.
- **TECHNICIAN** (serviser): vidi samo sebi dodeljene zahtevke, jih prevzame in reši.
- **ADMIN** (administrator): vidi vse zahtevke, dodeli serviserja in zapre rešen zahtevek.

MCP strežnik deluje z računom vloge **ADMIN**, zato ne more ustvariti zahtevka (to sme le stranka)
in ne more prevzeti ali rešiti zahtevka (to sme le dodeljeni serviser).

## Entitete
- **ServiceRequest** (\`service_requests\`): id, title, description, appliance_type, brand, model,
  status, created_at, updated_at, customer_id, technician_id.
- **ServiceHistory** (\`service_history\`): id, old_status, new_status, comment, created_at,
  service_request_id, user_id – en vnos za ustvarjanje, dodelitev in vsako spremembo statusa.
- **User** (\`users\`): id, first_name, last_name, email, role.

Vrste aparatov: REFRIGERATOR, WASHING_MACHINE, DISHWASHER, DRYER, OVEN, FREEZER.

## Statusi in prehodi
Potek: \`NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED\`

| Prehod | Kdo | Pogoj |
|---|---|---|
| NEW → ASSIGNED | ADMIN | dodelitev serviserju (orodje \`assign_request\`) |
| ASSIGNED → IN_PROGRESS | dodeljeni TECHNICIAN | prevzem zahtevka |
| IN_PROGRESS → RESOLVED | dodeljeni TECHNICIAN | zaključni komentar je obvezen |
| RESOLVED → CLOSED | ADMIN | zaključek (orodje \`close_request\`) |

Vsi ostali prehodi so zavrnjeni (400).

## Orodja tega strežnika
| Orodje | Vrsta | Backend |
|---|---|---|
| \`list_requests\` | branje | \`GET /api/requests[?status=]\` |
| \`get_request\` | branje | \`GET /api/requests/:id\` in \`GET /api/requests/:id/history\` |
| \`list_technicians\` | branje | \`GET /api/users/technicians\` |
| \`assign_request\` | pisanje | \`PATCH /api/requests/:id/assign\` (samo zahtevki v statusu NEW) |
| \`close_request\` | pisanje | \`PATCH /api/requests/:id/status\` s statusom CLOSED (samo iz RESOLVED) |

Tipičen potek: \`list_requests\` s filtrom → \`list_technicians\` → \`assign_request\`.
`;
