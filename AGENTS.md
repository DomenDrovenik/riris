# AGENTS.md – ServisDesk

Navodila za AI agente – **največ 150 vrstic**: spreminjaj z zamenjavo obstoječih vrstic, novih ne dodajaj.
ServisDesk: servisni zahtevki za gospodinjske aparate. Vloge: `CUSTOMER` (stranka), `TECHNICIAN` (serviser), `ADMIN`. Potek: `NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`.

## Ukazi

Node.js 24 (kot v CI). Frontend in backend imata vsak svoj `package.json`; ukaze poganjaj v tisti mapi.

### Celoten sistem (Docker Compose)

```bash
cp backend/.env.example backend/.env   # izpolni; v Dockerju DB_HOST=db (ime storitve, ne localhost)
cp db/.env.example db/.env             # DB_NAME/USER/PASSWORD v backendu = POSTGRES_* tukaj
docker compose up --build              # db :5432, backend :3000, frontend :5173
docker compose down -v                 # pobriše volumne – init.sql se izvede le na prazni bazi
```

`DATABASE_URL` pusti lokalno prazen (uporablja se samo v produkciji na Neonu). Registracija
ustvari le `CUSTOMER`; za druge vloge spremeni vlogo v bazi in se ponovno prijavi (vloga je v JWT):
`docker compose exec db psql -U <POSTGRES_USER> -d <POSTGRES_DB> -c "UPDATE users SET role='ADMIN' WHERE email='...';"`

### Backend (`backend/`) in frontend (`frontend/`)

```bash
npm ci            # namestitev (oba)
npm run dev       # backend: nodemon (potrebuje bazo in .env) | frontend: Vite na :5173
npm run lint      # ESLint (oba)
npm test          # backend: Jest + Supertest (db je mockan) | frontend: Vitest + RTL
npm run build     # samo frontend: dist/ (VITE_API_URL določa URL backenda)
npm start         # samo backend: produkcijski zagon (mcp-server/: npm ci, npm test, glej njegov README)
```

## Struktura projekta

```
backend/
  src/app.js            Express aplikacija (CORS, registracija rout) – uvaža jo tudi test
  src/db.js             pg Pool (DATABASE_URL v produkciji, sicer DB_* spremenljivke)
  src/middleware/auth.js authenticateToken (JWT) in authorizeRoles(...vloge)
  src/routes/           auth.js (/api/auth), request.js (/api/requests), user.js (/api/users)
  tests/                Jest testi (*.test.js), helpers.js (tokenFor, testni uporabniki)
frontend/
  src/App.jsx           React Router poti
  src/pages/            strani (Login, Register, Home, NewRequest)
  src/components/       komponente (RequestsList, RequestDetails, RequestHistory)
  src/config.js         API_URL (iz VITE_API_URL)
  src/test/             Vitest testi (*.test.jsx), setup.js, utils.js (mockFetch, jsonResponse)
db/init.sql             shema baze (enumi, tabele users, service_requests, service_history)
.claude/                settings.json (dovoljenja, hooki), hooks/, skills/ · mcp-server/ lasten MCP strežnik
```

## API in poslovna pravila

