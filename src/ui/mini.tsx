import type { CSSProperties } from "react";
import { CardSvg, type CardSvgProps } from "@/lib/card/card-svg";

/**
 * One side of a card as a small picture, as large as `--mini-w` and `--mini-h` allow. An SVG has no size of its
 * own, so the styles have to know the shape of the card.
 */
export function Mini({ className, ...props }: CardSvgProps) {
  return <CardSvg {...props} aria-hidden="true" className={className ? `mini ${className}` : "mini"} style={{ "--ratio": props.design.width / props.design.height } as CSSProperties} />;
}
