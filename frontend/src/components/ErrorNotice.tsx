import { AlertCircle } from "lucide-react";
import type { ApiError } from "../api/client";

/** Shows an API error with its request id, so a failure can be matched to the server log. */
export function ErrorNotice({ error }: { error: ApiError | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 text-accent-red text-sm bg-accent-red/10 border border-accent-red/20 rounded-xl px-4 py-3">
      <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
      <div>
        <p>{error.message}</p>
        {error.requestId && <p className="text-xs text-accent-red/70 font-mono mt-0.5">Request {error.requestId}</p>}
      </div>
    </div>
  );
}
