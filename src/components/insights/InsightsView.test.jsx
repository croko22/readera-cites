import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { InsightsView } from "./InsightsView";
import { BOOK_NODE_INCREMENT, MAX_BOOK_NODES } from "../../lib/insightsModel";

const books = [
  {
    data: {
      doc_md5: "b1",
      doc_file_name_title: "Deep Work",
      doc_authors: "Cal Newport",
    },
    citations: [
      {
        note_body: "Deep work is the ability to focus",
        note_extra: "",
        note_page: 12,
      },
    ],
  },
];

describe("InsightsView", () => {
  it("does not rescan or rebuild previews on book expansion or stable parent renders", async () => {
    const readBody = vi.fn(() => "deep work");
    const many = Array.from({ length: MAX_BOOK_NODES + 1 }, (_, i) => ({
      data: { doc_md5: `b${i}`, doc_file_name_title: `Book ${i}` },
      citations: Array.from({ length: 6 }, () => ({ get note_body() { return readBody(); } })),
    }));
    const loadGraph = vi.fn(async () => ({ default: () => null }));
    const { rerender } = render(<MemoryRouter><InsightsView books={many} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    await waitFor(() => expect(loadGraph).toHaveBeenCalled());
    expect(readBody).toHaveBeenCalledTimes(many.length * 6 + 5);
    fireEvent.click(screen.getByRole("button", { name: "Show 1 more (1 remaining)" }));
    rerender(<MemoryRouter><InsightsView books={many} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    expect(readBody).toHaveBeenCalledTimes(many.length * 6 + 5);
    fireEvent.click(screen.getByRole("button", { name: "Reveal 1 more" }));
    expect(readBody).toHaveBeenCalledTimes(many.length * 6 + 6);
  });

  it("does not acquire the graph until a nonempty search has results", async () => {
    const loadGraph = vi.fn(async () => ({ default: () => <div>Lazy graph</div> }));
    const { rerender } = render(<MemoryRouter><InsightsView books={books} query="" loadGraph={loadGraph} /></MemoryRouter>);
    expect(loadGraph).not.toHaveBeenCalled();
    rerender(<MemoryRouter><InsightsView books={books} query="missing" loadGraph={loadGraph} /></MemoryRouter>);
    await screen.findByText("No matches found");
    expect(loadGraph).not.toHaveBeenCalled();
    rerender(<MemoryRouter><InsightsView books={books} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    expect(await screen.findByText("Lazy graph")).toBeInTheDocument();
    expect(loadGraph).toHaveBeenCalledTimes(1);
  });

  it("keeps the existing results and graph mounted through debounce and ignores superseded queries", async () => {
    vi.useFakeTimers();
    try {
      const loadGraph = vi.fn(async () => ({ default: () => <div>Persistent graph</div> }));
      const { rerender } = render(<MemoryRouter><InsightsView books={books} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      const graph = screen.getByText("Persistent graph");
      const listButton = screen.getByRole("button", { name: /^Select Deep Work/ });
      rerender(<MemoryRouter><InsightsView books={books} query="missing" loadGraph={loadGraph} /></MemoryRouter>);
      expect(screen.getByRole("button", { name: /^Select Deep Work/ })).toBe(listButton);
      expect(screen.getByText("Persistent graph")).toBe(graph);
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      rerender(<MemoryRouter><InsightsView books={books} query="focus" loadGraph={loadGraph} /></MemoryRouter>);
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });
      expect(screen.getByText("Query: focus")).toBeInTheDocument();
      expect(screen.getByText("Persistent graph")).toBe(graph);
      expect(loadGraph).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it("ignores selection and list-only callbacks from an old graph model", async () => {
    let oldProps;
    const loadGraph = vi.fn(async () => ({ default: (props) => {
      if (!oldProps) oldProps = props;
      return <div>Current graph</div>;
    } }));
    const { rerender } = render(<MemoryRouter><InsightsView books={books} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    await screen.findByText("Current graph");
    rerender(<MemoryRouter><InsightsView books={books} query="focus" loadGraph={loadGraph} /></MemoryRouter>);
    await screen.findByText("Query: focus");
    act(() => { oldProps.onSelectBook("unknown"); oldProps.onUseListView(); });
    expect(screen.getByText("Current graph")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open book Deep Work" })).toBeInTheDocument();
  });

  it("resets citation expansion per selection and highlights note-only matches", async () => {
    const many = ["a", "b"].map((id) => ({ data: { doc_md5: id, doc_file_name_title: id },
      citations: Array.from({ length: 12 }, (_, i) => ({ note_body: "Unrelated", note_extra: `deep ${id} ${i}` })),
    }));
    const loadGraph = vi.fn(async () => ({ default: () => null }));
    const { container } = render(<MemoryRouter><InsightsView books={many} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    expect(container.querySelectorAll("article")).toHaveLength(5);
    expect(container.querySelectorAll("mark")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Reveal 5 more" }));
    expect(container.querySelectorAll("article")).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Select b with 12 matches" }));
    expect(container.querySelectorAll("article")).toHaveLength(5);
    await waitFor(() => expect(loadGraph).toHaveBeenCalled());
  });

  it.each(["resolve", "reject"])("admits a deferred %s after StrictMode effect replay", async (outcome) => {
    let resolve, reject;
    const pending = new Promise((yes, no) => { resolve = yes; reject = no; });
    const loadGraph = vi.fn(() => pending);
    render(
      <React.StrictMode>
        <MemoryRouter><InsightsView books={books} query="deep" loadGraph={loadGraph} /></MemoryRouter>
      </React.StrictMode>
    );
    expect(screen.getByText("Loading graph...")).toBeInTheDocument();
    if (outcome === "resolve") {
      resolve({ default: () => <div>Deferred graph ready</div> });
      expect(await screen.findByText("Deferred graph ready")).toBeInTheDocument();
    } else {
      reject(new Error("deferred offline"));
      expect(await screen.findByText("Graph is unavailable in this session. List and side panel remain fully functional.")).toBeInTheDocument();
    }
    expect(screen.queryByText("Loading graph...")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select Deep Work with 1 matches" }));
    expect(screen.getByRole("link", { name: "Open book Deep Work" })).toBeInTheDocument();
  });

  it("finishes loading the graph under the app's StrictMode wrapper", async () => {
    const loadGraph = vi.fn(async () => ({ default: () => <div>Graph ready</div> }));
    render(
      <React.StrictMode>
        <MemoryRouter><InsightsView books={books} query="deep" loadGraph={loadGraph} /></MemoryRouter>
      </React.StrictMode>
    );
    expect(await screen.findByText("Graph ready")).toBeInTheDocument();
    expect(screen.queryByText("Loading graph...")).not.toBeInTheDocument();
    expect(loadGraph).toHaveBeenCalled();
  });

  it("leaves loading for the list fallback when a StrictMode import fails", async () => {
    const loadGraph = vi.fn(async () => { throw new Error("offline"); });
    render(
      <React.StrictMode>
        <MemoryRouter><InsightsView books={books} query="deep" loadGraph={loadGraph} /></MemoryRouter>
      </React.StrictMode>
    );
    expect(await screen.findByText("Graph is unavailable in this session. List and side panel remain fully functional.")).toBeInTheDocument();
    expect(screen.queryByText("Loading graph...")).not.toBeInTheDocument();
  });

  it("reveals overflow after graph rejection and handles an empty replacement", async () => {
    const many = Array.from({ length: MAX_BOOK_NODES + 1 }, (_, i) => ({ ...books[0], data: { ...books[0].data, doc_md5: `overflow${i}` } }));
    const loadGraph = vi.fn(() => Promise.reject(new Error("offline")));
    const { rerender } = render(<MemoryRouter><InsightsView books={many} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    await screen.findByText("Graph is unavailable in this session. List and side panel remain fully functional.");
    fireEvent.click(screen.getByRole("button", { name: "Show 1 more (1 remaining)" }));
    expect(screen.getAllByRole("button", { name: /^Select Deep Work/ })).toHaveLength(MAX_BOOK_NODES + 1);
    rerender(<MemoryRouter><InsightsView books={[]} query="deep" loadGraph={loadGraph} /></MemoryRouter>);
    expect(screen.getByText("No matches found")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /more.*remaining/ })).not.toBeInTheDocument();
  });

  it("reveals all capped results progressively without losing selection", async () => {
    const total = MAX_BOOK_NODES + BOOK_NODE_INCREMENT + 1;
    const manyBooks = Array.from({ length: total }, (_, index) => ({
      ...books[0],
      data: { ...books[0].data, doc_md5: `b${index}`, doc_file_name_title: `Book ${String(index).padStart(3, "0")}` },
    }));
    const loadGraph = vi.fn(async () => ({ default: () => null }));
    render(<MemoryRouter><InsightsView books={manyBooks} query="deep" loadGraph={loadGraph} /></MemoryRouter>);

    expect(screen.getAllByRole("button", { name: /^Select Book/ })).toHaveLength(MAX_BOOK_NODES);
    expect(screen.getByText(`${MAX_BOOK_NODES} of ${total} results`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Select Book 001/ }));
    fireEvent.click(screen.getByRole("button", { name: `Show 40 more (41 remaining)` }));
    expect(screen.getAllByRole("button", { name: /^Select Book/ })).toHaveLength(MAX_BOOK_NODES + BOOK_NODE_INCREMENT);
    expect(screen.getByRole("button", { name: /Select Book 001/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Show 1 more (1 remaining)" }));
    expect(screen.getAllByRole("button", { name: /^Select Book/ })).toHaveLength(total);
    expect(screen.getByText(`${total} results`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Show .*more/ })).not.toBeInTheDocument();
    await waitFor(() => expect(loadGraph).toHaveBeenCalled());
  });

  it("recovers a renderer crash after Retry Graph", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    let crash = true;
    const loadGraph = vi.fn(async () => ({
      default: () => {
        if (crash) throw new Error("renderer crashed");
        return <div>Graph recovered</div>;
      },
    }));

    render(
      <MemoryRouter>
        <InsightsView books={books} query="deep" loadGraph={loadGraph} />
      </MemoryRouter>
    );

    expect(
      await screen.findByText("Graph is unavailable in this session. List and side panel remain fully functional.")
    ).toBeInTheDocument();

    crash = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry Graph" }));

    expect(await screen.findByText("Graph recovered")).toBeInTheDocument();
    expect(loadGraph).toHaveBeenCalledTimes(2);
    consoleError.mockRestore();
  });

  it("keeps list flow available when graph lazy import fails", async () => {
    const failingLoadGraph = vi.fn(() => Promise.reject(new Error("graph fail")));

    render(
      <MemoryRouter>
        <InsightsView
          books={books}
          query="deep"
          loadGraph={failingLoadGraph}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText("Graph is unavailable in this session. List and side panel remain fully functional.")
      ).toBeInTheDocument();
    });

    const select = screen.getByRole("button", {
      name: "Select Deep Work with 1 matches",
    });
    fireEvent.click(select);

    expect(screen.getByRole("link", { name: "Open book Deep Work" })).toBeInTheDocument();
    expect(failingLoadGraph).toHaveBeenCalled();
  });
});
