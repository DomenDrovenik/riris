# Tehnični načrt 001 – Pregled zgodovine servisnega zahtevka

**Specifikacija:** [`spec.md`](spec.md) (zahteve Z1–Z14, sprejemni kriteriji 1–8)
**Uporabniška zgodba:** US-15
**Veja:** `us-15-zgodovina-zahtevka`
**Status:** osnutek za pregled – koda še ni napisana

## 1. Povzetek

Zgodovina se bo beležila v obstoječi tabeli `service_history` (shema se ne spreminja). Backend
dobi zapis ob ustvarjanju, dodelitvi in spremembi statusa (vedno, ne le s komentarjem) ter novo
končno točko `GET /api/requests/:id/history`. Na frontendu se razdelek »Zgodovina zahtevka« v
`RequestDetails.jsx` zamenja z novo predstavitveno komponento `RequestHistory.jsx`, ki se osveži
po vsaki uspešni akciji.

Ključna odločitev: zapis v zgodovino se izvede **v istem SQL stavku** kot sprememba zahtevka
(CTE `WITH ... INSERT/UPDATE ...`). En stavek je v PostgreSQL atomaren, zato dobimo skladnost
zahtevka in zgodovine brez eksplicitnih transakcij (ki so po specifikaciji izven obsega), število
klicev `pool.query` pa ostane enako kot danes (obstoječi testi z zaporednimi mocki ostanejo veljavni).

## 2. Datoteke

| Datoteka | Sprememba |
|---|---|
| `backend/src/routes/request.js` | zapis zgodovine v `POST /`, `PATCH /:id/assign`, `PATCH /:id/status`; nova ruta `GET /:id/history` |
| `backend/tests/requests.test.js` | novi testi za beleženje in branje zgodovine |
| `frontend/src/components/RequestHistory.jsx` | **nova** predstavitvena komponenta (props `history`, `loading`, `error`) |
| `frontend/src/styles/RequestHistory.css` | **nov** stil seznama vnosov |
| `frontend/src/components/RequestDetails.jsx` | nalaganje zgodovine, stanja, osvežitev po akciji, uporaba `RequestHistory` |
| `frontend/src/test/RequestHistory.test.jsx` | **nov** – prikaz vnosov, prazen seznam, napaka |
| `frontend/src/test/RequestDetails.test.jsx` | **nov** – nalaganje, napaka zgodovine, osvežitev po akciji |
| `AGENTS.md` | zgoščene obstoječe vrstice (tabela API-ja, beleženje zgodovine, podvojeni enumi, struktura) – ostane pri 150 vrsticah, glej razdelek 6 |
| `docs/07-pregled-projekta.md` | US-15 označena kot implementirana |
| `docs/specs/001-zgodovina-zahtevka/spec.md` | status → »implementirano« pred odprtjem PR-ja (del istega PR-ja) |

**Ne spreminjamo:** `db/init.sql` (zaščitena, ni potrebe), `package.json` (brez novih odvisnosti),
`App.jsx` (pot `/requests/:id` že obstaja). ADR ni potreben – ni nove knjižnice ali arhitekturne spremembe.

## 3. Backend

### 3.1 `POST /api/requests` – vnos ob ustvarjanju (Z1, Z4)

Obstoječi `INSERT` se zamenja z enim stavkom, ki vstavi zahtevek in prvi vnos zgodovine:

```sql
WITH new_request AS (
  INSERT INTO service_requests (title, description, appliance_type, brand, model, customer_id)
  VALUES ($1, $2, $3, $4, $5, $6)
  RETURNING *
), history AS (
  INSERT INTO service_history (old_status, new_status, service_request_id, user_id)
  SELECT NULL, new_request.status, new_request.id, new_request.customer_id
  FROM new_request
)
SELECT * FROM new_request
```

Parametri in odgovor (`201`, `{ message, request }`) ostanejo enaki. Validacija (400) se izvede
pred poizvedbo, zato ob napaki ni zapisa (Z5).

### 3.2 `PATCH /api/requests/:id/assign` – vnos ob dodelitvi (Z3, Z4)

Preverjanje serviserja (1. poizvedba) ostane. 2. poizvedba (`UPDATE`) se zamenja s stavkom, ki
prebere prejšnji status, posodobi zahtevek in zapiše vnos. Vsi deli CTE vidijo isti posnetek baze,
zato `old.status` vsebuje status **pred** posodobitvijo:

