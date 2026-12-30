# Postbox

An API client that lives in your editor. Group requests into **spaces**, share
values with **variables**, keep a **history** of every call, and export the
whole thing as JSON **without your API keys riding along**.

Secret variables stay in your operating system's keychain. Exports, history and
generated code snippets carry the variable *name*, never the value.

## Features

- **Spaces.** Group requests that share a base URL and variables, for example
  `Billing API`, `Internal` and `Staging`.
- **Requests.** Every HTTP method, query params, headers, and JSON, text or
  form bodies.
- **Auth helpers.** Bearer, Basic, or an API key header, so you never assemble
  an `Authorization` value by hand.
- **Variables.** Write `{{base}}/users` anywhere in a request. Values resolve
  from the request's space first, then from globals, so a space can override a
  shared default.
- **Secrets in the keychain.** Mark a variable secret and its value moves to
  VS Code's `SecretStorage`.
- **History.** Every call with its request, response, status, timing and size,
  and a one-click **Run again**.
- **Export and import.** A JSON file for your team, without the values of your
  secrets. Export everything from the Spaces title bar, or one space from its
  right-click menu.
- **Copy as code.** curl, fetch or axios, ready to paste into a ticket.
- **Made to be read.** The panels have The Dev Labs look, in light and dark, and
  follow the kind of your VS Code theme. In a high-contrast theme they use VS Code's
  own colours.

## Getting started

1. Install **Postbox** from the
   [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=thedevlabs-io.postbox),
   or run `code --install-extension thedevlabs-io.postbox`.
2. Open the **Postbox** view in the Activity Bar.
3. Create a space, then add a request to it with the **+** button on the space.
4. Type a URL and press **Send**.

To add variables, click the variables icon on a space, or run
**Postbox: Edit global variables** from the Command Palette.

## The request tab

```
┌────────────────────────────────────────────────────────────┐
│ [GET ▾] {{base}}/users?id={{userId}}   Send  Copy as…  …   │
│ {{base}} {{userId}}          ← ✓ if defined, ✕ if not       │
├──────────────────────────┬─────────────────────────────────┤
│ Params│Headers│Body│Auth │ 200 OK · 143 ms · 1.2 KB        │
│                          │ Pretty│Raw│Preview│Headers      │
│  id   {{userId}}      ☑  │ {                               │
│  page 1               ☑  │   "users": [ … ]                │
└──────────────────────────┴─────────────────────────────────┘
                           ↑ drag to resize, double-click to reset
```

- **URL and params stay in step, both ways.** Type `?id=1` in the URL and it
  appears as a row. Edit or tick a row and the URL changes to match. Disabled
  rows are kept, and `{{placeholders}}` are never percent-encoded in front of
  you.
- **Variable chips** under the URL list every variable the request uses. A
  chip is green with a check mark when the variable resolves, and red with a cross
  when nothing defines it, so you see a typo before you send. The field with the typo is outlined too.
- **Split layout.** The request is on the left and the response on the right,
  with a divider you can drag. Double-click the divider to reset it, or click
  **Expand** to give the response the whole tab. In a narrow tab the two panes
  stack.
- **Response views.** Pretty (coloured JSON), Raw, Headers, and **Preview** for
  HTML responses. Preview renders in a sandboxed frame that blocks scripts,
  forms and remote assets.

### Keyboard shortcuts

| Keys | Where | Action |
|---|---|---|
| `Ctrl+Enter` / `Cmd+Enter` | Request tab | Send the request |
| `Enter` | URL field | Send the request |
| `Enter` | Last value cell of a table | Add a new row |
| `Ctrl+S` / `Cmd+S` | Variables tab | Save the variables |

## Secrets

Mark a variable **secret** and its value goes to VS Code's `SecretStorage`:
Keychain on macOS, Credential Manager on Windows, and gnome-keyring or KWallet
on Linux. From then on:

- The value is **never written** to the extension's JSON files.
- **Exports carry the name and an empty value.** On import, Postbox tells you
  which secrets need a value. A credential typed straight into the Auth tab, or
  into an `Authorization`, `Cookie` or `X-API-Key` header, is left out as well.
- **History stores `{{token}}`, not the token.** Before a call is recorded,
  each resolved secret value is written back as its variable name.
- **Copy as code** produces `{{placeholders}}` too, so a snippet in a ticket is
  not a live credential.
- **A redirect to another host** gets neither the value nor what you typed into
  the Auth tab. The answer says what was left out.

Three limits to know about:

- **Everything else is exported as you typed it.** Postbox can't recognise a key
  in a param, a body or a header of your own. Use a secret variable there, and
  the file is safe to commit.
- **Response bodies are stored in history by default**, and a response can
  contain a token that Postbox cannot recognise. Turn off
  `postbox.history.storeResponseBodies` to keep only status, timing and headers.
- On Linux without a keyring, VS Code falls back to a weaker local store. The
  rest of the extension works the same.

Postbox writes nothing into your workspace folder, so nothing lands in git by
accident.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `postbox.history.maxEntries` | `100` | Calls to keep before discarding the oldest |
| `postbox.history.storeResponseBodies` | `true` | Keep response bodies in history |
| `postbox.request.timeoutMs` | `30000` | How long to wait for a response, in milliseconds |

## Help

Found a bug, or miss something? [Write to us](https://www.thedevlabs.io/contact/).
The source is [on GitHub](https://github.com/thedevlabs-io/postbox).

## License

MIT © thedevlabs-io

The panels use the fonts Geist and Geist Mono, © The Geist Project Authors, under the
SIL Open Font License 1.1. Its text comes with the extension.
