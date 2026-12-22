import { appManifest } from "@/kit/manifest";
import { product } from "@/site/product";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest(product.id, { description: product.description, themeColor: "#174a3e", backgroundColor: "#1d5a4b" });
}
