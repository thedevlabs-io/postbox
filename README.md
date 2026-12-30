# Postbox

An API client that lives in your editor. Group requests into **collections**, share
values with **variables**, keep a **history** of every call, and export the
whole thing as JSON **without your API keys riding along**.

Secret variables stay in VS Code's secret storage, which is your operating system's
keychain on a desktop. Exports, history and generated code snippets carry the variable
*name*, never the value.

## Features

- **Collections.** Group requests that share a base URL and variables, for example
  `Billing API`, `Internal` and `Staging`. Earlier versions called them spaces.
- **Requests.** Every HTTP method, query params, headers, and JSON, text or
  form bodies. Each row can have a description, and each request its own timeout and
  rule for redirects.
- **Authorization.** Bearer token, Basic auth, or an API key header, so you never
  assemble an `Authorization` value by hand.
- **Variables.** Write `{{base}}/users` anywhere in a request. Values resolve
  from the request's collection first, then from globals, so a collection can override a
  shared default.
- **Secret variables.** Mark a variable secret and its value moves to
  VS Code's `SecretStorage`.
- **History.** Every call with its request, response, status, timing and size, grouped
  by day, and a one-click **Run again**.
- **Export and import.** A JSON file for your team, without the values of your
  secrets. Export one collection from its menu, or all of them from the **...** menu
  of the view.
- **Copy as code.** cURL, fetch or axios, ready to paste into a ticket.
- **Made to be read.** The panels have The Dev Labs look, in light and dark, and
  follow the kind of your VS Code theme. In a high-contrast theme they use VS Code's
  own colours.

## Getting started

1. Install **Postbox** from the
   [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=thedevlabs-io.postbox).
2. Open the **Postbox** view in the Activity Bar.
3. Press **New** to create a collection, then add a request to it with the **+** button
   on the collection.
4. Type an address and press **Send**.

To add variables, right-click a collection and pick **Edit variables**, press
**Variables** in a request, or run **Postbox: Edit global variables** from the Command
Palette.

## The request tab

```
┌──────────────────────────────────────────────────────────────┐
│ Billing API / List users           Saved  [Variables] [Code] │
│ [GET ▾│ {{base}}/users?id={{userId}}               ] [ Send ]│
├──────────────────────────────────────────────────────────────┤
│ Params 2  Authorization •  Headers 1  Body  Settings         │
│                                                    Bulk Edit │
│  ☑ │ id    │ {{userId}} │ Who to look up                     │
│  ☑ │ page  │ 1          │                                    │
│    │ Key   │ Value      │ Description                        │
├──────────────────────── drag to resize ──────────────────────┤
│ Body  Headers 7  Cookies 1          200 OK · 143 ms · 1.2 KB │
│ [Pretty│Raw│Preview] [JSON ▾]              search copy save  │
│  1 ▾ {                                                       │
│  2 ▾   "users": [ … ]                                        │
└──────────────────────────────────────────────────────────────┘
```

- **The address and the params stay in step, both ways.** Type `?id=1` in the address
  and it appears as a row. Edit or tick a row and the address changes to match. Rows
  that are off are kept, and `{{placeholders}}` are never percent-encoded in front of
  you.
- **Variables are coloured where you type them.** Green means that one resolves. Red
  and underlined means that it has no value, so you see a typo before you send. Point at
  one to see its scope and value. A secret only says that it is one.
- **Tables** always end with an empty row. **Bulk Edit** shows the rows as lines of
  `key:value`, with `//` in front of one that is off.
- **Headers that are added by themselves** are behind the button that counts them.
- **The response is under the request**, with a divider you can drag. Double-click it to
  reset it. A button puts the two side by side, and Postbox remembers that. Another one
  gives the response the whole tab.
- **The body of a response** shows as Pretty, with colours, line numbers and folding, or
  as Raw. You can search in it, copy it, and save it to a file. **Preview** shows an HTML
  response in a sandboxed frame that blocks scripts, forms and everything from elsewhere.
- **Send becomes Cancel** while a call is on its way.

### Keyboard shortcuts

| Keys | Where | Action |
|---|---|---|
| `Ctrl+Enter` / `Cmd+Enter` | Request tab | Send the request |
| `Enter` | Address | Send the request |
| `Ctrl+F` / `Cmd+F` | Response | Search in the body |
| `Enter`, `Up`, `Down` | Table | Go to the next or the previous row |
| Arrow keys | Divider | Resize the request |
| `Ctrl+S` / `Cmd+S` | Variables tab | Save the variables |
| `Enter` | Sidebar | Open the request or the call |
| `F2` | Sidebar | Rename |
| `Delete` | Sidebar | Delete |
| `Shift+F10` | Sidebar | Open the menu of the row |

## Secrets

Mark a variable **secret** and its value goes to VS Code's `SecretStorage`:
Keychain on macOS, Credential Manager on Windows, and gnome-keyring or KWallet
on Linux. In a browser, VS Code can keep them for that one browser only. From then on:

- The value is **never written** to the extension's JSON files.
- **Exports carry the name and an empty value.** On import, Postbox tells you
  which secrets need a value. A credential typed straight into the Authorization tab, or
  into an `Authorization`, `Cookie` or `X-API-Key` header, is left out as well.
- **History stores `{{token}}`, not the token.** Before a call is recorded,
  each resolved secret value is written back as its variable name.
- **Copy as code** produces `{{placeholders}}` too, so a snippet in a ticket is
  not a live credential.
- **A response that you save to a file**, or copy with a button, has `{{token}}` where a
  server sent the value back.
- **A secret without a value is never sent.** Another computer or browser knows the
  variable but not its value. Postbox then says which one to enter again.
- **A redirect to another host** gets neither the value nor what you typed into
  the Authorization tab. The answer says what was left out.

Three limits to know about:

- **Everything else is exported as you typed it.** Postbox can't recognise a key
  in a param, a body, a description or a header of your own. Use a secret variable there, and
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
| `postbox.request.timeoutMs` | `30000` | How long to wait for a response, in milliseconds. A request can have its own |

## Help

Found a bug, or miss something? [Write to us](https://www.thedevlabs.io/contact/).
The source is [on GitHub](https://github.com/thedevlabs-io/postbox).

## License

MIT © thedevlabs-io

The panels use the fonts Geist and Geist Mono, © The Geist Project Authors, under the
SIL Open Font License 1.1. Its text comes with the extension.
