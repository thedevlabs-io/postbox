# CLAUDE.md

## What this is

Dispatch is a VS Code extension (publisher `thedevlabs-io`) that provides an API
client inside the editor: spaces of requests, variables with `{{substitution}}`,
call history, JSON import/export, and code generation. The defining constraint is
that **secret values never leave the OS keychain** — not into the extension's own
files, not into exports, not into history, not into generated snippets.

## Architecture

Source in `src/`, bundled by esbuild into a single CJS file. Pure modules have no
`vscode` import so `npm test` can bundle and run them under `node:test`.

- **`types.ts`** — the data model (`Space`, `RequestDef`, `Variable`,
  `HistoryEntry`) plus empty-value constructors. Pure.
- **`vars.ts`** — `{{name}}` substitution, the space-over-global precedence rule,
  and `redactSecrets`, which writes resolved secret values back out as `{{key}}`.
  Pure.
- **`http.ts`** — `buildRequest` turns a `RequestDef` + scope into a concrete
  call (params, auth headers, body encoding); `redactBuilt` produces the copy
  that is safe to store; `send` performs it with a timeout. `buildRequest` is
  pure and is where the wire format is tested.
- **`portability.ts`** — export/import. `buildExport` strips secret values;
  `parseImport` is defensive because the file may be hand-edited. Pure.
- **`codegen.ts`** — curl/fetch/axios rendering. Always fed the *redacted*
  request. Pure.
- **`store.ts`** — persistence. Spaces/requests in `workspace.json` and calls in
  `history.json`, both under `context.globalStorageUri`; secret values in
  `context.secrets`. Fires `onDidChange` for the trees.
- **`tree.ts`** — the two sidebar providers (spaces + history).
- **`panel.ts`** — the request webview (one per request) and the read-only
  history view. All HTML/CSS/JS inline, strict CSP with a per-render nonce.
- **`extension.ts`** — activation, commands, and the send pipeline: build →
  send → record redacted history → hand the response to the panel.

### The secret rule — this is the point of the product

A secret value may exist in exactly two places: `SecretStorage`, and the
in-flight request object built by `buildRequest`. **Anything that gets persisted,
exported, copied or displayed must go through `redactBuilt` / `buildExport`
first.** When adding a feature that touches a request, ask where the value ends
up; if the answer is "a file, the clipboard, or a webview", it must be redacted.

`store.setVariables` is the only writer of secret values, and it blanks them in
the JSON it persists.

## Conventions specific to this repo

- Source files start with a 2-line `ABOUTME:` comment.
- **No runtime dependencies** — only dev tooling. Node's `fetch` does the HTTP.
- Comments earn their place: a non-obvious *why*, an invariant, or a boundary.
  No narration of what the next line does.
- `npm run lint` (type-aware ESLint) and `npm test` must pass;
  `vscode:prepublish` runs both before building.
- `dist/extension.js` is the shipped artifact; rebuild before packaging.

## User Preference

- never commit to main — always build first (`npm run build`), verify the extension works,
  then push feature branch and create a PR.
- always review changes before committing with sub agent out of the context agent for skeptical eyes.
- push back on requests that are not in the scope of the extension, or that are not aligned with the
  purpose of the extension.
- document all changes with a clear description of the change, the reason for the change,
  and the impact of the change. Maintain a changelog for all changes made to the extension.
