import type { Background, CardElement, FieldKey, IconElement, ImageElement, QrElement, ShapeElement, TextElement } from "../types";

export const SAMPLE_PHOTO = { src: "/samples/photo.jpg", naturalWidth: 1200, naturalHeight: 1200 };

type TextProps = Partial<Omit<TextElement, "type" | "id" | "x" | "y" | "w">>;

/** Details with room for a second line. All others stay on one line and get smaller instead. */
const MAY_WRAP: readonly FieldKey[] = ["tagline", "address"];

/** Puts one side of a template together. Its elements get short, lasting ids: f1, f2, b1. */
export class Builder {
  private n = 0;
  readonly elements: CardElement[] = [];
  constructor(private prefix: "f" | "b") {}

  private id() {
    this.n += 1;
    return `${this.prefix}${this.n}`;
  }

  text(x: number, y: number, w: number, props: TextProps): this {
    this.elements.push({
      id: this.id(),
      type: "text",
      x,
      y,
      w,
      h: 10,
      rotation: 0,
      opacity: 1,
      text: "",
      font: "dm-sans",
      weight: 400,
      size: 7,
      color: "#111111",
      spacing: 0,
      lineHeight: 1.25,
      align: "left",
      kern: true,
      ...props,
    });
    return this;
  }

  field(x: number, y: number, w: number, field: FieldKey, props: TextProps): this {
    return this.text(x, y, w, { fit: MAY_WRAP.includes(field) ? undefined : true, ...props, field });
  }

  /** The initials of the name or the company, which follow whoever the card belongs to. */
  initials(x: number, y: number, w: number, from: "name" | "company", props: TextProps): this {
    return this.text(x, y, w, { fit: true, ...props, initials: from });
  }

  /** Words of the template itself. They are translated for as long as nobody changed them. */
  words(x: number, y: number, w: number, text: string, props: TextProps): this {
    return this.text(x, y, w, { fit: true, ...props, text, sampleText: true });
  }

  shape(shape: ShapeElement["shape"], x: number, y: number, w: number, h: number, props: Partial<ShapeElement> = {}): this {
    this.elements.push({ id: this.id(), type: "shape", shape, x, y, w, h, rotation: 0, opacity: 1, fill: "#111111", stroke: "", strokeWidth: 0, radius: 0, ...props });
    return this;
  }

  rect(x: number, y: number, w: number, h: number, fill: string, props: Partial<ShapeElement> = {}): this {
    return this.shape("rect", x, y, w, h, { fill, ...props });
  }

  ellipse(x: number, y: number, w: number, h: number, fill: string, props: Partial<ShapeElement> = {}): this {
    return this.shape("ellipse", x, y, w, h, { fill, ...props });
  }

  line(x: number, y: number, w: number, thickness: number, fill: string, props: Partial<ShapeElement> = {}): this {
    return this.shape("line", x, y, w, thickness, { fill, ...props });
  }

  icon(x: number, y: number, size: number, icon: string, color: string, field?: FieldKey, props: Partial<IconElement> = {}): this {
    this.elements.push({ id: this.id(), type: "icon", x, y, w: size, h: size, rotation: 0, opacity: 1, icon, color, stroke: 2, field, ...props });
    return this;
  }

  qr(x: number, y: number, size: number, props: Partial<QrElement> = {}): this {
    this.elements.push({ id: this.id(), type: "qr", x, y, w: size, h: size, rotation: 0, opacity: 1, mode: "vcard", value: "", color: "#111111", background: "#ffffff", ecc: "M", quiet: true, ...props });
    return this;
  }

  image(x: number, y: number, w: number, h: number, props: Partial<ImageElement> = {}): this {
    this.elements.push({ id: this.id(), type: "image", x, y, w, h, rotation: 0, opacity: 1, fit: "cover", radius: 0, ...SAMPLE_PHOTO, ...props });
    return this;
  }

  /** A contact row: a small icon followed by a linked detail. */
  row(x: number, y: number, w: number, icon: string, field: FieldKey, iconColor: string, props: TextProps, iconSize = 8): this {
    const size = props.size ?? 7;
    const lineHeight = (props.lineHeight ?? 1.25) * size;
    this.icon(x, y + (lineHeight - iconSize) / 2, iconSize, icon, iconColor, field);
    return this.field(x + iconSize + 5, y, w - iconSize - 5, field, props);
  }

  /** Calls back for every step, so that a row of bars reads like a drawing. */
  repeat(count: number, draw: (one: this, i: number) => void): this {
    for (let i = 0; i < count; i++) draw(this, i);
    return this;
  }
}

export const plain = (color: string): Background => ({ type: "color", color });
