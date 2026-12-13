import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import { readFileSync } from "node:fs";
const styles = readFileSync("src/index.css", "utf8");

vi.mock("./components/Header", () => ({ Header: () => null }));
vi.mock("./components/Footer", () => ({ Footer: () => null }));
vi.mock("./components/ToTopButton", () => ({ ToTopButton: () => null }));
vi.mock("./pages/Library", () => ({ Library: () => <h1>Library route</h1> }));
vi.mock("./pages/Book", () => ({ Book: () => <h1>Book route</h1> }));
vi.mock("./pages/Upload", () => ({ Upload: () => null }));
vi.mock("./pages/Settings", () => ({ Settings: () => null }));
vi.mock("./pages/Timeline", () => ({ Timeline: () => null }));

beforeEach(() => vi.spyOn(window, "scrollTo").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

it("keeps the measured Library route in stable coordinates while preserving entrance motion", () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  const wrapper = screen.getByRole("heading", { name: "Library route" }).parentElement;
  expect(wrapper).not.toHaveClass("animate-fade-in-up", "route-enter");
  expect(wrapper).toHaveClass("animate-library-enter");
  const animation = styles.match(/@keyframes library-enter\s*\{([\s\S]*?)\n\}/)?.[1];
  expect(animation).toContain("opacity");
  expect(animation).not.toMatch(/transform|translate|scale/);
});

it("retains the existing transformed entrance on other routes", () => {
  render(<MemoryRouter initialEntries={["/book/b1"]}><App /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "Book route" }).parentElement).toHaveClass("animate-fade-in-up", "route-enter");
});
