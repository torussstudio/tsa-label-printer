// "use client";

// import Link from "next/link";
// import { usePathname } from "next/navigation";

// const LINKS = [
//   { href: "/", label: "Print" },
//   { href: "/lots", label: "Lots" },
//   { href: "/reports", label: "Reports" },
//   { href: "/products", label: "Products" },
// ] as const;

// /** Page header: title on the left, links between the pages on the right. */
// export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
//   const path = usePathname();
//   const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
//   return (
//     <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-0">
//       <h1 className="text-lg font-semibold tracking-tight sm:text-xl">
//         {title} {subtitle && <span className="font-medium text-muted">· {subtitle}</span>}
//       </h1>
//       <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
//         {children}
//         <nav aria-label="Pages" className="flex rounded-xl border border-line bg-white p-0.5 text-sm">
//           {LINKS.map((l) => (
//             <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined}
//               className={`rounded-lg px-3 py-1.5 font-semibold transition ${
//                 active(l.href) ? "bg-ink text-white" : "text-muted hover:text-ink"
//               }`}>
//               {l.label}
//             </Link>
//           ))}
//         </nav>
//       </div>
//     </header>
//   );
// }



"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** The main sections. "Labels" holds the lot label pages (its tabs are LABEL_LINKS). */
const SECTIONS = [
  { href: "/", label: "Labels", match: (p: string) => !p.startsWith("/barcode") && !p.startsWith("/skin-type") },
  { href: "/barcode", label: "Barcode", match: (p: string) => p.startsWith("/barcode") },
  { href: "/skin-type", label: "Skin type", match: (p: string) => p.startsWith("/skin-type") },
] as const;

/** Tabs inside the Labels section. */
const LABEL_LINKS = [
  { href: "/", label: "Print" },
  { href: "/lots", label: "Lots" },
  { href: "/reports", label: "Reports" },
  { href: "/products", label: "Products" },
] as const;

/** Top bar with the three sections, on every page. */
function MainNav({ path }: { path: string }) {
  return (
    <nav aria-label="Sections" className="mb-4 flex justify-center px-4 sm:mb-5 sm:justify-start sm:px-0">
      <div className="grid w-full grid-cols-3 rounded-2xl border border-line bg-white p-1 text-sm shadow-[0_1px_2px_rgba(0,0,0,.04)] sm:inline-grid sm:w-auto">
        {SECTIONS.map((s) => {
          const on = s.match(path);
          return (
            <Link key={s.href} href={s.href} aria-current={on ? "page" : undefined}
              className={`rounded-xl px-5 py-2 text-center font-semibold transition sm:px-7 ${
                on ? "bg-ink text-white" : "text-muted hover:bg-page hover:text-ink"
              }`}>
              {s.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Page header: section bar on top, then the title, and the Labels tabs when inside Labels. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  const path = usePathname();
  const inLabels = SECTIONS[0].match(path);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <MainNav path={path} />
      <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-0">
        <h1 className="text-lg font-semibold tracking-tight sm:text-xl">
          {title} {subtitle && <span className="font-medium text-muted">· {subtitle}</span>}
        </h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {children}
          {inLabels && (
            <nav aria-label="Label pages" className="flex rounded-xl border border-line bg-white p-0.5 text-sm">
              {LABEL_LINKS.map((l) => (
                <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                    active(l.href) ? "bg-ink text-white" : "text-muted hover:text-ink"
                  }`}>
                  {l.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>
    </>
  );
}
