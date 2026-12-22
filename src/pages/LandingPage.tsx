import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ClipboardList,
  Handshake,
  PackageCheck,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ButtonLink } from '../components/ui/Button';
import heroFacilityImg from '../assets/images/hero-facility.jpg';
import materialGlassImg from '../assets/images/material-glass.jpg';
import materialMetalsImg from '../assets/images/material-metals.jpg';
import materialOtherImg from '../assets/images/material-other.jpg';
import materialPaperImg from '../assets/images/material-paper.jpg';
import materialPlasticsImg from '../assets/images/material-plastics.jpg';
import materialRubberImg from '../assets/images/material-rubber.jpg';

const ABOUT_PILLARS = [
  {
    code: '01',
    title: 'Demand-Aligned Sourcing',
    description:
      'Industrial buyers specify material grades, quality parameters, volume needs, and regional delivery timelines in their submitted profiles.',
  },
  {
    code: '02',
    title: 'Structured Supply Intake',
    description:
      'Recyclers, processors, and aggregators register available material volumes, processing formats, and plant dispatch readiness.',
  },
  {
    code: '03',
    title: 'Suitable Business Introductions',
    description:
      'Green Permits reviews submitted profiles before making suitable commercial introductions between compatible registered businesses.',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    icon: ClipboardList,
    title: 'Buyers register their requirements.',
    description:
      'Industrial buyers submit their target material categories, grade specifications, volume needs, and delivery locations.',
  },
  {
    number: '02',
    icon: PackageCheck,
    title: 'Sellers register their available materials.',
    description:
      'Suppliers submit available recycled materials, processing formats, recurring output capacity, and plant location.',
  },
  {
    number: '03',
    icon: ShieldCheck,
    title: 'Green Permits reviews the submissions.',
    description:
      'Our team reviews submitted profiles for material compatibility, quality parameters, and regional logistics.',
  },
  {
    number: '04',
    icon: Handshake,
    title: 'Green Permits connects suitable businesses.',
    description:
      'Suitable registered businesses are introduced directly to progress sampling, commercial terms, and supply discussions.',
  },
];

const MATERIAL_CATEGORIES = [
  {
    name: 'Recycled Plastics',
    grades: 'PET, HDPE, PP & LDPE bales, washed flake, and extruded pellets',
    image: materialPlasticsImg,
    alt: 'Sorted recycled HDPE and PET polymer pellets in steel trays beside baled plastic bottles',
  },
  {
    name: 'Paper & Cardboard',
    grades: 'OCC corrugated bales, kraft paper rolls, and sorted fiber pulp',
    image: materialPaperImg,
    alt: 'Compressed bales of corrugated cardboard and Kraft paper rolls stacked in a warehouse',
  },
  {
    name: 'Metals',
    grades: 'Baled aluminium, copper scrap, ferrous steel, and non-ferrous lots',
    image: materialMetalsImg,
    alt: 'Tightly compacted bales of recycled metal and aluminium scrap inside an industrial facility',
  },
  {
    name: 'Glass',
    grades: 'Color-sorted clear, amber, and green furnace-ready glass cullet',
    image: materialGlassImg,
    alt: 'Tumbled recycled glass cullet sorted by green, amber, and clear tones in steel bins',
  },
  {
    name: 'Rubber',
    grades: 'Crumb rubber granules, shredded feedstock, and reclaimed sheets',
    image: materialRubberImg,
    alt: 'Fine black recycled crumb rubber granules beside rolled reclaimed rubber sheeting',
  },
  {
    name: 'Other Recycled Materials',
    grades: 'Reclaimed wood pallets, industrial textiles, and composite streams',
    image: materialOtherImg,
    alt: 'Organized stacks of reclaimed timber pallets, recycled fiber bales, and composite blocks',
  },
];

