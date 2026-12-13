import { useEffect, useMemo, useState } from "react";
import Toastify from "toastify-js";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { FaCopy, FaList, FaTh } from "react-icons/fa";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Check,
  Clock,
  FileJson,
  FileText,
} from "lucide-react";
import { CitesList } from "../components/CitesList";
import { Search } from "../components/Search";
import { BookSkeleton } from "../components/Skeleton";
import { EmptyState } from "../components/EmptyState";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Progress } from "../components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { citationMatches, getCitationMatch } from "../lib/citationSearch";
import { highlightText } from "../lib/libraryFilters";
import { isLibraryContextCurrent, readNavigationBooks } from "../hooks/useLibraryNavigation";
import { getBooks } from "../lib/booksStorage";
import { copyTextToClipboard } from "../lib/clipboard";
import {
  getBookTitle,
  getBookAuthor,
  getBookProgress,
  getCitationColorKey,
  getCitationTimestamp,
  formatRelativeTime,
} from "../lib/readeraVocab";
import {
  formatCitationsAsText,
  formatCitationsAsMarkdown,
  buildBookJson,
  downloadFile,
} from "../lib/exportUtils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../components/ui/tooltip";

// ── Sort options ─────────────────────────────────────────────────────
const SORT_OPTIONS = [
  { key: "page-asc", label: "page, low to high" },
  { key: "page-desc", label: "page, high to low" },
  { key: "date-new", label: "date, newest first" },
  { key: "date-old", label: "date, oldest first" },
  { key: "color", label: "Color" },
];

const ALL_COLORS_FILTER = 7;
const EMPTY_ROUTE = {};

function toSafeFilename(value, fallback = "citations") {
  const base = String(value || fallback)
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .trim()
    .replace(/\s+/g, "_");
  return base || fallback;
}

function filterCitationsByColor(citations, color) {
  if (!Array.isArray(citations)) return [];
  if (color === ALL_COLORS_FILTER) return citations;
  return citations.filter((cite) => getCitationColorKey(cite) === color);
}

function getCitationColorCounts(citations) {
  const source = Array.isArray(citations) ? citations : [];
  return {
    all: source.length,
    0: source.filter((cite) => getCitationColorKey(cite) === 0).length,
    1: source.filter((cite) => getCitationColorKey(cite) === 1).length,
    2: source.filter((cite) => getCitationColorKey(cite) === 2).length,
    3: source.filter((cite) => getCitationColorKey(cite) === 3).length,
    4: source.filter((cite) => getCitationColorKey(cite) === 4).length,
  };
}

function sortCitations(citations, sortKey) {
  const sorted = [...citations];
  switch (sortKey) {
    case "page-asc":
      return sorted.sort((a, b) => (a.note_page ?? 0) - (b.note_page ?? 0));
    case "page-desc":
      return sorted.sort((a, b) => (b.note_page ?? 0) - (a.note_page ?? 0));
    case "date-new":
      return sorted.sort(
        (a, b) => (getCitationTimestamp(b) ?? 0) - (getCitationTimestamp(a) ?? 0)
      );
    case "date-old":
      return sorted.sort(
        (a, b) => (getCitationTimestamp(a) ?? 0) - (getCitationTimestamp(b) ?? 0)
      );
    case "color":
      return sorted.sort((a, b) => (getCitationColorKey(a) ?? 0) - (getCitationColorKey(b) ?? 0));
    default:
      return sorted;
  }
}

