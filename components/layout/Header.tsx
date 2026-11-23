"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { SAFE_AREA_PL, SAFE_AREA_PR } from "@/lib/ui-utils";

function headerButtonClasses(isTransparent: boolean): string {
  return `p-3 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    isTransparent
      ? "text-white hover:text-white/80 focus:ring-white focus:ring-offset-black"
      : "text-neutral-700 hover:text-navy-700 focus:ring-slate-500 focus:ring-offset-white"
  }`;
}

const nav = [
  { label: "Dashboard",   href: "/" },
  { label: "EV Forecast", href: "/ev-forecast/" },
  { label: "EV Impact",   href: "/ev-gdp-impact/" },
  { label: "About",       href: "/about/" },
];

export default function Header() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    // Measures the hero's actual rendered height rather than innerHeight, so the
    // threshold stays matched to the hero's own fade-to-white gradient even when
    // the hero's min-h-[max(100svh,460px)] floor kicks in on short viewports.
    // Cached and only recomputed on resize — the hero's height can't change from
    // scrolling, so re-querying it on every scroll frame would force a layout read
    // for no reason.
    let threshold = (document.getElementById("site-hero")?.offsetHeight ?? window.innerHeight) * 0.8;
    // Runs fn on the next animation frame, skipping any call that arrives while one is
    // already pending — shared by the scroll and resize listeners below.
    const rafThrottle = (fn: () => void) => {
      let ticking = false;
      return () => {
        if (ticking) return;
        requestAnimationFrame(() => { fn(); ticking = false; });
        ticking = true;
      };
    };
    const updateThreshold = rafThrottle(() => {
      threshold = (document.getElementById("site-hero")?.offsetHeight ?? window.innerHeight) * 0.8;
      setIsScrolled(window.scrollY > threshold);
    });
    setIsScrolled(window.scrollY > threshold);
    const onScroll = rafThrottle(() => setIsScrolled(window.scrollY > threshold));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updateThreshold);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", updateThreshold);
    };
    // Re-measure on pathname change: the hero only exists on "/", so a mount on another
    // route falls back to window.innerHeight and must recompute once a client-side nav
    // lands on the home page and the real hero element exists.
  }, [pathname]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  const hamburgerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const navEl = document.getElementById("mobile-nav");
    const navLinks = navEl ? Array.from(navEl.querySelectorAll<HTMLElement>("a[href]")) : [];
    // Hamburger precedes mobile-nav in the DOM, so it must be first in the focusable
    // array so that Shift+Tab from the first nav link wraps back to the hamburger.
    const focusable = hamburgerRef.current ? [hamburgerRef.current, ...navLinks] : navLinks;
    navLinks[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        hamburgerRef.current?.focus();
        return;
      }
      if (e.key !== "Tab" || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (
        !hamburgerRef.current?.contains(e.target as Node) &&
        !navEl?.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  const isHome = pathname === "/";
  const isTransparent = isHome && !isScrolled && !menuOpen;

  return (
    <header className="fixed top-0 left-0 right-0 z-50">
      <div
        className={`motion-safe:transition-all motion-safe:duration-300 ${
          isTransparent
            ? ""
            : "bg-white border-b border-neutral-200"
        }`}
      >
        <div className={`${SAFE_AREA_PL} ${SAFE_AREA_PR} py-4 flex items-center gap-7`}>
          {/* Logo */}
          <Link
            href="/"
            aria-label={pathname === "/" ? "CER Energy Dashboard — scroll to top" : "CER Energy Dashboard — Home"}
            onClick={(e) => {
              if (pathname === "/") {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            className={`flex items-center gap-[9px] whitespace-nowrap flex-1 focus:outline-none focus:ring-2 focus:ring-offset-2 rounded ${
              isTransparent
                ? "focus:ring-white focus:ring-offset-black"
                : "focus:ring-slate-500 focus:ring-offset-white"
            }`}
          >
            <img
              src="/images/logo.webp"
              alt=""
              aria-hidden="true"
              width={490}
              height={97}
              className="h-8 sm:h-9 w-auto object-contain"
              loading="eager"
              style={isTransparent ? { mixBlendMode: "multiply" } : undefined}
            />
            <span className={`hidden sm:inline font-bold leading-none text-[15px] tracking-[-0.01em] ${isTransparent ? "text-white" : "text-neutral-900"}`}>
              Energy Dashboard
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex gap-6" aria-label="Primary navigation">
            {nav.map(({ label, href }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`text-sm font-medium pb-0.5 border-b transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-offset-2 ${isTransparent ? "focus:ring-offset-black" : "focus:ring-offset-white"} ${
                    isTransparent
                      ? active
                        ? "border-white text-white focus:ring-white"
                        : "border-transparent text-white/70 hover:text-white focus:ring-white"
                      : active
                      ? "border-navy-600 text-neutral-900 focus:ring-slate-500"
                      : "border-transparent text-muted hover:text-neutral-900 focus:ring-slate-500"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-2 justify-end">
            {/* Hamburger — mobile only */}
            <button
              type="button"
              ref={hamburgerRef}
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              className={`lg:hidden ${headerButtonClasses(isTransparent)}`}
            >
              {menuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile nav — always in DOM so aria-controls always resolves; visibility toggled with hidden */}
        <nav
            id="mobile-nav"
            className={`lg:hidden px-6 pb-4 flex flex-col gap-1 border-t border-neutral-200 ${menuOpen ? "" : "hidden"}`}
            aria-label="Mobile navigation"
          >
            {nav.map(({ label, href }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`min-h-11 flex items-center text-sm font-medium px-4 py-3 border-l-2 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-white ${
                    active
                      ? "border-l-navy-600 text-neutral-900 focus:ring-slate-500"
                      : "border-l-transparent text-muted hover:text-neutral-900 hover:bg-neutral-50 focus:ring-slate-500"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
      </div>
    </header>
  );
}
