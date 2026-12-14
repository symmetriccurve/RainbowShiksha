import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import SEOHead from "../components/SEOHead";
import { useSearchParams } from "react-router-dom";

// Every sub-folder of src/assets/gallery is its own event section.
// Name folders "<event>_<MM>-<YYYY>@<location>" (e.g.
// bag-donation-kbr-foundation_02-2026@guntur) and files "<folder>-01.jpg" /
// "<folder>-video-01.mp4". Month (or month + year) and location are optional:
// "<event>_<YYYY>", "<event>_<MM>-<YYYY>", "<event>@<location>", "<event>".
// Sections are grouped by year.
// Drop a new folder of photos in there and it shows up automatically.
// Videos (mp4/webm/mov) in the same folders are shown alongside the photos.
const images = import.meta.glob(
  "../assets/gallery/*/*.{png,jpg,jpeg,webp,svg,mp4,webm,mov}",
  {
    eager: true,
    as: "url",
  },
) as Record<string, string>;

const isVideoPath = (path: string) => /\.(mp4|webm|mov)$/i.test(path);

// Optional display-name overrides, keyed by folder name (the year is shown
// as the year heading and the month/location as a subline, so leave them
// out of the title).
// Folders without an entry get a title generated from the folder name.
const titleOverrides: Record<string, string> = {
  "bag-donation-kbr-foundation_02-2026@guntur": "Bag Donation – KBR Foundation",
  "shaik-sameera-fee-support_02-2026": "Shaik Sameera – Fee Support",
  "mounika-fee-support_2025": "K. Mounika – Fee Support",
  "madhava-school-computers-donation_06-2024":
    "Madhava School Computers Donation",
  "madhava-school-website_2026": "Madhava School Website Launch",
  "braille-event_01-2021": "Braille Day Event",
  "p-indra-reddy-fee-support_2022": "P. Indra Reddy – Fee Support",
  "boya-ramudu-fee-support_2023": "Boya Ramudu – Fee Support",
  "puli-laxmi-durga-fee-support_2023": "Puli Lakshmi Durga – Fee Support",
  "ramulu-fee-support": "Ramulu – Fee Support",
  "childrens-day-celebrations_11-2026@medchal":
    "Children's Day Celebrations",
  "mounika-ssc-fee-cheque_11-2026@adoni": "Mounika – SSC Fee Cheque",
};

const UNDATED = "Other";

type MediaItem = { url: string; isVideo: boolean };

type EventSection = {
  slug: string;
  title: string;
  year: string | null;
  month: number | null;
  meta: string;
  photos: MediaItem[];
};

const prettify = (slug: string) =>
  slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// "<event>_<MM>-<YYYY>@<location>" -> parts; every part after the event is optional
const parseSlug = (slug: string) => {
  const m = slug.match(/^(.+?)(?:_(?:(\d{2})-)?(\d{4}))?(?:@(.+))?$/);
  const [, event = slug, month, year, location] = m ?? [];
  const monthName = month ? MONTHS[Number(month) - 1] : undefined;
  return {
    event,
    year: year ?? null,
    month: month ? Number(month) : null,
    meta: [location && prettify(location), monthName]
      .filter(Boolean)
      .join(" · "),
  };
};

const buildSections = (): EventSection[] => {
  const bySlug: Record<string, { path: string; url: string }[]> = {};
  for (const [path, url] of Object.entries(images)) {
    const slug = path.split("/").slice(-2, -1)[0];
    (bySlug[slug] ||= []).push({ path, url });
  }
  return Object.entries(bySlug)
    .map(([slug, files]) => {
      const { event, year, month, meta } = parseSlug(slug);
      return {
        slug,
        year,
        month,
        meta,
        title: titleOverrides[slug] ?? prettify(event),
        photos: files
          .sort((a, b) =>
            a.path.localeCompare(b.path, undefined, { numeric: true }),
          )
          .map((f) => ({ url: f.url, isVideo: isVideoPath(f.path) })),
      };
    })
    .sort((a, b) => {
      if (a.year !== b.year) {
        if (!a.year) return 1;
        if (!b.year) return -1;
        return Number(b.year) - Number(a.year);
      }
      if (a.month !== b.month) return (b.month ?? 0) - (a.month ?? 0);
      return a.title.localeCompare(b.title);
    });
};