// ── Component ────────────────────────────────────────────────────────
export const Book = () => {
  const [view, setView] = useState("list");
  const [sortKey, setSortKey] = useState("page-asc");
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const routeState = location.state || EMPTY_ROUTE;
  const route = routeState.libraryContext && !isLibraryContextCurrent(routeState.libraryContext)
    ? EMPTY_ROUTE : routeState;
  const [searchText, setSearchText] = useState(route.citationQuery || "");
  const [selectedIndex, setSelectedIndex] = useState(route.citationIndex ?? null);
  const [selectedColor, setSelectedColor] = useState(ALL_COLORS_FILTER);

  const { id } = useParams();
  const navigate = useNavigate();
  // Router state is a navigation hint, never the source of stored book content.
  const [Book, setBook] = useState(null);
  const [allBooks, setAllBooks] = useState(null);

  // A direct visit reads storage once; library navigation reuses its collection.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const books = readNavigationBooks(route.libraryContext?.libraryKey) || await getBooks();
      if (cancelled) return;
      setAllBooks(books || []);
      const found = books?.find((b) => b?.data?.doc_md5 === id);
      if (!found) {
        navigate("/upload", { replace: true });
        return;
      }
      setBook(found);
      setLoading(false);
    };
    void load();
    return () => { cancelled = true; };
  }, [id, navigate, route.libraryContext?.libraryKey]);

  useEffect(() => { window.scrollTo(0, 0); }, [id]);

  const sortedCites = useMemo(() => {
    const source = Array.isArray(Book?.citations) ? Book.citations : [];
    const selected = selectedIndex == null ? source : source.filter((_, i) => i === selectedIndex);
    return sortCitations(filterCitationsByColor(selected, selectedColor)
      .filter((cite) => citationMatches(cite, searchText)), sortKey);
  }, [Book, selectedIndex, selectedColor, searchText, sortKey]);
  const changeSearch = (value) => { setSearchText(value); setSelectedIndex(null); };

  const citationCounts = useMemo(() => getCitationColorCounts(Book?.citations), [Book]);

  if (loading || !Book) {
    return (
      <div className="container mx-auto mb-10 mt-7 px-4">
        <BookSkeleton count={4} />
      </div>
    );
  }

  const title = getBookTitle(Book);

  const filterColors = (n) => {
    setSelectedColor(n);
    setSelectedIndex(null);
  };

  // ── Book metadata ──
  const progress = getBookProgress(Book)?.percent ?? 0;
  const lastRead = formatRelativeTime(Book.data.doc_last_read_time);
  const formatBadge = Book.data.doc_format
    ? Book.data.doc_format.toUpperCase()
    : null;
  const langBadge = Book.data.doc_lang
    ? Book.data.doc_lang.toUpperCase()
    : null;
  const totalPages = Book.data.doc_page_count;
  const authors = getBookAuthor(Book);

  // ── Prev / Next navigation ──
  const books = allBooks || [];
  const currentIndex = books
    ? books.findIndex((b) => b.data.doc_md5 === Book.data.doc_md5)
    : -1;
  const prevBook = currentIndex > 0 ? books[currentIndex - 1] : null;
  const nextBook =
    books && currentIndex >= 0 && currentIndex < books.length - 1
      ? books[currentIndex + 1]
      : null;

  // ── Copy all visible citations ──
  const copyCites = async () => {
    const visible = sortedCites;
    if (!visible.length) {
      Toastify({
        text: "No quotes to copy",
        close: true,
        gravity: "top",
        position: "right",
        stopOnFocus: true,
        duration: 2500,
        style: { "--toast-duration": "2.5s" },
        backgroundColor: "gray",
      }).showToast();
      return;
    }
    const text = formatCitationsAsText(Book, visible);
    const ok = (await copyTextToClipboard(text)) !== "failed";
    Toastify({
      text: ok
        ? `Copied ${visible.length} quote${visible.length > 1 ? "s" : ""} to clipboard`
        : "Failed to copy to clipboard",
      close: true,
      gravity: "top",
      position: "right",
      stopOnFocus: true,
      duration: 3000,
      style: { "--toast-duration": "3s" },
      backgroundColor: ok ? "gray" : "#cc0000",
    }).showToast();
  };

  // ── Download as Markdown ──
  const downloadMarkdown = () => {
    const md = formatCitationsAsMarkdown(Book, sortedCites);
    const safeName = toSafeFilename(title, "citations");
    downloadFile(md, `${safeName}.md`, "text/markdown;charset=utf-8");
    Toastify({
      text: "Downloaded Markdown file",
      close: true,
      gravity: "top",
      position: "right",
      stopOnFocus: true,
      duration: 2500,
      style: { "--toast-duration": "2.5s" },
      backgroundColor: "gray",
    }).showToast();
  };

  // ── Download as JSON ──
  const downloadJson = () => {
    const data = buildBookJson(Book);
    const json = JSON.stringify(data, null, 2);
    const safeName = toSafeFilename(title, "citations");
    downloadFile(json, `${safeName}.json`, "application/json;charset=utf-8");
    Toastify({
      text: "Downloaded JSON file",
      close: true,
      gravity: "top",
      position: "right",
      stopOnFocus: true,
      duration: 2500,
      style: { "--toast-duration": "2.5s" },
      backgroundColor: "gray",
    }).showToast();
  };

  return (
    <div className="container mx-auto mb-10 mt-7 px-4">
      {/* ── Back to library ── */}
      <Link
        to="/"
        state={{ libraryContext: route.libraryContext }}
        className="group mb-4 inline-flex items-center gap-2 text-muted-foreground transition-colors duration-200 hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
        <span className="text-sm font-medium">Back to Library</span>
      </Link>

      {/* ── Book header ── */}
      <div className="panel mb-6 rounded-2xl border-border p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
          <div className="min-w-0 flex-1">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Book detail</p>
              <h1 className="mb-2 text-2xl font-semibold tracking-tight text-foreground [overflow-wrap:anywhere] md:text-3xl">
               {title}
              </h1>
            {authors && (
              <p className="mb-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                by <span className="text-foreground font-medium">{authors}</span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 mb-3">
              {formatBadge && (
                <Badge className="border border-border bg-secondary text-secondary-foreground text-xs">
                  {formatBadge}
                </Badge>
              )}
              {langBadge && (
                <Badge className="border border-border bg-secondary text-secondary-foreground text-xs">
                  {langBadge}
                </Badge>
              )}
              {totalPages > 0 && (
                <Badge className="border border-border bg-secondary text-secondary-foreground text-xs">
                  {totalPages} pages
                </Badge>
              )}
                <Badge className="border border-border bg-secondary text-secondary-foreground text-xs font-semibold">
                  {Book.citations.length} citations
                </Badge>
              </div>
            </div>
          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="default" className="motion-lift gap-2 border border-primary">
                  Export <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
                <DropdownMenuItem onClick={copyCites}>
                  <FaCopy />
                  <span>Copy filtered citations</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={downloadMarkdown}>
                  <FileText />
                  <span>Download filtered Markdown</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={downloadJson}>
                  <FileJson />
                  <span>Download complete book analysis JSON <small className="block text-muted-foreground">For analysis, not a restorable backup</small></span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Progress & last read */}
        <div className="mt-5 border-t border-border pt-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex-1 max-w-md">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-muted-foreground">Reading progress</span>
                <span className="text-xs font-semibold text-primary">
                  {progress}%
                </span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
            {lastRead && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Last read {lastRead}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Search ── */}
      <Search searchText={searchText} setSearchText={changeSearch} searchMode="citations" label="Search citations in this book" />

      {/* ── Filter + sort + view toggle toolbar ── */}
      <TooltipProvider>
        <div className="panel mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-border p-3 [&_button]:min-h-11 [&_button]:min-w-11">
          {/* Color filter buttons */}
          <span className="flex gap-2 flex-wrap">
            <Button
              onClick={() => filterColors(7)}
              aria-label={`All colors, ${citationCounts.all} citations`}
              aria-pressed={selectedColor === ALL_COLORS_FILTER}
              variant="secondary"
              size="default"
                className="motion-lift border border-border bg-secondary font-semibold text-secondary-foreground transition-colors duration-200 hover:bg-secondary/80"
              >
              All {citationCounts.all}
              {selectedColor === ALL_COLORS_FILTER && <Check aria-hidden="true" className="h-4 w-4" />}
            </Button>
            <Button
              onClick={() => filterColors(0)}
              aria-label={`Gray citations, ${citationCounts[0]}`}
              aria-pressed={selectedColor === 0}
              variant="secondary"
              size="default"
                className="motion-lift border border-border bg-secondary text-secondary-foreground transition-colors duration-200 hover:bg-secondary/80"
             >
              Gray {citationCounts[0]}
              {selectedColor === 0 && <Check aria-hidden="true" className="h-4 w-4" />}
            </Button>
            <Button
              onClick={() => filterColors(1)}
              aria-label={`Red citations, ${citationCounts[1]}`}
              aria-pressed={selectedColor === 1}
              variant="secondary"
              size="default"
                className="motion-lift border border-red-500/35 bg-red-500/22 text-red-300 transition-all duration-300 hover:bg-red-500/34"
             >
              Red {citationCounts[1]}
              {selectedColor === 1 && <Check aria-hidden="true" className="h-4 w-4" />}
            </Button>
            <Button
              onClick={() => filterColors(2)}
              aria-label={`Yellow citations, ${citationCounts[2]}`}
              aria-pressed={selectedColor === 2}
              size="default"
                className="motion-lift border border-amber-400/40 bg-amber-400/24 text-amber-200 transition-all duration-300 hover:bg-amber-400/34"
             >
              Yellow {citationCounts[2]}
              {selectedColor === 2 && <Check aria-hidden="true" className="h-4 w-4" />}
            </Button>
            <Button
              onClick={() => filterColors(3)}
              aria-label={`Green citations, ${citationCounts[3]}`}
              aria-pressed={selectedColor === 3}
              size="default"
                className="motion-lift border border-emerald-500/35 bg-emerald-500/22 text-emerald-300 transition-all duration-300 hover:bg-emerald-500/34"
             >
              Green {citationCounts[3]}
              {selectedColor === 3 && <Check aria-hidden="true" className="h-4 w-4" />}
            </Button>
            <Button
              onClick={() => filterColors(4)}
              aria-label={`Blue citations, ${citationCounts[4]}`}
              aria-pressed={selectedColor === 4}
              size="default"
                className="motion-lift border border-blue-500/35 bg-blue-500/22 text-blue-300 transition-all duration-300 hover:bg-blue-500/34"
             >
              Blue {citationCounts[4]}
              {selectedColor === 4 && <Check aria-hidden="true" className="h-4 w-4" />}
            </Button>
          </span>

          {/* Sort toggles + view toggle */}
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Sort citations
              <select
                aria-label="Sort citations"
                value={sortKey}
                onChange={(event) => setSortKey(event.target.value)}
                className="min-h-11 max-w-full rounded-lg border border-border bg-secondary px-3 text-secondary-foreground focus-visible:outline focus-visible:outline-ring"
              >
                {SORT_OPTIONS.map((opt) => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
              </select>
            </label>

            <span className="w-px h-6 bg-secondary mx-1" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={() =>
                    view === "list" ? setView("grid") : setView("list")
                  }
                  variant="outline"
                  size="icon"
                  aria-label={`Change to ${view === "list" ? "grid" : "list"} view`}
                  className="motion-lift border-border bg-secondary text-secondary-foreground transition-colors duration-200 hover:border-ring/50 hover:bg-secondary/80"
                >
                  {view === "list" ? <FaList /> : <FaTh />}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="border-border bg-popover text-popover-foreground">
                <p>{`Change to ${view === "list" ? "grid" : "list"} view`}</p>
              </TooltipContent>
            </Tooltip>
          </span>
        </div>
      </TooltipProvider>

      {/* ── Citations list ── */}
      {searchText.trim() && sortedCites.length > 0 && (
        <section aria-label="Search match" className="mt-4 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">
          <p className="mb-1 text-xs text-muted-foreground">
            {selectedIndex == null ? "Matching citations" : "Selected citation"} - {getCitationMatch(sortedCites[0], searchText).field}
          </p>
          <p>{highlightText(getCitationMatch(sortedCites[0], searchText).text, searchText.trim()).map((part, i) =>
            typeof part === "string" ? part : <mark key={i} className="rounded-sm bg-primary/20 text-foreground">{part.content}</mark>
          )}</p>
          {selectedIndex != null && (
            <Button variant="link" onClick={() => setSelectedIndex(null)}>Show all matches in this book</Button>
          )}
        </section>
      )}

      {sortedCites.length === 0 ? (
        <EmptyState
          icon="palette"
          title="No citations match"
          description={
            searchText
              ? "Try adjusting your search or color filter."
              : "No citations with this color. Try selecting a different filter or 'All'."
          }
           actionLabel="Show all"
           onAction={() => { filterColors(ALL_COLORS_FILTER); changeSearch(""); }}
         />
      ) : (
        <CitesList cites={sortedCites} view={view} />
      )}

      {/* ── Prev / Next book navigation ── */}
      {(prevBook || nextBook) && (
        <div className="mt-8 pt-6 border-t border-border flex items-center justify-between gap-4">
          {prevBook ? (
            <Link
              to={`/book/${prevBook.data.doc_md5}`}
              state={{ libraryContext: route.libraryContext }}
              onClick={() => window.scrollTo(0, 0)}
              className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors duration-200 group max-w-[45%]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-1" />
              <span className="text-sm truncate">
                {getBookTitle(prevBook)}
              </span>
            </Link>
          ) : (
            <div />
          )}
          {nextBook ? (
            <Link
              to={`/book/${nextBook.data.doc_md5}`}
              state={{ libraryContext: route.libraryContext }}
              onClick={() => window.scrollTo(0, 0)}
              className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors duration-200 group max-w-[45%] justify-end text-right"
            >
              <span className="text-sm truncate">
                {getBookTitle(nextBook)}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
            </Link>
          ) : (
            <div />
          )}
        </div>
      )}
    </div>
  );
};