export function LandingPage() {
  const [specMenuOpen, setSpecMenuOpen] = useState(false);
  const specMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        specMenuRef.current &&
        !specMenuRef.current.contains(event.target as Node)
      ) {
        setSpecMenuOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSpecMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div className="overflow-x-clip">
      {/* 1. HERO SECTION */}
      <section className="border-b border-cream-200 bg-cream-50">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-18 lg:px-8 lg:py-24">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest-700 sm:tracking-[0.16em]">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-forest-700"
                  aria-hidden="true"
                />
                <span>B2B Recycled Materials Exchange</span>
              </div>

              <h1 className="mt-4 font-display text-[2rem] font-bold leading-[1.1] tracking-tight text-charcoal-900 sm:mt-5 sm:text-5xl">
                Connecting businesses through recycled materials.
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-charcoal-700 sm:mt-5 sm:text-lg">
                Green Permits serves as a dedicated B2B intermediary connecting
                Indian industrial buyers sourcing recycled raw materials with
                registered suppliers holding commercial inventory.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
                <ButtonLink
                  to="/register/buyer"
                  variant="primary"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  I&apos;m Looking to Buy
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink
                  to="/register/seller"
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  I&apos;m Looking to Sell
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-4 border-t border-cream-200 pt-6 sm:mt-10 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-forest-800">
                    Reviewed Submissions
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal-600">
                    Every submitted buyer and seller profile is reviewed before
                    introductions.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-forest-800">
                    Suitable Introductions
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal-600">
                    Connecting registered businesses by material grade, volume,
                    and region.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-forest-800">
                    Core Material Streams
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal-600">
                    Plastics, paper, metals, glass, rubber, and secondary
                    streams.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <figure className="overflow-hidden rounded-lg border border-cream-200 bg-white shadow-sm">
                <div className="aspect-[16/10] overflow-hidden bg-cream-200">
                  <img
                    src={heroFacilityImg}
                    alt="Modern industrial material recovery facility with neatly baled cardboard, plastic, and sorted recyclables"
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="flex flex-col items-start gap-1 border-t border-cream-200 bg-white px-4 py-3 text-xs text-charcoal-600 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <span>
                    Sorted secondary feedstocks prepared for industrial
                    manufacturing
                  </span>
                  <span className="shrink-0 font-medium text-forest-800">
                    Indian B2B Network
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ABOUT GREEN PERMITS */}
      <section
        id="about"
        className="scroll-mt-20 border-b border-cream-200 bg-cream-100"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">
                About Green Permits
              </p>
              <h2 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-charcoal-900 sm:text-4xl">
                A structured intermediary for Indian industrial supply chains.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-charcoal-600">
                Built for manufacturers, packaging producers, converters, and
                recycling units across India seeking dependable commercial
                counterparties.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="space-y-5 text-base leading-relaxed text-charcoal-700">
                <p>
                  Sourcing consistent recycled feedstocks—or finding reliable
                  industrial buyers for recovered materials—often slows down
                  when grade specifications, lot volumes, and regional dispatch
                  details are scattered across informal channels.
                </p>
                <p>
                  Green Permits acts as an organized intermediary between
                  businesses that purchase recycled materials and suppliers that
                  process or hold them. By collecting submitted profiles from
                  registered buyers and sellers, our team reviews each
                  submission carefully and facilitates suitable business
                  introductions.
                </p>
              </div>

              <div className="mt-8 divide-y divide-cream-300/80 border-t border-b border-cream-300/80 sm:mt-10">
                {ABOUT_PILLARS.map((pillar) => (
                  <div
                    key={pillar.code}
                    className="grid gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                  >
                    <div className="flex items-baseline gap-3 sm:col-span-5">
                      <span className="font-mono text-xs font-semibold text-forest-700">
                        {pillar.code}
                      </span>
                      <h3 className="font-display text-sm font-semibold text-charcoal-900">
                        {pillar.title}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-charcoal-600 sm:col-span-7">
                      {pillar.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-b border-cream-200 bg-cream-50"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">
              How It Works
            </p>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-charcoal-900 sm:text-4xl">
              Four clear steps from registration to introduction.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-charcoal-600">
              Every introduction follows a structured intake and review process
              across submitted buyer and seller profiles.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:mt-12 sm:gap-6 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="group flex flex-col justify-between rounded-lg border border-cream-200 bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-forest-700/40 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold tracking-wider text-forest-700">
                        STEP {step.number}
                      </span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-md bg-forest-50 text-forest-800 transition-colors duration-200 group-hover:bg-forest-800 group-hover:text-white">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-base font-semibold leading-snug text-charcoal-900">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-charcoal-600">
                      {step.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. MATERIAL CATEGORIES */}
      <section
        id="materials"
        className="scroll-mt-20 border-b border-cream-200 bg-cream-100"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">
                Material Categories
              </p>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-charcoal-900 sm:text-4xl">
                Core recycled material streams.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-charcoal-600">
                We facilitate commercial introductions for registered businesses
                across six recycled material categories used in industrial
                manufacturing.
              </p>
            </div>

            <div ref={specMenuRef} className="relative self-start sm:self-auto">
              <button
                type="button"
                aria-expanded={specMenuOpen}
                aria-haspopup="menu"
                onClick={() => setSpecMenuOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-forest-800/25 bg-white px-4 py-2.5 text-sm font-semibold text-forest-900 transition-colors hover:border-forest-800 hover:bg-forest-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 focus-visible:ring-offset-2"
              >
                <span>Submit material specifications</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    specMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {specMenuOpen && (
                <div
                  role="menu"
                  aria-label="Choose buyer or seller registration"
                  className="absolute left-0 z-20 mt-2 w-68 max-w-[calc(100vw-2rem)] rounded-lg border border-cream-200 bg-white p-1.5 shadow-lg sm:left-auto sm:right-0"
                >
                  <Link
                    role="menuitem"
                    to="/register/buyer"
                    onClick={() => setSpecMenuOpen(false)}
                    className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-charcoal-900 transition-colors hover:bg-forest-50 hover:text-forest-900"
                  >
                    <div>
                      <p className="font-semibold">I&apos;m Looking to Buy</p>
                      <p className="text-xs text-charcoal-500">
                        Register procurement requirements
                      </p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-forest-700"
                      aria-hidden="true"
                    />
                  </Link>
                  <Link
                    role="menuitem"
                    to="/register/seller"
                    onClick={() => setSpecMenuOpen(false)}
                    className="mt-0.5 flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-charcoal-900 transition-colors hover:bg-forest-50 hover:text-forest-900"
                  >
                    <div>
                      <p className="font-semibold">I&apos;m Looking to Sell</p>
                      <p className="text-xs text-charcoal-500">
                        List available recycled materials
                      </p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-forest-700"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              )}
            </div>
          </div>

          <div className="mt-9 grid gap-5 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {MATERIAL_CATEGORIES.map((category) => (
              <article
                key={category.name}
                className="group overflow-hidden rounded-lg border border-cream-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-forest-700/40 hover:shadow-sm"
              >
                <div className="aspect-[4/3] overflow-hidden bg-cream-200">
                  <img
                    src={category.image}
                    alt={category.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5">
                  <h3 className="font-display text-lg font-semibold text-charcoal-900">
                    {category.name}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-charcoal-600">
                    {category.grades}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. FINAL CTA */}
      <section className="bg-forest-800 text-cream-50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-200">
                Get Started
              </p>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                Register your business with Green Permits.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-forest-100/85">
                Whether your business is procuring recycled feedstocks or
                bringing available recycled materials to market, start by
                submitting your profile for review.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5 lg:shrink-0">
              <ButtonLink
                to="/register/buyer"
                variant="light"
                size="lg"
                className="w-full sm:w-auto"
              >
                I&apos;m Looking to Buy
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ButtonLink>
              <Link
                to="/register/seller"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md border border-cream-50/35 px-6 text-sm font-semibold tracking-wide text-cream-50 transition-colors duration-200 hover:border-cream-50 hover:bg-forest-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream-50 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-800 sm:w-auto"
              >
                I&apos;m Looking to Sell
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
