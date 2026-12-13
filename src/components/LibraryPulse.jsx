import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Clock3 } from "lucide-react";
import {
  getBookTitle,
  getBookAuthor,
  getBookLastReadTime,
  formatRelativeTime,
} from "../lib/readeraVocab";

export const LibraryPulse = ({ lastReadBook, thisWeekCount }) => {
  const lastReadTime = lastReadBook ? getBookLastReadTime(lastReadBook) : 0;
  const lastReadLabel = lastReadTime ? formatRelativeTime(lastReadTime) : "";
  const highlightLabel =
    thisWeekCount === 1 ? "1 highlight this week" : `${thisWeekCount} highlights this week`;

  return (
    <section
      aria-label="Reading activity"
      className="my-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
    >
      {lastReadBook ? (
          <Link
            to={`/book/${lastReadBook.data.doc_md5}`}
            state={lastReadBook}
            aria-label={`Continue reading ${getBookTitle(lastReadBook)}`}
            title={`${getBookAuthor(lastReadBook)} · Last read ${lastReadLabel}`}
            className="flex min-h-11 w-full min-w-0 items-center gap-2 text-primary hover:underline focus-visible:outline focus-visible:outline-ring sm:w-auto sm:flex-1"
          >
            <span className="shrink-0 text-muted-foreground">Continue reading</span>
            <span className="truncate">{getBookTitle(lastReadBook)}</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
      ) : null}

        <Link
          to="/timeline"
          aria-label="Recent highlights"
          className="inline-flex min-h-11 items-center gap-2 text-muted-foreground hover:text-primary focus-visible:outline focus-visible:outline-ring"
        >
          <Clock3 className="h-4 w-4" />
          <span>{highlightLabel}</span>
          <span className="text-primary">Recent</span>
        </Link>
    </section>
  );
};
