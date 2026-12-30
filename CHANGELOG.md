# Changelog

All notable changes to Postbox are documented here. This project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.4.0] - 2026-12-30

### Added

- **The request tab has the layout of the API clients you know.** One bar with the method,
  the address and Send. Under it the tabs Params, Authorization, Headers, Body and
  Settings, and the response below the request.
  - **Why:** people had to learn where things are. Now they are where you look first.
  - **Impact:** nothing you could do before is gone. The response was beside the request;
    a button puts it there again, and Postbox remembers that.
- **Variables are coloured in the address and in the fields.** Point at one to see its scope
  and value. This replaces the row of chips. The value of a secret is never shown.
- **Descriptions** for params, headers and form fields. They are for people, and are never
  sent.
- **Bulk Edit** for the same tables, as lines of `key:value`.
- **Settings per request:** timeout, follow redirects, and how many of them. Without a
  change, a request behaves as before.
- **Cancel** a call that is on its way. The history records it as cancelled.
- **The response** has line numbers, folding, a search, a choice of the type, a tab with
  the cookies that it sets, and a button that saves the whole body to a file. The value of a
  secret variable is written as its `{{name}}` in that file.
  - The buttons that copy the body or the headers do the same now.
- **The headers that are added by themselves** can be shown.
- **In the sidebar:** a filter, copies of requests and collections, calls grouped by day,
  and a way to delete one call from the history.

### Changed

- **Spaces are called collections now**, because that is the word most people know. Only
  the word changed: your data, your export files and the ids of the commands are as before.
