import type { ErrorEnvelope, FieldError, Job } from './schemas.js';
/** Base of every error this SDK throws itself. Network-level failures (DNS, TLS,
 *  offline, an AbortSignal firing) are NOT wrapped — a request the server never
 *  answered rejects out of the SDK untouched, because a fabricated status would be
 *  indistinguishable from an answer the server actually gave (api-client doctrine). */
export declare class OrnavaError extends Error {
    constructor(message: string, options?: ErrorOptions);
}
/** A refusal the server answered with the documented envelope. Every documented field
 *  rides as a property; the raw envelope stays on `.error` so fields added to the
 *  contract later remain reachable before this SDK learns their names. */
export declare class OrnavaApiError extends OrnavaError {
    readonly status: number;
    readonly type: ErrorEnvelope['type'];
    readonly code: string;
    readonly param: string | undefined;
    readonly requestId: string;
    readonly docsUrl: string;
    readonly retryable: boolean;
    readonly retryAfterMs: number | undefined;
    readonly fix: string | undefined;
    readonly fieldErrors: readonly FieldError[] | undefined;
    /** 422 recipe_version_unavailable — the version that superseded the pinned one. */
    readonly replacedBy: number | undefined;
    readonly migrationUrl: string | undefined;
    readonly error: ErrorEnvelope;
    constructor(status: number, envelope: ErrorEnvelope);
}
export declare class InvalidRequestError extends OrnavaApiError {
}
export declare class AuthenticationError extends OrnavaApiError {
}
export declare class PermissionError extends OrnavaApiError {
}
export declare class NotFoundError extends OrnavaApiError {
}
export declare class RateLimitError extends OrnavaApiError {
}
export declare class EngineError extends OrnavaApiError {
}
export declare class InternalServerError extends OrnavaApiError {
}
/** The 402 family: every refusal carries `required` (the job's price) and, per code,
 *  the number that explains it — wallet balance, the cap you sent, the key's per-job
 *  ceiling, or the org's monthly cap with what is already spent. Nothing was written
 *  or charged on any of them. */
export declare class InsufficientCreditsError extends OrnavaApiError {
    readonly required: number | undefined;
    readonly available: number | undefined;
    readonly maxCredits: number | undefined;
    readonly perJobCreditCap: number | undefined;
    readonly monthlyCreditCap: number | undefined;
    readonly creditsSpent: number | undefined;
    constructor(status: number, envelope: ErrorEnvelope);
}
export declare const apiErrorFrom: (status: number, envelope: ErrorEnvelope) => OrnavaApiError;
/** The wait phase of jobs.createAndWait ended WITHOUT a settled job — the job was
 *  created (and charged); only the waiting failed. `lastJob` carries the latest
 *  observed state: resume with `jobs.get(error.lastJob.id)` — never by calling
 *  createAndWait again, which would create and charge a second job. When a poll
 *  refusal or network failure interrupted the wait, it rides on `cause`. */
export declare class OrnavaWaitError extends OrnavaError {
    readonly lastJob: Job;
    constructor(lastJob: Job, message: string, options?: ErrorOptions);
}
/** jobs.createAndWait exceeded its deadline. The job itself is NOT terminal —
 *  resume with jobs.get(), exactly as for any OrnavaWaitError. */
export declare class OrnavaTimeoutError extends OrnavaWaitError {
    constructor(lastJob: Job, timeoutMs: number);
}
/** The presigned PUT leg of assets.upload was refused by the storage host. The body
 *  is the storage provider's, never the Ornava envelope. */
export declare class AssetUploadError extends OrnavaError {
    readonly status: number;
    readonly responseBody: string;
    constructor(status: number, responseBody: string);
}
