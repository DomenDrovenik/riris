# Tehnični načrt 002 – Filtriranje servisnih zahtevkov glede na status

**Specifikacija:** [`spec.md`](spec.md) (zahteve Z1–Z12, sprejemni kriteriji 1–7)
**Uporabniška zgodba:** US-14
**Veja:** `us-14-filtriranje-po-statusu`
**Status:** implementirano

## 1. Povzetek

Obstoječa ruta `GET /api/requests` dobi neobvezen parameter poizvedbe `status`. Backend ga
preveri proti seznamu dovoljenih statusov (neveljaven → `400`, brez klica baze) in ga kot dodaten
parametriziran pogoj `status = $n` doda k obstoječi omejitvi po vlogi. Na frontendu
`RequestsList.jsx` za administratorja nad seznamom prikaže izbirni seznam »Status«; ob spremembi
izbire ponovno naloži seznam z `?status=<STATUS>` (ali brez parametra za »Vsi statusi«).

Ključni odločitvi:
- **Filtriranje na backendu, ne na frontendu.** Specifikacija zahteva API parameter (Z1–Z6) in
  ponovno nalaganje (Z8); filtriranje v brskalniku bi skrilo, da backend filtra ne podpira, in ne bi
  bilo uporabno pri kasnejšem straničenju.
- **Pogoji WHERE se sestavljajo kot seznam.** Namesto današnjih dveh ločenih `query += " WHERE ..."`
  se zgradi seznam pogojev in seznam vrednosti; številka parametra je vedno `values.length`, zato
  se filter pravilno kombinira z vlogo (`$1` za administratorja, `$2` za stranko in serviserja).

Shema baze, novi paketi in nove poti v `App.jsx` niso potrebni.

## 2. Datoteke

| Datoteka | Sprememba |
|---|---|
| `backend/src/routes/request.js` | nova konstanta `allowedStatuses`; `GET /` – validacija `status` in sestavljanje pogojev WHERE |
| `backend/tests/requests.test.js` | nov `describe("filtriranje po statusu", ...)` |
| `frontend/src/components/RequestsList.jsx` | stanje `statusFilter`, izbirni seznam za ADMIN, ponovno nalaganje, sporočilo za prazen rezultat, glava strani vedno vidna |
| `frontend/src/styles/CustomerRequests.css` | stil izbirnega seznama (obstoječa datoteka, ki jo uvaža `RequestsList.jsx`) |
| `frontend/src/test/RequestsList.test.jsx` | novi testi filtra (dopolnitev obstoječe datoteke) |
| `AGENTS.md` | 7 obstoječih vrstic zamenjanih 1 : 1 (meja 150 vrstic, tabela API-ja, podvojeni enumi, specifikacijski tok, repozitorij za PR) – ostane pri 150 vrsticah, glej 6.1 |
| `docs/07-pregled-projekta.md` | nova vrstica US-14, popravljen zaključek |
| `docs/specs/002-filtriranje-po-statusu/spec.md` | status → »implementirano« pred odprtjem PR-ja (del istega PR-ja) |

**Ne spreminjamo:** `db/init.sql` (enum `request_status` že obstaja), `package.json` (brez novih
odvisnosti – `@testing-library/user-event` je že nameščen), `App.jsx`, `Home.jsx` (že podaja `role`).
ADR ni potreben – ni nove knjižnice ali arhitekturne spremembe.

## 3. Backend

### 3.1 Konstanta `allowedStatuses`

Ob `allowedApplianceTypes` na vrhu `request.js`:

```js
const allowedStatuses = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];
```

Vrednosti morajo ostati usklajene z enumom `request_status` v `db/init.sql` (podvojeni enumi,
glej 6.1). Obstoječa logika prehodov v `PATCH /:id/status` se **ne** spreminja.

### 3.2 `GET /api/requests` – validacija (Z1, Z4, Z5)

Validacija se izvede **pred** `try` blokom, tako kot pri ostalih rutah, zato se baza ob napaki ne kliče:

```js
const { status } = req.query;
const statusFilter = status === "" ? undefined : status;

if (statusFilter !== undefined && !allowedStatuses.includes(statusFilter)) {
  return res.status(400).json({ message: "Neveljaven status." });
}
```

- `?status=` (prazen niz) → `statusFilter` je `undefined` → obnašanje kot brez parametra (Z5).
- `?status=new` → `includes` je občutljiv na velike/male črke → `400` (Z4).
- `?status=NEW&status=CLOSED` → Express 5 (privzeti razčlenjevalnik `simple`) vrne seznam
  `["NEW", "CLOSED"]`, ki ni v `allowedStatuses` → `400`. Izbira več statusov je izven obsega,
  zato je zavrnitev pravilna in ne potrebuje posebne kode.

