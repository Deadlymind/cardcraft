import { NotFound } from "@/site/lost";
import { product } from "@/site/product";

export const metadata = {
  title: { absolute: `Page not found · ${product.name}` },
  robots: { index: false },
};
export default function Page() {
  return <NotFound />;
}
