"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Shown instead of a blank page when something unexpected goes wrong while a page is running. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle aria-hidden="true" className="h-6 w-6" />
      </span>
      <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-foreground">Something went wrong.</h1>
      <p className="mt-2 max-w-md text-muted-foreground">
        This page ran into an unexpected problem. Anything you typed stays in your browser and was not sent anywhere. Try
        again, or go back to the list of tools.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/tools">Browse all tools</Link>
        </Button>
      </div>
    </div>
  );
}