```sql
WITH old AS (
  SELECT id, status FROM service_requests WHERE id = $2
), updated AS (
  UPDATE service_requests sr
  SET technician_id = $1, status = 'ASSIGNED', updated_at = CURRENT_TIMESTAMP
  FROM old
  WHERE sr.id = old.id
  RETURNING sr.*
), history AS (
  INSERT INTO service_history (old_status, new_status, comment, service_request_id, user_id)
  SELECT old.status, 'ASSIGNED', $3, old.id, $4
  FROM old
)
SELECT * FROM updated
```

Parametri: `[technicianId, requestId, trimmedCommentOrNull, req.user.id]`, kjer je komentar
`comment?.trim() || null`. Če zahtevek ne obstaja, je `old` prazen → ni posodobitve ne zapisa,
ruta vrne `404` kot doslej. Ločen `INSERT` samo za komentar se odstrani.

### 3.3 `PATCH /api/requests/:id/status` – vnos ob vsaki spremembi (Z2, Z4, Z5)

Prvi `SELECT` (trenutni status, `technician_id`) in vsa preverjanja (404, 403, prehodi, obvezen
zaključni komentar) ostanejo nespremenjena in se izvedejo pred pisanjem. `UPDATE` in pogojni
`INSERT` se zamenjata z:

```sql
WITH updated AS (
  UPDATE service_requests
  SET status = $1, updated_at = CURRENT_TIMESTAMP
  WHERE id = $2
  RETURNING *
), history AS (
  INSERT INTO service_history (old_status, new_status, comment, service_request_id, user_id)
  SELECT $3::request_status, updated.status, $4, updated.id, $5
  FROM updated
)
SELECT * FROM updated
```

Parametri: `[status, requestId, serviceRequest.status, trimmedCommentOrNull, req.user.id]`.
Ekspliciten `::request_status` je potreben, ker PostgreSQL v `INSERT ... SELECT` sicer ne izpelje
tipa parametra in ga obravnava kot `text`.

### 3.4 Nova ruta `GET /api/requests/:id/history` (Z6–Z9)

Definirana **pred** `GET /:id` (konvencija skilla `nova-api-tocka`), z
`authenticateToken` + `authorizeRoles("CUSTOMER", "TECHNICIAN", "ADMIN")`.

**1. poizvedba – preverjanje dostopa** (enaka logika kot `GET /:id`):

```sql
SELECT id FROM service_requests WHERE id = $1
-- + " AND customer_id = $2"   za CUSTOMER
-- + " AND technician_id = $2" za TECHNICIAN
```

Brez vrstic → `404 { message: "Servisni zahtevek ne obstaja ali nimate dostopa." }` in druga
poizvedba se ne izvede. Ločena poizvedba je potrebna, da ločimo »ni dostopa« (404) od »zahtevek
nima vnosov« (200 s praznim seznamom).

**2. poizvedba – zgodovina:**

```sql
SELECT
  h.id,
  h.old_status,
  h.new_status,
  h.comment,
  h.created_at,
  u.first_name AS user_first_name,
  u.last_name AS user_last_name,
  u.role AS user_role
FROM service_history h
JOIN users u ON u.id = h.user_id
WHERE h.service_request_id = $1
ORDER BY h.created_at ASC, h.id ASC
```

`h.id` kot drugi ključ razvrščanja zagotovi stabilen vrstni red pri enakem `created_at`.
E-pošta in drugi podatki uporabnika se ne vračajo.

**Odgovor `200`:**

```json
{
  "history": [
    {
      "id": 1,
      "old_status": null,
      "new_status": "NEW",
      "comment": null,
      "created_at": "2026-12-08T09:15:00.000Z",
      "user_first_name": "Ana",
      "user_last_name": "Novak",
      "user_role": "CUSTOMER"
    },
    {
      "id": 2,
      "old_status": "NEW",
      "new_status": "ASSIGNED",
      "comment": "Dodeljeno Marku.",
      "created_at": "2026-12-08T10:02:00.000Z",
      "user_first_name": "Petra",
      "user_last_name": "Kos",
      "user_role": "ADMIN"
    }
  ]
}
```

Ključi so v snake_case, ker ruta – tako kot ostale (`request`, `technicians`) – vrača vrstice iz
baze nespremenjene. Starejši vnosi (samo komentar) imajo `old_status` in `new_status` `null` (Z9).

**Napake:**
- `401` – manjkajoč, neveljaven ali pretečen žeton (`authenticateToken` v
  `backend/src/middleware/auth.js`, npr. »Neveljaven ali pretečen avtentikacijski žeton.«);
- `403` – samo napačna vloga (`authorizeRoles`); ker ruta dovoli vse tri vloge, ga v praksi ne vrne;
- `404` – tuj ali neobstoječ zahtevek;
- `500 { message: "Napaka pri pridobivanju zgodovine servisnega zahtevka." }` – napaka baze.

