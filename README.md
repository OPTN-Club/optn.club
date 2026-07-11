# ForzaOpenTuneFormatter

Website for formatting Forza Horizon tuning builds for open source sharing on reddit (r/ForzaOpenTunes)

## HTTP API

The Express server (`server.js`) exposes a small API alongside the SPA for tools that read tunes directly from the game files. The API reuses the exact same mangle / lz-string base64 encoding pipeline as the browser app — the encoder is bundled to `docs/api/fh6-encoder.cjs` during `npm run build` and required by the server at runtime.

A machine-readable OpenAPI 3.1 spec is served at [`GET /api/openapi.json`](https://optn.club/api/openapi.json). Point Postman, Insomnia, Stoplight, or any other OpenAPI-aware tool at that URL to auto-generate a client or explore the API interactively.

### `POST /api/formatter/forza/horizon6/:version/encode`

Available for **Forza Horizon 6 only** (currently `v1`). Accepts a JSON body matching the `FH6Setup` shape and returns the shareable URL segment.

**Query parameters**

| Name | Values | Default | Description |
| --- | --- | --- | --- |
| `unit` | `metric` \| `imperial` | `metric` | Prefix embedded in the encoded segment (`M:` or `I:`). |

You may also pass `unit` as a top-level field on the request body.

**Request body**

The JSON payload must match the FH6 default form shape exactly (same keys and types). Unknown keys, missing keys, and type mismatches are rejected with a structured 400.

**Successful response — `200 OK`**

```json
{
  "encoded": "M:N4Ig...%2F...%3D",
  "url": "https://optn.club/formatter/forza/horizon6/v1/M:N4Ig...%2F...%3D",
  "version": "v1"
}
```

The `+`, `/`, and `=` characters emitted by lz-string base64 are percent-encoded so the segment is safe to paste directly into a browser address bar — this matches exactly what vue-router produces in the SPA URL bar. The `M:` / `I:` prefix's colon is left unencoded (RFC 3986 pchar). The decode endpoint transparently accepts either the percent-encoded form or the raw base64.

**Error responses**

- `400 validation_failed` — body has unknown/missing keys or type mismatches. `issues` is an array of `{ path, reason }`.
- `400 invalid_unit` — `unit` was not `metric` or `imperial`.
- `404 unknown_version` — the `:version` path parameter is not a recognised FH6 formatter version.
- `405 method_not_allowed` — the endpoint is `POST`-only.
- `500 encoder_unavailable` — the CJS bundle at `docs/api/fh6-encoder.cjs` is missing (run `npm run build`).

**Example**

```bash
curl -X POST https://optn.club/api/formatter/forza/horizon6/v1/encode?unit=imperial \
  -H 'content-type: application/json' \
  --data-binary @my-tune.json
```

### `POST /api/formatter/forza/horizon6/:version/decode`

Reverse of `/encode`. Accepts an encoded URL segment (with or without the `M:` / `I:` unit prefix) and returns the reconstructed FH6 tune JSON. Mirrors the SPA's URL-reading behavior.

**Request body**

```json
{ "encoded": "M:N4Ig..." }
```

The `encoded` field is required. Accepts both the percent-encoded form emitted by `/encode` (e.g. `M:N4Ig...%2F...%3D`) and the raw lz-string base64 (`M:N4Ig...+.../.../=`). An empty string is legal and returns the default FH6 form. A value without a `M:` / `I:` prefix is treated as `Metric` (matches the SPA's fallback for pre-prefix URLs).

**Successful response — `200 OK`**

```json
{
  "tune": { "make": "Ford", "model": "GT", ...  },
  "version": "v1",
  "unit": "Metric"
}
```

**Error responses**

- `400 missing_encoded` — request body has no `encoded` string field.
- `400 decode_failed` — the string could not be decoded (invalid lz-string base64 that unpacks to non-JSON, wrong shape, etc.). No internal detail is leaked.
- `404 unknown_version` — the `:version` path parameter is not a recognised FH6 formatter version.
- `405 method_not_allowed` — the endpoint is `POST`-only.
- `500 encoder_unavailable` — the CJS bundle at `docs/api/fh6-encoder.cjs` is missing (run `npm run build`).

**Example**

```bash
curl -X POST https://optn.club/api/formatter/forza/horizon6/v1/decode \
  -H 'content-type: application/json' \
  -d '{"encoded":"M:N4Ig..."}'
```


## Links used in creating Tune Calculator

- [Diqque's Tuning Spreadsheet](https://onedrive.live.com/edit.aspx?cid=e7950f567151b185&page=view&resid=E7950F567151B185!358927&parId=E7950F567151B185!121&app=Excel&wacqt=search)
- [FHSusp Spreadsheet](https://docs.google.com/spreadsheets/d/17_guIkTx2tiS5JIQRB_lTjZeU8n9paEgl_2h7XT20ng/edit#gid=1664634996)
- [Forza Toolbox](https://docs.google.com/spreadsheets/d/13Rlir36-ODaF4v2qGUR7WwF5LPMFHnBiHfglNpCKIsc/edit#gid=797012139) - [Original](<https://docs.google.com/spreadsheets/d/1X-c0bLiuUN_QR5urpQs4fewS0B-iWydSHAjgMozkhJk/edit#gid=1023796684>) - [Originally Found Here](https://forums.forzamotorsport.net/t/ride-frequency-tuning-calculator/91481)
- [Suspension Calculator](https://docs.google.com/spreadsheets/d/1X-c0bLiuUN_QR5urpQs4fewS0B-iWydSHAjgMozkhJk/edit#gid=1023796684) - [Original](http://www.usrallyteam.com/content/tech/suspension_calculator.xls) - [Originally Found Here](http://www.tracktuned.com/feed/2016/11/27/overspring-spring-frequency)
- [Project Cars 2 Suspension Calculator](https://docs.google.com/spreadsheets/d/1TP7_in8cOQWwM3KeNcQ_mMW-DFIpDKNzNZXS-au4BXM/edit#gid=1812832385)
- [Forza Forums - Basic formula for spring rate?](https://forums.forzamotorsport.net/t/basic-formula-for-spring-rate/537503/9)
- [Suspension Secrets - Dampers](https://suspensionsecrets.co.uk/dampers/)
- [Hypercoils.com Spring Rate Calculator](https://www.hypercoils.com/spring-rate-calculator/)
- A huge resource: [OptimumG Tech Papers](https://optimumg.com/category/technical-papers/tech-tips/)

## TODO

- [x] Completely remove the brand and car lists. Instead add open text boxes so people type their car manually. This way you won't have to update the formatter every time they add content.
- [ ] Add a toggle to switch between FM8, Forza Horizon 5 and "other"(for previous games).
- [ ] New banner/picture to better represent both FM and FH (After FM comes out)

### Homepage

- [ ] Add a word that we support both the Horizon and Motorsport sides of the franchise.
- [ ] Add sections about video guides and the soon to be released Tuning Academy

### Tuning

- [ ] Add Suspension Geometry ![Suspension Geometry](todo_suspension_geometry.png)
  - [ ] Roll Center Height Offset (Low/High): Front and Rear
  - [ ] Anti-geometry Percent: Anti-dive (front) and Anti-dive (rear)
- [ ] Car-Specific Steering Wheel Tuning ![Car-Specific Steering Wheel Tuning](todo_steering_wheel.png)
  - [ ] Force Feedback Scale
  - [ ] Steering Lock Range

### Upgrades

- [ ] Ballast: Add ballast in increments of 2.5%, from 0% to 12.5% ![Ballast Upgrade](todo_ballast_upgrade.png)
