import { Page } from './pagination.js';
import type { FetchLike, Transport } from './transport.js';
import type { Asset, AssetDetail, AssetMimeType, AssetUpload, AttachPoseBody, BrandKit, CreateAssetBody, CreateBrandKitBody, CreateHouseModelBody, CreateJobBody, GetRecipeQuery, HouseModel, Job, ListBrandKitsQuery, ListHouseModelsQuery, ListRecipesQuery, PricePreview, RecipeDetail, RecipeListItem, ReviewJobBody } from './schemas.js';
export declare const recipesResource: (request: Transport) => {
    /** GET /v1/recipes — unmetered catalog browse. Iterate the returned Page to stream
     *  every item across cursor pages. */
    list: (query?: ListRecipesQuery) => Promise<Page<RecipeListItem>>;
    /** GET /v1/recipes/{id}[?version=N] — pinned responses are immutable; the detail
     *  carries `inputSchema` (JSON Schema for job inputs) and `exampleInputs`. */
    get: (id: string, query?: GetRecipeQuery) => Promise<RecipeDetail>;
};
export type UploadData = Uint8Array | ArrayBuffer | Blob | ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>;
export type UploadOptions = {
    readonly mimeType: AssetMimeType;
    readonly signal?: AbortSignal | undefined;
};
export declare const assetsResource: (request: Transport, fetchImpl: FetchLike) => {
    /** POST /v1/assets — declare the bytes (idempotent on (org, contentSha256); no
     *  Idempotency-Key by contract). Prefer `upload()` unless you need the legs. */
    create: (body: CreateAssetBody) => Promise<AssetUpload>;
    /** GET /v1/assets/{id} — metadata plus `download.{url,expiresAt}` exactly while
     *  the asset is servable. Store `assetId`, never a url. */
    get: (id: string) => Promise<AssetDetail>;
    /** POST /v1/assets/{id}/finalize — measure, verify, moderate; safe to retry. */
    finalize: (id: string) => Promise<Asset>;
    /** The whole upload flow in one call: sha256 → declare → presigned PUT (headers
     *  sent verbatim) → finalize. A replay whose asset is already active skips the
     *  PUT and answers with the asset itself. */
    upload: (data: UploadData, options: UploadOptions) => Promise<Asset>;
};
export type JobRequestOptions = {
    /** One key per user intent, reused ONLY to retry the same body; defaults to a fresh
     *  UUID (the server's accepted shape). */
    readonly idempotencyKey?: string | undefined;
    readonly signal?: AbortSignal | undefined;
};
export type GetJobOptions = {
    /** Bounded long-poll: hold the request up to this many ms (contract max 25000). */
    readonly waitMs?: number | undefined;
    readonly signal?: AbortSignal | undefined;
};
export type CreateAndWaitOptions = JobRequestOptions & {
    /** Overall deadline for createAndWait (default 10 minutes). On expiry an
     *  OrnavaTimeoutError carries the last observed job. */
    readonly timeoutMs?: number | undefined;
};
export declare const jobsResource: (request: Transport) => {
    /** POST /v1/jobs — 202, debited at the catalog price, never blocks on generation.
     *  Idempotency-Key is mandatory by contract; a fresh UUID is supplied when the
     *  option is omitted. The auto key is NOT recoverable from a lost response — an
     *  integration that must survive one (retry the same body without double-paying)
     *  supplies its own `idempotencyKey` and reuses it for the retry. */
    create: (body: CreateJobBody, options?: JobRequestOptions) => Promise<Job>;
    /** GET /v1/jobs/{id}[?waitMs] — poll; the authoritative job state, always.
     *  waitMs is clamped to the contract's own ceiling, matching createAndWait. */
    get: (id: string, options?: GetJobOptions) => Promise<Job>;
    /** POST /v1/jobs/price-preview — same body as create; prices nothing into being
     *  (no charge, no job, no Idempotency-Key). */
    pricePreview: (body: CreateJobBody) => Promise<PricePreview>;
    /** POST /v1/jobs/{id}/cancel — refunds in full when the cancel wins. */
    cancel: (id: string) => Promise<Job>;
    /** POST /v1/jobs/{id}/review — decide EVERY undecided output in one request;
     *  `rejected` is terminal and not refunded. Idempotency-Key mandatory (auto UUID
     *  when omitted). */
    review: (id: string, body: ReviewJobBody, options?: JobRequestOptions) => Promise<Job>;
    /** create + long-poll until the job settles (leaves {queued, running}) — the
     *  contract has no outbound webhooks, so polling is the one waiting story and
     *  this loop is it. Long-poll pacing lives server-side (`waitMs`); the only
     *  client-side sleep guards the degenerate instant answer so a proxy that strips
     *  waitMs cannot induce a hot loop.
     *
     *  Once create has answered, the job EXISTS and is CHARGED — so every failure of
     *  the wait itself (a poll refusal, a network drop, an abort, the deadline)
     *  throws an OrnavaWaitError carrying `lastJob`: resume with jobs.get(), never
     *  with a second createAndWait. */
    createAndWait: (body: CreateJobBody, options?: CreateAndWaitOptions) => Promise<Job>;
};
export declare const houseModelsResource: (request: Transport) => {
    /** GET /v1/house-models — cursor pagination; iterate the Page to stream all. */
    list: (query?: ListHouseModelsQuery) => Promise<Page<{
        id: string;
        version: number;
        status: string;
        brandKitId: string | null;
        descriptors: {
            presentation?: "feminine" | "masculine" | "androgynous";
            ageRange?: "young_adult" | "adult" | "middle_aged" | "mature";
            build?: "slim" | "athletic" | "average" | "curvy" | "broad";
            skinTone?: "porcelain" | "fair" | "light" | "olive" | "tan" | "brown" | "deep";
            hairStyle?: "buzz_cut" | "short_cropped" | "bob" | "shoulder_length" | "long_straight" | "long_wavy" | "curly" | "coily" | "braided" | "updo" | "bald";
            hairColor?: "black" | "dark_brown" | "brown" | "light_brown" | "blonde" | "platinum_blonde" | "auburn" | "red" | "grey" | "white";
            eyeColor?: "dark_brown" | "brown" | "hazel" | "amber" | "green" | "blue" | "grey";
            expression?: "neutral" | "soft_smile" | "confident" | "serene" | "warm";
        };
        poses: {
            role: "front" | "three_quarter" | "profile" | "seated" | "walking";
            assetId: string;
            generatedAt: string;
            enginePin: string;
        }[];
        createdAt: string;
    }>>;
    /** GET /v1/house-models/{id} — the versioned model with its pose set. */
    get: (id: string) => Promise<HouseModel>;
    /** POST /v1/house-models — synthetic descriptors only; no image input exists
     *  anywhere on this surface (ADR-0013). */
    create: (body: CreateHouseModelBody) => Promise<HouseModel>;
    /** POST /v1/house-models/{id}/poses — attach an approved generated pose output by
     *  assetId; the pose role comes from the producing job's recipe, never from you. */
    attachPose: (id: string, body: AttachPoseBody) => Promise<HouseModel>;
};
export declare const brandKitsResource: (request: Transport) => {
    /** GET /v1/brand-kits — cursor pagination; iterate the Page to stream all. */
    list: (query?: ListBrandKitsQuery) => Promise<Page<{
        id: string;
        version: number;
        createdAt: string;
    }>>;
    /** GET /v1/brand-kits/{id} */
    get: (id: string) => Promise<BrandKit>;
    /** POST /v1/brand-kits — the v1 body is deliberately empty; response fields are
     *  additive by contract. */
    create: (body?: CreateBrandKitBody) => Promise<BrandKit>;
};
