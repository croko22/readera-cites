import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Book } from "./Book";
import { getBooks } from "../lib/booksStorage";
import { buildBookJson, downloadFile, formatCitationsAsMarkdown, formatCitationsAsText } from "../lib/exportUtils";

const { showToast, toastOptions } = vi.hoisted(() => ({
  showToast: vi.fn(),
  toastOptions: vi.fn(),
}));
vi.mock("toastify-js", () => ({
  default: vi.fn((options) => {
    toastOptions(options);
    return { showToast };
  }),
}));
vi.mock("../lib/booksStorage", () => ({
  getBooks: vi.fn(), getSearchHistory: vi.fn(async () => []),
  addSearchHistory: vi.fn(async () => {}), clearSearchHistory: vi.fn(async () => {}),
}));
vi.mock("../lib/exportUtils", async (importOriginal) => ({ ...await importOriginal(), downloadFile: vi.fn() }));

const book = {
  data: { doc_md5: "b1", doc_file_name_title: "Deep Work", doc_authors: "Cal Newport", doc_favorites_time: 0 },
  citations: [
    { note_body: "Red quote", note_mark: 1, note_page: 5 },
    { note_body: "Blue quote", note_mark: 4, note_page: 10 },
  ],
};
const mountBook = async () => {
  render(<MemoryRouter initialEntries={[{ pathname: "/book/b1", state: book }]}><Routes>
    <Route path="/book/:id" element={<Book />} />
  </Routes></MemoryRouter>);
  await screen.findByRole("heading", { name: "Deep Work" });
};
const openExport = () => fireEvent.keyDown(screen.getByRole("button", { name: "Export" }), { key: "Enter" });

beforeEach(() => {
  vi.clearAllMocks();
  getBooks.mockResolvedValue([book]);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
});
afterEach(() => {
  delete document.execCommand;
  vi.restoreAllMocks();
});

describe("Book clarity", () => {
  it("labels book search and color filters, including their active state", async () => {
    await mountBook();
    expect(screen.getByRole("textbox", { name: "Search citations in this book" })).toBeInTheDocument();
    const all = screen.getByRole("button", { name: "All colors, 2 citations" });
    expect(all).toHaveAttribute("aria-pressed", "true");
    for (const name of ["Gray", "Red", "Yellow", "Green", "Blue"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${name} citations,`) })).toHaveAttribute("aria-pressed", "false");
    }
    const red = screen.getByRole("button", { name: "Red citations, 1" });
    fireEvent.click(red);
    expect(red).toHaveAttribute("aria-pressed", "true");
    expect(all).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Red quote")).toBeInTheDocument();
    expect(screen.queryByText("Blue quote")).not.toBeInTheDocument();
    fireEvent.click(all);
    expect(all).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Blue quote")).toBeInTheDocument();
    const sort = screen.getByRole("combobox", { name: "Sort citations" });
    expect(sort).toHaveValue("page-asc");
    fireEvent.change(sort, { target: { value: "page-desc" } });
    expect(sort).toHaveValue("page-desc");
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Blue quote");
  });

  it("describes the distinct scope of each export format", async () => {
    await mountBook();
    openExport();
    expect(await screen.findByRole("menuitem", { name: "Copy filtered citations" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Download filtered Markdown" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Download complete book analysis JSON/ })).toBeInTheDocument();
  });

  it("preserves filtered clipboard and Markdown payloads and complete JSON exports", async () => {
    await mountBook();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Red" } });
    openExport();
    fireEvent.click((await screen.findAllByRole("menuitem"))[0]);
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(formatCitationsAsText(book, [book.citations[0]])));
    openExport();
    fireEvent.click((await screen.findAllByRole("menuitem"))[1]);
    expect(downloadFile).toHaveBeenLastCalledWith(formatCitationsAsMarkdown(book, [book.citations[0]]), "Deep_Work.md", "text/markdown;charset=utf-8");
    openExport();
    fireEvent.click((await screen.findAllByRole("menuitem"))[2]);
    expect(downloadFile).toHaveBeenLastCalledWith(JSON.stringify(buildBookJson(book), null, 2), "Deep_Work.json", "application/json;charset=utf-8");
  });

  it("reports bulk copy success when delivery uses the clipboard fallback", async () => {
    await mountBook();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error("clipboard denied");
        }),
      },
    });
    document.execCommand = vi.fn(() => true);

    openExport();
    fireEvent.click((await screen.findAllByRole("menuitem"))[0]);

    await waitFor(() =>
      expect(toastOptions).toHaveBeenCalledWith(
        expect.objectContaining({ text: "Copied 2 quotes to clipboard" })
      )
    );
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("reports bulk copy failure when both delivery paths fail", async () => {
    await mountBook();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error("clipboard denied");
        }),
      },
    });
    document.execCommand = vi.fn(() => {
      throw new Error("copy blocked");
    });

    openExport();
    fireEvent.click((await screen.findAllByRole("menuitem"))[0]);

    await waitFor(() =>
      expect(toastOptions).toHaveBeenCalledWith(
        expect.objectContaining({ text: "Failed to copy to clipboard" })
      )
    );
    expect(document.querySelector("textarea")).toBeNull();
  });
});

it("loads direct book routes once without a skeleton timer", async () => {
  render(<MemoryRouter initialEntries={["/book/b1"]}><Routes><Route path="/book/:id" element={<Book />} /></Routes></MemoryRouter>);
  await screen.findByRole("heading", { name: "Deep Work" });
  await waitFor(() => expect(getBooks).toHaveBeenCalledTimes(1));
});

it("opens an exact note-only result beyond the first page and highlights the matching field", async () => {
  const many = { ...book, citations: Array.from({ length: 120 }, (_, i) => ({
    note_body: `Quote ${i}`, note_page: i + 1, note_extra: i === 119 ? "Unique hidden note" : ""
  })) };
  getBooks.mockResolvedValue([many]);
  render(<MemoryRouter initialEntries={[{ pathname: "/book/b1", state: {
    book: many, citationQuery: "unique", citationIndex: 119
  } }]}><Routes><Route path="/book/:id" element={<Book />} /></Routes></MemoryRouter>);
  await screen.findByRole("heading", { name: "Deep Work" });
  expect(screen.getByRole("textbox", { name: "Search citations in this book" })).toHaveValue("unique");
  expect(screen.getByText("Quote 119")).toBeInTheDocument();
  expect(screen.queryByText("Quote 0")).not.toBeInTheDocument();
  expect(document.querySelector("mark")).toHaveTextContent("Unique");
});

it("keeps an explicitly selected common-query result visible even past page one", async () => {
  const many = { ...book, citations: Array.from({ length: 120 }, (_, i) => ({ note_body: `Common quote ${i}`, note_page: i })) };
  getBooks.mockResolvedValue([many]);
  render(<MemoryRouter initialEntries={[{ pathname: "/book/b1", state: {
    book: many, citationQuery: "common", citationIndex: 119,
  } }]}><Routes><Route path="/book/:id" element={<Book />} /></Routes></MemoryRouter>);
  await screen.findByRole("heading", { name: "Deep Work" });
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(screen.getByRole("listitem")).toHaveTextContent("Common quote 119");
  fireEvent.click(screen.getByRole("button", { name: "Show all matches in this book" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(10);
});
