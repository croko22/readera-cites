import {
  MAX_BOOK_NODES,
  buildInsightsModel,
  createSnippet,
  normalizeQuery,
  searchInsightsBooks,
  projectInsightsModel,
} from "./insightsModel";

function makeBook({ id, title, author, citations }) {
  return {
    data: {
      doc_md5: id,
      doc_file_name_title: title,
      doc_authors: author,
    },
    citations,
  };
}

describe("insightsModel", () => {
  it("scans once and builds only requested previews, reusing them on expansion", () => {
    const readBody = vi.fn(() => "deep work");
    const citations = Array.from({ length: 12 }, () => ({ get note_body() { return readBody(); } }));
    const search = searchInsightsBooks([
      makeBook({ id: "a", title: "A", citations }),
      makeBook({ id: "b", title: "B", citations }),
    ], "deep");
    expect(readBody).toHaveBeenCalledTimes(24);
    const first = projectInsightsModel(search, 1);
    expect(readBody).toHaveBeenCalledTimes(24);
    const previews = first.books[0].getPreviews(5);
    expect(previews).toHaveLength(5);
    expect(readBody).toHaveBeenCalledTimes(29);
    const expanded = projectInsightsModel(search, 2);
    expect(expanded.books[0]).toBe(first.books[0]);
    expect(expanded.books[0].getPreviews(10)[0]).toBe(previews[0]);
    expect(readBody).toHaveBeenCalledTimes(34);
    expect(expanded.totalMatches).toBe(24);
    expect(expanded.books[1].matchedCitations).toHaveLength(12);
  });

  it("previews the matching note instead of an unrelated citation body", () => {
    const model = buildInsightsModel([makeBook({ id: "a", title: "A", citations: [
      { note_body: "An unrelated citation", note_extra: "A deep insight" },
    ] })], "deep");
    expect(model.books[0].matchedCitations[0].snippet).toContain("deep");
  });

  it("normalizes query text", () => {
    expect(normalizeQuery("  Deep   Work\n")) .toBe("deep work");
  });

  it("extracts snippets around match", () => {
    const snippet = createSnippet(
      "This sentence references deep work habits repeatedly for concentration.",
      "deep work"
    );
    expect(snippet.toLowerCase()).toContain("deep work");
  });

  it("builds sorted model by match count", () => {
    const books = [
      makeBook({
        id: "b1",
        title: "Book A",
        author: "A",
        citations: [
          { note_body: "deep work one" },
          { note_body: "deep work two" },
        ],
      }),
      makeBook({
        id: "b2",
        title: "Book B",
        author: "B",
        citations: [{ note_body: "deep work once" }],
      }),
    ];

    const model = buildInsightsModel(books, "deep work");
    expect(model.books).toHaveLength(2);
    expect(model.books[0].bookId).toBe("b1");
    expect(model.books[0].matchCount).toBe(2);
    expect(model.totalMatches).toBe(3);
    expect(model.nodes.find((n) => n.id === "query")).toBeTruthy();
    expect(model.edges).toHaveLength(2);
  });

  it("handles missing metadata safely", () => {
    const books = [
      makeBook({
        id: "b1",
        title: "Book A",
        author: "",
        citations: [{ note_body: "deep work", note_page: null }],
      }),
    ];
    const model = buildInsightsModel(books, "deep");
    expect(model.books[0].author).toBe("Unknown author");
    expect(model.books[0].matchedCitations[0].note_page).toBeNull();
  });

  it("caps graph nodes and marks truncation", () => {
    const books = Array.from({ length: MAX_BOOK_NODES + 5 }).map((_, i) =>
      makeBook({
        id: `book-${i}`,
        title: `Book ${i}`,
        author: "Author",
        citations: [{ note_body: "pattern" }],
      })
    );

    const model = buildInsightsModel(books, "pattern");
    expect(model.books).toHaveLength(MAX_BOOK_NODES);
    expect(model.truncated).toBe(true);
    expect(model.hiddenBooksCount).toBe(5);
  });
});
