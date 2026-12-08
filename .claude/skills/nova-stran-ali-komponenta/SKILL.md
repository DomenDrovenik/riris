---
name: nova-stran-ali-komponenta
description: Uporabi, ko je treba v frontend ServisDeska (React + Vite) dodati novo stran, komponento ali spremeniti obstoječ zaslon – npr. nov obrazec, seznam, filter, prikaz zgodovine ali gumb za akcijo, ki kliče backend API. Vodi skozi strukturo datotek, klice API-ja z JWT, stanja nalaganja/napake, CSS, poti v App.jsx in Vitest teste.
---

# Nova stran ali komponenta (frontend)

## 1. Preden začneš

1. Preberi uporabniško zgodbo v `docs/05-uporabniske-zgodbe.md` in wireframe v
   `docs/06-wireframes.md` / `docs/wireframes/*.png` (izgled zaslona).
2. Preveri v tabeli API-ja v `AGENTS.md`, ali backend točka že obstaja. Če ne, jo najprej dodaj
   s skillom `nova-api-tocka`.

## 2. Kam gre koda

- **Stran** (ima svojo URL pot) → `frontend/src/pages/<Ime>.jsx` in pot v `src/App.jsx`:
  `<Route path="/<pot>" element={<Ime />} />`.
- **Komponenta** (del strani, prejme props) → `frontend/src/components/<Ime>.jsx`.
- Stil → `frontend/src/styles/<Ime>.css`, uvožen na vrhu komponente (`import "../styles/<Ime>.css";`).
  Razredi v kebab-case (`requests-page`, `request-row`). Novih UI knjižnic ne dodajaj.
- Datoteke in komponente v PascalCase, funkcijske komponente z `export default` na koncu.

## 3. Pravila

Izhodišče je `templates/component-template.jsx`.

1. URL backenda vedno iz `import { API_URL } from "../config";` – nikoli na trdo.
2. Žeton: `localStorage.getItem("token")`, header `Authorization: \`Bearer ${token}\``.
   Brez žetona ali ob `401` iz `/api/auth/me` → `localStorage.removeItem("token")` in
   `navigate("/login")`.
3. Vlogo uporabnika dobiš iz `GET /api/auth/me` (`data.user.role`) ali prek propsa `role`.
   Prikaz gumbov/akcij glede na vlogo in status mora ustrezati pravilom prehodov v `AGENTS.md`
   (frontend skrije akcijo, backend jo mora vseeno zavrniti).
4. Vsak klic v `try/catch/finally` s stanji `loading` in `error`:
   - `!response.ok` → `setError(data.message || "Napaka pri ...")` (sporočilo z backenda ima prednost),
   - `catch` → `console.error(error)` in `"Napaka pri povezavi s strežnikom."`.
5. Obrazci: kontrolirana polja v enem `formData` stanju, `handleChange` po `name`,
   `event.preventDefault()`, validacija pred klicem, vsak `<input>` ima `<label htmlFor>`
   (testi iščejo po labeli). Med pošiljanjem onemogoči gumb (`disabled={loading}`).
6. Vsa besedila za uporabnika v slovenščini. Enum vrednosti (`WASHING_MACHINE`, `IN_PROGRESS`)
   pošiljaj backendu nespremenjene; za prikaz uporabi slovenske oznake. Nove enum vrednosti
   uskladi z `db/init.sql` in backendom.
7. Datume prikazuj z `toLocaleDateString("sl-SI")`.
8. Stanja (npr. `loading`, `error`) ne nastavljaj sinhrono na začetku `useEffect` – ESLint
   (`react-hooks/set-state-in-effect`) to zavrne. Ponastavi ga v upravljalniku dogodka, ki sproži
   ponovno nalaganje (npr. `onChange` filtra), v učinku pa ga nastavljaj šele po `await`.

## 4. Testi

Izhodišče je `templates/component-test-template.jsx` → `frontend/src/test/<Ime>.test.jsx`.

- `mockFetch(jsonResponse(...), ...)` iz `src/test/utils.js` – en odgovor na vsak `fetch`, v
  vrstnem redu klicev (npr. najprej `/api/auth/me`, nato podatki). `jsonResponse(data, false)` = napaka.
- Rendiraj v `MemoryRouter`; za strani s `useParams` ali preusmeritvijo uporabi `initialEntries`
  in `Routes` z ciljno potjo (glej `NewRequest.test.jsx`).
- Poizvedbe po vlogi/besedilu/labeli (`getByRole`, `findByText`, `getByLabelText`), interakcije z
  `userEvent.setup()`.
- Pokrij vsaj: uspešen prikaz/oddajo (preveri URL, metodo, `Authorization` in telo klica) in prikaz
  napake. `setup.js` po vsakem testu počisti `localStorage` in mocke.
- Imena testov v slovenščini (`it("prikaže napako, ko ...", ...)`).

## 5. Zaključek

1. V `frontend/` zaženi `npm run lint && npm test && npm run build` – vse mora uspeti.
2. Če si spremenil tudi backend, zaženi še `npm run lint && npm test` v `backend/`.
3. Commit: `feat: dodan <opis> v uporabniškem vmesniku (US-XX)`.