### 3.3 `GET /api/requests` – poizvedba (Z2, Z3, Z6)

Osnovni `SELECT` (stolpci) ostane enak. Dva ločena `if`-a za vlogo se zamenjata s sestavljanjem
seznama pogojev:

```js
const conditions = [];
const values = [];

if (req.user.role === "CUSTOMER") {
  values.push(req.user.id);
  conditions.push(`customer_id = $${values.length}`);
}

if (req.user.role === "TECHNICIAN") {
  values.push(req.user.id);
  conditions.push(`technician_id = $${values.length}`);
}

if (statusFilter) {
  values.push(statusFilter);
  conditions.push(`status = $${values.length}`);
}

if (conditions.length > 0) {
  query += ` WHERE ${conditions.join(" AND ")}`;
}

query += " ORDER BY created_at DESC";
```

V SQL niz se lepijo samo **oznake** parametrov (`$1`, `$2`), nikoli vrednost statusa (Z6); vrednost
gre v `values`. Nastali SQL po vlogah:

| Vloga | Brez filtra | S `?status=NEW` |
|---|---|---|
| ADMIN | brez `WHERE`, `[]` | `WHERE status = $1`, `["NEW"]` |
| CUSTOMER | `WHERE customer_id = $1`, `[id]` | `WHERE customer_id = $1 AND status = $2`, `[id, "NEW"]` |
| TECHNICIAN | `WHERE technician_id = $1`, `[id]` | `WHERE technician_id = $1 AND status = $2`, `[id, "NEW"]` |

Brez parametra sta SQL in vrednosti enaka kot danes (Z3) – obstoječi test »stranka dobi samo svoje
zahtevke« (`WHERE customer_id = $1`, `[customer.id]`) ostane veljaven brez sprememb.

**Odgovor `200`** ostane `{ requests: [...] }`; prazen rezultat je `{ requests: [] }` (ne 404).

**Napake:**
- `400 { message: "Neveljaven status." }` – neveljavna vrednost (Z4);
- `401` / `403` – kot doslej (`authenticateToken`, `authorizeRoles`);
- `500 { message: "Napaka pri pridobivanju servisnih zahtevkov." }` – kot doslej.

## 4. Frontend

### 4.1 Spremembe v `RequestsList.jsx`

1. **Konstanta** na vrhu datoteke (podvojeni enum, `RequestsList.jsx` je v `AGENTS.md` že naveden):
   `const statusOptions = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];`
2. **Novo stanje** `statusFilter` (`""` = »Vsi statusi«).
3. **Nalaganje** – `useEffect` z odvisnostjo `[statusFilter]`:
   - `setLoading(true)` in `setError("")` se izvedeta v upravljalniku spremembe izbire
     (`handleStatusFilterChange`), ne v telesu učinka – pravilo `react-hooks/set-state-in-effect`
     (`eslint-plugin-react-hooks` 7) prepoveduje sinhroni `setState` v `useEffect`;
   - URL: `` `${API_URL}/api/requests` `` + (`statusFilter` ? `` `?status=${encodeURIComponent(statusFilter)}` `` : `""`) (Z8, Z9);
   - zaščita pred tekmo odgovorov: lokalna spremenljivka `let ignore = false`, ki jo čiščenje
     učinka nastavi na `true`; `setRequests` / `setError` / `setLoading` se izvedejo samo, če
     `ignore` ni `true`. Tako hitra zaporedna izbira ne prikaže zastarelega rezultata;
   - obravnava napak ostane enaka: `!response.ok` → `data.message || "Napaka pri pridobivanju
     zahtevkov."`, `catch` → `console.error` + `"Napaka pri povezavi s strežnikom."` (Z12).
4. **Postavitev** – glava (`requests-header`: naslov, gumb »+ Nov zahtevek« za stranko, filter za
   administratorja) se izriše **vedno**; stanja nalaganja, napake, praznega seznama in seznam se
   prikažejo pod njo. Danes `loading` in `error` vrneta samo odstavek brez glave; če bi to ostalo,
   bi filter med ponovnim nalaganjem izginil (izguba fokusa) in ob napaki ne bi bil na voljo (Z10).
   Za stranko in serviserja je edina vidna razlika, da je naslov viden že med nalaganjem (Z11).
