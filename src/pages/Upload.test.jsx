import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, Link, useNavigate } from "react-router-dom";
import { Book } from "./Book";
import { Library } from "./Library";
import { Upload } from "./Upload";
import { extractBooks } from "../lib/readEraIntake";
import { getBooks, getSettings, setBooks } from "../lib/booksStorage";

vi.mock("toastify-js", () => ({ default: vi.fn(() => ({ showToast: vi.fn() })) }));
vi.mock("../lib/booksStorage", () => ({ getBooks: vi.fn(), getSettings: vi.fn(), setBooks: vi.fn(), getSearchHistory: vi.fn(async () => []), addSearchHistory: vi.fn(async () => {}), clearSearchHistory: vi.fn(async () => {}) }));
vi.mock("../lib/readEraIntake", async (importOriginal) => ({
  ...await importOriginal(),
  extractBooks: vi.fn(),
}));

const books = [{ data: { doc_md5: "b1", doc_file_name_title: "Deep Work" }, citations: [{ note_body: "Focus" }] }];
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const selectFile = (name = "library.json") => fireEvent.change(screen.getByLabelText("Upload library file"), {
  target: { files: [new File(["backup"], name)] },
});
const mountUpload = async () => {
  const view = render(<MemoryRouter initialEntries={["/upload"]}><Routes>
    <Route path="/upload" element={<Upload />} />
    <Route path="/" element={<h1>Library destination</h1>} />
  </Routes></MemoryRouter>);
  await waitFor(() => expect(screen.getByLabelText("Minimum citations per book:")).toHaveValue(0));
  return view;
};