- **One view in the sidebar** has the collections and the history, in place of two trees.
- **An HTML response shows its source first.** The preview is one click away.
- **Text is lighter**, as on our sites. Only the titles of pages are bold.
- **The panels have The Dev Labs look.** The request tab, the Variables tab and the
  view of a recorded call now have the colours, buttons and fonts of our logo and of
  [thedevlabs.io](https://www.thedevlabs.io), in place of those of your editor theme.
  - **Why:** the panels looked different in every theme, and in some of them a status or
    a hint was hard to read. Now each colour is checked for contrast, in light and dark.
  - **Impact:** light or dark still follows your VS Code theme, at once when you change
    it. A high-contrast theme keeps VS Code's own colours. Your requests, variables and
    history stay as they are, and nothing about how secrets are kept has changed.
- **One orange button per page**: Send, Save or Run again.
- **The methods are easier to tell apart.** PUT and PATCH had the same colour.
- **"Run again" stays in sight** while you scroll through a recorded call.
- **The panels reduce motion** when VS Code's own setting asks for it, not only when the
  system does.
- **New icon**, flat and sharper: 256 pixels instead of 128.

### Fixed

- **A secret without a value is no longer sent as an empty text.** In VS Code in a browser,
  the values of secrets can belong to that one browser. The call is not sent now, and
  Postbox says which secret to enter again.
  - **Impact:** saving other variables no longer touches what is left of such a secret.
- **The pages fit into narrow and low windows.** Nothing is cut off from 280 pixels on, or
  170 in the sidebar.
- **Nothing gets lost in some rare cases.** A second variable with the name of a
  secret no longer deletes its value, Beautify keeps all digits of a long number, and
  Postbox starts at once also when the secret storage first asks for a password.
- **The dialogs for a new file start in your folder**, and not at the root of the disk.

### Security

- **More forms of a secret are found in what a server sends back**, before it is stored: the
  path of an address that is a secret, such as a webhook, HTML and UTF-16 text, and a
  secret on the border where a long response is cut.
- **The tools that build Postbox no longer have known vulnerabilities.**
  `npm audit` reported 29 packages (1 critical, 15 high, 13 moderate) and now
  reports none.
  - **Why:** all of them were development tools: the packager, the bundler and
    the linter. Postbox has no runtime dependencies, so none of that code was ever
    in the extension. **Earlier versions did not expose you to them.**
  - **Impact:** Postbox works as before. The new bundler writes the same code in a
    slightly different form.

### Internal

- The scripts of the pages are TypeScript modules in `src/page` now, bundled into
  `dist/page`. That folder also has the fonts Geist and Geist Mono, so nothing is
  downloaded. The pages may read only that folder. The preview of a response can't use it.
- New tests open the pages in an installed Chrome, in many sizes.
- `package.json` names the repo, which is public now.
- `@vscode/vsce` 3 to 4, which asks for Node 22 or later, `esbuild` 0.20 to 0.28,
  `typescript-eslint` 8.66 to 8.79, and the affected indirect packages to their
  fixed versions. The development install went from 416 to 275 locked packages.
- An `overrides` entry gives `@vscode/vsce` minimatch 11, because its newest
  release still asks for version 10, which has no fix. It selects the same files
  for the package.

## [0.3.0] - 2026-12-28

Reload every VS Code window that is still open after the update. Until then it
runs version 0.2.0 and does not show what you save in a new window. It no longer
overwrites that: what you change in the old window is added. A request that you
change in both windows is kept twice, and the second one has "(old window)"
behind its name. What you delete in an old window comes back.

### Fixed

- **Two windows no longer overwrite each other.** With Postbox open in two
  VS Code windows, what one had saved was gone as soon as the other one saved.
  Now everything stays, and each window shows what the other one changes. An open
  Variables tab does so too, and keeps what you typed there and have not saved yet.
- **A tab that you move to its own window keeps your changes.** It showed the
  request as it was when you opened it, and the next key saved that old version.
- **A damaged file is never written over.** If Postbox can't read the file with
  your requests, it tells you where the file is and leaves it as it is. Before,
  it started empty and replaced the file. A crash while saving can no longer
  damage it either.
- **A file that disappears comes back.** Postbox keeps a backup of your requests
  and your history beside the files, and restores what it saved last.
- **Variables that can't be saved say so**, and stay in the tab as unsaved
  changes. Before, a failed save looked like a good one.
- **The variables icon of another space keeps what you typed.** An open Variables
  tab dropped your unsaved changes without a word. Now it saves them first.
- **A key no longer follows a redirect to a stranger.** `X-API-Key` and most other
  headers went along to any host that a server named, and sometimes the body. For
  another host, another port, or http after https, Postbox now leaves out every
  header that is named like a credential, and every header or body that holds a
  secret variable or what you typed in the Auth tab. The answer says what was not
  sent. From http to https on the same host, everything goes along.
- **An export leaves out credentials that you typed in**, in the Auth tab or in an
  `Authorization`, `Proxy-Authorization`, `Cookie` or `X-API-Key` header, also
  beside a variable as in `{{prefix}}abc`. Only the values of secret variables
  stayed out, so a token that you typed was in the file. The message now names the
  requests that lost one, and says what to look for before you commit the file. If
  you have shared an export, look into it for a token.
- **A failed call says why**, for example "connect ECONNREFUSED 127.0.0.1:3000".
  It always said "fetch failed".
- **A base address can be a secret.** Every call with one said that the URL
  isn't valid.
- **A secret that a server sends back in another form stays out of the history**:
  inside Basic auth, as base64, or encoded for an address, a form or JSON. So does a
  token that an error or the status text quotes, as in "401 Bad token abc". Postbox
  writes `{{name}}` there now. Older entries stay as they are: "Clear history" removes
  them for good once you have reloaded every window.
- **A pasted address arrives as it is.** `%20` in the query was encoded once more, so
  the server searched for "two%20words" instead of "two words".
- **Basic auth with a secret password works in a copied snippet**, and in a request
  that you recreate from the history. The `{{name}}` was hidden in base64, where
  nobody could fill it in.
- **Copied snippets and the history show `{{name}}` in a URL**, not
  `%7B%7Bname%7D%7D`.
- **Run again shows the response** when the tab of the request was closed. A call
  whose tab you close before the answer is in the history too.
- **Cancel keeps your tabs.** Asking to delete a space closed the tabs of its
  requests before you answered.
- **The links for help open.** They led to a page that only we can see.

### Changed

- **Native in every theme.** Filled buttons take the theme's button border, so
  Copy as, Variables, Send and Run again stay visible in Dark Modern and in
  high-contrast themes. High-contrast themes also outline the pressed view
  button, checked toggles and the control under the pointer.
- **Clearer response states.** A progress bar shows while a call is in flight.
  The view switcher and Copy appear only once there is a response. A failed call
  shows as an error block with the reason.
- **Readable sizes.** Response and body sizes read as B, KB or MB.
- **Shortcut hints match your platform:** Cmd on macOS, Ctrl elsewhere.
- **Marketplace listing.** Listed under Testing as well as Other, with more
  search keywords, a gallery banner, and a README for first-time users.

## [0.2.0] - 2026-09-08

### Added

- **First-run welcome.** A single modal on first activation says what to set
  up (a space per project, then a request inside it) and offers to create the
  space straight away. It replaces the seeded "My API" example space.
- **Requests name themselves.** New request no longer asks for a name. It opens
  as "Untitled" and takes its name from the URL path as you type, for example
  `/v1/users/{{id}}`. Rename it from the sidebar and your name sticks.
- **New request with no spaces** creates the space first instead of stopping
  with a message.

### Removed

- The first-run "My API" example space. The welcome flow and the sidebar's
  "Create a space" link cover the empty state.

### Changed

- **Request tab layout.** The address bar wraps instead of squashing the URL:
  method, URL and Send stay together, and the secondary actions drop to their own
  line when the tab is narrow. Below 640px the request and response panes stack
  vertically, and the resize gutter turns horizontal to match.
- **Keyboard send.** `Ctrl+Enter` / `Cmd+Enter` anywhere in the tab, or `Enter`
  in the URL field, sends the request. The Send button reads "Sending…" and is
  disabled until the response or failure arrives.
- **Typing lists straight through.** `Enter` in the last value cell of params,
  headers, form fields or variables starts a new row.
- **Variables tab.** Save is disabled until something changes; the empty state
  offers an "Add the first variable" button; the toolbar wraps on narrow tabs.
- **History view.** Method colour, status and timing on their own lines, JSON
  bodies syntax-coloured, sections spaced consistently.
- **Shared controls.** One 28px control height, larger toggle switches with a
  bigger hit area, consistent 16px panel padding, readable max widths on forms
  and hints, and `prefers-reduced-motion` respected.

## [0.1.0] — 2026-08-07

First release.

### Added

- **Spaces and requests.** A sidebar tree groups requests into spaces. Requests
  open in their own tab with a method/URL bar, and params, headers, body
  (JSON/text/form) and auth editors.
- **Variables with `{{substitution}}`**, resolved space-first then global, so a
  space can override a shared default. Undefined names are passed through
  untouched and reported after the call rather than silently blanked.
- **Auth helpers** — Bearer, Basic and API-key-header, so an `Authorization`
  value doesn't have to be hand-assembled.
- **History** of every call — request, response, status, timing and size — with
  a read-only view per entry. Capped by `postbox.history.maxEntries`.
- **Export / import** of spaces, requests and variable names as JSON.
- **Copy as code** — curl, fetch or axios.

### Security posture

- **Secret variables live in `SecretStorage`** (the OS credential store) and are
  blank in every file Postbox writes.
- **Exports carry variable names, never secret values**, so the file is safe to
  commit; import reports which secrets need filling in.
- **History records `{{token}}`, not the token** — resolved secret values are
  written back to their variable name before an entry is stored.
- **Generated snippets carry placeholders**, so pasting a curl command into a
  ticket doesn't paste a live credential.
- Nothing is written into the workspace folder; storage is the extension's own
  global storage.
- **Known limit:** response bodies are stored by default and may themselves
  contain tokens, which Postbox cannot recognise. Turn off
  `postbox.history.storeResponseBodies` to keep only status, timing and headers.

### Internal

- No runtime dependencies — Node's `fetch` performs the HTTP.
- Type-aware ESLint and a `node:test` suite over the pure modules
  (variables, request building, export/import, codegen).
