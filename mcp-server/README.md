# ServisDesk MCP strežnik

MCP strežnik, prek katerega AI agent (npr. Claude Code) **uporablja** aplikacijo ServisDesk: pregleduje
zahtevke in njihovo zgodovino, dodeljuje zahtevke serviserjem in zapira rešene zahtevke. Strežnik ne
dostopa do baze neposredno, ampak kliče obstoječi REST API backenda, z vsemi njegovimi pravili in
omejitvami po vlogah.

Zgrajen je z uradnim SDK-jem [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk)
(JavaScript, Node 22+), argumente orodij preverja z `zod`. Teče lokalno prek **stdio**: zažene ga agent.

```
Claude Code  ⇄  mcp-server (stdio)  ⇄  ServisDesk REST API (backend)  ⇄  PostgreSQL
```

## Orodja

| Orodje | Vrsta | Argumenti | Backend |
|---|---|---|---|
| `list_requests` | branje | `status?` – `NEW` \| `ASSIGNED` \| `IN_PROGRESS` \| `RESOLVED` \| `CLOSED` | `GET /api/requests[?status=]` |
| `get_request` | branje | `requestId` – celo pozitivno število | `GET /api/requests/:id` + `GET /api/requests/:id/history` |
| `list_technicians` | branje | – | `GET /api/users/technicians` |
| `assign_request` | pisanje | `requestId`, `technicianId`, `comment?` (1–1000 znakov) | `PATCH /api/requests/:id/assign` |
| `close_request` | pisanje | `requestId`, `comment?` | `PATCH /api/requests/:id/status` (`CLOSED`) |

- Vsako orodje ima opis (kdaj ga uporabiti), shemo argumentov in validacijo. Neveljaven vhod (npr.
  status `new` ali negativen `id`) se zavrne, še preden strežnik pokliče backend.
- Napake backenda (npr. `400 Ta sprememba statusa ni dovoljena.`) agent dobi kot rezultat z `isError`,
  zato jih lahko prebere in ustrezno ukrepa.
- `assign_request` pred dodelitvijo preveri, da je zahtevek v statusu `NEW`. Backend tega pri `/assign`
  ne preverja (znana omejitev), zato pravilo uveljavi MCP strežnik.

## Viri

| URI | Vsebina |
|---|---|
| `servisdesk://pravila` | vloge, entitete (zahtevek, zgodovina, uporabnik), vrste aparatov, statusi, dovoljeni prehodi po vlogah in pregled orodij (Markdown) |

## Poverilnice

Strežnik se v backend prijavi prek obstoječe prijave (`POST /api/auth/login`) z **ločenim računom za
agenta** z vlogo `ADMIN`. JWT hrani samo v pomnilniku, ob poteku (1 h) se samodejno ponovno prijavi.

Nastavitve prebere iz okoljskih spremenljivk ali iz `mcp-server/.env` (v `.gitignore`, **nikoli v repozitorij**);
okoljske spremenljivke imajo prednost:

| Spremenljivka | Pomen | Privzeto |
|---|---|---|
| `SERVISDESK_API_URL` | URL backenda | `http://localhost:3000` |
| `SERVISDESK_EMAIL` | e-pošta računa agenta | – |
| `SERVISDESK_PASSWORD` | geslo računa agenta | – |

Agent zaradi pravil v `.claude/settings.json` in hooka `.env` datotek ne more brati.

## Zagon

1. **Backend** mora teči, npr. lokalno v korenu repozitorija: `docker compose up --build -d`.
2. **Račun za agenta** (enkrat): registriraj ga in mu nastavi vlogo `ADMIN`:
   ```bash
   curl -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" \
     -d '{"firstName":"MCP","lastName":"Agent","email":"agent@servisdesk.si","password":"<geslo>","matchedPassword":"<geslo>"}'
   docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE users SET role='"'"'ADMIN'"'"' WHERE email='"'"'agent@servisdesk.si'"'"';"'
   ```
3. **Nastavitve:**
   ```bash
   cd mcp-server
   cp .env.example .env    # vpiši SERVISDESK_EMAIL in SERVISDESK_PASSWORD
   npm ci
   npm test                # 13 testov z lažnim backendom
   ```
4. **Agent:** strežnik je v `.mcp.json` v korenu repozitorija pod imenom `servisdesk`, zato ga Claude Code
   zažene sam. Ob prvem zagonu ga odobri, nato z `/mcp` preveri, da je povezan (✔ Connected).

Ročni zagon (za preverjanje): `npm start` – strežnik nato čaka na sporočila MCP na stdin.
Izpisi gredo na stderr, ker je stdout rezerviran za protokol.

## Primer uporabe z agentom

Poziv v Claude Code:

> Z MCP strežnikom servisdesk poišči vse nove zahtevke in jih dodeli serviserju z najmanj zahtevki v
> statusu ASSIGNED ali IN_PROGRESS. Pri vsaki dodelitvi dodaj komentar »Dodelil MCP agent«.

Agent pri tem pokliče več orodij zapored:

1. `list_requests({ "status": "NEW" })` → seznam nedodeljenih zahtevkov,
2. `list_technicians()` → serviserji in njihovi `id`,
3. `list_requests({ "status": "ASSIGNED" })` in `list_requests({ "status": "IN_PROGRESS" })` → obremenjenost,
4. `assign_request({ "requestId": 7, "technicianId": 2, "comment": "Dodelil MCP agent" })` za vsak nov zahtevek,
5. po želji `get_request({ "requestId": 7 })` → preveri, da je v zgodovini vnos `NEW → ASSIGNED`.

Drugi primeri:
- *»Kateri zahtevki so rešeni in čakajo na zaprtje? Pokaži zaključni komentar serviserja.«*
  → `list_requests(RESOLVED)` + `get_request` za vsakega.
- *»Zapri vse rešene zahtevke.«* → `list_requests(RESOLVED)` + `close_request` za vsakega.

## Struktura

```
mcp-server/
  src/index.js        vstopna točka (stdio)
  src/server.js       registracija orodij in vira, validacija (zod)
  src/api-client.js   klici REST API-ja, prijava in ponovna prijava ob 401
  src/config.js       okoljske spremenljivke in mcp-server/.env
  src/resources.js    vsebina vira servisdesk://pravila, seznam statusov
  test/               testi (node:test) s pravim MCP odjemalcem in lažnim backendom
```
