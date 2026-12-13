import { getBookTitle, getBookAuthor } from "./libraryFilters";
import { getCitationTimestamp, getCitationColorKey } from "./readeraVocab";

export const MAX_BOOK_NODES = 120;
export const BOOK_NODE_INCREMENT = 40;
export const INITIAL_PANEL_MATCHES = 5;
export const PANEL_MATCHES_INCREMENT = 5;
export const SNIPPET_RADIUS = 90;

function normalizeText(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function normalizeQuery(query) {
  return normalizeText(query);
}

export function createSnippet(text, query) {
  const source = String(text || "").replace(/\s+/g, " ").trim();
  if (!source) return "";
  if (!query) return source.slice(0, SNIPPET_RADIUS * 2);

  const lower = source.toLowerCase();
  const index = lower.indexOf(query);
  if (index < 0) return source.slice(0, SNIPPET_RADIUS * 2);

  const start = Math.max(0, index - SNIPPET_RADIUS);
  const end = Math.min(source.length, index + query.length + SNIPPET_RADIUS);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < source.length ? "..." : "";
  return `${prefix}${source.slice(start, end)}${suffix}`;
}

function citationHasMatch(citation, query) {
  return normalizeText(citation?.note_body).includes(query)
    || normalizeText(citation?.note_extra).includes(query);
}

function citationPreview(citation, query) {
  const body = String(citation?.note_body || "").trim();
  const extra = String(citation?.note_extra || "").trim();
  const source = normalizeText(body).includes(query) ? body : extra;
  return {
    note_body: body,
    note_extra: extra,
    note_page: citation?.note_page,
    note_timestamp: getCitationTimestamp(citation),
    note_mark: getCitationColorKey(citation),
    snippet: createSnippet(source, query),
  };
}

// Matching retains source references; preview text is built only on demand.
export function searchInsightsBooks(books, query) {
  const normalizedQuery = normalizeQuery(query);
  const matchedBooks = [];

  for (const book of Array.isArray(books) && normalizedQuery ? books : []) {
    const citations = Array.isArray(book?.citations) ? book.citations : [];
    const matchedCitations = citations
      .filter((citation) => citationHasMatch(citation, normalizedQuery));

    if (matchedCitations.length === 0) continue;

    const previews = [];
    const getPreviews = (limit) => {
      const count = Math.min(limit, matchedCitations.length);
      for (let index = previews.length; index < count; index++) {
        previews.push(citationPreview(matchedCitations[index], normalizedQuery));
      }
      return previews.slice(0, count);
    };
    matchedBooks.push({
      bookId: book.data.doc_md5,
      title: getBookTitle(book),
      author: getBookAuthor(book),
      totalCitations: citations.length,
      // Preserve the existing full-array interface for model consumers.
      get matchedCitations() { return getPreviews(matchedCitations.length); },
      getPreviews,
      matchCount: matchedCitations.length,
    });
  }

  matchedBooks.sort((a, b) => {
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return a.title.localeCompare(b.title);
  });

  return {
    query: normalizedQuery,
    books: matchedBooks,
    totalMatches: matchedBooks.reduce((sum, book) => sum + book.matchCount, 0),
  };
}

export function projectInsightsModel(search, limit = MAX_BOOK_NODES) {
  const maxNodes = Number(limit) > 0 ? Number(limit) : MAX_BOOK_NODES;
  const { query: normalizedQuery, books: matchedBooks, totalMatches } = search;
  const visibleBooks = matchedBooks.slice(0, maxNodes);
  const nodes = [];
  const edges = [];

  if (visibleBooks.length > 0) {
    nodes.push({
      id: "query",
      type: "query",
      label: normalizedQuery,
      weight: Math.max(1, visibleBooks.length),
    });
  }

  for (const book of visibleBooks) {
    nodes.push({
      id: `book:${book.bookId}`,
      type: "book",
      label: book.title,
      weight: book.matchCount,
      bookId: book.bookId,
    });

    edges.push({
      id: `edge:query:${book.bookId}`,
      source: "query",
      target: `book:${book.bookId}`,
      weight: book.matchCount,
      bookId: book.bookId,
    });
  }

  const hiddenBooksCount = Math.max(matchedBooks.length - visibleBooks.length, 0);

  return {
    query: normalizedQuery,
    queryNode: visibleBooks.length
      ? { id: "query", type: "query", label: normalizedQuery, weight: Math.max(1, visibleBooks.length) }
      : null,
    books: visibleBooks,
    nodes,
    edges,
    totalMatches,
    totalMatchedBooks: matchedBooks.length,
    hiddenBooksCount,
    truncated: hiddenBooksCount > 0,
  };
}

export function buildInsightsModel(books, query, options = {}) {
  const model = projectInsightsModel(searchInsightsBooks(books, query), options.maxNodes);
  if (!Array.isArray(books) && model.query) {
    model.queryNode = { id: "query", type: "query", label: model.query, weight: 1 };
  }
  return model;
}
