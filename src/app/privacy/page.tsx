import { Privacy } from "@/site/privacy";
import { pageMetadata } from "@/site/product";

export const metadata = pageMetadata("/privacy/", "Privacy", "CardCraft works inside your browser and uploads nothing. See which cards are saved on this device, and clear them.");
export default function Page() {
  return <Privacy />;
}
