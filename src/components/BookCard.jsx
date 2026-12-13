import React from "react";
import { Link } from "react-router-dom";
import {
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "./ui/accordion";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import {
  getBookTitle,
  getBookAuthor,
  getBookProgress,
  getBookCitationCount,
  isFavoriteBook,
} from "../lib/readeraVocab";

export const BookCard = ({ libro, bookKey }) => {
  const progress = getBookProgress(libro)?.percent ?? 0;
  const title = getBookTitle(libro);
  const citationCount = getBookCitationCount(libro);

  return (
    <AccordionItem
      value={bookKey.toString()}
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-card px-3 py-2">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="min-w-0">
            <h2 className="m-0">
            <Link
              data-library-focus={`book:${bookKey}`}
              aria-label={title}
              to={`/book/${libro.data.doc_md5}`}
              state={libro}
              className="min-w-0 text-foreground no-underline transition-colors hover:text-primary"
            >
              <span className="mb-0 flex flex-wrap items-center gap-2 text-base font-semibold leading-snug tracking-tight text-foreground">
                <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{title}</span>
                {isFavoriteBook(libro) && (
                  <Badge className="border border-primary bg-primary text-primary-foreground">Fav</Badge>
                )}
              </span>
            </Link>
            </h2>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">{getBookAuthor(libro)}</p>
            </div>
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
              {citationCount} {citationCount === 1 ? "quote" : "quotes"}
            </span>
          </div>
        <AccordionTrigger
          data-library-focus={`details:${bookKey}`}
          aria-label={`Book details for ${title}`}
          className="h-11 w-11 flex-none justify-center rounded-lg p-0 text-foreground hover:bg-secondary hover:no-underline active:bg-secondary/80 [&>svg]:text-muted-foreground"
        >
          <span className="sr-only">Book details for {title}</span>
        </AccordionTrigger>
      </div>

      <AccordionContent className="bg-secondary/40 px-4 py-3">
        <p className="mb-2 flex min-w-0 flex-col gap-2 text-sm text-secondary-foreground sm:flex-row sm:justify-between">
          <span className="shrink-0">
            Rating:{" "}
            {libro.data.doc_rating > 0
              ? "★".repeat(libro.data.doc_rating)
              : "None"}
          </span>
        </p>
        <div className="space-y-2">
          <div className="text-sm text-muted-foreground">
            Progress: {progress}%
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      </AccordionContent>
    </AccordionItem>
  );
};
