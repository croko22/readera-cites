export function citationMatches(cite, rawQuery) {
  const query = String(rawQuery || "").trim().toLowerCase();
  if (!cite) return false;
  return ["note_body", "note_extra"].some((field) =>
    String(cite[field] || "").toLowerCase().includes(query)
  );
}

// Keep previews near the hit, including matches late in a long citation.
export function getCitationMatch(cite, rawQuery, radius = 90) {
  const query = String(rawQuery || "").trim().toLowerCase();
  const field = String(cite?.note_body || "").toLowerCase().includes(query)
    ? "note_body" : "note_extra";
  const value = String(cite?.[field] || "");
  const at = Math.max(0, value.toLowerCase().indexOf(query));
  const start = Math.max(0, at - radius);
  const end = Math.min(value.length, at + query.length + radius);
  return {
    field: field === "note_body" ? "Citation" : "Note",
    text: (start ? "…" : "") + value.slice(start, end) + (end < value.length ? "…" : ""),
  };
}