5. **Izbirni seznam** (samo `role === "ADMIN"`, Z7, Z11):

   ```jsx
   <div className="status-filter">
     <label htmlFor="status-filter">Status</label>
     <select
       id="status-filter"
       value={statusFilter}
       onChange={(event) => setStatusFilter(event.target.value)}
     >
       <option value="">Vsi statusi</option>
       {statusOptions.map((status) => (
         <option key={status} value={status}>{status}</option>
       ))}
     </select>
   </div>
   ```

   Oznaka `<label>` omogoča poizvedbo `getByLabelText("Status")` v testih in dostopnost.
   Statusi so prikazani kot enum vrednosti (slovenske oznake so izven obsega).
6. **Prazen rezultat** (Z10):
   - `statusFilter` nastavljen → `` `Ni zahtevkov s statusom ${statusFilter}.` ``;
   - sicer → obstoječe »Ni servisnih zahtevkov za prikaz.«

   Filter ostane viden, ker je v glavi (točka 4).

Filter se ne shranjuje v URL ali `localStorage` (izven obsega) – ob osvežitvi strani je spet »Vsi statusi«.

### 4.2 Stil `CustomerRequests.css`

`RequestsList.jsx` že uvaža `CustomerRequests.css`; nova datoteka ni potrebna. Doda se razred
`.status-filter` (oznaka in `select` v vrstici, razmik `8px`, pisava `16px`, obroba `#777` kot
`.new-request-button`). Glava ostane `display: flex; justify-content: space-between`, zato filter
stoji desno od naslova na istem mestu kot gumb »+ Nov zahtevek« pri stranki. `.empty-message` in
`.requests-error` ostaneta nespremenjena.

## 5. Testi

### 5.1 Backend – `backend/tests/requests.test.js`

Nov `describe("filtriranje po statusu", ...)`; vse z mockano bazo (`pool.query.mockResolvedValueOnce`).

- administrator `?status=NEW` → `200`, SQL vsebuje `WHERE status = $1` in `ORDER BY created_at DESC`,
  vrednosti `["NEW"]`, odgovor vsebuje `requests` iz mocka;
- stranka `?status=NEW` → SQL vsebuje `WHERE customer_id = $1 AND status = $2`,
  vrednosti `[customer.id, "NEW"]` (Z3, sprejemni kriterij 5);
- serviser `?status=IN_PROGRESS` → `WHERE technician_id = $1 AND status = $2`,
  vrednosti `[technician.id, "IN_PROGRESS"]`;
- administrator brez parametra → SQL ne vsebuje `WHERE`, vrednosti `[]` (Z3);
- administrator `?status=` → enako kot brez parametra (Z5);
- `?status=new` → `400 { message: "Neveljaven status." }`, `pool.query` ni klican (Z4);
- `?status=UNKNOWN` → `400`, `pool.query` ni klican;
- `?status=NEW&status=CLOSED` → `400`, `pool.query` ni klican;
- SQL pri `?status=CLOSED` ne vsebuje niza `CLOSED` (vrednost samo v parametrih, Z6);
- prazen rezultat (`rows: []`) → `200 { requests: [] }`.

Obstoječi test »stranka dobi samo svoje zahtevke« ostane nespremenjen in preverja, da se brez
filtra nič ne spremeni.

### 5.2 Frontend – `frontend/src/test/RequestsList.test.jsx`

Dopolnitev obstoječe datoteke; `mockFetch` / `jsonResponse` iz `src/test/utils.js`, izbira z
`userEvent.selectOptions` (`@testing-library/user-event`, že v `devDependencies`).

- administrator vidi »Vsi zahtevki« in izbirni seznam »Status« s 6 možnostmi, privzeto
  »Vsi statusi«; prvi klic `fetch` gre na `.../api/requests` brez parametra (Z7);
- stranka in serviser izbirnega seznama ne vidita (`queryByLabelText("Status")` je `null`) (Z11);
- izbira `ASSIGNED` → drugi klic `fetch` na `.../api/requests?status=ASSIGNED` z glavo
  `Authorization`, prikazan je samo vrnjen zahtevek (Z8);
- nato izbira »Vsi statusi« → tretji klic na `.../api/requests` brez parametra, ponovno prikazani
  vsi zahtevki (Z9);
- izbira `CLOSED` s praznim odgovorom → »Ni zahtevkov s statusom CLOSED.«, izbirni seznam je še
  vedno prikazan (Z10);
- napaka pri filtriranju (`jsonResponse({ message: "Neveljaven status." }, false)`) → prikazano
  sporočilo z backenda, izbirni seznam ostane (Z12).

