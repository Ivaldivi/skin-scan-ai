/** Refuse cross-site state changes without comparing Origin to Host. */
export function crossSiteResponse(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json(
      { error: "Scoring is only available from the Dermbridge pages." },
      { status: 403 },
    );
  }
  if (!site) {
    const origin = request.headers.get("origin");
    if (origin == null || origin === "null") {
      return Response.json(
        { error: "Scoring is only available from the Dermbridge pages." },
        { status: 403 },
      );
    }
  }
  return null;
}