beforeEach(() => {
  vi.resetAllMocks();
  getSettings.mockResolvedValue({ defaultFilter: 0 });
  extractBooks.mockResolvedValue({ books, warnings: [] });
  setBooks.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe("Upload hardening", () => {
  it("serializes replacement reads and pending saves across modal and drops", async () => {
    await mountUpload();
    selectFile("first.json");
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);
    const reading = deferred();
    extractBooks.mockReturnValueOnce(reading.promise);
    selectFile("replacement.bak");
    expect(screen.queryByRole("button", { name: "Load Library" })).not.toBeInTheDocument();
    expect(setBooks).not.toHaveBeenCalled();
    await act(async () => reading.resolve({ books, warnings: [] }));
    const saving = deferred();
    setBooks.mockReturnValueOnce(saving.promise);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    fireEvent.click(screen.getByRole("button", { name: "Load Books" }));
    fireEvent.click(screen.getByRole("button", { name: "Load Books" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);
    fireEvent.drop(screen.getByRole("button", { name: "Upload a different library file" }), {
      dataTransfer: { files: [new File([""], "intruder.json")] },
    });
    expect(extractBooks).toHaveBeenCalledTimes(2);
    expect(setBooks).toHaveBeenCalledTimes(1);
    vi.useFakeTimers();
    await act(async () => saving.reject(new Error("quota")));
    expect(screen.getByRole("alert").textContent).toBe("Failed to save library. Your backup is still ready. Try loading it again.");
    await act(async () => vi.advanceTimersByTime(1000));
    expect(screen.queryByText("Library destination")).not.toBeInTheDocument();
    expect(screen.getByText("replacement.bak")).toBeInTheDocument();
  });

  it("keeps ordinary filtering and rejects zero matching books without saving", async () => {
    const second = { ...books[0], data: { ...books[0].data, doc_md5: "b2" }, citations: [...books[0].citations, ...books[0].citations] };
    extractBooks.mockResolvedValueOnce({ books: [...books, second], warnings: [] });
    await mountUpload();
    selectFile();
    const load = await screen.findByRole("button", { name: "Load Library" });
    fireEvent.change(screen.getByLabelText("Minimum citations per book:"), { target: { value: "3" } });
    fireEvent.click(load);
    expect(setBooks).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("No books match the citation criteria! Lower the minimum citations to include more books.");
    fireEvent.change(screen.getByLabelText("Minimum citations per book:"), { target: { value: "2" } });
    vi.useFakeTimers();
    fireEvent.click(load);
    await act(async () => {});
    expect(setBooks).toHaveBeenCalledExactlyOnceWith([second]);
    await act(async () => vi.advanceTimersByTime(500));
    expect(screen.getByText("Library destination")).toBeInTheDocument();
  });

  it("schedules no navigation when a pending save resolves after unmount", async () => {
    const saving = deferred();
    setBooks.mockReturnValueOnce(saving.promise);
    const view = await mountUpload();
    selectFile();
    const load = await screen.findByRole("button", { name: "Load Library" });
    vi.useFakeTimers();
    fireEvent.click(load);
    view.unmount();
    await act(async () => saving.resolve());
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves ordinary successful filtered imports", async () => {
    const excluded = { ...books[0], citations: [] };
    extractBooks.mockResolvedValueOnce({ books: [...books, excluded], warnings: [] });
    await mountUpload();
    selectFile();
    const load = await screen.findByRole("button", { name: "Load Library" });
    fireEvent.change(screen.getByLabelText("Minimum citations per book:"), { target: { value: "1" } });
    vi.useFakeTimers();
    fireEvent.click(load);
    await act(async () => {});
    expect(setBooks).toHaveBeenCalledExactlyOnceWith(books);
    await act(async () => vi.advanceTimersByTime(500));
    expect(screen.getByText("Library destination")).toBeInTheDocument();
  });

  it("announces reading and ignores overlapping selections and drops", async () => {
    const reading = deferred();
    extractBooks.mockReturnValueOnce(reading.promise);
    await mountUpload();
    selectFile("first.json");
    expect(screen.getByRole("status")).toHaveTextContent("Reading backup...");
    const dropZone = screen.getByRole("button", { name: "Upload a ReadEra library file" });
    expect(dropZone).toBeDisabled();
    selectFile("second.bak");
    fireEvent.drop(dropZone, { dataTransfer: { files: [new File([""], "third.bak")] } });
    expect(extractBooks).toHaveBeenCalledTimes(1);
    expect(setBooks).not.toHaveBeenCalled();
    await act(async () => reading.resolve({ books, warnings: ["1 book skipped: missing title"] }));
    expect(screen.getByText("first.json")).toBeInTheDocument();
    expect(screen.getByText("1 book skipped: missing title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load Library" })).toBeEnabled();
  });

  it("retains import errors inline and allows retrying the same file", async () => {
    extractBooks.mockRejectedValueOnce(new Error("library.json not found inside .bak"));
    await mountUpload();
    selectFile("backup.bak");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not find library data in this backup");
    expect(setBooks).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Upload library file")).toHaveValue("");
    selectFile("backup.bak");
    expect(await screen.findByText("File uploaded successfully!")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reports unsupported files without parsing or persisting them", async () => {
    await mountUpload();
    selectFile("notes.txt");
    expect(screen.getByRole("alert")).toHaveTextContent("Please upload a .json or .bak file!");
    expect(extractBooks).not.toHaveBeenCalled();
    expect(setBooks).not.toHaveBeenCalled();
  });

  it("prevents repeated saves, retains the backup after failure, and allows retry", async () => {
    const saving = deferred();
    setBooks.mockReturnValueOnce(saving.promise);
    await mountUpload();
    selectFile();
    const load = await screen.findByRole("button", { name: "Load Library" });
    fireEvent.click(load);
    fireEvent.click(load);
    expect(screen.getByRole("status")).toHaveTextContent("Saving library...");
    expect(load).toBeDisabled();
    expect(screen.getByRole("button", { name: "Upload a different library file" })).toBeDisabled();
    expect(setBooks).toHaveBeenCalledTimes(1);
    expect(setBooks).toHaveBeenCalledWith(books);
    await act(async () => saving.reject(new Error("quota")));
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to save library");
    expect(load).toBeEnabled();
    expect(screen.getByText("File uploaded successfully!")).toBeInTheDocument();
    fireEvent.click(load);
    expect(await screen.findByRole("heading", { name: "Library destination" })).toBeInTheDocument();
    expect(setBooks).toHaveBeenCalledTimes(2);
  });

  it("navigates immediately after saving without an artificial delay", async () => {
    await mountUpload();
    selectFile();
    const load = await screen.findByRole("button", { name: "Load Library" });
    vi.useFakeTimers();
    fireEvent.click(load);
    await act(async () => {});
    expect(screen.getByText("Library destination")).toBeInTheDocument();
  });

  it("puts the picker before optional help and reassures local processing", async () => {
    await mountUpload();
    const picker = screen.getByRole("button", { name: "Upload a ReadEra library file" });
    const help = screen.getByText("How to export a ReadEra backup").closest("details");
    expect(help).not.toHaveAttribute("open");
    expect(picker.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(/processed on this device/i)).toBeInTheDocument();
  });

  it("previews and saves only usable documents from real intake", async () => {
    const actual = await vi.importActual("../lib/readEraIntake");
    extractBooks.mockImplementationOnce(actual.extractBooks);
    await mountUpload();
    const file = { name: "library.json", text: async () => JSON.stringify({ docs: [
      ...books, { data: { doc_title: "Broken" } }, null,
    ] }) };
    fireEvent.change(screen.getByLabelText("Upload library file"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    expect(screen.getByText("Deep Work")).toBeInTheDocument();
    expect(screen.queryByText("Broken")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load Books" }));
    await screen.findByText("Library destination");
    expect(setBooks).toHaveBeenCalledExactlyOnceWith(books);
  });

  it("rejects an unusable backup before showing success or preview", async () => {
    const actual = await vi.importActual("../lib/readEraIntake");
    extractBooks.mockImplementationOnce(actual.extractBooks);
    await mountUpload();
    fireEvent.change(screen.getByLabelText("Upload library file"), { target: { files: [{
      name: "library.json", text: async () => JSON.stringify({ docs: [{ data: { doc_title: "Broken" } }] }),
    }] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("No usable books");
    expect(screen.queryByText("File uploaded successfully!")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview" })).not.toBeInTheDocument();
    expect(setBooks).not.toHaveBeenCalled();
  });

  it("keeps save status and retryable errors visible inside the preview dialog", async () => {
    const saving = deferred();
    setBooks.mockReturnValueOnce(saving.promise);
    await mountUpload();
    selectFile();
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    const load = screen.getByRole("button", { name: "Load Books" });
    fireEvent.click(load);
    expect(load).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Saving library...");
    await act(async () => saving.reject(new Error("quota")));
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to save library");
    expect(load).toBeEnabled();
    expect(setBooks).toHaveBeenCalledTimes(1);
  });
});

const HistoryControls = () => {
  const navigate = useNavigate();
  return <><Link to="/upload">Upload another replacement</Link><button onClick={() => navigate(-1)}>Browser Back</button></>;
};
it.each(["library", "book", "removed book"])("discards old %s history snapshots only after successful replacement", async (historyTarget) => {
  let stored = Array.from({ length: 5 }, (_, i) => ({
    data: { doc_md5: `old-${i}`, doc_file_name_title: `Old ${i}`, doc_favorites_time: 0 },
    citations: [{ note_body: "old quotation" }],
  }));
  const replacement = [{ ...books[0], data: { ...books[0].data, doc_md5: historyTarget === "removed book" ? "new-id" : "old-0", doc_file_name_title: "Replacement" } }];
  getBooks.mockImplementation(async () => stored);
  setBooks.mockImplementation(async (next) => { stored = next; });
  extractBooks.mockResolvedValue({ books: replacement, warnings: [] });
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><HistoryControls /><Routes>
    <Route path="/" element={<Library />} /><Route path="/book/:id" element={<Book />} /><Route path="/upload" element={<Upload />} />
  </Routes></MemoryRouter>);
  await screen.findByRole("link", { name: "Old 0" });
  if (historyTarget !== "library") {
    fireEvent.click(screen.getByRole("link", { name: "Old 0" }));
    await screen.findByRole("heading", { name: "Old 0" });
  }
  fireEvent.click(screen.getByRole("link", { name: "Upload another replacement" }));
  await waitFor(() => expect(screen.getByLabelText("Minimum citations per book:")).toHaveValue(0));
  selectFile();
  fireEvent.click(await screen.findByRole("button", { name: "Load Library" }));
  await screen.findByRole("link", { name: "Replacement" });
  expect(screen.getByText(/^1 books?$/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Browser Back" }));
  await screen.findByLabelText("Upload library file");
  fireEvent.click(screen.getByRole("button", { name: "Browser Back" }));
  if (historyTarget === "removed book") {
    await screen.findByLabelText("Upload library file");
    expect(screen.queryByText("old quotation")).not.toBeInTheDocument();
  } else if (historyTarget === "book") {
    await screen.findByRole("heading", { name: "Replacement" });
    expect(screen.queryByText("old quotation")).not.toBeInTheDocument();
  } else {
    await screen.findByRole("link", { name: "Replacement" });
    expect(screen.queryByRole("link", { name: "Old 0" })).not.toBeInTheDocument();
    expect(screen.getByText("1 book")).toBeInTheDocument();
  }
  vi.restoreAllMocks();
});

it("preserves the current search history context when replacement persistence fails", async () => {
  getBooks.mockResolvedValue(books);
  setBooks.mockRejectedValueOnce(new Error("quota"));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<MemoryRouter initialEntries={[{ pathname: "/", key: crypto.randomUUID() }]}><HistoryControls /><Routes>
    <Route path="/" element={<Library />} /><Route path="/upload" element={<Upload />} />
  </Routes></MemoryRouter>);
  const search = await screen.findByRole("textbox", { name: "Search book titles" });
  fireEvent.change(search, { target: { value: "Deep" } });
  fireEvent.click(screen.getByRole("link", { name: "Upload another replacement" }));
  await waitFor(() => expect(screen.getByLabelText("Minimum citations per book:")).toHaveValue(0));
  selectFile();
  fireEvent.click(await screen.findByRole("button", { name: "Load Library" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Browser Back" }));
  expect(await screen.findByRole("textbox", { name: "Search book titles" })).toHaveValue("Deep");
  expect(screen.getByRole("link", { name: "Deep Work" })).toBeInTheDocument();
  expect(getBooks).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
});
