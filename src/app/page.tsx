import { Hero } from "@/home/hero";
import { Proof } from "@/home/proof";
import { Samples } from "@/home/samples";
import { Sheet } from "@/home/sheet";

export default function Home() {
  return (
    <>
      <Hero />
      <div className="home-pale">
        <Sheet />
      </div>
      <div className="home-paper">
        <Proof />
      </div>
      <Samples />
    </>
  );
}
