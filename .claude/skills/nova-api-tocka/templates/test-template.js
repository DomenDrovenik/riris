// Predloga za teste nove rute. Shrani kot backend/tests/<vir>.test.js in prilagodi
// pot (/api/requests/10/sub-path), vloge in pričakovane odgovore.
jest.mock("../src/db", () => ({ query: jest.fn() }));

const request = require("supertest");
const pool = require("../src/db");
const app = require("../src/app");
const { tokenFor, customer, technician, admin } = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

beforeEach(() => {
  jest.clearAllMocks();
});

describe("opis vira", () => {
  test("vrne podatke za dovoljeno vlogo (200)", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 10 }] });

    const res = await request(app).get("/api/requests/10/sub-path").set(auth(customer));

    expect(res.status).toBe(200);
    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("customer_id = $2");
    expect(values).toEqual(["10", customer.id]);
  });

  test("zavrne zahtevo brez žetona (401)", async () => {
    const res = await request(app).get("/api/requests/10/sub-path");

    expect(res.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("zavrne napačno vlogo (403)", async () => {
    const res = await request(app).get("/api/requests/10/sub-path").set(auth(technician));

    expect(res.status).toBe(403);
  });

  test("zavrne neveljaven vhod (400)", async () => {
    const res = await request(app)
      .post("/api/requests/10/sub-path")
      .set(auth(admin))
      .send({});

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });
});
