import { resizeDesign } from "./resize";
import { DEFAULT_BLEED, DEFAULT_SAFE, inch, SIZE_PRESETS } from "./sizes";
import { TEMPLATES, type Template } from "./templates/designs";
import { FIELD_KEYS, uid, type Design, type FieldKey } from "./types";

export { SAMPLE_PHOTO } from "./templates/builder";
export { TEMPLATES, type Template };

const LONG = inch(3.5);
const SHORT = inch(2);

export function getTemplate(id: string): Template {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

/** A template at its native size, used for previews. */
export function templateDesign(id: string): Design {
  const t = getTemplate(id);
  const sides = t.build();
  for (const el of [...sides.front.elements, ...sides.back.elements]) if (el.label) el.sampleLabel = true;
  return {
    sampleFields: [...FIELD_KEYS],
    sampleName: true,
    id: `template-${t.id}`,
    // Two of them are called a card already.
    name: t.name.endsWith(" card") ? t.name : `${t.name} card`,
    template: t.id,
    sizeId: "us",
    width: t.vertical ? SHORT : LONG,
    height: t.vertical ? LONG : SHORT,
    bleed: DEFAULT_BLEED,
    safe: DEFAULT_SAFE,
    brand: t.brand,
    details: { ...t.details },
    front: sides.front,
    back: sides.back,
    look: sides.look,
    updatedAt: 0,
  };
}

/** What an empty card says about where it comes from. */
export const EMPTY = "empty";

/** The same card with nothing on it: for people who bring their own artwork. Details, size and paper weight stay. */
export function clearCard(design: Design): Design {
  if (design.template === EMPTY && !design.front.elements.length && !design.back.elements.length) return design;
  const nothing = () => ({ background: { type: "color" as const, color: "#ffffff" }, elements: [] });
  return { ...design, template: EMPTY, front: nothing(), back: nothing(), look: design.look && { ...design.look, parts: [], stock: undefined } };
}

/** A new design from a template, with its own id. */
export function createDesign(templateId: string): Design {
  return { ...templateDesign(templateId), id: uid("d"), updatedAt: Date.now() };
}

/** True while the details are still the sample ones of the design's template. */
export function hasSampleDetails(design: Design): boolean {
  if (design.sampleFields?.length !== FIELD_KEYS.length) return false;
  // An emptied card still has the details of the template that lay there before.
  if (design.template === EMPTY) return true;
  const sample = getTemplate(design.template).details;
  return (Object.keys(sample) as FieldKey[]).every((k) => sample[k] === design.details[k]);
}

/**
 * Swaps the artwork of a design for another template. The card keeps its id, name, size preset,
 * bleed, safe margin and team; details the user has typed are kept, untouched sample details are
 * replaced by the new template's. The card turns portrait or landscape to suit the template.
 */
export function applyTemplate(design: Design, templateId: string): Design {
  const t = getTemplate(templateId);
  const fresh = templateDesign(t.id);
  const long = Math.max(design.width, design.height);
  const short = Math.min(design.width, design.height);
  const sized = resizeDesign(fresh, t.vertical ? short : long, t.vertical ? long : short, design.sizeId);
  const preset = SIZE_PRESETS.find((p) => p.id === design.sizeId);
  const replaceSample = hasSampleDetails(design);
  return {
    ...sized,
    id: design.id,
    name: design.name,
    sampleName: design.sampleName,
    sampleCopy: design.sampleCopy,
    sampleFields: replaceSample ? fresh.sampleFields : design.sampleFields,
    sizeId: preset ? preset.id : "custom",
    bleed: design.bleed,
    safe: design.safe,
    details: replaceSample ? { ...t.details } : design.details,
    team: design.team,
    updatedAt: Date.now(),
  };
}
