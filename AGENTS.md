# CLAUDE.md

## What this is

Postbox is a VS Code extension (publisher `thedevlabs-io`) that provides an API
client inside the editor: spaces of requests, variables with `{{substitution}}`,
call history, JSON import/export, and code generation. The defining constraint is
that **secret values never leave the OS keychain** — not into the extension's own
files, not into exports, not into history, not into generated snippets.

## Architecture

Bundled by esbuild into a single CJS file. Tests live in `test/`, never beside
the source. Layers, strictly one-directional — `core/` knows nothing about the
others, and only `ui/`, `commands/`, `storage/` and `pipeline/` import `vscode`:

```
src/
  core/       pure logic, no vscode import — unit-tested from test/
    types.ts        the data model + empty-value constructors
    vars.ts         {{name}} substitution, scope precedence, secret masking
    redact.ts       writes {{name}} for a secret in text that we did not write
    urlParams.ts    the query of an address <-> the rows of the table, and how a row is sent
    request.ts      RequestDef + scope -> a concrete call (buildRequest/buildPair)
    send.ts         performs a built request with a timeout, and follows redirects
    redirect.ts     the next call of a redirect; no credential reaches another host
    codegen.ts      curl / fetch / axios rendering
    portability.ts  export/import, defensively parsed
    replay.ts       rebuilds a request from a recorded call
    naming.ts       names a request after its URL until someone names it
    variableEdits.ts merges the edits of a Variables tab into what is saved by now
    olderVersion.ts takes over what a window that still runs version 0.2.0 saves
  storage/
    atomicFile.ts   one text file that is only replaced as a whole
    sharedFile.ts   one JSON file that every window reads and writes, with a backup beside it
    secrets.ts      the values of secret variables in SecretStorage, with a backup of each
    store.ts        workspace.json + history.json in globalStorage
  ui/
    webview.ts            shared page options, font addresses, nonce/CSP/JSON embedding
    theme.ts              the colours for light, dark and high contrast, and the fonts
    style.ts              shared stylesheet: type, controls, tables
    script.ts             shared browser-side helpers: toggle switch, JSON colouring
    spacesTree.ts         the Spaces sidebar
    historyTree.ts        the History sidebar
    requestPanel.ts       request tab lifecycle and message routing
    requestPanelHtml.ts   its markup/styles/script
    variablesPanel.ts     the Variables tab
    variablesPanelHtml.ts its markup/styles/script
    historyView.ts        read-only view of one recorded call
    historyViewHtml.ts    its markup/styles/script
    failure.ts            error messages; a damaged file opens from its message
  commands/     one file per group: spaces, requestTabs, variables, copy, portability, history, welcome
  pipeline/
    run.ts        build -> send -> record redacted history -> hand response to the panel
  extension.ts    activation only: wires store, trees and commands together
```

Keep files small and single-purpose. Webview markup belongs in its own
`*Html.ts` module, never inline in the file that owns the panel's behaviour.

### The secret rule — this is the point of the product

A secret value may exist in exactly two places: `SecretStorage`, and the
`live` half of the pair returned by `buildPair`. **Everything persisted,
exported, copied or shown must come from the `safe` half.**

`buildPair` builds the request *twice* — once for real, once against a scope
where each secret resolves to its own `{{name}}`. This is deliberate and must not
be "simplified" into searching the finished request for secret values: percent
encoding, form encoding and base64 (Basic auth) all hide the raw value from any
such search, which is exactly how the first version leaked.

Data we did not construct (response bodies, headers and error messages) is
scrubbed with `redactor`. A server can send a value back encoded for an address,
for JSON or as base64, so `redact.ts` compares text and value without their
encodings. It also finds the host of a secret address.

A credential that was typed in without a variable is no secret value to the code,
so `buildExport` leaves it out by its place: the Auth fields and the headers in
`CREDENTIAL_HEADERS`.

`store.setVariables` is the only writer of secret values, and it blanks them in
the JSON it persists.

### Windows that still run version 0.2.0

