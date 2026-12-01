/// Runs the pattern matching away from the page, so a pattern that takes forever can be stopped.
import { extractMatches } from "@/lib/generators/regex-log-extractor";

interface WorkerRequest {
  id: number;
  logText: string;
  pattern: string;
  caseInsensitive: boolean;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (event) => {
  const { id, logText, pattern, caseInsensitive } = event.data;
  scope.postMessage({ id, result: extractMatches(logText, pattern, caseInsensitive) });
};
