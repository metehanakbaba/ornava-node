// The five resource groups — 17 primitive methods (1:1 with the spec's operations;
// check:sdk audits both directions behaviourally) plus the two flow compressors the
// SDK exists for: assets.upload and jobs.createAndWait. Compressors only COMPOSE
// primitives; they never reach a route of their own.
import { AssetUploadError, OrnavaTimeoutError, OrnavaWaitError } from './errors.js';
import { JOB_STATUSES, WAIT_MS_MAX } from './generated/meta.js';
import { Page } from './pagination.js';
const enc = encodeURIComponent;
const unwrap = (response) => response.data;
const listPage = async (request, path, query) => {
    const res = await request('GET', path, { query });
    return new Page(res.data, (cursor) => listPage(request, path, { ...query, cursor }));
};
// ── recipes ─────────────────────────────────────────────────────────────────────────
export const recipesResource = (request) => ({
    /** GET /v1/recipes — unmetered catalog browse. Iterate the returned Page to stream
     *  every item across cursor pages. */
    list: (query) => listPage(request, '/v1/recipes', {
        limit: query?.limit,
        cursor: query?.cursor,
        intent: query?.intent,
        context: query?.context,
    }),
    /** GET /v1/recipes/{id}[?version=N] — pinned responses are immutable; the detail
     *  carries `inputSchema` (JSON Schema for job inputs) and `exampleInputs`. */
    get: (id, query) => request('GET', `/v1/recipes/${enc(id)}`, { query: { version: query?.version } }).then(unwrap),
});
const isAsyncIterable = (value) => Symbol.asyncIterator in value;
async function* streamChunks(stream) {
    const reader = stream.getReader();
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                return;
            if (value !== undefined)
                yield value;
        }
    }
    finally {
        reader.releaseLock();
    }
}
/** declare needs `contentSha256` and `byteLength` BEFORE any byte moves, so streams
 *  are buffered — the contract's own 25 MiB ceiling bounds the cost, and the server
 *  answers oversize declares with the documented refusal. */
