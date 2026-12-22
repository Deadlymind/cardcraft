import type { MetadataRoute } from "next";
import { product } from "@/site/product";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${product.url}/sitemap.xml`, host: product.url };
}