Neštevilski `:id` se obravnava kot pri obstoječih rutah (ni dodatne validacije – izven obsega).

## 4. Frontend

### 4.1 Nova komponenta `RequestHistory.jsx`

Predstavitvena komponenta brez lastnih klicev API-ja; props: `history` (seznam), `loading`, `error`.
Uvozi `../styles/RequestHistory.css`.

| Stanje | Prikaz |
|---|---|
| `loading` | »Nalaganje zgodovine...« |
| `error` | sporočilo napake (razred `history-error`) (Z13) |
| prazen seznam | »Ni zapisov v zgodovini.« (Z12) |
| sicer | `<ol className="history-list">`, en `<li className="history-item">` na vnos, v vrstnem redu iz API-ja (Z6, sprejemni kriterij 6) |

Vsebina vnosa (Z11):
- datum in čas: `new Date(entry.created_at).toLocaleString("sl-SI")`,
- uporabnik: `{user_first_name} {user_last_name} ({oznaka vloge})`, oznake v lokalnem objektu
  `roleLabels = { CUSTOMER: "Stranka", TECHNICIAN: "Serviser", ADMIN: "Administrator" }`,
- status:
  - `old_status` in `new_status` → `ASSIGNED → IN_PROGRESS`,
  - samo `new_status` → `NEW` (ustvarjanje),
  - nobeden → vrstica statusa se ne prikaže (nikoli `null → null`),
- komentar (`history-comment`), če obstaja.

Statusi se prikažejo kot enum vrednosti, enako kot v naslovu strani in v primeru iz specifikacije.

### 4.2 Spremembe v `RequestDetails.jsx`

1. **Nova stanja:** `history` (`[]`), `historyLoading` (`true`), `historyError` (`""`).
   Ločena od `error`/`loading`, da napaka zgodovine ne skrije strani (Z13).
2. **Funkcija `loadHistory`** z `useCallback(..., [id])`:
   `GET ${API_URL}/api/requests/${id}/history` z `Authorization: Bearer <token>`;
   `!response.ok` → `setHistoryError(data.message || "Napaka pri pridobivanju zgodovine zahtevka.")`;
   `catch` → `console.error` + `"Napaka pri povezavi s strežnikom."`; `finally` →
   `setHistoryLoading(false)`. Napake ujame sama, zato nikoli ne prekine `fetchData`.
3. **Prvo nalaganje:** v `fetchData` takoj po `setRequest(...)` in **pred** nalaganjem serviserjev
   `await loadHistory()`. Vrstni red klicev je zato vedno: `/api/auth/me` → `/api/requests/:id` →
   `/history` → (samo ADMIN) `/api/users/technicians`. `loadHistory` se doda med odvisnosti
   `useEffect` (`[id, navigate, loadHistory]`), da `react-hooks/exhaustive-deps` ne javi napake.
4. **Osvežitev (Z14):** v `handleAssign` in `handleStatusChange` po uspešnem odgovoru
   (`setRequest`, `setSuccess`, `setComment`) še `loadHistory()`. Ob osvežitvi se `historyLoading`
   ne nastavi nazaj na `true`, da seznam med osveževanjem ne utripa; `historyError` se pred klicem počisti.
5. **Prikaz:** začasni `<p>` v razdelku `history-section` se zamenja z
   `<RequestHistory history={history} loading={historyLoading} error={historyError} />`.
   Naslov razdelka in ostala postavitev ostaneta enaka.

Pravila prikaza gumbov in prehodi statusov se **ne** spreminjajo.

### 4.3 Stil `RequestHistory.css`

Seznam brez oznak (`list-style: none`), vnosi ločeni s tanko črto (`#ddd`), datum in uporabnik v
manjši sivi pisavi, status krepko, komentar v ležečem tisku; barva napake enaka kot
`.details-error` (`#b00020`). Obstoječi `.history-section` v `RequestDetails.css` ostane.

## 5. Testi

### 5.1 Backend – `backend/tests/requests.test.js`

Nov `describe("zgodovina zahtevka", ...)` in dopolnitve obstoječih skupin; vse z mockano bazo.

**Beleženje:**
- `POST /api/requests` uspešno: `pool.query` klican enkrat, SQL vsebuje `INSERT INTO service_history`
  in `new_request.status`, odgovor `201`.
- Obstoječi test neveljavne vrste aparata že preverja, da ni klica baze (Z5).
- `PATCH /assign` brez komentarja: SQL 2. klica vsebuje `INSERT INTO service_history`, parametri
  `[2, "10", null, admin.id]`, odgovor `200`.
