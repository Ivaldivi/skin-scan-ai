import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/80">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl leading-relaxed">
          Dermbridge is a non-commercial research prototype. It is not a medical
          device, and a score is not a diagnosis. A changing, bleeding, or
          worrying lesion needs a clinician regardless of the number on this site.
        </p>
        <div className="flex gap-4">
          <Link href="/limits" className="underline-offset-4 hover:underline">
            Limits and sources
          </Link>
          <Link href="/method" className="underline-offset-4 hover:underline">
            Training method
          </Link>
        </div>
      </div>
    </footer>
  );
}
