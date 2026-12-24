import { Leaf, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer
      id="contact"
      className="scroll-mt-20 border-t border-forest-900 bg-forest-950 text-cream-100"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-forest-700 text-cream-50">
                <Leaf className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Green Permits
              </span>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-forest-100/80">
              Connecting businesses that want to buy recycled materials with
              businesses that supply them.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-forest-200">
              Links
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-forest-100/85">
              <li>
                <Link to="/" className="transition-colors hover:text-white">
                  Home
                </Link>
              </li>
              <li>
                <Link
                  to="/#how-it-works"
                  className="transition-colors hover:text-white"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  to="/#about"
                  className="transition-colors hover:text-white"
                >
                  About
                </Link>
              </li>
              <li>
                <Link
                  to="/register/buyer"
                  className="transition-colors hover:text-white"
                >
                  Buyer Registration
                </Link>
              </li>
              <li>
                <Link
                  to="/register/seller"
                  className="transition-colors hover:text-white"
                >
                  Seller Registration
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-forest-200">
              Contact
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-forest-100/85">
              <li className="flex items-start gap-2.5">
                <Mail
                  className="mt-0.5 h-4 w-4 shrink-0 text-forest-200"
                  aria-hidden="true"
                />
                <span className="break-words">
                  Email: [Green Permits contact email]
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone
                  className="mt-0.5 h-4 w-4 shrink-0 text-forest-200"
                  aria-hidden="true"
                />
                <span className="break-words">
                  Phone: [Green Permits contact number]
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-forest-200"
                  aria-hidden="true"
                />
                <span className="break-words">
                  Address: [Green Permits office address]
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-forest-800/80 pt-6 text-xs text-forest-200/75 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} Green Permits. All rights reserved.</p>
          <p>Green Permits Buyer &amp; Seller Registration Portal</p>
        </div>
      </div>
    </footer>
  );
}
