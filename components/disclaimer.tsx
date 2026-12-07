export function Disclaimer() {
  return (
    <aside className="rounded-2xl border border-border bg-card/80 px-4 py-3 text-sm leading-relaxed text-foreground">
      <p className="font-medium">Not a diagnosis. Not a medical device.</p>
      <p className="mt-1 text-muted-foreground">
        Dermbridge estimates how much a photo resembles the suspicious lesions in
        its training sets. A score under the screening line does not clear a
        spot. If a lesion is new, changing, bleeding, painful, or simply worrying,
        see a dermatologist.
      </p>
    </aside>
  );
}
