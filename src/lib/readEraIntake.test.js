// @vitest-environment node
import { describe, it, expect, vi, afterEach } from "vitest";
import { File } from "node:buffer";
import { zipSync, strToU8 } from "fflate";
import {
  isSupportedFile,
  extractBooks,
  validateLibraryShape,
  filterBooksWithCitations,
  getBackupMetadata,
} from "./readEraIntake";

// Pre-generated .bak files using Node's fflate (avoids fflate roundtrip bug in jsdom)
const BAK_WITH_LIBRARY =
  "UEsDBBQAAAAIAFRX2lwJnm1VcwAAAOAAAAAMAAAAbGlicmFyeS5qc29ujY0xCsMwEAS/ErZWY5fq4m8EIw7pAkcsXYiONEZ/j+KQxrhwtTAsMyve/KqiBX50SBor/G1FIiP4vhrDXRYOhTIHE1sYHpPq43LF9j+GkjoZ0ByiGFn3/7xF7avJXI3yE35oc3OnctNR7g+33LjPzV3+AVBLAQIUABQAAAAIAFRX2lwJnm1VcwAAAOAAAAAMAAAAAAAAAAAAAAAAAAAAAABsaWJyYXJ5Lmpzb25QSwUGAAAAAAEAAQA6AAAAnQAAAAAA";
const BAK_WITH_OTHER =
  "UEsDBBQAAAAIAFRX2lwzmjBxDwAAAA0AAAAKAAAAb3RoZXIuanNvbqtWKkstKs7Mz1OyMqwFAFBLAQIUABQAAAAIAFRX2lwzmjBxDwAAAA0AAAAKAAAAAAAAAAAAAAAAAAAAAABvdGhlci5qc29uUEsFBgAAAAABAAEAOAAAADcAAAAAAA==";

function bakBytes(b64) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

const makeBook = (id, title, citationCount = 0) => ({
  data: { doc_file_name_title: title, doc_title: title, doc_id: id },
  citations: Array.from({ length: citationCount }, (_, i) => ({
    note_timestamp: Date.now() + i,
    note_mark: i % 5,
  })),
});

describe("isSupportedFile", () => {
  it("returns true for .bak files", () => {
    expect(isSupportedFile(new File(["x"], "backup.bak"))).toBe(true);
  });

  it("returns true for .json files", () => {
    expect(isSupportedFile(new File(["x"], "library.json"))).toBe(true);
  });

  it("returns true for uppercase extensions", () => {
    expect(isSupportedFile(new File(["x"], "BACKUP.BAK"))).toBe(true);
    expect(isSupportedFile(new File(["x"], "LIBRARY.JSON"))).toBe(true);
  });

  it("returns false for .txt files", () => {
    expect(isSupportedFile(new File(["x"], "file.txt"))).toBe(false);
  });

  it("returns false for null or undefined", () => {
    expect(isSupportedFile(null)).toBe(false);
    expect(isSupportedFile(undefined)).toBe(false);
  });
});

