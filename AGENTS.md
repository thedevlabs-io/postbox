# CLAUDE.md

## What this is

Postbox is a VS Code extension (publisher `thedevlabs-io`) that provides an API
client inside the editor: collections of requests, variables with `{{substitution}}`,
call history, JSON import/export, and code generation. The defining constraint is
that **secret values never leave VS Code's secret storage** — not into the extension's
own files, not into exports, not into history, not into generated snippets.

**People see "collection", the code says "space".** Only labels say collection. Ids,
stored data, the export format and command ids keep `space`, or older versions and
older files would no longer fit.

## Architecture

esbuild makes one CJS file of the extension, and one script for each page. Tests live in
`test/`, never beside the source. Layers, strictly one-directional — `core/` knows
nothing about the others, and only `ui/`, `commands/`, `storage/` and `pipeline/`
import `vscode`:

```
src/
  core/       pure logic, no vscode import — unit-tested from test/, and used by the pages too
    types.ts        the data model + empty-value constructors
    vars.ts         {{name}} substitution, scope precedence, secret masking
    redact.ts       writes {{name}} for a secret in text that we did not write
    urlParams.ts    the query of an address <-> the rows of the table, and how a row is sent
    bulkEdit.ts     the rows of a table <-> lines of "key:value"; keeps descriptions
    request.ts      RequestDef + scope -> a concrete call (buildRequest/buildPair)
    autoHeaders.ts  the headers that a call gets without being typed
    send.ts         performs a built request with a timeout, and follows redirects
    redirect.ts     the next call of a redirect; no credential reaches another host
    bodyType.ts     the kind of an answer, and the name of a file with it
    pretty.ts       an answer as lines, with the kind of each piece and what folds
    cookies.ts      reads the cookies that an answer sets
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
  ui/         the extension's side of the pages
    webview.ts       shared page options, addresses of files, nonce/CSP/JSON embedding
    pageHtml.ts      the document around every page
    messages.ts      what the extension and its pages tell each other
    theme.ts         the colours for light, dark and high contrast, and the fonts
    style.ts         shared stylesheet: type, controls, tables
    answerStyle.ts, requestStyle.ts, variableField.ts   styles of parts
    icons.ts         the line icons
    *Html.ts         the markup of one page
    sidebarView.ts, requestPanel.ts, variablesPanel.ts, historyView.ts   lifecycle and messages
    failure.ts       error messages; a damaged file opens from its message
  page/       what runs in the browser: one entry file per page, no vscode import
    dom.ts           elements, icons, tabs, messages
    variableField.ts colours {{variables}} in a field, with a card on hover
    answer/          an answer: lines with folding and search, preview, tables
    request/         the parts of the request tab
    sidebar/         the tree, and its rows
  commands/     one file per group: sidebar, spaces, requestTabs, variables, copy, saveResponse, …
  pipeline/
    run.ts        build -> send -> record redacted history -> hand response to the panel
  extension.ts    activation only: wires store, sidebar and commands together
```

Keep files small and single-purpose. Markup belongs in `*Html.ts`, and what a page does
in `src/page`. A page sets data as text, never as markup: `innerHTML` is only for our own
icons. `test/style.test.ts` checks that.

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
encodings. It also finds the host and the path of a secret address, because in a webhook the
path is the credential.

A credential that was typed in without a variable is no secret value to the code,
so `buildExport` leaves it out by its place: the Auth fields and the headers in
`CREDENTIAL_HEADERS`.

`store.setVariables` is the only writer of secret values, and it blanks them in
the JSON it persists.

What a page may know:

- Only the Variables tab gets the value of a secret. `KnownVariable` has no field for one,
  so a request tab knows just that it is a secret. The sidebar gets no value at all.
- The request tab shows an answer as it came. The history, a saved file and whatever the
  copy buttons put on the clipboard go through `redactor`. Text that someone selects and
  copies does not.
- What someone types into the filter is not kept anywhere.

**A value can be missing.** On a desktop, `SecretStorage` is the keychain of the OS. In a
browser it can belong to that one browser. So a variable can be in `workspace.json`
while its value is not here. Such a call is not sent (`blankSecrets`), and a save must
not take an empty value for an edit: `Secrets.save` leaves the backup. Only a value that was
revoked and that an old window brought back is deleted.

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

Version 0.4.0 added two optional fields: `description` of a row, and `settings` of a
request. They are missing while they are empty, so that older files stay as they are.
Versions 0.2.0 and 0.3.0 carry them along. One thing can't be helped: when someone types in
the **address** in a window with an older version, it makes the params new, without
their descriptions. And a call that was deleted here can come back when a window with 0.2.0
records its next one, because that window still has it.

`olderVersion.ts`, `marks`, `held` and the backups of the secrets can go once
nobody runs 0.2.0 any more.

## The layout

**The owner decided (December 2026) that Postbox has the layout, the order and the common
terms of the API clients that people already know**, so that nobody has to learn it. Only
the arrangement: the look stays The Dev Labs, and no name, icon or text of another product
goes into the interface, the README or the Marketplace.

- No tab or button without a working function. There are no accounts, no sync, no scripts
  and no mock servers, and nothing hints at them.
- **Every page fits from 280 pixels on, and the sidebar from 170.** The page itself never
  scrolls sideways; a wide table or a row of tabs does. `test/fit.test.ts` measures that in an
  installed Chrome (or `CHROME_PATH`), and is skipped without one. `test/pages.test.ts` uses
  the pages there with real keys.
- Everything works with the keyboard. The sidebar is a tree with the keys of VS Code's own.
- No shortcut that a browser takes itself may be the only way to do something, because VS Code
  runs in a browser too.
- The menus of the sidebar are VS Code's own: a row names itself in `data-vscode-context`,
  and `webview/context` in `package.json` lists the commands.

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
- **Text is light:** 400 for all that is read, 500 for buttons, open tabs, labels, table
  heads and methods, 600 only for the title of a page. Never bold just to stand out.
- **A masked value is a password field**, so its mask depends on no font and no CSS.
  Nothing shows while a font loads or the theme changes.
- The Preview of a response is somebody else's page. Don't style it. The frame inherits
  the policy of the page, so whatever the page is allowed, `PREVIEW_POLICY` takes back.
- The fonts are Geist and Geist Mono, from the `@fontsource-variable` development
  packages. `npm run fonts`, a part of the build, puts them and their licence in
  `dist/page`, beside the scripts. That folder is the only one that a page may read.
- The icon is `media/logo.svg`, drawn as paths. After a change, `npm run icon` writes
  `media/icon.png` (macOS only). `media/activity.svg` is the same shape in one colour.
- Menus, dialogs, the title of the sidebar and the list of a dropdown belong to VS Code or to the OS.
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
- `dist/extension.js` and `dist/page` are the shipped artifacts; rebuild before packaging. **F5**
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
