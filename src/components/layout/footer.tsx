import Link from "next/link";

import { Logo } from "@/components/layout/logo";
import { activeCategories, getToolBySlug } from "@/lib/tools-registry";
import { categoryLabels } from "@/types/tool";
import { siteConfig } from "@/lib/site-config";

/** A short list of the most-used tools. Every tool is still reachable from All tools, the categories and search. */
const popularToolSlugs = [
  "invoice-builder",
  "rate-calculator",
  "debt-payoff-planner",
  "tax-deduction-estimator",
  "cap-table-simulator",
  "json-formatter",
  "password-strength-evaluator",
  "serp-simulator",
];

export function Footer() {
  const popularTools = popularToolSlugs.flatMap((slug) => {
    const tool = getToolBySlug(slug);
    return tool ? [tool] : [];
  });
  const categories = activeCategories.map((key) => [key, categoryLabels[key]] as const);

  return (
    <footer className="border-t border-border bg-secondary/40">
      <div className="container py-14">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2 md:col-span-2">
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              {siteConfig.description}
            </p>
            <a
              href={`mailto:${siteConfig.email}`}
              className="mt-3 inline-block text-sm font-medium text-primary transition-colors hover:text-primary/80"
            >
              {siteConfig.email}
            </a>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">Categories</h3>
            <ul className="mt-4 space-y-2.5">
              {categories.map(([key, label]) => (
                <li key={key}>
                  <Link
                    href={`/tools?category=${key}`}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">Popular tools</h3>
            <ul className="mt-4 space-y-2.5">
              {popularTools.map((tool) => (
                <li key={tool.slug}>
                  <Link
                    href={`/tools/${tool.slug}`}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {tool.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">Orveta</h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link href="/tools" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  All tools
                </Link>
              </li>
              <li>
                <Link href="/blog" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  Blog
                </Link>
              </li>
              <li>
                <Link href="/about" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  About
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link href="/disclaimer" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  Disclaimer
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} Orveta. All tools are free to use.
          </p>
          <p className="text-xs text-muted-foreground">
            Built for people who just need the thing to work.
          </p>
        </div>
      </div>
    </footer>
  );
}
