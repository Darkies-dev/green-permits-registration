import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Leaf, Menu, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

interface NavSectionLink {
  label: string;
  to: string;
  sectionId?: string;
}

const NAV_LINKS: NavSectionLink[] = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/#about', sectionId: 'about' },
  { label: 'How It Works', to: '/#how-it-works', sectionId: 'how-it-works' },
  { label: 'Contact', to: '/#contact', sectionId: 'contact' },
];

export function Navbar() {
  const [registerMenuOpen, setRegisterMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setRegisterMenuOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setRegisterMenuOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setRegisterMenuOpen(false);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  function handleNavClick(item: NavSectionLink) {
    setMobileMenuOpen(false);

    if (!item.sectionId) {
      if (location.pathname === '/') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate('/');
      }
      return;
    }

    if (location.pathname === '/') {
      const target = document.getElementById(item.sectionId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    navigate(item.to);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream-50/95 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={() => {
            if (location.pathname === '/') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="group flex shrink-0 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-2"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-forest-800 text-cream-50 transition-colors duration-200 group-hover:bg-forest-900">
            <Leaf className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span className="font-display text-base font-bold leading-none tracking-tight text-charcoal-900">
              Green Permits
            </span>
            <span className="mt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-charcoal-500">
              Materials Exchange
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_LINKS.map((item) => {
            const isHomeActive =
              item.to === '/' &&
              location.pathname === '/' &&
              !location.hash;

            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`cursor-pointer text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-4 rounded-sm ${
                  isHomeActive
                    ? 'text-forest-800'
                    : 'text-charcoal-700 hover:text-forest-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <div ref={menuRef} className="relative hidden md:block">
            <button
              type="button"
              aria-expanded={registerMenuOpen}
              aria-haspopup="menu"
              onClick={() => setRegisterMenuOpen((prev) => !prev)}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-forest-800 px-4.5 text-sm font-medium text-white transition-colors duration-200 hover:bg-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-2"
            >
              Register
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  registerMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {registerMenuOpen && (
              <div
                role="menu"
                aria-label="Registration tracks"
                className="absolute right-0 mt-2 w-60 rounded-lg border border-cream-200 bg-white p-1.5 shadow-lg"
              >
                <Link
                  role="menuitem"
                  to="/register/buyer"
                  className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-charcoal-900 transition-colors hover:bg-forest-50 hover:text-forest-900"
                >
                  <div>
                    <p className="font-semibold">Register as a Buyer</p>
                    <p className="text-xs text-charcoal-500">
                      Source recycled materials
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-forest-700" aria-hidden="true" />
                </Link>
                <Link
                  role="menuitem"
                  to="/register/seller"
                  className="mt-0.5 flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-charcoal-900 transition-colors hover:bg-forest-50 hover:text-forest-900"
                >
                  <div>
                    <p className="font-semibold">Register as a Seller</p>
                    <p className="text-xs text-charcoal-500">
                      List available recycled materials
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-forest-700" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-cream-200 bg-white text-charcoal-900 hover:bg-cream-100 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-cream-200 bg-cream-50 px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="cursor-pointer rounded-md px-3 py-2.5 text-left text-sm font-medium text-charcoal-800 hover:bg-cream-100"
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-1 gap-2 border-t border-cream-200 pt-4">
            <Link
              to="/register/buyer"
              className="flex h-10 items-center justify-center rounded-md bg-forest-800 px-4 text-sm font-medium text-white hover:bg-forest-900"
            >
              I&apos;m Looking to Buy
            </Link>
            <Link
              to="/register/seller"
              className="flex h-10 items-center justify-center rounded-md border border-forest-800/30 bg-white px-4 text-sm font-medium text-forest-900 hover:bg-forest-50"
            >
              I&apos;m Looking to Sell
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
