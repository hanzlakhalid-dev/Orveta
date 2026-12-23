# Orveta

Orveta (https://www.orveta.online) is a free website of small, browser-based tools for business,
finance, development, marketing, security and everyday utility tasks. It has 50 tools, a short
blog of guides, and About, Contact, Privacy, Terms and Disclaimer pages.

Everything runs in the visitor's browser. There is no backend, no database and no accounts.
Visitors' tool input is not sent to the site by the tools themselves. The Privacy Policy describes
the third-party services the site does use (Microsoft Clarity analytics).

## Tech stack

- **Next.js 16** (App Router) with **React 18** and **TypeScript**
- **Tailwind CSS 3** with design tokens in CSS variables (light and dark mode)
- **Radix UI** primitives with shadcn/ui-style components
- **jsPDF and jspdf-autotable** for PDFs made in the browser (Invoice Builder)
- **next-themes**, **sonner** (notifications) and **lucide-react** (icons)

## Hosting

The site is hosted on **Cloudflare Workers** as plain static files.

- `next.config.mjs` builds a static export into the `out` folder when it runs on Cloudflare
  (`WORKERS_CI`), or when you set `NEXT_OUTPUT=export`.
- `wrangler.jsonc` serves the `out` folder.
- `public/_headers` sets the caching rules, the security headers and the search-engine block for
  the free `*.pages.dev` addresses.
- The production branch is `main`. Pushing to it triggers a new deployment.

## Working on the project

```bash
npm install          # install packages
npm run dev          # run locally at http://localhost:3000
npm run type-check   # check the TypeScript code
npm run build        # build the site
NEXT_OUTPUT=export npm run build   # build the static files for Cloudflare into ./out
```

Known issue: `npm run lint` points to a command that no longer exists in Next.js 16 and does not
work yet.

## Project structure

```
src/
  app/                     Pages (App Router)
    page.tsx                 Home page
    tools/                   /tools listing and one folder per tool (tools/<slug>/page.tsx)
    blog/                    /blog listing and one folder per article
    about, contact, privacy, terms, disclaimer
    sitemap.ts, robots.ts    Generated sitemap.xml and robots.txt
  components/
    layout/                  Navigation bar, footer, theme toggle, search
    home/                    Home page sections
    tools/                   Shared tool-page pieces, and one folder per tool with its interface
    blog/                    Blog article layout
    ui/                      Basic building blocks (buttons, cards, selects, ...)
  lib/
    tools-registry.ts        The list of every tool: name, category, description, how-to steps, FAQs
    tool-content.ts          Extra written content: method, worked example and limits
    related-tools.ts         The three related tools shown on each tool page
    blog-registry.ts         The list of blog articles and the tools each one links to
    disclaimers.ts           Which notice each tool shows
    metadata.ts, structured-data.ts, seo-copy.ts   Titles, descriptions and search-engine data
    site-config.ts           Site name, address, contact email, analytics ID
    generators/              The calculation and text-making code for each tool, kept free of interface code
  types/                   Shared types, category names and colours
public/                    Icons, logo, social-sharing image and the _headers file
```

## How the tools list works

`src/lib/tools-registry.ts` is the single source of truth. The home page, the Tools page, the
search box, the footer, the sitemap and every tool page read from it, and category counts are
calculated from it.

## Adding a new tool

1. **Register it.** Add an entry to `src/lib/tools-registry.ts` with a unique `slug`, `name`,
   `tagline`, `description`, `category`, `icon`, `keywords`, `howTo` steps and `faq` items.
2. **Build the tool.** Create the interface in `src/components/tools/<slug>/<slug>-tool.tsx`. Keep
   calculations in `src/lib/generators/<slug>.ts` so they can be tested on their own.
3. **Create the page.** Add `src/app/tools/<slug>/page.tsx`, following an existing tool's page: it
   uses `ToolPageLayout` and `toolMetadata`.
4. **Complete the surroundings.** List its three related tools in `src/lib/related-tools.ts`, add
   its notice in `src/lib/disclaimers.ts` if it is a financial, tax, legal or security tool, and
   optionally add method, example and limits in `src/lib/tool-content.ts`.

The sitemap, search, category counts and structured data update automatically.

## Blog

Articles are listed in `src/lib/blog-registry.ts` and live in `src/app/blog/<slug>/`. Each article
can name related tools, which then link back to it.
