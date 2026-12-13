import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer";

describe("Footer", () => {
  it("keeps the version and attribution visible with their links", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>
    );

    expect(screen.getByText(/^v/)).toBeInTheDocument();
    expect(screen.getByText("Built by")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kevin" })).toHaveAttribute(
      "href",
      "https://github.com/croko22"
    );
    expect(screen.getByRole("link", { name: "ReadEra" })).toHaveAttribute(
      "href",
      "https://readera.org"
    );
  });
});
