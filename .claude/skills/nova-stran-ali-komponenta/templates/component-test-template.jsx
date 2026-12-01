// Predloga za test. Shrani kot frontend/src/test/<ImeKomponente>.test.jsx in preimenuj
// nadomestna imena (ImeKomponente, api-path, items, name) enako kot v komponenti.
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import ImeKomponente from "../pages/ImeKomponente";
import { jsonResponse, mockFetch } from "./utils";

const renderImeKomponente = () =>
  render(
    <MemoryRouter initialEntries={["/api-path"]}>
      <Routes>
        <Route path="/api-path" element={<ImeKomponente />} />
        <Route path="/login" element={<p>Prijava</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("ImeKomponente", () => {
  it("prikaže podatke z backenda in pošlje žeton", async () => {
    localStorage.setItem("token", "testni-zeton");
    const fetchMock = mockFetch(jsonResponse({ items: [{ id: 1, name: "Primer" }] }));
    renderImeKomponente();

    expect(await screen.findByText("Primer")).toBeInTheDocument();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:3000/api/api-path");
    expect(options.headers.Authorization).toBe("Bearer testni-zeton");
  });

  it("prikaže sporočilo napake z backenda", async () => {
    localStorage.setItem("token", "testni-zeton");
    mockFetch(jsonResponse({ message: "Nimate dovoljenja." }, false));
    renderImeKomponente();

    expect(await screen.findByText("Nimate dovoljenja.")).toBeInTheDocument();
  });

  it("brez žetona preusmeri na prijavo", async () => {
    renderImeKomponente();

    expect(await screen.findByText("Prijava")).toBeInTheDocument();
  });
});
