"use client";

import * as React from "react";
import { RotateCcw, Regex, XCircle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/tools/copy-button";
import {
  extractMatches,
  toCsv,
  toJson,
  sampleLogText,
  samplePattern,
  type ExtractionResult,
} from "@/lib/generators/regex-log-extractor";

/** A pattern that runs longer than this is stopped. Some patterns can take hours on a short line. */
const TIME_LIMIT_MS = 3000;
/** The table shows this many rows; the copy buttons always include every row. */
const DISPLAY_ROW_LIMIT = 500;

const TIMEOUT_MESSAGE =
  "This pattern took longer than 3 seconds on your text, so it was stopped. Patterns with a repeat inside a repeat, such as (a+)+ or (\\w+\\s?)*, can take extremely long. Try a simpler pattern, or paste fewer lines.";

type RunState = { status: "done" | "running"; result: ExtractionResult } | { status: "timeout"; result: ExtractionResult };

interface ActiveRun {
  worker: Worker;
  timer: number;
}

export function RegexLogExtractorTool() {
  const [logText, setLogText] = React.useState(sampleLogText);
  const [pattern, setPattern] = React.useState(samplePattern);
  const [caseInsensitive, setCaseInsensitive] = React.useState(false);
  const [protectFormulas, setProtectFormulas] = React.useState(true);
  const [run, setRun] = React.useState<RunState>(() => ({
    status: "done",
    result: extractMatches(sampleLogText, samplePattern, false),
  }));
  const activeRef = React.useRef<ActiveRun | null>(null);
  const isFirstRun = React.useRef(true);

  // The matching runs in a background worker that is stopped after TIME_LIMIT_MS, so a pattern that
  // never finishes can't freeze the page. If a worker can't be started, the matching runs directly.
  React.useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }

    function stop() {
      const active = activeRef.current;
      if (!active) return;
      window.clearTimeout(active.timer);
      active.worker.terminate();
      activeRef.current = null;
    }

    function runDirectly() {
      setRun({ status: "done", result: extractMatches(logText, pattern, caseInsensitive) });
    }

    function start() {
      stop();
      if (typeof Worker === "undefined") {
        runDirectly();
        return;
      }
      let worker: Worker;
      try {
        worker = new Worker(new URL("./regex-extractor.worker.ts", import.meta.url));
      } catch {
        runDirectly();
        return;
      }
      const timer = window.setTimeout(() => {
        stop();
        setRun({
          status: "timeout",
          result: { success: false, error: TIMEOUT_MESSAGE, columns: [], rows: [], totalLines: 0, matchedLines: 0 },
        });
      }, TIME_LIMIT_MS);
      activeRef.current = { worker, timer };
      setRun((previous) => ({ status: "running", result: previous.result }));
      worker.onmessage = (event: MessageEvent<{ id: number; result: ExtractionResult }>) => {
        stop();
        setRun({ status: "done", result: event.data.result });
      };
      worker.onerror = () => {
        stop();
        runDirectly();
      };
      worker.postMessage({ id: 0, logText, pattern, caseInsensitive });
    }

    const debounce = window.setTimeout(start, 250);
    return () => {
      window.clearTimeout(debounce);
      stop();
    };
  }, [logText, pattern, caseInsensitive]);

  const result = run.result;
  const csv = React.useMemo(() => toCsv(result.columns, result.rows, protectFormulas), [result, protectFormulas]);
  const json = React.useMemo(() => toJson(result.rows), [result]);

  function loadSample() {
    setLogText(sampleLogText);
    setPattern(samplePattern);
    setCaseInsensitive(false);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Log text & pattern</CardTitle>
          <CardDescription>
            One record per line. Use named groups like <code className="font-mono">(?&lt;ip&gt;\S+)</code> for
            clean column names.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea aria-label="Log text"
            value={logText}
            onChange={(e) => setLogText(e.target.value)}
            rows={8}
            spellCheck={false}
            className="font-mono text-xs"
            placeholder="Paste log lines or raw text, one record per line"
          />

          <div className="space-y-1.5">
            <Label htmlFor="regex-pattern">Regular expression</Label>
            <Input
              id="regex-pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              className="font-mono text-xs"
              placeholder="^(?<ip>\S+) .* \[(?<timestamp>[^\]]+)\]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Switch checked={caseInsensitive} onCheckedChange={setCaseInsensitive} id="case-insensitive" />
              <Label htmlFor="case-insensitive" className="cursor-pointer text-sm font-normal text-muted-foreground">
                Case-insensitive
              </Label>
            </div>
            <Button variant="ghost" onClick={loadSample} className="text-muted-foreground">
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              Load sample
            </Button>
          </div>

          {!result.success && (
            <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <p className="text-sm text-destructive">{result.error}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Regex aria-hidden="true" className="h-4 w-4 text-primary" />
              Extracted table
            </CardTitle>
            <CardDescription>Every line the pattern matched, split into columns.</CardDescription>
          </div>
          {run.status === "running" ? (
            <Badge variant="outline">Matching…</Badge>
          ) : (
            result.success &&
            result.totalLines > 0 && (
              <Badge variant="outline">
                {result.matchedLines} of {result.totalLines} lines matched
              </Badge>
            )
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {!result.success || result.rows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border bg-secondary/30 px-4 py-10 text-center text-sm text-muted-foreground">
              {result.success ? "No lines matched that pattern yet." : "Fix the pattern to see extracted results."}
            </p>
          ) : (
            <>
              <div className="max-h-[360px] overflow-auto rounded-lg border border-border">
                <table aria-label="Extracted rows" className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-secondary/60 backdrop-blur">
                    <tr>
                      {result.columns.map((col) => (
                        <th scope="col" key={col} className="whitespace-nowrap border-b border-border px-3 py-2 font-semibold text-foreground">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.slice(0, DISPLAY_ROW_LIMIT).map((row, idx) => (
                      <tr key={idx} className="border-b border-border/60 last:border-0">
                        {result.columns.map((col) => (
                          <td key={col} className="whitespace-nowrap px-3 py-2 font-mono text-muted-foreground">
                            {row[col]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.rows.length > DISPLAY_ROW_LIMIT && (
                <p className="text-xs text-muted-foreground">
                  Showing the first {DISPLAY_ROW_LIMIT} of {result.rows.length} rows. The copy buttons include all{" "}
                  {result.rows.length} rows.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <CopyButton getText={() => csv} label="Copy as CSV" successMessage="CSV copied" />
                <CopyButton getText={() => json} label="Copy as JSON" successMessage="JSON copied" variant="outline" />
              </div>

              <div className="flex items-start gap-2">
                <Switch checked={protectFormulas} onCheckedChange={setProtectFormulas} id="protect-formulas" className="mt-0.5" />
                <div>
                  <Label htmlFor="protect-formulas" className="cursor-pointer text-sm font-normal text-muted-foreground">
                    Protect against spreadsheet formulas in the CSV
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Spreadsheets run a cell that starts with = + - or @ as a formula. When this is on, those cells get a
                    leading apostrophe in the CSV (plain numbers are left alone). Turn it off if you need the exact text.
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
