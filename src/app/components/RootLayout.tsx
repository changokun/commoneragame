import { Outlet, ScrollRestoration, useLocation } from "react-router";
import { AccountLink } from "./AccountLink";
import { ThemeProvider } from "./ThemeProvider";
import { Footer } from "./Footer";
import { ErrorBoundary } from "./ErrorBoundary";

/**
 * The page frame: header (site name and account link), the page, the footer.
 * The play screen hides the header and footer to give the game all the room; it
 * has its own compact header, with the same account link.
 */
export function RootLayout() {
  const location = useLocation();
  const isPlayPage = location.pathname.startsWith("/play");

  return (
    <ThemeProvider>
      <div className={`${isPlayPage && 'h-screen'} overflow-hidden flex flex-col bg-background text-foreground`}>
        {!isPlayPage && (
          <header className="w-full px-6 py-4 flex-shrink-0 flex items-center justify-between gap-4">
            {/* Not an <h1>: each page has its own, which says what the page is about */}
            <p className="text-3xl font-bold text-muted-foreground whitespace-nowrap"><a href="/">Common Era</a></p>
            <AccountLink />
          </header>
        )}

        <main className={`flex-1 flex flex-col overflow-hidden ${!isPlayPage ? "px-6 py-8" : ""}`}>
					<ErrorBoundary onReset={() => window.location.reload()}>
						<Outlet />
					</ErrorBoundary>
        </main>

        {!isPlayPage && <Footer />}

        {/* Without this, a footer link opens the next page already scrolled to
            its bottom. New pages start at the top; Back returns to where you were. */}
        <ScrollRestoration />
      </div>
    </ThemeProvider>
  );
}
