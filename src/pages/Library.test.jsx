beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useNavigate } from "react-router-dom";
import { Book } from "./Book";
import { Library } from "./Library";
import { useLibraryFilters } from "../hooks/useLibraryFilters";
import { getBooks } from "../lib/booksStorage";
import { downloadFile } from "../lib/exportUtils";

vi.mock("../lib/booksStorage", () => ({
  getBooks: vi.fn(), getSearchHistory: vi.fn(async () => []),
  addSearchHistory: vi.fn(async () => {}), clearSearchHistory: vi.fn(async () => {}),
}));
vi.mock("../lib/exportUtils", async (importOriginal) => ({ ...await importOriginal(), downloadFile: vi.fn() }));

const books = ["Deep Work", "Another Book"].map((title, index) => ({
  data: { doc_md5: `b${index}`, doc_file_name_title: title, doc_favorites_time: 0 },
  citations: [{ note_body: "A quote" }],
}));

it("surfaces continue reading and this week's highlight activity", async () => {
  const now = Date.now();
  getBooks.mockResolvedValue([
    {
      data: {
        doc_md5: "b1",
        doc_file_name_title: "Deep Work",
        doc_authors: "Cal Newport",
        doc_favorites_time: 0,
        doc_last_read_time: now,
      },
      citations: [{ note_body: "A quote", note_timestamp: now }],
    },
    {
      data: {
        doc_md5: "b2",
        doc_file_name_title: "Older Book",
        doc_authors: "Someone",
        doc_favorites_time: 0,
        doc_last_read_time: now - 1000,
      },
      citations: [{ note_body: "Old quote", note_timestamp: now - 8 * 24 * 60 * 60 * 1000 }],
    },
  ]);

  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>);

  expect(await screen.findByText("Continue reading")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Continue reading Deep Work" })).toHaveAttribute(
    "href",
    "/book/b1"
  );
  expect(screen.getByText("1 highlight this week")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Recent highlights" })).toHaveAttribute(
    "href",
    "/timeline"
  );
});