Obstoječi test za stranko ostane nespremenjen (uporablja `findByText`, zato ga vidna glava med
nalaganjem ne zmoti).

## 6. Dokumentacija

### 6.1 `AGENTS.md` – meja 150 vrstic

`AGENTS.md` ima 150 vrstic (meja). Ne dodajamo novih vrstic ali razdelkov: vsaka sprememba
zamenja obstoječe vrstice 1 : 1 (enako število vrstic prej in potem), zato število ostane **točno 150**.
Sprememb je pet (skupaj 7 vrstic); prve tri dopolnijo navodila s pravili, ki jih agent doslej ni
našel v `AGENTS.md`, zadnji dve sledita iz te funkcionalnosti.

**Vrstici 3–4 (uvod) – pravilo o meji 150 vrstic** – 2 → 2. Agent je pravilo doslej poznal le iz
načrta 001; uvod se zgosti, da je prostor za pravilo, potek statusov ostane v celoti:

```diff
-Navodila za AI agente. ServisDesk je spletna aplikacija za prijavo in obravnavo servisnih zahtevkov
-za gospodinjske aparate. Vloge: `CUSTOMER` (stranka), `TECHNICIAN` (serviser), `ADMIN`. Potek: `NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`.
+Navodila za AI agente – **največ 150 vrstic**: spreminjaj z zamenjavo obstoječih vrstic, novih ne dodajaj.
+ServisDesk: servisni zahtevki za gospodinjske aparate. Vloge: `CUSTOMER` (stranka), `TECHNICIAN` (serviser), `ADMIN`. Potek: `NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`.
```

**Vrstici 79–80 (»Dokumentacija – kdaj jo prebrati«) – specifikacijski tok** – 2 → 2. Opis
uporabniških zgodb se zgosti v eno vrstico, sproščena vrstica dobi specifikacijski tok:

```diff
-- `docs/05-uporabniske-zgodbe.md` – uporabniške zgodbe US-01 … US-15 z acceptance kriteriji.
-  **Preberi pred implementacijo nove funkcionalnosti** in se drži kriterijev zgodbe.
+- `docs/05-uporabniske-zgodbe.md` – US-01 … US-15 z acceptance kriteriji. **Preberi pred novo funkcionalnostjo** in se drži kriterijev.
+- Nova funkcionalnost po specifikacijskem toku v `docs/specs/NNN-ime/`: `spec.md` → `plan.md` → `tasks.md` (zgled: `001`).
```

**Vrstica 116 (»Git potek dela«) – repozitorij za PR** – 1 → 1. PR gre v fork, ne v originalni projekt
(`origin` = `https://github.com/DomenDrovenik/riris.git`):

```diff
-- Ko lint in testi uspejo (in uporabnik potrdi): `git push -u origin <veja>` in odpri PR v `main`.
+- Ko lint in testi uspejo (in uporabnik potrdi): `git push -u origin <veja>`, PR v `DomenDrovenik/riris` (fork, ne original), base `main`.
```

**Vrstica 59 (tabela API-ja):**

```diff
-| `GET /api/requests`, `.../:id`, `.../:id/history` | vse vloge | stranka svoje, serviser dodeljene, admin vse (sicer 404); zgodovina od najstarejšega |
+| `GET /api/requests[?status=]`, `.../:id`, `.../:id/history` | vse vloge | stranka svoje, serviser dodeljene, admin vse (sicer 404); neveljaven `status` → 400; zgodovina od najstarejšega |
```

**Vrstica 74 (podvojeni enumi)** – nova konstanta `allowedStatuses` v backendu:

```diff
-(`allowedApplianceTypes`, prehodi) in frontendu (`NewRequest.jsx`, `RequestDetails.jsx`,
+(`allowedApplianceTypes`, `allowedStatuses`, prehodi) in frontendu (`NewRequest.jsx`, `RequestDetails.jsx`,
```

`RequestsList.jsx` je na seznamu že naveden.

Vse zamenjave so 1 : 1, zato se številke vrstic med seboj ne zamikajo. Pred commitom preveri
`wc -l AGENTS.md` → `150`. Če bi katera vrstica postala predolga za berljivost, se skrajša besedilo
v isti vrstici, nova vrstica se ne doda.

### 6.2 Ostalo

