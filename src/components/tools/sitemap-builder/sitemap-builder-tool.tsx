"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Trash2, RotateCcw, Info, AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/tools/copy-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  newEntryFromUrl,
  parseUrlList,
  buildSitemapXml,
  isValidUrl,
  summarizeSitemap,
  SITEMAP_URL_LIMIT,
  autoAssign,
  changeFreqOptions,
  sampleUrls,
  type SitemapEntry,
  type ChangeFreq,
} from "@/lib/generators/sitemap-builder";
import { downloadTextFile } from "@/lib/utils";

export function SitemapBuilderTool() {
  const [rawUrls, setRawUrls] = React.useState(sampleUrls);
  const [entries, setEntries] = React.useState<SitemapEntry[]>(() =>
    parseUrlList(sampleUrls).map(newEntryFromUrl)
  );

  function generateEntries() {
    const urls = parseUrlList(rawUrls);
    setEntries(urls.map(newEntryFromUrl));
  }

  function updateEntry(id: string, patch: Partial<SitemapEntry>) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function removeEntry(id: string) {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }

  function reassignAll() {
    setEntries((prev) => prev.map((e) => ({ ...e, ...autoAssign(e.url) })));
    toast.success("Priority and changefreq re-assigned by URL depth");
  }

  const summary = summarizeSitemap(entries);
  const invalidCount = summary.invalid;
  const xml = buildSitemapXml(entries);

  function handleDownload() {
    downloadTextFile("sitemap.xml", xml);
    toast.success("sitemap.xml downloaded");
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Paste your URLs</CardTitle>
            <CardDescription>One per line — priority and changefreq are auto-assigned by URL depth.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea aria-label="URLs, one per line"
              value={rawUrls}
              onChange={(e) => setRawUrls(e.target.value)}
              rows={6}
              spellCheck={false}
              className="font-mono text-xs"
            />
            <div className="flex flex-wrap gap-3">
              <Button onClick={generateEntries}>Generate entries</Button>
              <Button variant="ghost" onClick={reassignAll} className="text-muted-foreground">
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Re-assign all
              </Button>
            </div>
          </CardContent>
        </Card>

        {entries.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Entries ({entries.length})</CardTitle>
              {invalidCount > 0 && (
                <CardDescription className="flex items-center gap-1.5 text-destructive">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                  {invalidCount} invalid URL{invalidCount === 1 ? "" : "s"} excluded from output (only full http://
                  or https:// web addresses are listed)
                </CardDescription>
              )}
              {summary.duplicates > 0 && (
                <CardDescription className="flex items-center gap-1.5">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                  {summary.duplicates} repeated address{summary.duplicates === 1 ? "" : "es"} listed only once
                </CardDescription>
              )}
              {summary.badLastmod > 0 && (
                <CardDescription className="flex items-center gap-1.5">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                  {summary.badLastmod} date{summary.badLastmod === 1 ? " isn't" : "s aren't"} in a valid format, so the
                  lastmod tag is left out
                </CardDescription>
              )}
              {summary.hosts.length > 1 && (
                <CardDescription className="flex items-center gap-1.5">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                  These addresses are on {summary.hosts.length} different sites. A sitemap should list one site only.
                </CardDescription>
              )}
              {summary.overLimit && (
                <CardDescription className="flex items-center gap-1.5 text-destructive">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                  A sitemap file may hold at most {SITEMAP_URL_LIMIT.toLocaleString("en-US")} addresses. Split this
                  list into several files.
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {entries.map((entry, i) => (
                <div key={entry.id} className="space-y-2 rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2">
                    <Input aria-label={`URL ${i + 1}`}
                    aria-invalid={entry.url.trim() !== "" && !isValidUrl(entry.url)}
                      value={entry.url}
                      onChange={(e) => updateEntry(entry.id, { url: e.target.value })}
                      className={`flex-1 font-mono text-xs ${!isValidUrl(entry.url) ? "border-destructive" : ""}`}
                    />
                    <Button variant="ghost" size="icon" onClick={() => removeEntry(entry.id)} aria-label="Remove URL">
                      <Trash2 aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Input aria-label={`URL ${i + 1} last modified date`}
                      type="date"
                      value={entry.lastmod}
                      onChange={(e) => updateEntry(entry.id, { lastmod: e.target.value })}
                      className="text-xs"
                    />
                    <Select
                      value={entry.changefreq}
                      onValueChange={(v) => updateEntry(entry.id, { changefreq: v as ChangeFreq })}
                    >
                      <SelectTrigger aria-label={`URL ${i + 1} change frequency`} className="text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {changeFreqOptions.map((f) => (
                          <SelectItem key={f} value={f}>
                            {f}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input aria-label={`URL ${i + 1} priority`}
                      type="number"
                      min={0}
                      max={1}
                      step="0.1"
                      value={entry.priority}
                      onChange={(e) => updateEntry(entry.id, { priority: Number(e.target.value) })}
                      className="text-xs"
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="h-fit lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle>sitemap.xml</CardTitle>
        </CardHeader>
        <CardContent>
          {xml ? (
            <>
              <pre className="max-h-[480px] overflow-auto rounded-lg border border-border bg-secondary/40 p-4 font-mono text-xs leading-relaxed text-foreground">
                {xml}
              </pre>
              <div className="mt-4 flex flex-wrap gap-3">
                <CopyButton getText={() => xml} successMessage="sitemap.xml copied" />
                <Button variant="outline" onClick={handleDownload}>
                  <Download aria-hidden="true" className="h-4 w-4" />
                  Download sitemap.xml
                </Button>
              </div>
            </>
          ) : (
            <p className="rounded-lg border border-dashed border-border bg-secondary/30 px-4 py-10 text-center text-sm text-muted-foreground">
              Add at least one full web address (starting with http:// or https://) to build the sitemap.
            </p>
          )}
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-border bg-secondary/40 p-3.5">
            <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <p>
                Google has stated it ignores the priority and changefreq values for ranking or
                crawling decisions — they're valid per the sitemap protocol and some other crawlers
                may still use them, but don't expect adjusting these numbers to influence Google
                search rankings.
              </p>
              <p>
                Every URL starts with today's date. Google uses lastmod only when it is consistently accurate, so change
                it to each page's real last-modified date, or clear it to leave the tag out.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