- `PATCH /assign` s komentarjem `"  Nujno  "` → parameter `"Nujno"`.
- `PATCH /assign` za neobstoječ zahtevek (2. klic vrne `rows: []`) → `404`.
- Obstoječi test »ne dovoli dodelitve uporabniku, ki ni serviser« dopolnimo s preverjanjem, da je
  bil `pool.query` klican samo enkrat (Z5).
- `PATCH /status` `ASSIGNED → IN_PROGRESS` brez komentarja: SQL vsebuje `INSERT INTO service_history`,
  parametri `["IN_PROGRESS", "10", "ASSIGNED", null, technician.id]`.
- `PATCH /status` z nedovoljenim prehodom (`NEW → RESOLVED`) → `400` in samo en klic baze.
- `PATCH /status` serviser na tujem zahtevku → `403` in samo en klic baze.

**Branje (`GET /api/requests/:id/history`):**
- brez žetona → `401`;
- neveljaven žeton (`Authorization: Bearer neveljaven`) → `401`, baza ni klicana;
- stranka: SQL 1. klica vsebuje `AND customer_id = $2`, parametri `["10", customer.id]`; odgovor
  `200` z `history` iz 2. klica; SQL 2. klica vsebuje `ORDER BY h.created_at ASC`;
- serviser: 1. klic vsebuje `AND technician_id = $2`;
- administrator: 1. klic brez dodatnega pogoja (parametri `["10"]`);
- tuj ali neobstoječ zahtevek (1. klic `rows: []`) → `404` z dogovorjenim sporočilom, samo en klic;
- prazna zgodovina → `200 { history: [] }`;
- napaka baze (`mockRejectedValueOnce`) → `500`.

Obstoječi test »administrator zapre rešen zahtevek« ostane veljaven (še vedno 2 klica).

### 5.2 Frontend – `frontend/src/test/RequestHistory.test.jsx` (nov)

- prikaže vnose v podanem vrstnem redu (`getAllByRole("listitem")`), z datumom, uporabnikom in vlogo;
- vnos s prehodom prikaže `ASSIGNED → IN_PROGRESS`, vnos ustvarjanja samo `NEW`;
- starejši vnos brez statusov prikaže samo komentar, besedila `null` ni;
- prazen seznam → »Ni zapisov v zgodovini.«;
- `error` → prikaže sporočilo napake.

### 5.3 Frontend – `frontend/src/test/RequestDetails.test.jsx` (nov)

Rendiranje v `MemoryRouter` z `initialEntries={["/requests/10"]}` in `<Route path="/requests/:id">`,
žeton v `localStorage`, odgovori z `mockFetch` v vrstnem redu iz 4.2.

- naloži podrobnosti in zgodovino; preveri URL `.../api/requests/10/history` in `Authorization`;
- napaka pri zgodovini (`jsonResponse({ message: "..." }, false)`) → sporočilo v razdelku
  zgodovine, naslov in osnovni podatki zahtevka so še vedno prikazani;
- serviser klikne »Prevzemi zahtevek« → po uspešnem `PATCH` se ponovno pokliče `/history`
  in prikaže nov vnos `ASSIGNED → IN_PROGRESS` (Z14).

## 6. Dokumentacija

### 6.1 `AGENTS.md` – meja 150 vrstic

`AGENTS.md` ima največ 150 vrstic in jih ima že 150. Ne dodajamo novih vrstic ali razdelkov,
spremenimo samo obstoječe vrstice, zato število vrstic ostane **točno 150**.
Vsaka sprememba zamenja vrstice 1 : 1 (enako število vrstic prej in potem).

**Vrstica 46 (struktura projekta)** – 1 → 1:

```diff
-  src/components/       komponente (RequestsList, RequestDetails)
+  src/components/       komponente (RequestsList, RequestDetails, RequestHistory)
```

**Vrstica 59 (tabela API-ja)** – 1 → 1; nova pot se združi z obstoječo vrstico za branje, ker ima
enake vloge in enako pravilo dostopa:

```diff
-| `GET /api/requests`, `GET /api/requests/:id` | vse vloge | stranka vidi svoje, serviser dodeljene, admin vse |
+| `GET /api/requests`, `.../:id`, `.../:id/history` | vse vloge | stranka svoje, serviser dodeljene, admin vse (sicer 404); zgodovina od najstarejšega |
```

**Vrstica 70 (beleženje zgodovine)** – 1 → 1, vrstica 71 ostane nespremenjena:

