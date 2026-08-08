// The typed face of the documented error envelope. One base per answered refusal
// (OrnavaApiError), one subclass per `error.type` member, structural fields hoisted to
// properties so no caller ever parses `message`. `error.type` is an OPEN response
// enum: an unknown member falls back to OrnavaApiError itself (additive-read).
/** Base of every error this SDK throws itself. Network-level failures (DNS, TLS,
 *  offline, an AbortSignal firing) are NOT wrapped — a request the server never
 *  answered rejects out of the SDK untouched, because a fabricated status would be
 *  indistinguishable from an answer the server actually gave (api-client doctrine). */
export class OrnavaError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = new.target.name;
    }
}
/** A refusal the server answered with the documented envelope. Every documented field
 *  rides as a property; the raw envelope stays on `.error` so fields added to the
 *  contract later remain reachable before this SDK learns their names. */
export class OrnavaApiError extends OrnavaError {
    status;
    type;
    code;
    param;
    requestId;
    docsUrl;
    retryable;
    retryAfterMs;
    fix;
    fieldErrors;
    /** 422 recipe_version_unavailable — the version that superseded the pinned one. */
    replacedBy;
    migrationUrl;
    error;
    constructor(status, envelope) {
        super(`${envelope.code}: ${envelope.message}`);
        this.status = status;
        this.type = envelope.type;
        this.code = envelope.code;
        this.param = envelope.param;
        this.requestId = envelope.requestId;
        this.docsUrl = envelope.docsUrl;
        this.retryable = envelope.retryable;
        this.retryAfterMs = envelope.retryAfterMs;
        this.fix = envelope.fix;
        this.fieldErrors = envelope.fieldErrors;
        this.replacedBy = envelope.replacedBy;
        this.migrationUrl = envelope.migrationUrl;
        this.error = envelope;
    }
}
export class InvalidRequestError extends OrnavaApiError {
}
export class AuthenticationError extends OrnavaApiError {
}
export class PermissionError extends OrnavaApiError {
}
export class NotFoundError extends OrnavaApiError {
}
export class RateLimitError extends OrnavaApiError {
}
export class EngineError extends OrnavaApiError {
}
export class InternalServerError extends OrnavaApiError {
}
/** The 402 family: every refusal carries `required` (the job's price) and, per code,
 *  the number that explains it — wallet balance, the cap you sent, the key's per-job
 *  ceiling, or the org's monthly cap with what is already spent. Nothing was written
 *  or charged on any of them. */
export class InsufficientCreditsError extends OrnavaApiError {
    required;
    available;
    maxCredits;
    perJobCreditCap;
    monthlyCreditCap;
    creditsSpent;
    constructor(status, envelope) {
        super(status, envelope);
        this.required = envelope.required;
        this.available = envelope.available;
        this.maxCredits = envelope.maxCredits;
        this.perJobCreditCap = envelope.perJobCreditCap;
        this.monthlyCreditCap = envelope.monthlyCreditCap;
        this.creditsSpent = envelope.creditsSpent;
    }
}
export const apiErrorFrom = (status, envelope) => {
    switch (envelope.type) {
        case 'invalid_request':
            return new InvalidRequestError(status, envelope);
        case 'authentication':
            return new AuthenticationError(status, envelope);
        case 'permission':
            return new PermissionError(status, envelope);
        case 'not_found':
            return new NotFoundError(status, envelope);
        case 'rate_limit':
            return new RateLimitError(status, envelope);
        case 'insufficient_credits':
            return new InsufficientCreditsError(status, envelope);
        case 'engine':
            return new EngineError(status, envelope);
        case 'internal':
            return new InternalServerError(status, envelope);
        default:
            return new OrnavaApiError(status, envelope);
    }
};
/** The wait phase of jobs.createAndWait ended WITHOUT a settled job — the job was
 *  created (and charged); only the waiting failed. `lastJob` carries the latest
 *  observed state: resume with `jobs.get(error.lastJob.id)` — never by calling
 *  createAndWait again, which would create and charge a second job. When a poll
 *  refusal or network failure interrupted the wait, it rides on `cause`. */
export class OrnavaWaitError extends OrnavaError {
    lastJob;
    constructor(lastJob, message, options) {
        super(message, options);
        this.lastJob = lastJob;
    }
}
/** jobs.createAndWait exceeded its deadline. The job itself is NOT terminal —
 *  resume with jobs.get(), exactly as for any OrnavaWaitError. */
export class OrnavaTimeoutError extends OrnavaWaitError {
    constructor(lastJob, timeoutMs) {
        super(lastJob, `jobs.createAndWait: job ${lastJob.id} was still '${lastJob.status}' after ${String(timeoutMs)}ms — resume with jobs.get()`);
    }
}
/** The presigned PUT leg of assets.upload was refused by the storage host. The body
 *  is the storage provider's, never the Ornava envelope. */
export class AssetUploadError extends OrnavaError {
    status;
    responseBody;
    constructor(status, responseBody) {
        super(`assets.upload: the presigned PUT was refused with HTTP ${String(status)}`);
        this.status = status;
        this.responseBody = responseBody;
    }
}
