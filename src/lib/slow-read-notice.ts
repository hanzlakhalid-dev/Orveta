import { toast } from "sonner";

/** Files above this size can take a noticeable moment to read, so the visitor gets a "Reading…" notice. */
const SLOW_READ_BYTES = 5 * 1024 * 1024;

/**
 * Shows a "Reading <file>…" notice while a large file is read, and returns a function that removes it.
 * Small files return a function that does nothing, so there is no flash of a notice.
 */
export function startSlowReadNotice(file: File): () => void {
  if (file.size < SLOW_READ_BYTES) return () => {};
  const id = toast.loading(`Reading ${file.name}…`);
  return () => {
    toast.dismiss(id);
  };
}
