// The customer's entry point: new Ornava({ apiKey }). Configuration is three fields —
// key, base url, injectable fetch — because everything else the client could want is
// either the contract's business (shapes, statuses) or the caller's (retry policy).
import { OrnavaError } from './errors.js';
import { DEFAULT_BASE_URL } from './generated/meta.js';
import { assetsResource, brandKitsResource, houseModelsResource, jobsResource, recipesResource, } from './resources.js';
import { createTransport } from './transport.js';
export class Ornava {
    recipes;
    assets;
    jobs;
    houseModels;
    brandKits;
    constructor(config) {
        if (typeof config.apiKey !== 'string' || config.apiKey.length === 0) {
            throw new OrnavaError('an apiKey is required — issue one under Account → API keys');
        }
        const fetchImpl = config.fetch ?? fetch;
        const request = createTransport({
            baseUrl: config.baseUrl ?? DEFAULT_BASE_URL,
            apiKey: config.apiKey,
            fetchImpl,
        });
        this.recipes = recipesResource(request);
        this.assets = assetsResource(request, fetchImpl);
        this.jobs = jobsResource(request);
        this.houseModels = houseModelsResource(request);
        this.brandKits = brandKitsResource(request);
    }
}
