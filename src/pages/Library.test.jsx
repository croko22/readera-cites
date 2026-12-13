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
  fireEvent.click(screen.getByRole("button", { name: "Download complete library JSON" }));
  const [json, filename, mime] = downloadFile.mock.calls.at(-1);
  const exported = JSON.parse(json);
  expect(exported.totalBooks).toBe(2);
  expect(exported.books.map((entry) => entry.title)).toEqual(["Deep Work", "Another Book"]);
  expect(filename).toBe("readera-library.json");
  expect(mime).toBe("application/json");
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
