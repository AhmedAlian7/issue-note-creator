import { ar } from "@/lib/i18n";
import Image from "next/image";
import wordmark from "./wordmark.webp";

export function Wordmark() {
  return (
    <Image
      className="brand-wordmark"
      src={wordmark}
      alt={ar.brandName}
      width={160}
      height={61}
      loading="eager"
      fetchPriority="high"
      unoptimized
    />
  );
}
