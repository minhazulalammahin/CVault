import { Badge } from "@/components/ui/badge";
import type { CandidateStatus, ReviewState } from "@/types/candidate";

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
  return <Badge variant={map[status]}>{status}</Badge>;
}

export function ReviewStateBadge({ state }: { state: ReviewState }) {
  return (
    <Badge variant={state === "Approved" ? "success" : "warning"}>
      {state}
    </Badge>
  );
}

