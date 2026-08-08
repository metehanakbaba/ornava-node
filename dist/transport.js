// The one HTTP seam: auth header, User-Agent, JSON codec, envelope → typed throw.
// Injectable fetch is the whole test/bridge story (and the future door for other
// transports); nothing here declares an API shape.
import { apiErrorFrom } from './errors.js';
import { USER_AGENT } from './generated/meta.js';
/** Marker for "the bytes were not JSON" — a sentinel because null/undefined are both
 *  legitimate parsed values. */
const NOT_JSON = Symbol('not-json');
/** `response.json()` REJECTS on a body that is not JSON — a proxy's HTML interstitial,
 *  an empty body, a truncated stream. None are exotic on a public API at 3am; all of
 *  them must surface as the documented error shape, not as a bare rejection. */
const readJsonBody = async (response) => {
    try {
        return (await response.json());
    }
    catch {
        return NOT_JSON;
    }
};
/** Two distinct synthesized codes because they say different things: "the server
 *  refused and mis-shaped the refusal" vs "the server said yes in a language this
 *  client does not speak" (both inherited from api-client's D7-R1 lesson). */
const fallbackEnvelope = (code, message) => ({
    type: 'internal',
    code,
    message,
    requestId: 'unknown',
    docsUrl: 'https://docs.ornava.ai/errors',
    retryable: false,
});
const queryString = (params) => {
    const pairs = Object.entries(params).filter((entry) => entry[1] !== undefined);
    if (pairs.length === 0)
        return '';
    return `?${pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')}`;
};
export const createTransport = (config) => {
    const base = config.baseUrl.replace(/\/+$/, '');
    return async (method, path, options) => {
        const response = await config.fetchImpl(`${base}${path}${queryString(options?.query ?? {})}`, {
            method,
            headers: {
                authorization: `Bearer ${config.apiKey}`,
                'user-agent': USER_AGENT,
                ...(options?.body === undefined ? {} : { 'content-type': 'application/json' }),
                ...(options?.idempotencyKey === undefined ? {} : { 'idempotency-key': options.idempotencyKey }),
            },
            ...(options?.body === undefined ? {} : { body: JSON.stringify(options.body) }),
            ...(options?.signal === undefined ? {} : { signal: options.signal }),
        });
        const parsed = await readJsonBody(response);
        if (response.ok) {
            if (parsed === NOT_JSON) {
                throw apiErrorFrom(response.status, fallbackEnvelope('malformed_response_body', 'the response status was a success but the body was not JSON'));
            }
            return { data: parsed, status: response.status, headers: response.headers };
        }
        // The guard reaches one level into the member: `{"error": null}` and
        // `{"error": "words"}` are refusals that mis-shaped the refusal, and both must
        // take the fallback rather than crash or mint an OrnavaApiError of undefineds.
        const member = parsed !== NOT_JSON && typeof parsed === 'object' && parsed !== null && 'error' in parsed
            ? parsed.error
            : undefined;
        const envelope = typeof member === 'object' && member !== null
            ? member
            : fallbackEnvelope('malformed_error_envelope', 'the response body did not carry the documented error envelope');
        throw apiErrorFrom(response.status, envelope);
    };
};
