import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import RequestsList from "../components/RequestsList";
import { jsonResponse, mockFetch } from "./utils";

const sampleRequest = {
  id: 1,
  title: "Pečica ne greje",
  appliance_type: "OVEN",
  brand: "Bosch",
  model: "HBA534",
  description: "Grelec ne deluje.",
  status: "NEW",
  created_at: "2026-11-20T10:00:00Z",
};

const renderList = (role) =>
  render(
    <MemoryRouter>
      <RequestsList role={role} />
    </MemoryRouter>,
  );

describe("RequestsList", () => {
  it("stranki prikaže njene zahtevke in gumb za nov zahtevek", async () => {
    mockFetch(jsonResponse({ requests: [sampleRequest] }));
    renderList("CUSTOMER");

    expect(await screen.findByText("Moji zahtevki")).toBeInTheDocument();
    expect(screen.getByText("Pečica ne greje")).toBeInTheDocument();
    expect(screen.getByText("NEW")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Nov zahtevek" })).toBeInTheDocument();
  });
});

const assignedRequest = {
  ...sampleRequest,
  id: 2,
  title: "Pralni stroj ne ožema",
  appliance_type: "WASHING_MACHINE",
  status: "ASSIGNED",
};

describe("RequestsList – filter po statusu", () => {
  it("administratorju prikaže filter s privzeto možnostjo »Vsi statusi«", async () => {
    const fetchMock = mockFetch(jsonResponse({ requests: [sampleRequest] }));
    renderList("ADMIN");

    expect(await screen.findByText("Pečica ne greje")).toBeInTheDocument();
    expect(screen.getByText("Vsi zahtevki")).toBeInTheDocument();

    const filter = screen.getByLabelText("Status");
    expect(filter).toHaveValue("");
    expect(
      within(filter)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Vsi statusi", "NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]);

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/requests$/);
  });

  it.each(["CUSTOMER", "TECHNICIAN"])("vlogi %s filtra ne prikaže", async (role) => {
    mockFetch(jsonResponse({ requests: [sampleRequest] }));
    renderList(role);

    expect(await screen.findByText("Pečica ne greje")).toBeInTheDocument();
    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();
  });

  it("ob izbiri statusa naloži samo zahtevke s tem statusom", async () => {
    localStorage.setItem("token", "testni-zeton");
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      jsonResponse({ requests: [sampleRequest, assignedRequest] }),
      jsonResponse({ requests: [assignedRequest] }),
    );
    renderList("ADMIN");
    await screen.findByText("Pečica ne greje");

    await user.selectOptions(screen.getByLabelText("Status"), "ASSIGNED");

    expect(await screen.findByText("Pralni stroj ne ožema")).toBeInTheDocument();
    expect(screen.queryByText("Pečica ne greje")).not.toBeInTheDocument();

    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toMatch(/\/api\/requests\?status=ASSIGNED$/);
    expect(options.headers.Authorization).toBe("Bearer testni-zeton");
  });

  it("izbira »Vsi statusi« odstrani filter in prikaže vse zahtevke", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      jsonResponse({ requests: [sampleRequest, assignedRequest] }),
      jsonResponse({ requests: [assignedRequest] }),
      jsonResponse({ requests: [sampleRequest, assignedRequest] }),
    );
    renderList("ADMIN");
    await screen.findByText("Pečica ne greje");

    const filter = screen.getByLabelText("Status");
    await user.selectOptions(filter, "ASSIGNED");
    await screen.findByText("Pralni stroj ne ožema");
    expect(screen.queryByText("Pečica ne greje")).not.toBeInTheDocument();

    await user.selectOptions(filter, "");

    expect(await screen.findByText("Pečica ne greje")).toBeInTheDocument();
    expect(screen.getByText("Pralni stroj ne ožema")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/requests$/);
  });

  it("za status brez zahtevkov prikaže obvestilo, filter ostane na voljo", async () => {
    const user = userEvent.setup();
    mockFetch(
      jsonResponse({ requests: [sampleRequest] }),
      jsonResponse({ requests: [] }),
    );
    renderList("ADMIN");
    await screen.findByText("Pečica ne greje");

    await user.selectOptions(screen.getByLabelText("Status"), "CLOSED");

    expect(
      await screen.findByText("Ni zahtevkov s statusom CLOSED."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toHaveValue("CLOSED");
  });

  it("ob napaki pri filtriranju prikaže sporočilo z backenda, filter ostane", async () => {
    const user = userEvent.setup();
    mockFetch(
      jsonResponse({ requests: [sampleRequest] }),
      jsonResponse({ message: "Neveljaven status." }, false),
    );
    renderList("ADMIN");
    await screen.findByText("Pečica ne greje");

    await user.selectOptions(screen.getByLabelText("Status"), "NEW");

    expect(await screen.findByText("Neveljaven status.")).toBeInTheDocument();
    expect(screen.queryByText("Pečica ne greje")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
  });
});
