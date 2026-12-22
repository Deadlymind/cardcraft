"use client";
import { Broken } from "@/site/lost";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Broken again={reset} />;
}
