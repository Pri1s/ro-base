import Link from "next/link";

interface LegalSection {
  body: string[];
  title: string;
}

interface LegalPageProps {
  intro: string;
  sections: LegalSection[];
  title: string;
  updatedAt: string;
}

export function LegalPage({ intro, sections, title, updatedAt }: LegalPageProps) {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(26,145,209,0.12),_transparent_30%),linear-gradient(180deg,_#f8fbff_0%,_#f0f4f8_100%)] px-6 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            className="text-sm font-semibold text-[#1A91D1] transition hover:text-[#1577AD]"
            href="/"
          >
            RoBase
          </Link>
          <p className="text-sm text-gray-400">Last updated {updatedAt}</p>
        </div>

        <article className="rounded-[32px] border border-gray-200 bg-white p-8 shadow-[0_24px_80px_-56px_rgba(15,23,42,0.42)] sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#1A91D1]">
            Legal
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-gray-900">{title}</h1>
          <p className="mt-5 text-base leading-7 text-gray-500">{intro}</p>

          <div className="mt-10 space-y-8">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-xl font-semibold text-gray-900">{section.title}</h2>
                <div className="mt-3 space-y-4">
                  {section.body.map((paragraph, index) => (
                    <p className="text-sm leading-7 text-gray-600" key={`${section.title}-${index}`}>
                      {paragraph}
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>
      </div>
    </main>
  );
}
