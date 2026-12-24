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
  { label: 'How It Works', to: '/#how-it-works', sectionId: 'how-it-works' },
  { label: 'About', to: '/#about', sectionId: 'about' },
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
    <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream-50/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={() => {
            if (location.pathname === '/') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-2"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-forest-800 text-cream-50">
            <Leaf className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-display text-base font-bold tracking-tight text-charcoal-900">
            Green Permits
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
                className={`cursor-pointer rounded-sm text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-4 ${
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
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-forest-800 px-4 text-sm font-medium text-white transition-colors hover:bg-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-2"
            >
              Register
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${
                  registerMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {registerMenuOpen && (
              <div
                role="menu"
                aria-label="Choose buyer or seller registration"
                className="absolute right-0 mt-2 w-64 rounded-lg border border-cream-200 bg-white p-1.5 shadow-lg"
              >
                <Link
                  role="menuitem"
                  to="/register/buyer"
                  className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-charcoal-900 transition-colors hover:bg-forest-50 hover:text-forest-900"
                >
                  <div>
                    <p className="font-semibold">I want to buy</p>
                    <p className="text-xs text-charcoal-500">
                      Submit materials you need
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 text-forest-700"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  role="menuitem"
                  to="/register/seller"
                  className="mt-0.5 flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-charcoal-900 transition-colors hover:bg-forest-50 hover:text-forest-900"
                >
                  <div>
                    <p className="font-semibold">I want to sell</p>
                    <p className="text-xs text-charcoal-500">
                      Submit materials you supply
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 text-forest-700"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-cream-200 bg-white text-charcoal-900 hover:bg-cream-100 md:hidden"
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
          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-cream-200 pt-3">
            <Link
              to="/register/buyer"
              className="flex h-10 items-center justify-center rounded-md bg-forest-800 px-4 text-sm font-semibold text-white hover:bg-forest-900"
            >
              I want to buy recycled materials
            </Link>
            <Link
              to="/register/seller"
              className="flex h-10 items-center justify-center rounded-md border border-forest-800/30 bg-white px-4 text-sm font-semibold text-forest-900 hover:bg-forest-50"
            >
              I want to sell recycled materials
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
