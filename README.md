# Ornava Creative API — Node SDK

Official Node SDK for the Ornava Creative API: recipes in, marketing content out. Generated from the API's own OpenAPI contract; zero runtime dependencies.

The API contract is the source of truth: this package's core is generated from the
published OpenAPI document, and its surface is audited against that document on every
change. Response enums are open — treat unknown members as data, not as errors.

## Install

```bash
npm install ornava
```

Node 20+ (global `fetch` and WebCrypto). Zero runtime dependencies.

## Quickstart

```js
import Ornava from 'ornava';

const ornava = new Ornava({ apiKey: process.env.ORNAVA_API_KEY });

// Browse the catalog (unmetered) — pages iterate themselves across cursors.
for await (const recipe of await ornava.recipes.list()) {
  console.log(recipe.id, recipe.credits);
}

// Upload a reference image: sha256 + declare + presigned PUT + finalize, one call.
const asset = await ornava.assets.upload(bytes, { mimeType: "<image/jpeg | image/png | image/webp>" });

// Create a job and long-poll until it settles (the API's own waitMs bound). Each
// recipe's inputs are described by its own inputSchema from recipes.get().
const job = await ornava.jobs.createAndWait({
  recipe: "<string>",
  inputs: { … },
});
console.log(job.status, job.outputs);
```

Every job-creating POST carries an `Idempotency-Key` automatically. The automatic
key is not recoverable after a lost response — an integration that must survive one
(retry the same body without paying twice) passes its own `{ idempotencyKey }` and
reuses it for the retry.

## Errors

Refusals throw typed errors carrying the documented envelope as fields — for example
a 402 is an `InsufficientCreditsError` with `required`, `available` and the cap
numbers as properties, plus `retryable`, `requestId`, `fix` and `fieldErrors`
from the envelope. Requests the server never answered (offline, abort) reject
untouched.

## Reference

Full, generated per-endpoint documentation (cURL and Node together):
https://ornava.ai/docs — the API reference there is produced from the same OpenAPI
document as this package.

## This repository is a generated mirror

The source of truth is Ornava's private monorepo; this repo is produced and pushed at
release time. Pull requests cannot be accepted here — please report issues instead.

## License

MIT
