import { hexToOklch, oklchToHex } from "@/lib/card/color";

/** Metal in one colour: dark, the colour itself, a bright band, and back. */
export function foilStops(color: string): { at: number; color: string }[] {
  const base = hexToOklch(color);
  const shade = (l: number, c = 1) => oklchToHex({ ...base, l: Math.min(0.96, Math.max(0.12, base.l + l)), c: base.c * c });
  return [
    { at: 0, color: shade(-0.1) },
    { at: 0.3, color },
    { at: 0.46, color: shade(0.17, 0.85) },
    { at: 0.52, color: shade(0.27, 0.55) },
    { at: 0.58, color: shade(0.15, 0.85) },
    { at: 0.78, color },
    { at: 1, color: shade(-0.12) },
  ];
}

/** The light that runs over foil. `gradientTransform` moves it when the card tilts. */
export function FoilGradient({ id, color, width, height }: { id: string; color: string; width: number; height: number }) {
  return (
    <defs>
      <linearGradient id={id} data-foil="" gradientUnits="userSpaceOnUse" x1={-width * 0.25} y1={-height * 0.1} x2={width * 1.25} y2={height * 1.1} spreadMethod="reflect">
        {foilStops(color).map((stop) => (
          <stop key={stop.at} offset={stop.at} stopColor={stop.color} />
        ))}
      </linearGradient>
    </defs>
  );
}