// Newest year first; undated folders go last
const groupByYear = (sections: EventSection[]) => {
  const groups = new Map<string, EventSection[]>();
  for (const s of sections) {
    const key = s.year ?? UNDATED;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.entries()].sort(([a], [b]) =>
    a === UNDATED ? 1 : b === UNDATED ? -1 : Number(b) - Number(a),
  );
};

const Gallery = () => {
  const sections = useMemo(buildSections, []);
  const yearGroups = useMemo(() => groupByYear(sections), [sections]);
  // Lightbox is scoped to one event: which section, and which photo in it
  const [viewer, setViewer] = useState<{ slug: string; index: number } | null>(
    null,
  );
  const [searchParams] = useSearchParams();
  const targetEvent = searchParams.get("event");
  const [touchX, setTouchX] = useState<number | null>(null);
  // Two rows on mobile (one row if there are only a few years)
  const cols =
    yearGroups.length <= 4
      ? yearGroups.length
      : Math.ceil(yearGroups.length / 2);
  const [activeYear, setActiveYear] = useState<string | null>(null);

  const photos = sections.find((s) => s.slug === viewer?.slug);
  const count = photos?.photos.length ?? 0;

  const close = useCallback(() => setViewer(null), []);
  const step = useCallback(
    (d: number) =>
      setViewer((v) =>
        v && count ? { ...v, index: (v.index + d + count) % count } : v,
      ),
    [count],
  );

  // Deep link: /gallery?event=<folder> scrolls to that event's section
  useEffect(() => {
    if (!targetEvent) return;
    document
      .getElementById(`event-${targetEvent}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [targetEvent]);

  // Highlight the timeline milestone for the year currently in view
  useEffect(() => {
    const els = yearGroups
      .map(([y]) => document.getElementById(`year-${y}`))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActiveYear(hit.target.id.replace("year-", ""));
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [yearGroups]);

  useEffect(() => {
    if (!viewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [viewer, close, step]);

  return (
    <>
      <SEOHead
        title="Gallery – Photos from Our Events & Programs"
        description="Browse photos from Rainbow Shiksha events — bag donations, computer distributions, Children's Day celebrations, stationery drives, and more across India."
        path="#/gallery"
      />
      <section
        className="bg-white py-10 sm:py-16"
        aria-label="Event photo gallery"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <header className="mb-10 sm:mb-14 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
              Event Gallery
            </h2>
            <div
              aria-hidden="true"
              className="mx-auto mt-4 h-1 w-24 rounded-full bg-[linear-gradient(90deg,#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#8b5cf6)]"
            />
            <p className="mt-4 text-base sm:text-lg text-gray-600">
              Moments from our events and programs
            </p>
            {yearGroups.length > 1 && (
              <nav aria-label="Jump to year" className="mt-6 sm:mt-8 pb-2">
                <ol
                  style={{ "--cols": cols } as React.CSSProperties}
                  className="mx-auto grid max-w-md grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-y-5 sm:flex sm:max-w-none sm:justify-center"
                >
                  {yearGroups.map(([year], i) => {
                    const active = year === activeYear;
                    return (
                      <li key={year} className="relative sm:w-24 sm:shrink-0">
                        {i < yearGroups.length - 1 && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-1/2 top-[9px] w-full border-t-2 border-dotted border-gray-300 ${
                              (i + 1) % cols === 0 ? "hidden sm:block" : ""
                            }`}
                          />
                        )}
                        <button
                          type="button"
                          aria-current={active ? "true" : undefined}
                          onClick={() =>
                            document
                              .getElementById(`year-${year}`)
                              ?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              })
                          }
                          className="group relative z-10 flex min-h-11 w-full flex-col items-center gap-1.5 sm:gap-2 focus:outline-none"
                        >
                          <span
                            className={`h-5 w-5 rounded-full border-2 transition-all duration-200 group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-blue-500 group-focus-visible:ring-offset-2 ${
                              active
                                ? "scale-125 border-white bg-[linear-gradient(135deg,#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#8b5cf6)] ring-4 ring-blue-100"
                                : "border-gray-300 bg-white group-hover:border-blue-500"
                            }`}
                          />
                          <span
                            className={`text-xs sm:text-base transition-colors ${
                              active
                                ? "font-bold text-gray-900"
                                : "font-medium text-gray-500 group-hover:text-gray-900"
                            }`}
                          >
                            {year}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </nav>
            )}
          </header>

          {/* One independent section per event folder, all photos shown inline */}
          <div className="space-y-14 sm:space-y-20">
            {yearGroups.map(([year, yearSections]) => (
              <div key={year} id={`year-${year}`} className="scroll-mt-24">
                <div className="mb-6 flex items-center gap-4">
                  <h3 className="text-2xl sm:text-3xl font-extrabold bg-[linear-gradient(90deg,#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#8b5cf6)] bg-clip-text text-transparent">
                    {year}
                  </h3>
                  <div
                    aria-hidden="true"
                    className="h-0.5 flex-1 rounded-full bg-[linear-gradient(90deg,#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#8b5cf6,transparent)] opacity-60"
                  />
                </div>
                <div className="space-y-12 sm:space-y-16">
                  {yearSections.map((section) => (
                    <section
                      key={section.slug}
                      id={`event-${section.slug}`}
                      aria-labelledby={`event-title-${section.slug}`}
                      className="scroll-mt-24"
                    >
                      <div className="mb-4 flex items-center justify-between gap-3 border-b border-gray-200 pb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className="h-7 w-1.5 shrink-0 rounded-full bg-[linear-gradient(180deg,#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#8b5cf6)]"
                          />
                          <div className="min-w-0">
                            <h4
                              id={`event-title-${section.slug}`}
                              className="text-xl sm:text-2xl font-bold text-gray-900"
                            >
                              {section.title}
                            </h4>
                            {section.meta && (
                              <p className="text-sm text-gray-500">
                                {section.meta}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-4">
                        {section.photos.map(({ url: src, isVideo }, i) => (
                          <li key={src}>
                            <button
                              type="button"
                              onClick={() =>
                                setViewer({ slug: section.slug, index: i })
                              }
                              aria-label={`Open ${section.title} ${isVideo ? "video" : "photo"} ${i + 1} of ${section.photos.length}`}
                              className="group relative block w-full aspect-square overflow-hidden rounded-lg bg-gray-100 shadow-sm hover:shadow-lg transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {isVideo ? (
                                <>
                                  <video
                                    src={`${src}#t=0.1`}
                                    preload="metadata"
                                    muted
                                    playsInline
                                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white">
                                      <Play className="h-6 w-6 fill-current" />
                                    </span>
                                  </span>
                                </>
                              ) : (
                                <img
                                  src={src}
                                  alt={`${section.title} – photo ${i + 1}`}
                                  loading="lazy"
                                  decoding="async"
                                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Lightbox, limited to the photos of the section it was opened from */}
      {viewer && photos && photos.photos[viewer.index] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95"
          role="dialog"
          aria-modal="true"
          aria-label={photos.title}
          onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX === null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
            setTouchX(null);
          }}
        >
          <button
            type="button"
            aria-label="Close backdrop"
            onClick={close}
            className="absolute inset-0 cursor-default"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white focus:outline-none focus-visible:ring-2"
          >
            <X className="h-5 w-5" />
          </button>
          {count > 1 && (
            <>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous"
                className="absolute left-2 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white focus:outline-none focus-visible:ring-2"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next"
                className="absolute right-2 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white focus:outline-none focus-visible:ring-2"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          {photos.photos[viewer.index].isVideo ? (
            <video
              key={photos.photos[viewer.index].url}
              src={photos.photos[viewer.index].url}
              controls
              autoPlay
              playsInline
              className="relative max-h-[85dvh] max-w-full object-contain px-12 sm:px-16"
            />
          ) : (
            <img
              src={photos.photos[viewer.index].url}
              alt={`${photos.title} – photo ${viewer.index + 1}`}
              className="relative max-h-[85dvh] max-w-full object-contain px-12 sm:px-16"
            />
          )}
          <div className="pointer-events-none absolute bottom-4 left-0 right-0 px-4 text-center text-sm text-white/80">
            {photos.title} · {viewer.index + 1} / {count}
          </div>
        </div>
      )}
    </>
  );
};

export default Gallery;
