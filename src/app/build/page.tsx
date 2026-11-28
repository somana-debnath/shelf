import type { Metadata } from "next";
import { Suspense } from "react";
import { Builder } from "@/components/builder/Builder";

export const metadata: Metadata = {
  title: "Check your shelf — Shelf",
  description: "Add your skincare products and see which pairs work well together, which to use apart, and which to avoid.",
};

export default function BuildPage() {
  return (
    <Suspense>
      <Builder />
    </Suspense>
  );
}
