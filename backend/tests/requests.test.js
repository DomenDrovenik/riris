jest.mock("../src/db", () => ({ query: jest.fn() }));

const request = require("supertest");
const pool = require("../src/db");
const app = require("../src/app");
const { tokenFor, customer, technician, admin } = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

const existing = (status, technicianId = technician.id) => ({
  rows: [{ id: 10, status, technician_id: technicianId }],
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("servisni zahtevki", () => {
  test("zavrne neveljavno vrsto aparata (400)", async () => {
    const res = await request(app)
      .post("/api/requests")
      .set(auth(customer))
      .send({
        title: "Toaster ne dela",
        description: "Ne greje.",
        applianceType: "TOASTER",
        brand: "X",
        model: "Y",
      });

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("ob ustvarjanju zahtevka zapiše vnos NEW v zgodovino (201)", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 10, status: "NEW" }] });

    const res = await request(app)
      .post("/api/requests")
      .set(auth(customer))
      .send({
        title: "Hladilnik ne hladi",
        description: "Notranjost je topla.",
        applianceType: "REFRIGERATOR",
        brand: "Gorenje",
        model: "NRK6192",
      });

    expect(res.status).toBe(201);
    expect(res.body.request).toEqual({ id: 10, status: "NEW" });
    expect(pool.query).toHaveBeenCalledTimes(1);
    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("INSERT INTO service_history");
    expect(sql).toContain("new_request.status");
    expect(values[5]).toBe(customer.id);
  });

  test("stranka dobi samo svoje zahtevke", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await request(app).get("/api/requests").set(auth(customer));

    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("WHERE customer_id = $1");
    expect(values).toEqual([customer.id]);
  });

  test("ne dovoli dodelitve uporabniku, ki ni serviser (400)", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 1, role: "CUSTOMER" }] });

    const res = await request(app)
      .patch("/api/requests/10/assign")
      .set(auth(admin))
      .send({ technicianId: 1 });

    expect(res.status).toBe(400);
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("ob dodelitvi brez komentarja zapiše vnos v zgodovino (200)", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: technician.id, role: "TECHNICIAN" }] })
      .mockResolvedValueOnce({ rows: [{ id: 10, status: "ASSIGNED" }] });

    const res = await request(app)
      .patch("/api/requests/10/assign")
      .set(auth(admin))
      .send({ technicianId: technician.id });

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe("ASSIGNED");
    const [sql, values] = pool.query.mock.calls[1];
    expect(sql).toContain("INSERT INTO service_history");
    expect(values).toEqual([technician.id, "10", null, admin.id]);
  });

  test("ob dodelitvi shrani obrezan komentar", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: technician.id, role: "TECHNICIAN" }] })
      .mockResolvedValueOnce({ rows: [{ id: 10, status: "ASSIGNED" }] });

    await request(app)
      .patch("/api/requests/10/assign")
      .set(auth(admin))
      .send({ technicianId: technician.id, comment: "  Nujno  " });

    const [, values] = pool.query.mock.calls[1];
    expect(values[2]).toBe("Nujno");
  });

  test("dodelitev neobstoječega zahtevka vrne 404", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: technician.id, role: "TECHNICIAN" }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .patch("/api/requests/999/assign")
      .set(auth(admin))
      .send({ technicianId: technician.id });

    expect(res.status).toBe(404);
  });

  test("za status RESOLVED zahteva zaključni komentar (400)", async () => {
    pool.query.mockResolvedValueOnce(existing("IN_PROGRESS"));

    const res = await request(app)
      .patch("/api/requests/10/status")
      .set(auth(technician))
      .send({ status: "RESOLVED", comment: "   " });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Zaključni komentar je obvezen.");
  });

  test("ob spremembi statusa brez komentarja zapiše prejšnji in novi status", async () => {
    pool.query
      .mockResolvedValueOnce(existing("ASSIGNED"))
      .mockResolvedValueOnce({ rows: [{ id: 10, status: "IN_PROGRESS" }] });

    const res = await request(app)
      .patch("/api/requests/10/status")
      .set(auth(technician))
      .send({ status: "IN_PROGRESS" });

    expect(res.status).toBe(200);
    const [sql, values] = pool.query.mock.calls[1];
    expect(sql).toContain("INSERT INTO service_history");
    expect(values).toEqual([
      "IN_PROGRESS",
      "10",
      "ASSIGNED",
      null,
      technician.id,
    ]);
  });

  test("nedovoljen prehod statusa ne zapiše ničesar (400)", async () => {
    pool.query.mockResolvedValueOnce(existing("NEW"));

    const res = await request(app)
      .patch("/api/requests/10/status")
      .set(auth(technician))
      .send({ status: "RESOLVED", comment: "Popravljeno." });

    expect(res.status).toBe(400);
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("serviser ne more spremeniti tujega zahtevka (403)", async () => {
    pool.query.mockResolvedValueOnce(existing("ASSIGNED", 99));

    const res = await request(app)
      .patch("/api/requests/10/status")
      .set(auth(technician))
      .send({ status: "IN_PROGRESS" });

    expect(res.status).toBe(403);
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("administrator zapre rešen zahtevek (RESOLVED -> CLOSED)", async () => {
    pool.query
      .mockResolvedValueOnce(existing("RESOLVED"))
      .mockResolvedValueOnce({ rows: [{ id: 10, status: "CLOSED" }] });

    const res = await request(app)
      .patch("/api/requests/10/status")
      .set(auth(admin))
      .send({ status: "CLOSED" });

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe("CLOSED");
  });
});

describe("zgodovina zahtevka", () => {
  const historyEntry = {
    id: 1,
    old_status: null,
    new_status: "NEW",
    comment: null,
    created_at: "2026-12-08T09:15:00.000Z",
    user_first_name: "Ana",
    user_last_name: "Novak",
    user_role: "CUSTOMER",
  };

  test("zavrne zahtevo brez žetona (401)", async () => {
    const res = await request(app).get("/api/requests/10/history");

    expect(res.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("zavrne neveljaven žeton (401)", async () => {
    const res = await request(app)
      .get("/api/requests/10/history")
      .set({ Authorization: "Bearer neveljaven" });

    expect(res.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("stranka dobi zgodovino svojega zahtevka (200)", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 10 }] })
      .mockResolvedValueOnce({ rows: [historyEntry] });

    const res = await request(app)
      .get("/api/requests/10/history")
      .set(auth(customer));

    expect(res.status).toBe(200);
    expect(res.body.history).toEqual([historyEntry]);

    const [accessSql, accessValues] = pool.query.mock.calls[0];
    expect(accessSql).toContain("AND customer_id = $2");
    expect(accessValues).toEqual(["10", customer.id]);

    const [historySql, historyValues] = pool.query.mock.calls[1];
    expect(historySql).toContain("JOIN users u ON u.id = h.user_id");
    expect(historySql).toContain("ORDER BY h.created_at ASC, h.id ASC");
    expect(historyValues).toEqual(["10"]);
  });

  test("serviser lahko bere samo zgodovino dodeljenih zahtevkov", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 10 }] })
      .mockResolvedValueOnce({ rows: [] });

    await request(app).get("/api/requests/10/history").set(auth(technician));

    const [accessSql, accessValues] = pool.query.mock.calls[0];
    expect(accessSql).toContain("AND technician_id = $2");
    expect(accessValues).toEqual(["10", technician.id]);
  });

  test("administrator lahko bere zgodovino vseh zahtevkov", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 10 }] })
      .mockResolvedValueOnce({ rows: [] });

    await request(app).get("/api/requests/10/history").set(auth(admin));

    const [accessSql, accessValues] = pool.query.mock.calls[0];
    expect(accessSql).not.toContain("customer_id");
    expect(accessSql).not.toContain("technician_id");
    expect(accessValues).toEqual(["10"]);
  });

  test("za tuj ali neobstoječ zahtevek vrne 404", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get("/api/requests/10/history")
      .set(auth(customer));

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(
      "Servisni zahtevek ne obstaja ali nimate dostopa.",
    );
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("za zahtevek brez vnosov vrne prazen seznam (200)", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 10 }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get("/api/requests/10/history")
      .set(auth(admin));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ history: [] });
  });

  test("ob napaki baze vrne 500", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValueOnce(new Error("povezava prekinjena"));

    const res = await request(app)
      .get("/api/requests/10/history")
      .set(auth(admin));

    expect(res.status).toBe(500);
    expect(res.body.message).toBe(
      "Napaka pri pridobivanju zgodovine servisnega zahtevka.",
    );
    console.error.mockRestore();
  });
});