- `docs/07-pregled-projekta.md` – nova vrstica v tabeli uporabniških zgodb (za US-12):
  `| US-14 – Filtriranje servisnih zahtevkov glede na status | ✅ | Administrator filtrira seznam po statusu; GET /api/requests?status=<STATUS> (specifikacija docs/specs/002-filtriranje-po-statusu/). |`;
  v zaključku se »filtriranje po statusu« odstrani s seznama neimplementiranih funkcionalnosti.
- `spec.md` – status »implementirano« pred odprtjem PR-ja, da je del istega PR-ja.

## 7. Skilli

| Skill | Uporaba |
|---|---|
| `nova-api-tocka` | sprememba `GET /` v `request.js`: validacija (400) pred poizvedbo, parametriziran SQL, testi z mockano bazo, posodobitev tabele API-ja v `AGENTS.md` (zamenjava 1 : 1, glej 6.1) |
| `nova-stran-ali-komponenta` | spremembe `RequestsList.jsx`, CSS, Vitest testi |
| `nov-adr` | **ne** – ni nove knjižnice ali arhitekturne odločitve |

## 8. Vrstni red dela

1. Backend: `allowedStatuses`, validacija in sestavljanje pogojev v `GET /` + testi →
   `cd backend && npm run lint && npm test`.
2. Frontend: `RequestsList.jsx` (stanje, glava, filter, prazno sporočilo) in CSS.
3. Frontend: testi → `cd frontend && npm run lint && npm test && npm run build`.
4. Ročno preverjanje na pravi bazi (glej 9).
5. Dokumentacija po razdelku 6, vključno z vsemi petimi zamenjavami v `AGENTS.md` (6.1);
   `wc -l AGENTS.md` mora vrniti `150`.
6. Commiti po korakih (`feat: filtriranje zahtevkov po statusu (US-14)`, `test: ...`, `docs: ...`),
   `git push -u origin us-14-filtriranje-po-statusu` in PR v repozitorij **`DomenDrovenik/riris`**
   (fork, ne originalni projekt), base `main` – vse samo s potrditvijo uporabnika. Opis PR-ja ima
   razdelek »Agentno programiranje« (orodje in model, uporaba skillov, posegi uporabnika, spremembe
   `AGENTS.md` z razlogi – glej `tasks.md`, V3); osnutek opisa se pokaže uporabniku pred odprtjem PR-ja.
   Merge naredi uporabnik.

## 9. Tveganja in preverjanje

- **SQL se v testih ne izvede** (baza je mockana), zato testi preverijo le besedilo poizvedbe in
  parametre. Pred PR-jem ročno preverjanje na lokalni bazi (`docker compose up --build` – zahteva
  potrditev uporabnika): kot administrator izberi vsak status in »Vsi statusi«, preveri prazen
  rezultat; kot stranka pokliči `GET /api/requests?status=NEW` in preveri, da ni tujih zahtevkov;
  `?status=new` vrne `400`. UI preveri s Playwrightom na `http://localhost:5173`.
- **Primerjava enuma s tekstovnim parametrom:** `status = $1` primerja stolpec tipa `request_status`
  z nepoznanim tipom parametra – PostgreSQL ga izpelje iz stolpca, zato eksplicitni `::request_status`
  ni potreben. Neveljavna vrednost bi v bazi sprožila napako (`500`), zato je validacija pred
  poizvedbo obvezna, ne le kozmetična.
- **Podvojeni enumi:** statusi so po tej spremembi v `db/init.sql`, `allowedStatuses` v
  `request.js` in `statusOptions` v `RequestsList.jsx` (poleg obstoječih mest). Nov status mora
  biti dodan povsod – zato posodobitev vrstice 74 v `AGENTS.md`.
- **Tekma odgovorov ob hitri menjavi filtra:** rešena z zastavico `ignore` v čiščenju `useEffect`
  (4.1, točka 3); `AbortController` ni potreben.
- **Sprememba postavitve za vse vloge:** glava je zdaj vidna tudi med nalaganjem in ob napaki.
  To je namerno (Z10, Z12), vpliva pa tudi na stranko in serviserja; obstoječi test to pokrije.
- **Meja `AGENTS.md`:** datoteka je pri 150/150 vrsticah; vseh pet sprememb iz 6.1 mora biti
  zamenjav 1 : 1. Pri vrsticah 3–4 in 79–80 se besedilo zgosti, zato ob pregledu PR-ja preveri,
  da se ni izgubilo nobeno pravilo (potek statusov, »preberi pred novo funkcionalnostjo in se drži kriterijev«).
- **Brez straničenja:** filter zmanjša število vrstic, a seznam brez filtra še vedno vrne vse
  zahtevke (straničenje je izven obsega).
