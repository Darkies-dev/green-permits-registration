import { ArrowRight, Check } from 'lucide-react';
import heroFacilityImg from '../assets/images/hero-facility.jpg';
import { ButtonLink } from '../components/ui/Button';

const HOW_IT_WORKS_STEPS = [
  {
    number: '1',
    title: 'Choose whether you want to buy or sell.',
    description:
      'Pick the Buyer form if your business needs recycled materials, or the Seller form if your business supplies them.',
  },
  {
    number: '2',
    title: 'Submit your business and material details.',
    description:
      'Share your company name, contact details, material type, quantity, and location.',
  },
  {
    number: '3',
    title: 'Our team reviews your information.',
    description:
      'Green Permits checks what materials are needed and what materials are available across registered businesses.',
  },
  {
    number: '4',
    title: 'We contact you about suitable business introductions.',
    description:
      'When there is a suitable fit, our team reaches out to help introduce the two businesses.',
  },
];

const MATERIAL_CATEGORIES = [
  'Recycled Plastics',
  'Paper and Cardboard',
  'Recovered Metals',
  'Recycled Glass',
  'Recycled Rubber',
  'Recovered Battery Materials',
  'Recycled Construction and Demolition Materials',
  'Other Recycled Materials',
];

export function LandingPage() {
  return (
    <div className="overflow-x-clip">
      {/* SECTION 2 — HERO */}
      <section className="border-b border-cream-200 bg-cream-50">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-14 lg:px-8 lg:py-18">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <h1 className="font-display text-3xl font-bold leading-[1.12] tracking-tight text-charcoal-900 sm:text-4xl lg:text-5xl">
                Need recycled materials? Or have materials to sell?
              </h1>

              <div className="mt-4 max-w-xl space-y-3 text-base leading-relaxed text-charcoal-700 sm:mt-5 sm:text-lg">
                <p>
                  Green Permits helps businesses that want to buy recycled
                  materials connect with businesses that supply them.
                </p>
                <p>
                  Tell us what you need or what you have available. Our team
                  reviews your information and helps connect suitable
                  businesses.
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center">
                <ButtonLink
                  to="/register/buyer"
                  variant="primary"
                  size="lg"
                  className="h-auto min-h-12 w-full py-3 text-center text-xs font-semibold tracking-wider uppercase sm:w-auto sm:px-6 sm:text-sm"
                >
                  <span>I WANT TO BUY RECYCLED MATERIALS</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink
                  to="/register/seller"
                  variant="outline"
                  size="lg"
                  className="h-auto min-h-12 w-full border-forest-800/35 py-3 text-center text-xs font-semibold tracking-wider uppercase sm:w-auto sm:px-6 sm:text-sm"
                >
                  <span>I WANT TO SELL RECYCLED MATERIALS</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </ButtonLink>
              </div>

              <div className="mt-5 space-y-1.5 border-t border-cream-200 pt-4 text-sm text-charcoal-600">
                <p className="font-medium text-charcoal-800">
                  For manufacturers, recyclers, processors, traders and other
                  businesses.
                </p>
                <p className="text-xs leading-relaxed text-charcoal-600 sm:text-sm">
                  Green Permits helps businesses connect. We do not directly
                  sell or purchase the materials.
                </p>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-lg border border-cream-200 bg-white">
                <div className="aspect-[16/10] overflow-hidden bg-cream-200">
                  <img
                    src={heroFacilityImg}
                    alt="Baled cardboard and sorted plastic bottles inside a recycling facility"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3 — HOW IT WORKS */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-b border-cream-200 bg-white"
      >
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900 sm:text-3xl">
              How It Works
            </h2>
            <p className="mt-2 text-base text-charcoal-600">
              Four simple steps from submitting your details to getting
              connected.
            </p>
          </div>

          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <li
                key={step.number}
                className="rounded-lg border border-cream-200 bg-cream-50/70 p-5"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest-800 text-xs font-bold text-white">
                  {step.number}
                </span>
                <h3 className="mt-4 font-display text-base font-semibold leading-snug text-charcoal-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SECTION 4 — WHAT MATERIALS? */}
      <section
        id="materials"
        className="scroll-mt-20 border-b border-cream-200 bg-cream-50"
      >
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900 sm:text-3xl">
              What Materials?
            </h2>
            <p className="mt-2 text-base text-charcoal-600">
              Businesses can register to buy or sell the following recycled
              materials:
            </p>
          </div>

          <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MATERIAL_CATEGORIES.map((category) => (
              <li
                key={category}
                className="flex items-start gap-2.5 rounded-lg border border-cream-200 bg-white px-4 py-3.5 text-sm font-medium text-charcoal-900"
              >
                <Check
                  className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                  aria-hidden="true"
                />
                <span>{category}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* SECTION 5 — ABOUT GREEN PERMITS */}
      <section
        id="about"
        className="scroll-mt-20 border-b border-cream-200 bg-cream-100"
      >
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900 sm:text-3xl">
              About Green Permits
            </h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-charcoal-700">
              <p>
                Green Permits helps businesses find potential buyers and
                suppliers of recycled materials.
              </p>
              <p>
                Whether your business needs recycled materials or has materials
                available to sell, you can submit your details through our
                platform.
              </p>
              <p>
                Our team reviews the information and helps connect businesses
                with suitable requirements and supplies.
              </p>
              <p className="text-sm text-charcoal-600">
                Green Permits acts only as an intermediary to help businesses
                connect. We do not manufacture, buy, or sell materials directly,
                and submitting a registration does not guarantee a business
                match or transaction.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6 — FINAL CALL TO ACTION */}
      <section className="bg-forest-800 text-cream-50">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Ready to register your business?
              </h2>
              <p className="mt-2 text-base text-forest-100/90">
                Choose the option that fits your business to get started.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <ButtonLink
                to="/register/buyer"
                variant="light"
                size="lg"
                className="h-auto min-h-12 w-full py-3 text-center text-xs font-semibold tracking-wider uppercase sm:w-auto sm:px-6 sm:text-sm"
              >
                <span>I want to buy recycled materials</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </ButtonLink>
              <ButtonLink
                to="/register/seller"
                variant="outline"
                size="lg"
                className="h-auto min-h-12 w-full border-cream-50/40 bg-transparent py-3 text-center text-xs font-semibold tracking-wider text-cream-50 uppercase hover:border-cream-50 hover:bg-forest-700 hover:text-white sm:w-auto sm:px-6 sm:text-sm"
              >
                <span>I want to sell recycled materials</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
