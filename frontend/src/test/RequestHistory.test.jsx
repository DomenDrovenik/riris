import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RequestHistory from "../components/RequestHistory";

const created = {
  id: 1,
  old_status: null,
  new_status: "NEW",
  comment: null,
  created_at: "2026-12-08T09:15:00.000Z",
  user_first_name: "Ana",
  user_last_name: "Novak",
  user_role: "CUSTOMER",
};

const started = {
  id: 2,
  old_status: "ASSIGNED",
  new_status: "IN_PROGRESS",
  comment: "Pridem v ponedeljek.",
  created_at: "2026-12-09T11:00:00.000Z",
  user_first_name: "Marko",
  user_last_name: "Kranjc",
  user_role: "TECHNICIAN",
};

const legacyComment = {
  id: 3,
  old_status: null,
  new_status: null,
  comment: "Starejši komentar.",
  created_at: "2026-12-10T08:30:00.000Z",
  user_first_name: "Petra",
  user_last_name: "Kos",
  user_role: "ADMIN",
};

const renderHistory = (props) =>
  render(<RequestHistory history={[]} loading={false} error="" {...props} />);

describe("RequestHistory", () => {
  it("med nalaganjem prikaže sporočilo o nalaganju", () => {
    renderHistory({ loading: true });

    expect(screen.getByText("Nalaganje zgodovine...")).toBeInTheDocument();
  });

  it("prikaže podano sporočilo napake", () => {
    renderHistory({ error: "Napaka pri pridobivanju zgodovine." });

    expect(
      screen.getByText("Napaka pri pridobivanju zgodovine."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("za prazen seznam prikaže, da ni zapisov", () => {
    renderHistory();

    expect(screen.getByText("Ni zapisov v zgodovini.")).toBeInTheDocument();
  });

  it("prikaže vnose v podanem vrstnem redu z datumom, uporabnikom in vlogo", () => {
    renderHistory({ history: [created, started] });

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);

    expect(
      within(items[0]).getByText(
        new Date(created.created_at).toLocaleString("sl-SI"),
      ),
    ).toBeInTheDocument();
    expect(within(items[0]).getByText(/Ana Novak/)).toHaveTextContent(
      "Ana Novak (Stranka)",
    );
    expect(within(items[1]).getByText(/Marko Kranjc/)).toHaveTextContent(
      "Marko Kranjc (Serviser)",
    );
  });

  it("pri prehodu prikaže prejšnji in novi status, pri ustvarjanju samo novega", () => {
    renderHistory({ history: [created, started] });

    const [createdItem, startedItem] = screen.getAllByRole("listitem");
    expect(within(createdItem).getByText("NEW")).toBeInTheDocument();
    expect(createdItem).not.toHaveTextContent("→");
    expect(
      within(startedItem).getByText("ASSIGNED → IN_PROGRESS"),
    ).toBeInTheDocument();
  });

  it("pri starejšem vnosu brez statusov prikaže samo komentar, brez null", () => {
    renderHistory({ history: [legacyComment] });

    const [item] = screen.getAllByRole("listitem");
    expect(within(item).getByText("Starejši komentar.")).toBeInTheDocument();
    expect(item).not.toHaveTextContent("null");
    expect(item).not.toHaveTextContent("→");
  });

  it("komentar prikaže ob ustreznem vnosu", () => {
    renderHistory({ history: [created, started] });

    const [createdItem, startedItem] = screen.getAllByRole("listitem");
    expect(
      within(startedItem).getByText("Pridem v ponedeljek."),
    ).toBeInTheDocument();
    expect(createdItem).not.toHaveTextContent("Pridem v ponedeljek.");
  });
});
