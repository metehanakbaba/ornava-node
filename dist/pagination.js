// One cursor page plus the machinery to walk the rest. The wire fields ride
// unchanged (`data/hasMore/nextCursor` — the contract's envelope); iterating the PAGE
// streams every item across pages: `for await (const r of await ornava.recipes.list())`.
export class Page {
    data;
    hasMore;
    nextCursor;
    #next;
    constructor(envelope, next) {
        this.data = envelope.data;
        this.hasMore = envelope.hasMore;
        this.nextCursor = envelope.nextCursor;
        this.#next = next;
    }
    async *[Symbol.asyncIterator]() {
        yield* this.data;
        let cursor = this.hasMore ? this.nextCursor : null;
        while (cursor !== null) {
            const page = await this.#next(cursor);
            yield* page.data;
            cursor = page.hasMore ? page.nextCursor : null;
        }
    }
}
