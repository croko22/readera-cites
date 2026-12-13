import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Settings } from "./Settings";

const storage = vi.hoisted(() => ({
  clearAllData: vi.fn(),
  clearSearchHistory: vi.fn(),
  getSettings: vi.fn(),
  getStorageInfo: vi.fn(),
  setSettings: vi.fn(),
}));

vi.mock("@/lib/booksStorage", () => storage);

const renderSettings = () =>
  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>
  );

const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;

beforeEach(() => {
  if (!originalScrollIntoView) {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  }
  vi.resetAllMocks();
  storage.getSettings.mockResolvedValue({ defaultFilter: 0, theme: "dark" });
  storage.getStorageInfo.mockResolvedValue({
    backend: "IndexedDB",
    totalSizeFormatted: "1.0 KB",
    usagePercent: 1,
    totalBooks: 2,
    totalCitations: 3,
  });
  storage.clearAllData.mockResolvedValue(undefined);
  storage.clearSearchHistory.mockResolvedValue(undefined);
});

afterEach(() => {
  if (originalScrollIntoView) {
    HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
  } else {
    delete HTMLElement.prototype.scrollIntoView;
  }
});

describe("Settings accessibility", () => {
  it("uses a sequential heading hierarchy for the page sections", async () => {
    renderSettings();

    await screen.findByRole("heading", { name: "Settings", level: 1 });

    expect(
      screen.getAllByRole("heading").map(({ tagName, textContent }) => [
        tagName,
        textContent.trim(),
      ])
    ).toEqual([
      ["H1", "Settings"],
      ["H2", "Default Citation Filter"],
      ["H2", "Storage"],
      ["H2", "Data"],
    ]);
  });

  it("programmatically names and describes the default citation filter combobox", async () => {
    renderSettings();

    const filter = await screen.findByRole("combobox", {
      name: "Default Citation Filter",
      description:
        "Minimum citations per book used as the initial filter when uploading a new library file.",
    });

    expect(filter).toBeInTheDocument();
  });

  it("keeps the filter keyboard operable and clearing data confirmation-only", async () => {
    renderSettings();

    const filter = await screen.findByRole("combobox", {
      name: "Default Citation Filter",
    });
    filter.focus();
    fireEvent.keyDown(filter, { key: "ArrowDown" });
    expect(await screen.findByRole("listbox")).toBeInTheDocument();

    fireEvent.keyDown(filter, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Clear all data" }));
    expect(
      await screen.findByRole("alertdialog", { name: "Clear all data?" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(storage.clearAllData).not.toHaveBeenCalled());
  });
});
