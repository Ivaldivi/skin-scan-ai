"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "cn";

const links = [
  { href: "/screen", label: "Screen" },
  { href: "/method", label: "Method" },
  { href: "/limits", label: "Limits" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 text-foreground">
          <Mark />
          <span className="font-heading text-lg leading-none tracking-tight">Dermbridge</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm" aria-label="Primary">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                  active && "bg-secondary text-foreground",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

function Mark() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="currentColor" className="text-primary" />
      <circle cx="13" cy="16" r="6.5" fill="none" stroke="#f6f1e6" strokeWidth="1.7" />
      <circle cx="19.5" cy="16" r="6.5" fill="none" stroke="#e4c27a" strokeWidth="1.7" />
    </svg>
  );
}
