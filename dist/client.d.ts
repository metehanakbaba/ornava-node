import { assetsResource, brandKitsResource, houseModelsResource, jobsResource, recipesResource } from './resources.js';
import type { FetchLike } from './transport.js';
export type OrnavaConfig = {
    /** orn_live_… or orn_test_… (test keys run the mock engine against the test wallet). */
    readonly apiKey: string;
    /** Defaults to the contract's own servers[0]. */
    readonly baseUrl?: string | undefined;
    /** Injectable transport — tests, proxies, in-process bridges. Defaults to global fetch. */
    readonly fetch?: FetchLike | undefined;
};
export declare class Ornava {
    readonly recipes: ReturnType<typeof recipesResource>;
    readonly assets: ReturnType<typeof assetsResource>;
    readonly jobs: ReturnType<typeof jobsResource>;
    readonly houseModels: ReturnType<typeof houseModelsResource>;
    readonly brandKits: ReturnType<typeof brandKitsResource>;
    constructor(config: OrnavaConfig);
}
