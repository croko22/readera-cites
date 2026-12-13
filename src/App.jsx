import { useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";

import { Header } from "./components/Header";
import { Library } from "./pages/Library";
import { Book } from "./pages/Book";
import { Upload } from "./pages/Upload";
import { Settings } from "./pages/Settings";
import { Timeline } from "./pages/Timeline";
import { Footer } from "./components/Footer";
import { ToTopButton } from "./components/ToTopButton";

function App() {
  const location = useLocation();
  useEffect(() => {
    // Library restores its own history entry after data and progressive rows render.
    if (location.pathname !== "/") window.scrollTo(0, 0);
  }, [location.pathname, location.key]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ToTopButton />
      <Header />
      <main id="main-content" className="route-stage flex-1 pt-2 sm:pt-3">
        {/* Scaling a document-height list changes its measured viewport coordinates.
            Keep Library motion opacity-only so Back restoration stays exact. */}
        <div key={location.pathname} className={location.pathname === "/" ? "animate-library-enter" : "animate-fade-in-up route-enter"}>
          <Routes location={location}>
            <Route path="/" element={<Library />} />
            <Route path="/book/:id" element={<Book />} />
            <Route exact path="/upload" element={<Upload />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/timeline" element={<Timeline />} />
            <Route path="*" element={<h1>404 Not Found</h1>} />
          </Routes>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default App;
