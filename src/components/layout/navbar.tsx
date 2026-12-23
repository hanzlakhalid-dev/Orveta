"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, ArrowUpRight } from "lucide-react";

import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CommandSearch } from "@/components/layout/command-search";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { activeCategories, tools } from "@/lib/tools-registry";
import { categoryDot, categoryLabels } from "@/types/tool";

const navLinks = [
  { href: "/tools", label: "All Tools" },
  { href: "/blog", label: "Blog" },
  { href: "/#categories", label: "Categories" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

/** True for the page the visitor is on (and pages inside it, such as a tool under /tools). */
function isCurrentPage(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = React.useState(false);

  // The open menu locks page scrolling, so a link that jumps to a section of a page
  // (such as "Categories") only works once the menu has finished closing.
  function openSectionLink(event: React.MouseEvent, href: string) {
    event.preventDefault();
    setMenuOpen(false);
    window.setTimeout(() => router.push(href), 400);
  }
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isCurrentPage(pathname, link.href) ? "page" : undefined}
                className={`text-sm font-medium transition-colors hover:text-foreground ${
                  isCurrentPage(pathname, link.href) ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <CommandSearch />
          <ThemeToggle />
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/tools">
              Browse tools
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </Button>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu aria-hidden="true" className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="flex w-full flex-col sm:max-w-sm">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <nav aria-label="Main (mobile)" className="mt-4 flex flex-col gap-1">
                {navLinks.map((link) => (
                  <SheetClose asChild key={link.href}>
                    <Link
                      href={link.href}
                      onClick={link.href.includes("#") ? (event) => openSectionLink(event, link.href) : undefined}
                      aria-current={isCurrentPage(pathname, link.href) ? "page" : undefined}
                      className={`rounded-md px-2 py-2.5 text-sm font-medium text-foreground hover:bg-accent ${
                        isCurrentPage(pathname, link.href) ? "bg-accent" : ""
                      }`}
                    >
                      {link.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
              <div className="mt-2 h-px bg-border" />
              <div className="mt-4 flex-1 overflow-y-auto">
                <p className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Categories
                </p>
                <div className="mt-2 flex flex-col gap-1">
                  {activeCategories.map((key) => (
                    <SheetClose asChild key={key}>
                      <Link
                        href={`/tools?category=${key}`}
                        className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${categoryDot[key]}`} />
                        {categoryLabels[key]}
                      </Link>
                    </SheetClose>
                  ))}
                </div>
                <p className="mt-4 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Featured tools
                </p>
                <div className="mt-2 flex flex-col gap-1">
                  {tools.slice(0, 5).map((tool) => (
                    <SheetClose asChild key={tool.slug}>
                      <Link
                        href={`/tools/${tool.slug}`}
                        className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <tool.icon aria-hidden="true" className="h-4 w-4 text-primary" />
                        {tool.name}
                      </Link>
                    </SheetClose>
                  ))}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
