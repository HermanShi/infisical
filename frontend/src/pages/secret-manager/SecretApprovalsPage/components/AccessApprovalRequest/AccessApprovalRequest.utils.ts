import ms from "ms";

import { TAccessApprovalRequest } from "@app/hooks/api/accessApproval/types";
import { ApprovalStatus } from "@app/hooks/api/types";

export type AccessRequestState =
  | "pending"
  | "approved"
  | "rejected"
  | "revoked"
  | "expired"
  | "policy-deleted";

export const getAccessRequestState = (
  request: TAccessApprovalRequest,
  now = new Date()
): AccessRequestState => {
  if (request.status === ApprovalStatus.REVOKED) return "revoked";

  if (request.isApproved || request.status === ApprovalStatus.APPROVED) return "approved";

  if (
    request.status === ApprovalStatus.REJECTED ||
    request.reviewers.some((reviewer) => reviewer.status === ApprovalStatus.REJECTED)
  ) {
    return "rejected";
  }

  if (request.policy.deletedAt) return "policy-deleted";

  if (request.expiresAt && new Date(request.expiresAt) < now) return "expired";

  return "pending";
};

// Parse a user-supplied duration string ("30m", "2h", "1d") to milliseconds.
// Returns undefined for anything ms() can't parse to a positive number.
export const parseAccessDurationMs = (value?: string | null) => {
  if (!value) return undefined;
  try {
    const parsed = ms(value);
    return typeof parsed === "number" && parsed > 0 ? parsed : undefined;
  } catch {
    return undefined;
  }
};

type TDurationTranslate = (key: string, options?: Record<string, unknown>) => string;

const DURATION_UNITS = [
  { unit: "day", ms: 24 * 60 * 60 * 1000 },
  { unit: "hour", ms: 60 * 60 * 1000 },
  { unit: "minute", ms: 60 * 1000 },
  { unit: "second", ms: 1000 }
] as const;

// Break a duration into its exact day/hour/minute/second parts instead of letting
// ms() round to a single unit (e.g. 90m -> "1 hour 30 minutes", not "2 hours").
export const formatAccessDuration = (durationMs: number, t: TDurationTranslate) => {
  const parts: string[] = [];
  let remaining = durationMs;

  DURATION_UNITS.forEach(({ unit, ms: unitMs }) => {
    const count = Math.floor(remaining / unitMs);
    if (count > 0) {
      parts.push(`${count} ${t(`approvals-page.duration.${unit}${count === 1 ? "" : "s"}`)}`);
      remaining -= count * unitMs;
    }
  });

  return parts.length ? parts.join(" ") : t("approvals-page.duration.zero");
};

// Single source for the access-duration copy so the label a requester previews in
// RequestAccessForm matches what reviewers later see in ReviewAccessModal.
export const getAccessDurationLabel = (
  isTemporary: boolean | undefined,
  temporaryRange: string | null | undefined,
  t: TDurationTranslate
) => {
  if (!isTemporary || !temporaryRange) return t("approvals-page.common.permanent");
  const rangeMs = parseAccessDurationMs(temporaryRange);
  if (!rangeMs) return t("approvals-page.duration.valid-for", { duration: temporaryRange });
  return t("approvals-page.duration.valid-for", { duration: formatAccessDuration(rangeMs, t) });
};
