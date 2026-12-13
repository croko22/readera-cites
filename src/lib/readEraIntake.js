import { unzipSync } from "fflate";

export function isSupportedFile(file) {
  if (!file) return false;
  const name = file.name.toLowerCase();
  return name.endsWith(".bak") || name.endsWith(".json");
}

export async function extractBooks(file, { signal } = {}) {
  signal?.throwIfAborted();
  if (typeof Worker !== "undefined" && (file.size >= 1_000_000 || file.name.toLowerCase().endsWith(".bak"))) {
    const { extractInWorker } = await import("./readEraIntakeWorker");
    const result = await extractInWorker(file, signal);
    if (result) return result;
  }
  return extractBooksLocally(file);
}

export async function extractBooksLocally(file) {
  const lower = file.name.toLowerCase();
  const isBak = lower.endsWith(".bak");
  const isJson = lower.endsWith(".json");

  if (!isBak && !isJson) {
    throw new Error("Unsupported file type. Please upload a .json or .bak file.");
  }

  let json;
  if (isBak) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    // Scan the directory first; do not inflate covers or duplicate document data.
    const names = [];
    unzipSync(bytes, { filter: ({ name }) => { names.push(name); return false; } });
    const library = names.find((name) => /(?:^|\/)library\.json$/i.test(name));
    const unzipped = unzipSync(bytes, { filter: ({ name }) => library
      ? name === library : /(?:^|\/)docs_\d+\.json$/i.test(name) });
    const entryKey = Object.keys(unzipped).find((key) =>
      key.toLowerCase().endsWith("library.json")
    );
    const decoder = new TextDecoder("utf-8");
    if (entryKey) {
      json = JSON.parse(decoder.decode(unzipped[entryKey]));
    } else {
      const docKeys = Object.keys(unzipped)
        .filter((key) => /(?:^|\/)docs_\d+\.json$/i.test(key))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (docKeys.length === 0) {
        throw new Error("library.json not found inside .bak");
      }
      const docs = [];
      for (const key of docKeys) {
        const part = JSON.parse(decoder.decode(unzipped[key]));
        if (!Array.isArray(part)) {
          throw new Error(`${key} must contain an array of documents`);
        }
        for (const doc of part) docs.push(doc);
      }
      json = { docs };
    }
  } else {
    json = JSON.parse(await file.text());
  }

  const { errors, books, warnings } = validateLibraryShape(json);
  if (!books) throw new Error(errors.join("; "));
  if (books.length === 0) {
    throw new Error(`No usable books found. ${warnings.join("; ") || "The backup contains no documents"}`);
  }
  return { books, warnings };
}

const isRecord = (value) => value != null && typeof value === "object" && !Array.isArray(value);
const isOptionalText = (value) => value == null || typeof value === "string";

export function validateLibraryShape(json) {
  if (!isRecord(json)) {
    return { valid: false, errors: ["library.json must be an object"], books: null };
  }
  if (!Array.isArray(json.docs)) {
    return { valid: false, errors: ['library.json must contain a "docs" array'], books: null };
  }

  const books = [];
  const errors = [];
  let missingTitle = 0;
  let malformed = 0;
  for (let i = 0; i < json.docs.length; i++) {
    const doc = json.docs[i];
    const data = doc?.data;
    if (!isRecord(doc) || !isRecord(data)
      || !isOptionalText(data.doc_file_name_title) || !isOptionalText(data.doc_title)
      || !isOptionalText(data.doc_format) || !isOptionalText(data.doc_lang)
      || !isOptionalText(data.doc_authors) || !Array.isArray(doc.citations)
      || !doc.citations.every((cite) => isRecord(cite)
        && isOptionalText(cite.note_body) && isOptionalText(cite.note_extra))) {
      errors.push(`Document at index ${i} has invalid metadata or citations`);
      malformed++;
    } else if (!(data.doc_file_name_title?.trim() || data.doc_title?.trim())) {
      missingTitle++;
    } else {
      books.push(doc);
    }
  }
  const warnings = [];
  if (missingTitle) warnings.push(`${missingTitle} book(s) skipped: missing title`);
  if (malformed) warnings.push(`${malformed} book(s) skipped: invalid metadata or citations`);
  return { valid: errors.length === 0, errors, books, warnings };
}

export function filterBooksWithCitations(books, minCitations = 1) {
  if (!Array.isArray(books)) return [];
  return books.filter((book) => {
    const count = Array.isArray(book?.citations) ? book.citations.length : 0;
    return count >= minCitations;
  });
}

export function getBackupMetadata(json) {
  if (!json || typeof json !== "object") return null;
  const hasVersion = json.version != null;
  const hasCreated = json.created != null;
  if (!hasVersion && !hasCreated) return null;
  return {
    version: hasVersion ? json.version : null,
    created: hasCreated ? json.created : null,
  };
}
