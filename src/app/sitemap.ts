import type { MetadataRoute } from "next";
import { product } from "@/site/product";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return (
    [
      ["/", 1],
      ["/editor/", 0.9],
      ["/faq/", 0.6],
      ["/privacy/", 0.3],
    ] as const
  ).map(([path, priority]) => ({ url: `${product.url}${path}`, lastModified, priority }));
}