```diff
-Komentarji se shranijo v `service_history` (ob dodelitvi/spremembi statusa). Pravila veljajo
+Ustvarjanje, dodelitev in vsaka sprememba statusa zapišejo vnos v `service_history`. Pravila veljajo
```

**Vrstice 73–75 (podvojeni enumi)** – 3 → 3, zgoščeno, da je prostor za `RequestHistory.jsx`:

```diff
-**Podvojeni enumi:** vrste aparatov, statusi in vloge so definirani v `db/init.sql`, v
-`backend/src/routes/request.js` (`allowedApplianceTypes`, prehodi) in v frontendu
-(`NewRequest.jsx`, `RequestDetails.jsx`, `RequestsList.jsx`). Novo vrednost dodaj povsod.
+**Podvojeni enumi:** vrste aparatov, statusi in vloge so v `db/init.sql`, `routes/request.js`
+(`allowedApplianceTypes`, prehodi) in frontendu (`NewRequest.jsx`, `RequestDetails.jsx`,
+`RequestsList.jsx`, `RequestHistory.jsx` – oznake vlog). Novo vrednost dodaj povsod.
```

Za `GET /:id/history` se torej **ne** doda nova vrstica v tabelo API-ja. Pred commitom preveri
`wc -l AGENTS.md` – rezultat mora biti `150`. Če bi katera vrstica postala predolga za berljivost,
se skrajša besedilo v isti vrstici in ne doda nova vrstica.

### 6.2 Ostalo

- `docs/07-pregled-projekta.md` – US-15 označena kot implementirana.
- `spec.md` – status »implementirano« pred odprtjem PR-ja, da je del istega PR-ja.

## 7. Skilli

| Skill | Uporaba |
|---|---|
| `nova-api-tocka` | ruta `GET /:id/history` in spremembe treh obstoječih rut: vrstni red rut, preverjanje dostopa, parametriziran SQL, testi z mockano bazo, posodobitev tabele API-ja v `AGENTS.md` (z zgostitvijo obstoječe vrstice, glej 6.1) |
| `nova-stran-ali-komponenta` | `RequestHistory.jsx`, spremembe `RequestDetails.jsx`, CSS, Vitest testi |
| `nov-adr` | **ne** – ni nove knjižnice ali arhitekturne odločitve |

## 8. Vrstni red dela

1. Backend: zapis zgodovine v `POST`, `/assign`, `/status` + testi → `npm run lint && npm test`.
2. Backend: `GET /:id/history` + testi → `npm run lint && npm test`.
3. Frontend: `RequestHistory.jsx`, CSS, test.
4. Frontend: `RequestDetails.jsx` + test → `npm run lint && npm test && npm run build`.
5. Ročno preverjanje na pravi bazi (glej 9).
6. Dokumentacija po razdelku 6; `wc -l AGENTS.md` mora vrniti `150`.
7. Commiti po korakih (`feat: ... (US-15)`, `test: ...`, `docs: ...`), push in PR v `main` –
   vse samo s potrditvijo uporabnika.

## 9. Tveganja in preverjanje

- **SQL se v testih ne izvede** (baza je mockana), zato testi ne ujamejo napak v CTE ali tipih
  (npr. `::request_status`). Pred PR-jem je potrebno ročno preverjanje na lokalni bazi
  (`docker compose up --build` – zahteva potrditev uporabnika): ustvari zahtevek, dodeli ga,
  ga prevzemi, reši in zapri, nato preveri `GET /history` in prikaz na `/requests/:id` (Playwright).
- **Tekmovalne spremembe statusa:** `/status` prebere status in ga posodobi v ločenih poizvedbah,
  zato bi se pri hkratnih zahtevah lahko zapisal napačen `old_status`. Enako tveganje obstaja že
  danes pri preverjanju prehodov; popravek (npr. `AND status = $3` v `UPDATE` in `409`) je izven obsega.
- **`/assign` ne preverja statusa `NEW`** (znana pomanjkljivost, izven obsega). Nov vnos bo pravilno
  zabeležil dejanski prejšnji status, npr. `IN_PROGRESS → ASSIGNED`, kar napako vsaj naredi vidno.
- **Obstoječi podatki:** starejši zahtevki nimajo vnosa `NEW`, stari vnosi imajo samo komentar –
  to je po specifikaciji pričakovano (sprejemni kriterij 1, Z9).
- **Podvojeni enumi:** `RequestHistory.jsx` doda oznake vlog; v `AGENTS.md` se doda v obstoječi
  seznam mest z enumi (zgoščene vrstice 73–75, glej 6.1).
- **Meja `AGENTS.md`:** datoteka je pri 150/150 vrsticah; vsaka sprememba mora biti zamenjava 1 : 1.