const collectBytes = async (data) => {
    // A SharedArrayBuffer-backed view would be the caller's own exotic act; the cast
    // states the normal case rather than paying a defensive copy for it.
    if (data instanceof Uint8Array)
        return data;
    if (data instanceof ArrayBuffer)
        return new Uint8Array(data);
    if (data instanceof Blob)
        return new Uint8Array(await data.arrayBuffer());
    // Runtime-only tolerance (outside the public type): a string is also just bytes —
    // and the surface walker's sentinels must be able to traverse this path.
    if (typeof data === 'string')
        return new TextEncoder().encode(data);
    const iterable = isAsyncIterable(data) ? data : streamChunks(data);
    const chunks = [];
    let total = 0;
    for await (const chunk of iterable) {
        chunks.push(chunk);
        total += chunk.byteLength;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return merged;
};
const sha256Hex = async (bytes) => {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};
export const assetsResource = (request, fetchImpl) => {
    const create = (body) => request('POST', '/v1/assets', { body }).then(unwrap);
    const get = (id) => request('GET', `/v1/assets/${enc(id)}`).then(unwrap);
    const finalize = (id) => request('POST', `/v1/assets/${enc(id)}/finalize`).then(unwrap);
    return {
        /** POST /v1/assets — declare the bytes (idempotent on (org, contentSha256); no
         *  Idempotency-Key by contract). Prefer `upload()` unless you need the legs. */
        create,
        /** GET /v1/assets/{id} — metadata plus `download.{url,expiresAt}` exactly while
         *  the asset is servable. Store `assetId`, never a url. */
        get,
        /** POST /v1/assets/{id}/finalize — measure, verify, moderate; safe to retry. */
        finalize,
        /** The whole upload flow in one call: sha256 → declare → presigned PUT (headers
         *  sent verbatim) → finalize. A replay whose asset is already active skips the
         *  PUT and answers with the asset itself. */
        upload: async (data, options) => {
            const bytes = await collectBytes(data);
            const declared = await create({
                mimeType: options.mimeType,
                byteLength: bytes.byteLength,
                contentSha256: await sha256Hex(bytes),
            });
            if (declared.upload === undefined) {
                // No fresh url: active means the bytes are already served. Anything else is
                // the server's to answer — finalize returns the documented refusal rather
                // than this SDK inventing one.
                return declared.status === 'active' ? get(declared.id) : finalize(declared.id);
            }
            const put = await fetchImpl(declared.upload.url, {
                method: declared.upload.method,
                headers: declared.upload.headers,
                body: bytes,
                ...(options.signal === undefined ? {} : { signal: options.signal }),
            });
            if (!put.ok) {
                throw new AssetUploadError(put.status, await put.text().catch(() => ''));
            }
            return finalize(declared.id);
        },
    };
};
const DEFAULT_WAIT_TIMEOUT_MS = 600_000;
const MIN_POLL_SPACING_MS = 1_000;
/** Settled = the caller has something to act on: any KNOWN status outside the
 *  {queued, running} band — `review` included (deciding drafts is the caller's step,
 *  not something to silently wait through). Unknown members of the OPEN status enum
 *  count as not-yet-settled; the deadline bounds them. */
const isSettled = (status) => JOB_STATUSES.includes(status) && status !== 'queued' && status !== 'running';
const retryAfterMs = (headers) => {
    const value = headers.get('retry-after');
    if (value === null)
        return undefined;
    const seconds = Number(value);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
};
const sleep = (ms, signal) => new Promise((resolve, reject) => {
    const fail = () => {
        reject(signal?.reason ?? new Error('the wait was aborted'));
    };
    if (signal?.aborted === true) {
        fail();
        return;
    }
    const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
    }, ms);
    const onAbort = () => {
        clearTimeout(timer);
        fail();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
});
export const jobsResource = (request) => {
    const create = (body, options) => request('POST', '/v1/jobs', {
        body,
        idempotencyKey: options?.idempotencyKey ?? crypto.randomUUID(),
        signal: options?.signal,
    }).then(unwrap);
    return {
        /** POST /v1/jobs — 202, debited at the catalog price, never blocks on generation.
         *  Idempotency-Key is mandatory by contract; a fresh UUID is supplied when the
         *  option is omitted. The auto key is NOT recoverable from a lost response — an
         *  integration that must survive one (retry the same body without double-paying)
         *  supplies its own `idempotencyKey` and reuses it for the retry. */
        create,
        /** GET /v1/jobs/{id}[?waitMs] — poll; the authoritative job state, always.
         *  waitMs is clamped to the contract's own ceiling, matching createAndWait. */
        get: (id, options) => request('GET', `/v1/jobs/${enc(id)}`, {
            query: { waitMs: options?.waitMs === undefined ? undefined : Math.min(WAIT_MS_MAX, options.waitMs) },
            signal: options?.signal,
        }).then(unwrap),
        /** POST /v1/jobs/price-preview — same body as create; prices nothing into being
         *  (no charge, no job, no Idempotency-Key). */
        pricePreview: (body) => request('POST', '/v1/jobs/price-preview', { body }).then(unwrap),
        /** POST /v1/jobs/{id}/cancel — refunds in full when the cancel wins. */
        cancel: (id) => request('POST', `/v1/jobs/${enc(id)}/cancel`).then(unwrap),
        /** POST /v1/jobs/{id}/review — decide EVERY undecided output in one request;
         *  `rejected` is terminal and not refunded. Idempotency-Key mandatory (auto UUID
         *  when omitted). */
        review: (id, body, options) => request('POST', `/v1/jobs/${enc(id)}/review`, {
            body,
            idempotencyKey: options?.idempotencyKey ?? crypto.randomUUID(),
            signal: options?.signal,
        }).then(unwrap),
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
        createAndWait: async (body, options) => {
            const timeoutMs = options?.timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
            const deadline = Date.now() + timeoutMs;
            let job = await create(body, options);
            while (!isSettled(job.status)) {
                const remaining = deadline - Date.now();
                if (remaining <= 0)
                    throw new OrnavaTimeoutError(job, timeoutMs);
                const polledAt = Date.now();
                try {
                    const res = await request('GET', `/v1/jobs/${enc(job.id)}`, {
                        query: { waitMs: Math.min(WAIT_MS_MAX, remaining) },
                        signal: options?.signal,
                    });
                    job = res.data;
                    const elapsed = Date.now() - polledAt;
                    if (!isSettled(job.status) && elapsed < MIN_POLL_SPACING_MS) {
                        await sleep(retryAfterMs(res.headers) ?? MIN_POLL_SPACING_MS - elapsed, options?.signal);
                    }
                }
                catch (cause) {
                    throw new OrnavaWaitError(job, `jobs.createAndWait: job ${job.id} was created (and charged) but the wait was interrupted — resume with jobs.get('${job.id}'), do not create again`, { cause });
                }
            }
            return job;
        },
    };
};
// ── house models ────────────────────────────────────────────────────────────────────
export const houseModelsResource = (request) => ({
    /** GET /v1/house-models — cursor pagination; iterate the Page to stream all. */
    list: (query) => listPage(request, '/v1/house-models', {
        limit: query?.limit,
        cursor: query?.cursor,
    }),
    /** GET /v1/house-models/{id} — the versioned model with its pose set. */
    get: (id) => request('GET', `/v1/house-models/${enc(id)}`).then(unwrap),
    /** POST /v1/house-models — synthetic descriptors only; no image input exists
     *  anywhere on this surface (ADR-0013). */
    create: (body) => request('POST', '/v1/house-models', { body }).then(unwrap),
    /** POST /v1/house-models/{id}/poses — attach an approved generated pose output by
     *  assetId; the pose role comes from the producing job's recipe, never from you. */
    attachPose: (id, body) => request('POST', `/v1/house-models/${enc(id)}/poses`, { body }).then(unwrap),
});
// ── brand kits ──────────────────────────────────────────────────────────────────────
export const brandKitsResource = (request) => ({
    /** GET /v1/brand-kits — cursor pagination; iterate the Page to stream all. */
    list: (query) => listPage(request, '/v1/brand-kits', {
        limit: query?.limit,
        cursor: query?.cursor,
    }),
    /** GET /v1/brand-kits/{id} */
    get: (id) => request('GET', `/v1/brand-kits/${enc(id)}`).then(unwrap),
    /** POST /v1/brand-kits — the v1 body is deliberately empty; response fields are
     *  additive by contract. */
    create: (body = {}) => request('POST', '/v1/brand-kits', { body }).then(unwrap),
});
