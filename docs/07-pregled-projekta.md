# Pregled projekta

Pregled prevzetega projekta ServisDesk: katere MVP funkcionalnosti so implementirane in ali zadoščajo izbranim uporabniškim zgodbam.

Legenda: ✅ implementirano, ⚠️ delno implementirano, ❌ ni implementirano

## MVP funkcionalnosti

| MVP funkcionalnost | Stanje | Opomba |
|---|---|---|
| Registracija in prijava uporabnika | ✅ | JWT avtentikacija, gesla zgoščena z bcrypt, dostop omejen glede na vlogo. |
| Ustvarjanje novega servisnega zahtevka | ✅ | Obrazec z validacijo na frontendu in backendu. |
| Pregled servisnih zahtevkov | ✅ | Stranka vidi svoje, serviser dodeljene, administrator vse zahtevke. |
| Dodelitev zahtevka serviserju | ✅ | Administrator izbere serviserja, status se spremeni v `ASSIGNED`. |
| Spreminjanje statusa zahtevka | ✅ | Dovoljeni so le pravilni prehodi glede na vlogo. |
| Dodajanje komentarjev k zahtevku | ✅ | Komentarji se shranijo v bazo. |
| Vnos rešitve in označitev kot rešeno (serviser) | ✅ | Zaključni komentar je obvezen. |
| Zaključek rešenega zahtevka (administrator) | ✅ | Prehod `RESOLVED → CLOSED`. |

Glavni potek obravnave zahtevka (`NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`) deluje v celoti. 

## Pregled uporabniških zgodb

| Uporabniška zgodba | Zadošča | Opomba |
|---|---|---|
| US-01 – Registracija in prijava | ✅ | Vsi kriteriji izpolnjeni. Manjkata le gumb za odjavo in povezava na prijavo z domače strani. |
| US-02 – Ustvarjanje servisnega zahtevka | ✅ | Vsi kriteriji izpolnjeni. |
| US-07 – Dodelitev zahtevka serviserju | ✅ | Dodelitev deluje |
| US-10 – Dodajanje komentarjev | ✅ | Komentar se shrani z uporabnikom in časom|
| US-12 – Označitev zahtevka kot rešenega | ✅ | Pravila (samo dodeljeni serviser, samo iz `IN_PROGRESS`, obvezen komentar) delujejo |
| US-14 – Filtriranje servisnih zahtevkov glede na status | ✅ | Administrator filtrira seznam zahtevkov po statusu (»Vsi statusi« odstrani filter); `GET /api/requests?status=<STATUS>`, neveljaven status vrne `400`, omejitev po vlogi ostane (specifikacija `docs/specs/002-filtriranje-po-statusu/`). |
| US-15 – Pregled zgodovine servisnega zahtevka | ✅ | Ustvarjanje, dodelitev in spremembe statusa se beležijo (prejšnji/novi status, komentar, uporabnik, čas); `GET /api/requests/:id/history` in prikaz na strani zahtevka. Zahtevki pred spremembo nimajo vnosa `NEW` (specifikacija `docs/specs/001-zgodovina-zahtevka/`). |

## Zaključek

Implementirane funkcionalnosti pokrivajo glavni MVP potek in kriterije izbranih uporabniških zgodb. Funkcionalnosti izven MVP (fotografije, e-poštna obvestila) še niso implementirane.