| Metoda in pot | Vloge | Opis |
|---|---|---|
| `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | javno (`me`: prijavljen) | račun, prijava, trenutni uporabnik |
| `POST /api/requests` | CUSTOMER | nov zahtevek (vsa polja obvezna) |
| `GET /api/requests[?status=]`, `.../:id`, `.../:id/history` | vse vloge | stranka svoje, serviser dodeljene, admin vse (sicer 404); neveljaven `status` → 400; zgodovina od najstarejšega |
| `PATCH /api/requests/:id/assign` | ADMIN | dodeli serviserja → `ASSIGNED` (+ neobvezen komentar) |
| `PATCH /api/requests/:id/status` | TECHNICIAN, ADMIN | sprememba statusa (+ komentar) |
| `GET /api/users/technicians` | ADMIN | seznam serviserjev |

Dovoljeni prehodi (`/status`), vse ostalo vrne 400:
- TECHNICIAN (samo na sebi dodeljenem zahtevku, sicer 403): `ASSIGNED → IN_PROGRESS`,
  `IN_PROGRESS → RESOLVED` (zaključni komentar obvezen).
- ADMIN: `RESOLVED → CLOSED`. Dodelitev (`NEW → ASSIGNED`) gre prek `/assign`
  (backend tam ne preverja trenutnega statusa – to zaenkrat preverja le frontend).

Ustvarjanje, dodelitev in vsaka sprememba statusa zapišejo vnos v `service_history`. Pravila veljajo
na backendu **in** v `RequestDetails.jsx` (prikaz gumbov) – ob spremembi posodobi oboje in teste.

**Podvojeni enumi:** vrste aparatov, statusi in vloge so v `db/init.sql`, `routes/request.js`
(`allowedApplianceTypes`, `allowedStatuses`, prehodi) in frontendu (`NewRequest.jsx`, `RequestDetails.jsx`,
`RequestsList.jsx`, `RequestHistory.jsx` – oznake vlog). Novo vrednost dodaj povsod.

## Dokumentacija – kdaj jo prebrati

- `docs/05-uporabniske-zgodbe.md` – US-01 … US-15 z acceptance kriteriji. **Preberi pred novo funkcionalnostjo** in se drži kriterijev.
- Nova funkcionalnost po specifikacijskem toku v `docs/specs/NNN-ime/`: `spec.md` → `plan.md` → `tasks.md` (zgled: `001`).
- `docs/07-pregled-projekta.md` – kaj je že implementirano in kaj manjka. Preberi na začetku dela.
- `docs/02-funkcionalnosti-in-obseg.md` – MVP in out of scope. Preberi, ko obseg ni jasen.
- `docs/03-podatkovni-model.md` – entitete in povezave. Preberi pred spremembo baze ali API-ja.
- `docs/04-arhitektura-in-tehnoloski-sklad.md` in `docs/adr/` – arhitekturne odločitve (ADR 0001–0009).
  Preberi pred uvedbo nove knjižnice ali spremembo arhitekture; nov ADR naredi s skillom `nov-adr`.
- `docs/06-wireframes.md` in `docs/wireframes/` – izgled zaslonov. Preberi pri delu na UI.
- `.claude/skills/` – postopki: `nova-api-tocka`, `nova-stran-ali-komponenta`, `nov-adr`. Sledi jim.

## Konvencije kodiranja in poimenovanja

**Splošno**
- Besedila za uporabnika, napake, komentarji in imena testov v **slovenščini**; koda in datoteke v **angleščini**.
- Formatiranje kot v obstoječi kodi: 2 presledka, dvojni narekovaji, podpičja, končne vejice.
- Ne dodajaj novih odvisnosti brez potrebe; če jih, utemelji (po potrebi ADR).
**Backend**
- CommonJS (`require` / `module.exports`), Express 5, async/await.
- Vsaka ruta: `authenticateToken` + `authorizeRoles("ROLE", ...)`, nato validacija vhoda
  (400), poizvedba in `try/catch` z `console.error` in 500.
- Odgovori so JSON z `message` v slovenščini, npr. `{ message: "...", request: {...} }`.
- SQL samo parametrizirano (`$1, $2 …`) prek `pool.query`, nikoli z lepljenjem nizov.
- JSON telo v camelCase (`applianceType`), stolpci v bazi v snake_case (`appliance_type`).
- Enum vrednosti v VELIKIH_ČRKAH (`NEW`, `WASHING_MACHINE`, `TECHNICIAN`).
**Frontend**
- ES moduli, funkcijske komponente in hooki, datoteke komponent v PascalCase `.jsx`.
- Klici API-ja s `fetch(`${API_URL}/api/...`)` in `Authorization: Bearer <token>`;
  žeton je v `localStorage` pod ključem `token`. URL-ja ne zapisuj na trdo.
- Stil v `src/styles/<ImeKomponente>.css`, uvožen v komponenti.
**Testi**
- Backend: `jest.mock("../src/db")`, Supertest nad `app`, žetoni iz `tests/helpers.js` (brez prave baze).
- Frontend: `mockFetch` / `jsonResponse` iz `src/test/utils.js`, poizvedbe po vlogi/besedilu.
- Za vsako novo ruto ali komponento dodaj vsaj en test (uspešen primer + napaka/vloga).
**Git potek dela**
- **Nikoli ne delaj neposredno na `main`.** Pred začetkom: `git checkout main && git pull`,
  nato nova veja `us-XX-kratek-opis` (funkcionalnost) ali `fix/`, `docs/`, `ci/`, `test/...`.
- Commiti po Conventional Commits v slovenščini (`feat: dodan ...`, `fix:`, `docs:`, `test:`, `ci:`).
- Ko lint in testi uspejo (in uporabnik potrdi): `git push -u origin <veja>`, PR v `DomenDrovenik/riris` (fork, ne original), base `main`.
- Na `main` gre koda samo prek PR-ja z zelenim CI. Merge naredi uporabnik (sproži deploy v produkcijo).

## Pred oddajo sprememb (obvezno)

Preden commitaš ali odpreš PR, sam zaženi (če kaj ne uspe, popravi; pravil ne izklapljaj):
- `cd backend && npm run lint && npm test`
- `cd frontend && npm run lint && npm test && npm run build`; ob spremembi `mcp-server/` še `cd mcp-server && npm test`

## MCP strežniki (`.mcp.json`)

- `github` – PR-ji, issue in status CI. Žeton iz okoljske spremenljivke `GITHUB_PERSONAL_ACCESS_TOKEN` (nikoli v repo).
  Ne mergaj PR-jev in ne piši datotek prek API-ja – koda gre na GitHub samo z `git push` na vejo.
- `playwright` – brskalnik za UI na `localhost:5173`; `servisdesk` – lasten strežnik (`mcp-server/`) za delo z zahtevki prek API-ja.

## Varnost: dovoljenja, prepovedi in hooki

Nastavljeno v `.claude/settings.json` (Claude Code); kot pravilo velja za vse agente.
- **Brez vprašanja:** `npm run lint/test/build`, `npm ci`, `git status/diff/log/add`, `git checkout -b`, skripta `nov-adr`.
- **Samo s potrditvijo uporabnika:** `git commit`, `git push`, `npm install/uninstall`, `docker ...` in
  urejanje zaščitenih datotek: `db/**` (shema – ni migracij, vpliva na produkcijsko bazo na Neonu),
  `.github/workflows/**`, `docker-compose.yml`, `Dockerfile*`, `.dockerignore`, `package.json`,
  `package-lock.json`, `*.env.example`, `vite.config.js`, `eslint.config.js`, `_redirects`,
  obstoječi ADR-ji (nove lahko dodaš).
- **Prepovedano:** branje in urejanje `.env` (skrivnosti) in zasebnih ključev (`*.pem`, `*.key`, `~/.ssh`),
  `rm -rf`, `sudo`, `git push --force`, push na `main`, `git reset --hard`, `git clean -f`,
  `docker compose down -v`, `curl`/`wget` ter urejanje `.claude/settings.json` in `.claude/hooks/`.

Hooki v `.claude/hooks/`:
- `block-dangerous-commands.mjs` (pred vsakim Bash ukazom) blokira zgornje nevarne ukaze, tudi
  posredne (npr. `cat backend/.env`, `DROP TABLE`).
- `lint-changed-file.mjs` (po vsakem Edit/Write) zažene `eslint --fix` na spremenjeni .js/.jsx datoteki
  v `frontend/` ali `backend/`; preostale napake vrne agentu, ki jih mora popraviti.

Blokiranega ukaza ne obiduj na drug način – vprašaj uporabnika, naj ga izvede sam.