Version 0.2.0 loads the file once and writes its whole memory over it with every
key. A window that was open during the update goes on like that until it is
reloaded, and it can also be opened after this version has saved.

- What this version saved last is in `*.backup.json` too, which 0.2.0 does not
  know. When 0.2.0 wrote the file, `takeOver` adds its edits to the backup.
- An edit differs from what that window had before. `marks` and `held` in
  `workspace.json` tell what it had, because 0.2.0 carries them along.
- Only the line break at the end tells who wrote a file. Keep it.
- Its Variables tab saves every secret of the scope as it was when the tab was
  opened, and removes the value of a variable that was no secret then. So each
  secret has a backup in the keychain too, with the marks of its former values.

`olderVersion.ts`, `marks`, `held` and the backups of the secrets can go once
nobody runs 0.2.0 any more.

## The look of the panels

**The owner decided (December 2026) that the panels follow The Dev Labs look, the
colours and controls of the logo and of thedevlabs.io, and not the editor's theme.**
Don't turn this back into theme colours.

- Every colour is a token in `theme.ts`. The other files only name tokens.
  `test/style.test.ts` checks this, and the contrast of each pair (WCAG AA).
- **Light or dark follows the kind of the active theme**, from the class that VS Code
  puts on `<body>`, live. Never the setting of the OS.
- **High contrast keeps VS Code's own colours**, with visible borders. That is for
  access.
- One orange button per page, for its main action: Send, Save or Run again. The text on
  it is `#0e0e10`, never white. Every other button is quiet.
- Other hues only where they mean something: an outcome, an HTTP method, a kind of JSON
  value. An outcome never depends on the colour alone: it has a word or an icon too.
- **A masked value is a password field**, so its mask depends on no font and no CSS.
  Nothing shows while a font loads or the theme changes.
- The Preview of a response is somebody else's page. Don't style it. The frame inherits
  the policy of the page, so whatever the page is allowed, `PREVIEW_POLICY` takes back.
- The fonts are Geist and Geist Mono, from the `@fontsource-variable` development
  packages. `npm run fonts`, a part of the build, puts them and their licence in
  `dist/fonts`. That folder is the only one that a page may read.
- The icon is `media/logo.svg`, drawn as paths. After a change, `npm run icon` writes
  `media/icon.png` (macOS only). `media/activity.svg` is the same shape in one colour.
- The sidebar, menus, dialogs and the list of a dropdown belong to VS Code or to the OS.
  Never write to the user's settings to colour them.

## Conventions specific to this repo

- Source files start with a 2-line `ABOUTME:` comment.
- **No runtime dependencies** — only dev tooling. Node's `fetch` does the HTTP.
- `package.json` has one `overrides` entry: `@vscode/vsce` gets minimatch 11, because
  minimatch 10 has a known vulnerability without a fix. Remove the entry once vsce
  itself asks for version 11. The development tools need Node 22 or later.
- Comments earn their place: a non-obvious *why*, an invariant, or a boundary.
  No narration of what the next line does.
- `npm run lint` (type-aware ESLint) and `npm test` must pass;
  `vscode:prepublish` runs both before building.
- `dist/extension.js` is the shipped artifact; rebuild before packaging. **F5**
  launches an Extension Development Host, `npm run package` writes the `.vsix`.
- **The repo is public.** Everybody can read the files, commits and pull requests: no
  real secrets, personal addresses, local paths or names of private repos, and only
  invented data in tests and screenshots.
- The README is also the Marketplace page. `vsce` turns its relative links into links to
  this repo, because `package.json` names it.

## User Preference

- never commit to main — always build first (`npm run build`), verify the extension works,
  then push feature branch and create a PR.
- always review changes before committing with sub agent out of the context agent for skeptical eyes.
- push back on requests that are not in the scope of the extension, or that are not aligned with the
  purpose of the extension.
- document all changes with a clear description of the change, the reason for the change,
  and the impact of the change. Maintain a changelog for all changes made to the extension.
