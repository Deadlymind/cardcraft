import { useId, type ReactNode, type SVGProps } from "react";
import { cardFontStack } from "@/lib/card/fonts";
import { iconPath } from "@/lib/card/icons";
import { qrMatrix, qrPath, qrPayload } from "@/lib/card/qr";
import { isRendered, layoutText, resolveText, textDirection, type Measure } from "@/lib/card/text";
import type { Background, CardElement, Design, Details, ImageElement, SideKey, TextElement } from "@/lib/card/types";

/**
 * Draws one side of a card as SVG. This is the single renderer behind the editor canvas, the
 * template previews and the PNG export, so what you see is what gets exported. It has no state
 * and no browser dependencies, so it also renders on the server.
 */

/** The two ends of a CSS-style linear gradient line across a box (0° points up, 90° right). */
export function gradientLine(width: number, height: number, angle: number) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  return { x1: width / 2 - dx * half, y1: height / 2 - dy * half, x2: width / 2 + dx * half, y2: height / 2 + dy * half };
}

/** Where a "cover" image lands when it fills a box: the drawn rectangle, which overflows the box. */
export function coverRect(box: { x: number; y: number; w: number; h: number }, naturalWidth: number, naturalHeight: number, fit: "cover" | "contain") {
  const scale = fit === "cover" ? Math.max(box.w / naturalWidth, box.h / naturalHeight) : Math.min(box.w / naturalWidth, box.h / naturalHeight);
  const w = naturalWidth * scale;
  const h = naturalHeight * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** Corner radius of an image mask in points. */
export function imageRadius(el: ImageElement): number {
  return (Math.min(el.w, el.h) / 2) * Math.min(1, Math.max(0, el.radius));
}

function BackgroundLayer({ background, design, bleed, id }: { background: Background; design: Design; bleed: number; id: string }) {
  const box = { x: -bleed, y: -bleed, w: design.width + bleed * 2, h: design.height + bleed * 2 };
  const rect = { x: box.x, y: box.y, width: box.w, height: box.h };
  if (background.type === "color") return <rect {...rect} fill={background.color} />;
  if (background.type === "gradient") {
    const line = gradientLine(design.width, design.height, background.angle);
    return (
      <>
        <defs>
          {background.kind === "linear" ? (
            <linearGradient id={id} gradientUnits="userSpaceOnUse" {...line}>
              <stop offset="0" stopColor={background.from} />
              <stop offset="1" stopColor={background.to} />
            </linearGradient>
          ) : (
            <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={design.width / 2} cy={design.height / 2} r={Math.hypot(design.width, design.height) / 2}>
              <stop offset="0" stopColor={background.from} />
              <stop offset="1" stopColor={background.to} />
            </radialGradient>
          )}
        </defs>
        <rect {...rect} fill={`url(#${id})`} />
      </>
    );
  }
  const drawn = coverRect(box, background.naturalWidth, background.naturalHeight, "cover");
  return (
    <>
      <rect {...rect} fill="#ffffff" />
      <image href={background.src} x={drawn.x} y={drawn.y} width={drawn.w} height={drawn.h} preserveAspectRatio="none" />
      {background.tintOpacity > 0 && <rect {...rect} fill={background.tint} opacity={background.tintOpacity} />}
    </>
  );
}

function TextNode({ el, details, measure }: { el: TextElement; details: Details; measure?: Measure | null }) {
  const layout = layoutText(el, resolveText(el, details), measure);
  // `text-anchor` counts the spacing after the last letter as part of the line, so shift by it.
  const anchorX = el.align === "left" ? el.x : el.align === "center" ? el.x + el.w / 2 + layout.spacing / 2 : el.x + el.w + layout.spacing;
  return (
    <text
      fontFamily={cardFontStack(el.font)}
      fontWeight={layout.key.slice(layout.key.lastIndexOf("-") + 1)}
      fontSize={el.size}
      fill={el.color}
      letterSpacing={layout.spacing || undefined}
      style={{ fontKerning: "none", fontVariantLigatures: "none", whiteSpace: "pre" }}
    >
      {layout.lines.map((line, i) => (
        <tspan
          key={i}
          direction={textDirection(line)}
          unicodeBidi="isolate"
          textAnchor={el.align === "center" ? "middle" : (el.align === "left") === (textDirection(line) === "ltr") ? "start" : "end"}
          x={anchorX}
          y={el.y + layout.firstBaseline + i * layout.lineHeight}
        >
          {line}
        </tspan>
      ))}
    </text>
  );
}

function ElementNode({ el, details, measure, id }: { el: CardElement; details: Details; measure?: Measure | null; id: string }) {
  switch (el.type) {
    case "text":
      return <TextNode el={el} details={details} measure={measure} />;
    case "shape": {
      const paint = { fill: el.fill || "none", stroke: el.stroke && el.strokeWidth > 0 ? el.stroke : "none", strokeWidth: el.strokeWidth || undefined };
      if (el.shape === "ellipse") return <ellipse cx={el.x + el.w / 2} cy={el.y + el.h / 2} rx={el.w / 2} ry={el.h / 2} {...paint} />;
      const r = Math.min(el.radius, el.w / 2, el.h / 2);
      return <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={r || undefined} {...paint} />;
    }
    case "image": {
      const drawn = coverRect(el, el.naturalWidth, el.naturalHeight, el.fit);
      const r = imageRadius(el);
      return (
        <>
          <clipPath id={id}>
            <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={r || undefined} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <image href={el.src} x={drawn.x} y={drawn.y} width={drawn.w} height={drawn.h} preserveAspectRatio="none" />
          </g>
        </>
      );
    }
    case "icon":
      return (
        <path
          d={iconPath(el.icon)}
          transform={`translate(${el.x} ${el.y}) scale(${el.w / 24})`}
          fill="none"
          stroke={el.color}
          strokeWidth={el.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case "qr": {
      const matrix = qrMatrix(qrPayload(el, details), el.ecc);
      if (!matrix) {
        return <rect x={el.x} y={el.y} width={el.w} height={el.h} fill="none" stroke={el.color} strokeWidth={0.5} strokeDasharray="2 2" />;
      }
      const { d, total } = qrPath(matrix, el.quiet);
      return (
        <>
          {el.background && <rect x={el.x} y={el.y} width={el.w} height={el.h} fill={el.background} />}
          <path d={d} fill={el.color} transform={`translate(${el.x} ${el.y}) scale(${el.w / total})`} shapeRendering="crispEdges" />
        </>
      );
    }
  }
}

export interface CardSvgProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  design: Design;
  side: SideKey;
  /** Text measuring for line wrapping; omit on the server. */
  measure?: Measure | null;
  /** Show this much of the bleed area around the trim edge (points). */
  bleed?: number;
  /** Extra empty space around the artwork, for editor handles (points). */
  pad?: number;
  /** `@font-face` rules to embed, for standalone export. */
  fontCss?: string;
  /** Extra props for each element's group, for example pointer handlers in the editor. */
  elementProps?: (el: CardElement) => SVGProps<SVGGElement>;
  /** Add invisible hit rectangles so thin text and icons are easy to grab. */
  hitAreas?: boolean;
  /** Ids of elements to leave out (the one being edited in place). */
  omit?: string[];
  /** Drawn above the artwork, outside its clip: guides and selection handles. */
  children?: ReactNode;
}

export function CardSvg({ design, side, measure, bleed = 0, pad = 0, fontCss, elementProps, hitAreas, omit, children, ...rest }: CardSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const data = design[side];
  const outer = bleed + pad;
  const width = design.width + outer * 2;
  const height = design.height + outer * 2;
  return (
    <svg direction="ltr" xmlns="http://www.w3.org/2000/svg" viewBox={`${-outer} ${-outer} ${width} ${height}`} {...rest}>
      {fontCss && (
        <defs>
          <style>{fontCss}</style>
        </defs>
      )}
      <clipPath id={`${uid}c`}>
        <rect x={-bleed} y={-bleed} width={design.width + bleed * 2} height={design.height + bleed * 2} />
      </clipPath>
      <g clipPath={`url(#${uid}c)`}>
        <BackgroundLayer background={data.background} design={design} bleed={bleed} id={`${uid}g`} />
        {data.elements.map((el) => {
          if (!isRendered(el, design.details) || omit?.includes(el.id)) return null;
          const h = el.type === "text" ? layoutText(el, resolveText(el, design.details), measure).height : el.h;
          return (
            <g
              key={el.id}
              data-element={el.id}
              transform={el.rotation ? `rotate(${el.rotation} ${el.x + el.w / 2} ${el.y + h / 2})` : undefined}
              opacity={el.opacity < 1 ? el.opacity : undefined}
              {...elementProps?.(el)}
            >
              {hitAreas && el.type !== "shape" && el.type !== "image" && <rect x={el.x} y={el.y} width={el.w} height={h} fill="none" pointerEvents="all" />}
              <ElementNode el={el} details={design.details} measure={measure} id={`${uid}i${el.id}`} />
            </g>
          );
        })}
      </g>
      {children}
    </svg>
  );
}