describe("filtriranje po statusu", () => {
  test.each(["new", "UNKNOWN"])(
    "zavrne neveljaven status %s (400) brez klica baze",
    async (status) => {
      const res = await request(app)
        .get("/api/requests")
        .query({ status })
        .set(auth(admin));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Neveljaven status.");
      expect(pool.query).not.toHaveBeenCalled();
    },
  );

  test("zavrne ponovljen parameter status (400) brez klica baze", async () => {
    const res = await request(app)
      .get("/api/requests?status=NEW&status=CLOSED")
      .set(auth(admin));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Neveljaven status.");
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("prazen status obravnava kot brez filtra", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get("/api/requests?status=")
      .set(auth(admin));

    expect(res.status).toBe(200);
    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).not.toContain("WHERE");
    expect(values).toEqual([]);
  });

  test("administrator dobi samo zahtevke z izbranim statusom (200)", async () => {
    const rows = [{ id: 10, title: "Pečica ne greje", status: "NEW" }];
    pool.query.mockResolvedValueOnce({ rows });

    const res = await request(app)
      .get("/api/requests?status=NEW")
      .set(auth(admin));

    expect(res.status).toBe(200);
    expect(res.body.requests).toEqual(rows);
    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("WHERE status = $1");
    expect(sql).toContain("ORDER BY created_at DESC");
    expect(values).toEqual(["NEW"]);
  });

  test("stranka s filtrom še vedno dobi samo svoje zahtevke", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await request(app).get("/api/requests?status=NEW").set(auth(customer));

    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("WHERE customer_id = $1 AND status = $2");
    expect(values).toEqual([customer.id, "NEW"]);
  });

  test("serviser s filtrom še vedno dobi samo dodeljene zahtevke", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await request(app)
      .get("/api/requests?status=IN_PROGRESS")
      .set(auth(technician));

    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("WHERE technician_id = $1 AND status = $2");
    expect(values).toEqual([technician.id, "IN_PROGRESS"]);
  });

  test("administrator brez filtra dobi vse zahtevke", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await request(app).get("/api/requests").set(auth(admin));

    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).not.toContain("WHERE");
    expect(values).toEqual([]);
  });

  test("vrednost statusa gre samo v parametre, ne v SQL", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await request(app).get("/api/requests?status=CLOSED").set(auth(admin));

    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).not.toContain("CLOSED");
    expect(values).toEqual(["CLOSED"]);
  });

  test("za status brez zahtevkov vrne prazen seznam (200)", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get("/api/requests?status=RESOLVED")
      .set(auth(admin));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ requests: [] });
  });
});
