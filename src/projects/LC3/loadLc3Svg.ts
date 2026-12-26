let svgTextPromise: Promise<string> | null = null;

function getSvgUrl(): string {
  return `${import.meta.env.BASE_URL}lc3-diagram.svg`;
}

export function loadLc3Svg(): Promise<string> {
  if (!svgTextPromise) {
    svgTextPromise = fetch(getSvgUrl())
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load LC-3 diagram (${res.status})`);
        }
        return res.text();
      })
      .catch((err) => {
        // Reset cache so a later retry can succeed
        svgTextPromise = null;
        throw err;
      });
  }
  return svgTextPromise;
}

export function preloadLc3Svg(): void {
  void loadLc3Svg().catch(() => {
    // Ignore prefetch errors; component mount will surface any real failure
  });
}
