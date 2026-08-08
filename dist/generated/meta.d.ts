/** npm package name, from the manifest — docs snippets import via this constant, so a
 *  rename never hand-edits a sample. */
export declare const PACKAGE_NAME = "ornava";
/** The SDK's own semver (independent of the API version — ADR-0024). */
export declare const VERSION = "0.1.0";
/** Sent on every request. The `ornava-node` token is fixed by ADR-0024 and survives
 *  any npm rename. */
export declare const USER_AGENT = "ornava-node/0.1.0";
/** servers[0] of the committed spec. */
export declare const DEFAULT_BASE_URL = "https://api.ornava.ai";
/** The public job status set — exactly these members today, but response enums are
 *  OPEN: treat an unknown member as not-yet-settled, never as an error. */
export declare const JOB_STATUSES: readonly ["queued", "running", "review", "succeeded", "failed", "cancelled", "expired", "rejected"];
/** GET /v1/jobs/{id} ?waitMs ceiling, from the spec parameter's own maximum. */
export declare const WAIT_MS_MAX = 25000;
