import type { Metadata } from "next";
import { Suspense } from "react";

import { ToolCard } from "@/components/tools/tool-card";
import { ToolsListing } from "@/components/tools/tools-listing";
import { tools } from "@/lib/tools-registry";
import { siteConfig } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "All Free Online Tools",
  description: `Browse every free tool on ${siteConfig.name} across business, developer, finance, marketing, security and utility — no sign-up needed.`,
  path: "/tools",
});

/**
 * Shown while the interactive list loads. It is the full list of tools as plain links, so the page is never
 * empty (also for search engines and slow connections) and nothing jumps when the filters appear.
 */
function ToolsGridFallback() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <ToolCard key={tool.slug} tool={tool} />
      ))}
    </div>
  );
}

export default function ToolsPage() {
  return (
    <div className="container py-14">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          All tools
        </h1>
        <p className="mt-3 text-muted-foreground">
          Every tool on Orveta, free and ready to use. Search by name or filter by category.
        </p>
      </div>

      <div className="mt-10">
        <Suspense fallback={<ToolsGridFallback />}>
          <ToolsListing />
        </Suspense>
      </div>
    </div>
  );
}
