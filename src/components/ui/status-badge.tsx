import { Badge } from "@/components/ui/badge";
import type { CandidateStatus, ReviewState } from "@/types/candidate";

const STATUS_DOT: Record<CandidateStatus, string> = {
  Pending: "bg-slate-400",
  Shortlisted: "bg-emerald-500",
  Rejected: "bg-red-500",
  "Interview Scheduled": "bg-amber-500",
  Selected: "bg-blue-600",
};

export function StatusBadge({ status }: { status: CandidateStatus }) {
  const map: Record<
    CandidateStatus,
    "secondary" | "success" | "destructive" | "warning" | "default"
  > = {
    Pending: "secondary",
    Shortlisted: "success",
    Rejected: "destructive",
    "Interview Scheduled": "warning",
    Selected: "default",
  };
  return (
    <Badge variant={map[status]}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
      {status}
    </Badge>
  );
}

export function ReviewStateBadge({ state }: { state: ReviewState }) {
  return (
    <Badge variant={state === "Approved" ? "success" : "warning"}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          state === "Approved" ? "bg-emerald-500" : "bg-amber-500"
        }`}
      />
      {state}
    </Badge>
  );
}