it("names complete-library export and retains all books despite an active title search", async () => {  getBooks.mockResolvedValue(books);
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>);
  const search = await screen.findByRole("textbox", { name: "Search book titles" });
  fireEvent.change(search, { target: { value: "Deep" } });
  expect(screen.queryByRole("link", { name: "Another Book" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Library actions"));
  expect(screen.getByText(/not a restorable backup/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Download complete library analysis JSON" }));
  const [json, filename, mime] = downloadFile.mock.calls.at(-1);
  const exported = JSON.parse(json);
  expect(exported.totalBooks).toBe(2);
  expect(exported.books.map((entry) => entry.title)).toEqual(["Deep Work", "Another Book"]);
  expect(filename).toBe("readera-library.json");
  expect(mime).toBe("application/json");
});

it("bounds title and citation groups, expands without losing results, and resets new queries", async () => {
  getBooks.mockResolvedValue(Array.from({ length: 85 }, (_, i) => ({
    data: { doc_md5: `many-${i}`, doc_file_name_title: `Book ${i}`, doc_favorites_time: 0 },
    citations: [{ note_body: "world" }],
  })));
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>);
  await screen.findByRole("link", { name: "Book 0" });
  expect(screen.queryByRole("link", { name: "Book 40" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show more books" }));
  expect(screen.getByRole("link", { name: "Book 79" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show more books" }));
  expect(screen.getByRole("link", { name: "Book 84" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Show more books" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "Citations: search all citations" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search all citations" }), { target: { value: "world" } });
  expect(screen.getAllByRole("button", { name: /^Open Book/ })).toHaveLength(40);
  fireEvent.click(screen.getByRole("button", { name: "Show more matching books" }));
  expect(screen.getAllByRole("button", { name: /^Open Book/ })).toHaveLength(80);
  fireEvent.click(screen.getByRole("button", { name: "Show more matching books" }));
  expect(screen.getAllByRole("button", { name: /^Open Book/ })).toHaveLength(85);
  expect(screen.queryByRole("button", { name: "Show more matching books" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Search all citations" }), { target: { value: "worl" } });
  expect(screen.getAllByRole("button", { name: /^Open Book/ })).toHaveLength(40);
});

it("retains Insights book identity while typing and still applies secondary filters", () => {
  const seen = [];
  const Probe = () => {
    const filters = useLibraryFilters(books, { searchMode: "insights" });
    seen.push(filters.filteredBooks);
    return <><button onClick={() => filters.setSearchText("world")}>Type</button><button onClick={() => filters.setMinCitations("2")}>Minimum</button></>;
  };
  render(<Probe />);
  fireEvent.click(screen.getByText("Type"));
  expect(seen.at(-1)).toBe(seen[0]);
  fireEvent.click(screen.getByText("Minimum"));
  expect(seen.at(-1)).toEqual([]);
});

it("renders immediately after storage resolves without a loading floor", async () => {
  vi.useFakeTimers();
  try {
    getBooks.mockResolvedValue(books);
    const { act } = await import("@testing-library/react");
    await act(async () => { render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>); });
    expect(screen.getByRole("link", { name: "Deep Work" })).toBeInTheDocument();
  } finally { vi.useRealTimers(); }
});

it.each(["exact", "all"])("restores progressive rows and %s result focus after returning", async (target) => {
  getBooks.mockResolvedValue(Array.from({ length: 85 }, (_, i) => ({
    data: { doc_md5: `restore-${i}`, doc_file_name_title: `Restored ${i}`, doc_favorites_time: 0 },
    citations: Array.from({ length: 4 }, (_, j) => ({ note_body: `world ${i}-${j}`, note_page: j })),
  })));
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID(), state: {
    libraryContext: { filters: { searchMode: "citations", searchText: "world" }, citationLimit: 80, titleLimit: 80 },
  } }]}><Routes><Route path="/" element={<Library />} /><Route path="/book/:id" element={<Book />} /></Routes></MemoryRouter>);
  await screen.findByRole("button", { name: "Open Restored 79" });
  expect(screen.queryByRole("button", { name: "Open Restored 80" })).not.toBeInTheDocument();
  const key = target === "exact" ? "citation:restore-79:0" : "all:restore-79";
  const result = document.querySelector(`[data-library-focus="${key}"]`);
  result.focus();
  fireEvent.click(result);
  await screen.findByRole("heading", { name: "Restored 79" });
  fireEvent.click(screen.getByRole("link", { name: "Back to Library" }));
  await screen.findByRole("button", { name: "Open Restored 79" });
  await waitFor(() => expect(document.activeElement).toHaveAttribute("data-library-focus", key));
  expect(getBooks).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByRole("textbox", { name: "Search all citations" }), { target: { value: "worl" } });
  expect(screen.queryByRole("button", { name: "Open Restored 79" })).not.toBeInTheDocument();
});

it("groups secondary filters without removing reset and returns disclosure focus on Escape", async () => {
  getBooks.mockResolvedValue(books);
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>);
  await screen.findByRole("link", { name: "Deep Work" });
  const summary = screen.getByText("Filters");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(screen.getByRole("combobox", { name: "Date range" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("spinbutton", { name: "Minimum citations" }), { target: { value: "2" } });
  fireEvent.keyDown(summary, { key: "Escape" });
  expect(summary.closest("details")).not.toHaveAttribute("open");
  expect(summary).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Reset", exact: true }));
  expect(screen.getByRole("link", { name: "Deep Work" })).toBeInTheDocument();
});

it("keeps one search field and its query when the mode changes", async () => {
  getBooks.mockResolvedValue(books);
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>);
  const input = await screen.findByRole("textbox", { name: "Search book titles" });
  fireEvent.change(input, { target: { value: "quote" } });
  fireEvent.click(screen.getByRole("radio", { name: "Citations: search all citations" }));

  const sameInput = screen.getByRole("textbox", { name: "Search all citations" });
  expect(sameInput).toBe(input);
  expect(sameInput).toHaveValue("quote");
  expect(
    screen.getByRole("heading", { level: 1, name: "Search citations across your books" })
  ).toBeInTheDocument();
  expect(screen.getByText("Found matches in 2 books")).toBeInTheDocument();
});

it("guides an empty citation search instead of showing the book list", async () => {
  getBooks.mockResolvedValue(books);
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Library /></MemoryRouter>);
  await screen.findByRole("heading", { name: "Your highlighted books" });

  fireEvent.click(screen.getByRole("radio", { name: "Citations: search all citations" }));

  expect(screen.getByText("Type to search citations")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Your highlighted books" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Deep Work" })).not.toBeInTheDocument();
});


const HistoryBack = () => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>Browser Back</button>;
};
it.each(["Back to Library", "Browser Back"])("restores search, filters and position using %s", async (back) => {
  const many = { ...books[0], citations: Array.from({ length: 120 }, (_, i) => ({
    note_body: `Quote ${i}`, note_extra: i === 119 ? "Unique hidden note" : "", note_page: i + 1,
  })) };
  getBooks.mockResolvedValue([many, books[1]]);
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><HistoryBack /><Routes>
    <Route path="/" element={<Library />} />
    <Route path="/book/:id" element={<Book />} />
  </Routes></MemoryRouter>);
  fireEvent.change(await screen.findByRole("spinbutton", { name: "Minimum citations" }), { target: { value: "100" } });
  fireEvent.click(screen.getByRole("radio", { name: "Citations: search all citations" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search all citations" }), { target: { value: "unique" } });
  Object.defineProperty(window, "scrollY", { configurable: true, value: 650 });
  fireEvent.click(screen.getByRole("button", { name: /Note.*Unique hidden note.*Page 120/i }));
  await screen.findByRole("heading", { name: "Deep Work" });
  expect(screen.getByText("Quote 119")).toBeInTheDocument();
  expect(document.querySelector("mark")).toHaveTextContent("Unique");
  expect(getBooks).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole(back === "Browser Back" ? "button" : "link", { name: back }));
  expect(await screen.findByRole("textbox", { name: "Search all citations" })).toHaveValue("unique");
  await waitFor(() => expect(window.scrollTo).toHaveBeenLastCalledWith(0, 650));
  fireEvent.click(screen.getByRole("radio", { name: "Titles: search book titles" }));
  expect(screen.getByRole("spinbutton", { name: "Minimum citations" })).toHaveValue(100);
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});

it("opens View all with the same query and active book filters, and resets fresh visits to top", async () => {
  const many = { ...books[0], citations: Array.from({ length: 15 }, (_, i) => ({
    note_body: i < 12 ? `world quote ${i}` : `unrelated ${i}`, note_page: i,
  })) };
  getBooks.mockResolvedValue([many, { ...books[1], citations: [{ note_body: "world" }] }]);
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><Routes>
    <Route path="/" element={<Library />} /><Route path="/book/:id" element={<Book />} />
  </Routes></MemoryRouter>);
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  fireEvent.change(await screen.findByRole("spinbutton", { name: "Minimum citations" }), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("radio", { name: "Citations: search all citations" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search all citations" }), { target: { value: "world" } });
  expect(screen.getByText("Found matches in 1 book")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /View all 12 matches/ }));
  expect(await screen.findByRole("textbox", { name: "Search citations in this book" })).toHaveValue("world");
  expect(screen.getAllByRole("listitem")).toHaveLength(10);
  expect(screen.queryByText("unrelated 12")).not.toBeInTheDocument();
});

it("prefers a newer keyed return snapshot after UI Back, query change and browser Back", async () => {
  getBooks.mockResolvedValue(Array.from({ length: 85 }, (_, i) => ({
    data: { doc_md5: `roundtrip-${i}`, doc_file_name_title: `Roundtrip ${i}`, doc_favorites_time: 0 },
    citations: [{ note_body: i === 0 ? "alpha" : "world" }],
  })));
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><HistoryBack /><Routes>
    <Route path="/" element={<Library />} /><Route path="/book/:id" element={<Book />} />
  </Routes></MemoryRouter>);
  await screen.findByRole("link", { name: "Roundtrip 0" });
  fireEvent.click(screen.getByRole("radio", { name: "Citations: search all citations" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search all citations" }), { target: { value: "alpha" } });
  fireEvent.click(screen.getByRole("button", { name: "Open Roundtrip 0" }));
  await screen.findByRole("heading", { name: "Roundtrip 0" });
  fireEvent.click(screen.getByRole("link", { name: "Back to Library" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Search all citations" }), { target: { value: "world" } });
  fireEvent.click(screen.getByRole("button", { name: "Show more matching books" }));
  const key = "citation:roundtrip-50:0";
  const result = document.querySelector(`[data-library-focus="${key}"]`);
  result.focus();
  Object.defineProperty(window, "scrollY", { configurable: true, value: 2300 });
  fireEvent.click(result);
  await screen.findByRole("heading", { name: "Roundtrip 50" });
  fireEvent.click(screen.getByRole("button", { name: "Browser Back" }));
  expect(await screen.findByRole("textbox", { name: "Search all citations" })).toHaveValue("world");
  expect(screen.getByRole("button", { name: "Open Roundtrip 50" })).toBeInTheDocument();
  await waitFor(() => expect(document.activeElement).toHaveAttribute("data-library-focus", key));
  expect(window.scrollTo).toHaveBeenLastCalledWith(0, 2300);
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});
