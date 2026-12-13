import { citationMatches, getCitationMatch } from "./citationSearch";

it("matches citation bodies and notes consistently and previews the matching field", () => {
  const cite = { note_body: "unrelated quote", note_extra: "a hidden UNIQUE note" };
  expect(citationMatches(cite, " unique ")).toBe(true);
  expect(getCitationMatch(cite, "unique")).toMatchObject({ field: "Note", text: "a hidden UNIQUE note" });
  expect(citationMatches({ note_body: "Unique body" }, "unique")).toBe(true);
  expect(citationMatches(null, "unique")).toBe(false);
});
