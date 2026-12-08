import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import RequestDetails from "../components/RequestDetails";
import { API_URL } from "../config";
import { jsonResponse, mockFetch } from "./utils";

const technicianUser = { id: 2, role: "TECHNICIAN" };

const assignedRequest = {
  id: 10,
  title: "Pralni stroj ne ožema",
  appliance_type: "WASHING_MACHINE",
  brand: "Bosch",
  model: "WAT28451",
  description: "Boben se ne vrti.",
  status: "ASSIGNED",
  technician_id: 2,
};

const assignedEntry = {
  id: 1,
  old_status: "NEW",
  new_status: "ASSIGNED",
  comment: "Dodeljeno Marku.",
  created_at: "2026-12-08T09:15:00.000Z",
  user_first_name: "Petra",
  user_last_name: "Kos",
  user_role: "ADMIN",
};

const startedEntry = {
  id: 2,
  old_status: "ASSIGNED",
  new_status: "IN_PROGRESS",
  comment: null,
  created_at: "2026-12-08T10:00:00.000Z",
  user_first_name: "Marko",
  user_last_name: "Kranjc",
  user_role: "TECHNICIAN",
};

const renderDetails = () =>
  render(
    <MemoryRouter initialEntries={["/requests/10"]}>
      <Routes>
        <Route path="/requests/:id" element={<RequestDetails />} />
      </Routes>
    </MemoryRouter>,
  );

const historySection = () =>
  screen.getByRole("heading", { name: "Zgodovina zahtevka:" }).parentElement;

describe("RequestDetails – zgodovina zahtevka", () => {
  it("naloži podrobnosti in zgodovino zahtevka z žetonom", async () => {
    localStorage.setItem("token", "zeton-serviserja");
    const fetchMock = mockFetch(
      jsonResponse({ user: technicianUser }),
      jsonResponse({ request: assignedRequest }),
      jsonResponse({ history: [assignedEntry] }),
    );
    renderDetails();

    expect(await screen.findByText("NEW → ASSIGNED")).toBeInTheDocument();
    expect(screen.getByText("Dodeljeno Marku.")).toBeInTheDocument();

    const [url, options] = fetchMock.mock.calls[2];
    expect(url).toBe(`${API_URL}/api/requests/10/history`);
    expect(options.headers.Authorization).toBe("Bearer zeton-serviserja");
  });

  it("ob napaki zgodovine prikaže sporočilo v razdelku, ostala stran deluje", async () => {
    localStorage.setItem("token", "zeton-serviserja");
    mockFetch(
      jsonResponse({ user: technicianUser }),
      jsonResponse({ request: assignedRequest }),
      jsonResponse({ message: "Napaka pri pridobivanju zgodovine." }, false),
    );
    renderDetails();

    const errorMessage = await screen.findByText(
      "Napaka pri pridobivanju zgodovine.",
    );
    expect(historySection()).toContainElement(errorMessage);
    expect(screen.getByText("Pralni stroj ne ožema")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Prevzemi zahtevek" }),
    ).toBeInTheDocument();
  });

  it("po uspešni spremembi statusa osveži zgodovino", async () => {
    localStorage.setItem("token", "zeton-serviserja");
    const fetchMock = mockFetch(
      jsonResponse({ user: technicianUser }),
      jsonResponse({ request: assignedRequest }),
      jsonResponse({ history: [assignedEntry] }),
      jsonResponse({ request: { ...assignedRequest, status: "IN_PROGRESS" } }),
      jsonResponse({ history: [assignedEntry, startedEntry] }),
    );
    const user = userEvent.setup();
    renderDetails();

    await user.click(
      await screen.findByRole("button", { name: "Prevzemi zahtevek" }),
    );

    expect(
      await screen.findByText("ASSIGNED → IN_PROGRESS"),
    ).toBeInTheDocument();
    expect(within(historySection()).getAllByRole("listitem")).toHaveLength(2);

    expect(fetchMock).toHaveBeenCalledTimes(5);
    const [patchUrl, patchOptions] = fetchMock.mock.calls[3];
    expect(patchUrl).toBe(`${API_URL}/api/requests/10/status`);
    expect(patchOptions.method).toBe("PATCH");
    const [historyUrl] = fetchMock.mock.calls[4];
    expect(historyUrl).toBe(`${API_URL}/api/requests/10/history`);
  });
});
