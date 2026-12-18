import { Link } from "react-router";
import { APP_VERSION } from "../version";

/**
 * The footer on every player page: copyright, the build's version (tiny, for
 * telling which build someone is looking at) and the site's info pages.
 */
export function Footer() {
  return (
    <footer className="w-full border-t border-border mt-auto">
      <div className="container mx-auto px-6 py-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-sm text-muted-foreground text-center md:text-left">
            © 2026 Common Era. All rights reserved.{" "}
            {/* whitespace-nowrap keeps the version in one piece on phones */}
            <span className="md:ml-2 text-xs whitespace-nowrap">v{APP_VERSION}</span>
          </p>
          {/* flex-wrap: six links are too wide for one line on a small phone */}
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            <Link
              to="/about"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              About
            </Link>
            <Link
              to="/why-ce"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Why CE?
            </Link>
            <Link
              to="/education"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Education
            </Link>
            <Link
              to="/privacy"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Privacy
            </Link>
            <Link
              to="/terms"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Terms
            </Link>
            <Link
              to="/contact"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Contact
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
