export type PageEnvelope<TItem> = {
    readonly data: readonly TItem[];
    readonly hasMore: boolean;
    readonly nextCursor: string | null;
};
export declare class Page<TItem> implements AsyncIterable<TItem> {
    #private;
    readonly data: readonly TItem[];
    readonly hasMore: boolean;
    readonly nextCursor: string | null;
    constructor(envelope: PageEnvelope<TItem>, next: (cursor: string) => Promise<Page<TItem>>);
    [Symbol.asyncIterator](): AsyncIterator<TItem>;
}
