import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Accordion } from "./ui/accordion";
import { BookCard } from "./BookCard";

const title = "UnbrokenTitle".repeat(30);
const author = "UnbrokenAuthor".repeat(25);
const book = { data: { doc_md5: "b1", doc_file_name_title: title, doc_authors: author, doc_favorites_time: 0 }, citations: [{ note_body: "A quote" }] };
const renderBookCard = (libro) =>
  render(
    <MemoryRouter>
      <Accordion type="single" collapsible>
        <BookCard libro={libro} bookKey={0} />
      </Accordion>
    </MemoryRouter>
  );

it("keeps long-title navigation separate from a touch-sized details disclosure", () => {
  render(<MemoryRouter><Routes>
    <Route path="/" element={<Accordion type="single" collapsible><BookCard libro={book} bookKey={0} /></Accordion>} />
    <Route path="/book/b1" element={<h1>Book destination</h1>} />
  </Routes></MemoryRouter>);
  const link = screen.getByRole("link", { name: title });
  expect(screen.getByText(author)).toBeInTheDocument();
  expect(screen.getByText(title)).toHaveClass("line-clamp-2");
  expect(link.closest("button")).toBeNull();
  expect(screen.getByText(title)).toHaveClass("[overflow-wrap:anywhere]");
  const details = screen.getByRole("button", { name: `Book details for ${title}` });
  expect(details).toHaveClass("h-11", "w-11");
  expect(details).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(details);
  expect(details).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText(author, { exact: false })).toBeInTheDocument();
  fireEvent.click(link);
  expect(screen.getByRole("heading", { name: "Book destination" })).toBeInTheDocument();
});

it("does not mark a document as favorite when its favorite timestamp is absent", () => {
  const data = { ...book.data };
  delete data.doc_favorites_time;
  renderBookCard({ ...book, data });

  expect(screen.queryByText("Fav")).not.toBeInTheDocument();
});

it("marks a document as favorite when its favorite timestamp is present", () => {
  renderBookCard({
    ...book,
    data: { ...book.data, doc_favorites_time: 1_700_000_000_000 },
  });

  expect(screen.getByText("Fav")).toBeInTheDocument();
});

it.each([
  [1, "1 quote"],
  [2, "2 quotes"],
])("labels %s citation(s) with the correct singular or plural", (count, label) => {
  renderBookCard({
    ...book,
    citations: Array.from({ length: count }, (_, index) => ({
      note_body: `Quote ${index + 1}`,
    })),
  });

  expect(screen.getByText(label)).toBeInTheDocument();
});

it("uses a level-two title heading with a separate disclosure", () => {
  renderBookCard(book);
  const heading = screen.getByRole("heading", { level: 2, name: title });
  expect(heading.querySelector("a")).toHaveAttribute("href", "/book/b1");
  expect(heading.querySelector("button")).toBeNull();
});