describe("validateLibraryShape", () => {
  it("returns valid for a proper library.json", () => {
    const result = validateLibraryShape({
      version: 1,
      docs: [makeBook("1", "Book 1"), makeBook("2", "Book 2")],
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.books).toHaveLength(2);
  });

  it("returns invalid for null input", () => {
    const result = validateLibraryShape(null);
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.books).toBeNull();
  });

  it("returns invalid for non-object input", () => {
    const result = validateLibraryShape("string");
    expect(result.valid).toBe(false);
    expect(result.books).toBeNull();
  });

  it("returns invalid when docs is missing", () => {
    const result = validateLibraryShape({ version: 1 });
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.books).toBeNull();
  });

  it("returns invalid when docs is not an array", () => {
    const result = validateLibraryShape({ docs: "not-array" });
    expect(result.valid).toBe(false);
    expect(result.books).toBeNull();
  });

  it("flags invalid entries but still returns valid docs", () => {
    const result = validateLibraryShape({
      docs: [makeBook("1", "Book 1"), null, "string", 42, makeBook("2", "Book 2")],
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(3);
    expect(result.books).toHaveLength(2);
  });

  it("returns valid when all docs are objects", () => {
    const result = validateLibraryShape({
      docs: [makeBook("1", "A"), makeBook("2", "B")],
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.books).toHaveLength(2);
  });
});

describe("filterBooksWithCitations", () => {
  const books = [
    makeBook("1", "Zero", 0),
    makeBook("2", "One", 1),
    makeBook("3", "Five", 5),
    makeBook("4", "Ten", 10),
  ];

  it("returns books with at least 1 citation by default", () => {
    const result = filterBooksWithCitations(books);
    expect(result).toHaveLength(3);
    expect(result.map((b) => b.data.doc_id)).toEqual(["2", "3", "4"]);
  });

  it("filters by a custom minimum threshold", () => {
    const result = filterBooksWithCitations(books, 5);
    expect(result).toHaveLength(2);
    expect(result.map((b) => b.data.doc_id)).toEqual(["3", "4"]);
  });

  it("returns empty array for empty input", () => {
    expect(filterBooksWithCitations([])).toEqual([]);
  });

  it("returns empty array for non-array input", () => {
    expect(filterBooksWithCitations(null)).toEqual([]);
    expect(filterBooksWithCitations(undefined)).toEqual([]);
    expect(filterBooksWithCitations("not-array")).toEqual([]);
  });

  it("handles books with no citations field", () => {
    const booksNoCite = [
      { data: { doc_id: "1" } },
      { data: { doc_id: "2" }, citations: null },
      { data: { doc_id: "3" }, citations: [{}] },
    ];
    const result = filterBooksWithCitations(booksNoCite);
    expect(result).toHaveLength(1);
    expect(result[0].data.doc_id).toBe("3");
  });
});

describe("getBackupMetadata", () => {
  it("returns version and created when both present", () => {
    const result = getBackupMetadata({ version: 2, created: "2024-06-01" });
    expect(result).toEqual({ version: 2, created: "2024-06-01" });
  });

  it("returns version as null when only created is present", () => {
    const result = getBackupMetadata({ created: "2024-06-01" });
    expect(result).toEqual({ version: null, created: "2024-06-01" });
  });

  it("returns created as null when only version is present", () => {
    const result = getBackupMetadata({ version: 1 });
    expect(result).toEqual({ version: 1, created: null });
  });

  it("returns null when neither field exists", () => {
    expect(getBackupMetadata({})).toBeNull();
  });

  it("returns null for null or non-object input", () => {
    expect(getBackupMetadata(null)).toBeNull();
    expect(getBackupMetadata("string")).toBeNull();
  });
});

describe("extractBooks", () => {
  it("automatically imports document arrays from numbered backup files", async () => {
    const first = makeBook("1", "First", 2);
    const second = makeBook("2", "Second", 1);
    const archive = zipSync({
      "docs_1.json": strToU8(JSON.stringify([first])),
      "docs_2.json": strToU8(JSON.stringify([second])),
    });
    const result = await extractBooks(new File([archive], "backup.bak"));
    expect(result.books).toEqual([first, second]);
    expect(result.warnings).toEqual([]);
  });

  it("parses a .json file and returns books", async () => {
    const json = {
      version: 1,
      docs: [makeBook("1", "Book One", 3), makeBook("2", "Book Two", 0)],
    };
    const file = new File([JSON.stringify(json)], "library.json");
    const result = await extractBooks(file);
    expect(result.books).toHaveLength(2);
    expect(result.warnings).toEqual([]);
  });

  it("parses a .bak file and returns books", async () => {
    const file = new File([bakBytes(BAK_WITH_LIBRARY)], "backup.bak");
    const result = await extractBooks(file);
    expect(result.books).toHaveLength(2);
    expect(result.warnings).toEqual([]);
  });

  it("rejects unsupported file types", async () => {
    const file = new File(["x"], "data.txt");
    await expect(extractBooks(file)).rejects.toThrow("Unsupported file type");
  });

  it("throws on invalid JSON content", async () => {
    const file = new File(["not-json"], "library.json");
    await expect(extractBooks(file)).rejects.toThrow();
  });

  it("throws when .bak lacks library.json", async () => {
    const file = new File([bakBytes(BAK_WITH_OTHER)], "backup.bak");
    await expect(extractBooks(file)).rejects.toThrow("library.json not found");
  });

  it("throws when library.json has no docs array", async () => {
    const file = new File([JSON.stringify({})], "library.json");
    await expect(extractBooks(file)).rejects.toThrow("docs");
  });

  it("filters out books without a title and reports warning", async () => {
    const good = makeBook("1", "Good Book", 2);
    const noTitle = { data: {}, citations: [{ note_timestamp: 1 }] };
    const json = { version: 1, docs: [good, noTitle] };
    const file = new File([JSON.stringify(json)], "library.json");
    const result = await extractBooks(file);
    expect(result.books).toHaveLength(1);
    expect(result.books[0].data.doc_id).toBe("1");
    expect(result.warnings).toEqual(["1 book(s) skipped: missing title"]);
  });
});


describe("safe intake", () => {
  it("skips malformed documents before preview or persistence, retaining valid books", async () => {
    const good = makeBook("good", "Good", 1);
    const docs = [good, { data: { doc_title: "No citations" } }, null,
      { ...good, data: { doc_title: { bad: true } } },
      { ...good, citations: [null] }, { ...good, citations: [{ note_body: {} }] },
      { ...good, data: { doc_title: "Bad author", doc_authors: [] } }];
    const result = await extractBooks(new File([JSON.stringify({ docs })], "library.json"));
    expect(result.books).toEqual([good]);
    expect(result.warnings.join(" ")).toMatch(/6 book\(s\) skipped/);
  });

  it("rejects backups with no usable documents instead of reporting success", async () => {
    for (const docs of [[], [{ data: { doc_title: "No citations" } }]]) {
      await expect(extractBooks(new File([JSON.stringify({ docs })], "library.json")))
        .rejects.toThrow(/No usable books/);
    }
  });

  it("does not expand unrelated archive entries or numbered docs when library.json exists", async () => {
    const archive = zipSync({
      "library.json": strToU8(JSON.stringify({ docs: [makeBook("1", "Good", 1)] })),
      "docs_1.json": strToU8("not json"),
      "cover.jpg": strToU8("unrelated"),
    });
    // Unsupported compression on unrelated entries proves they are never expanded.
    const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
    for (let i = 0; i < archive.length - 46; i++) {
      if (view.getUint32(i, true) === 0x02014b50) {
        const length = view.getUint16(i + 28, true);
        const name = new TextDecoder().decode(archive.subarray(i + 46, i + 46 + length));
        if (name !== "library.json") view.setUint16(i + 10, 99, true);
      }
    }
    const result = await extractBooks(new File([archive], "backup.bak"));
    expect(result.books).toHaveLength(1);
  });
});


describe("background intake", () => {
  afterEach(() => vi.unstubAllGlobals());
  const mockWorker = () => {
    const worker = { postMessage: vi.fn(), terminate: vi.fn() };
    vi.stubGlobal("Worker", vi.fn(function () { return worker; }));
    return worker;
  };
  it("processes archives off-thread and terminates after returning validated books", async () => {
    const worker = mockWorker();
    const file = new File(["archive"], "backup.bak");
    const pending = extractBooks(file);
    await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalledWith(file));
    const result = { books: [makeBook("1", "Good", 1)], warnings: [] };
    worker.onmessage({ data: { result } });
    expect(await pending).toEqual(result);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it("terminates abandoned reads without accepting stale results", async () => {
    const worker = mockWorker();
    const controller = new AbortController();
    const pending = extractBooks(new File(["archive"], "backup.bak"), { signal: controller.signal });
    await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalled());
    controller.abort();
    await expect(pending).rejects.toThrow(/aborted/i);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it("retains JSON imports when workers cannot be constructed", async () => {
    vi.stubGlobal("Worker", vi.fn(function () { throw new Error("unavailable"); }));
    const book = makeBook("1", "Good", 1);
    const file = new File([JSON.stringify({ docs: [book] }), " ".repeat(1_000_000)], "library.json");
    expect((await extractBooks(file)).books).toEqual([book]);
  });
});


describe("optional display metadata", () => {
  it.each(["doc_format", "doc_lang"])("skips malformed %s while preserving optional text inputs", async (field) => {
    const base = { data: { doc_md5: "synthetic", doc_title: "Test" }, citations: [] };
    const valid = [base, ...[null, "", "epub", "en"].map((value) => ({
      ...base, data: { ...base.data, [field]: value },
    }))];
    const invalid = [{}, [], true, 42].map((value) => ({
      ...base, data: { ...base.data, [field]: value },
    }));
    const result = await extractBooks(new File([JSON.stringify({ docs: [...valid, ...invalid] })], "library.json"));
    expect(result.books).toEqual(valid);
    expect(result.warnings).toEqual(["4 book(s) skipped: invalid metadata or citations"]);
  });

  it.each(["doc_format", "doc_lang"])("rejects an import containing only malformed %s", async (field) => {
    const doc = { data: { doc_md5: "synthetic", doc_title: "Test", [field]: {} }, citations: [] };
    await expect(extractBooks(new File([JSON.stringify({ docs: [doc] })], "library.json")))
      .rejects.toThrow("No usable books found. 1 book(s) skipped: invalid metadata or citations");
  });
});
