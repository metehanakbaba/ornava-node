export type FetchLike = typeof fetch;
export type RequestOptions = {
    readonly body?: unknown;
    readonly query?: Readonly<Record<string, string | number | undefined>>;
    readonly idempotencyKey?: string | undefined;
    readonly signal?: AbortSignal | undefined;
};
export type TransportResponse<T> = {
    readonly data: T;
    readonly status: number;
    readonly headers: Headers;
};
/** The creative surface speaks exactly these two verbs. */
export type Transport = <T>(method: 'GET' | 'POST', path: string, options?: RequestOptions) => Promise<TransportResponse<T>>;
export declare const createTransport: (config: {
    readonly baseUrl: string;
    readonly apiKey: string;
    readonly fetchImpl: FetchLike;
}) => Transport;
