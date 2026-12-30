// ABOUTME: The script of the request tab: holds the request, and tells the extension each change of it.
// ABOUTME: The parts of the tab are in request/, and the answer is in answer/.

import { METHODS, type KeyValue, type Method, type RequestDef } from "../core/types";
import { joinUrl, mergeFromUrl, splitUrl } from "../core/urlParams";
import type { Place, RequestPageMessage, ToRequestPage } from "../ui/messages";
import { AnswerView } from "./answer/answerView";
import { el, h, hasMod, host, MOD, tabList } from "./dom";
import { AuthPane } from "./request/authPane";
import { BodyPane } from "./request/bodyPane";
import type { Editor } from "./request/editor";
import { HeadersPane } from "./request/headersPane";
import { NameLine } from "./request/nameLine";
import { RowsTable } from "./request/rowsTable";
import { SettingsPane } from "./request/settingsPane";
import { Split } from "./request/split";
import { Variables } from "./variableField";

const post = (message: RequestPageMessage): void => host.postMessage(message);

const variables = new Variables();
const editor: Editor = {
  // Nothing can be typed before the first "load" fills it in.
  request: undefined as unknown as RequestDef,
  variables,
  changed: () => {
    nameLine.state = "Saving…";
    paint();
    post({ type: "change", request: editor.request });
  },
};
/** The button becomes Cancel at once. The second half of a double-click must not press that. */
const DOUBLE_CLICK = 400;
const view = { beside: false, wrap: true };
let isSending = false;
let sentAt = 0;

const method = el<HTMLSelectElement>("method");
method.append(...METHODS.map((one) => h("option", { class: `m-${one}` }, one)));
const url = el<HTMLInputElement>("url");
const sendButton = el<HTMLButtonElement>("send");
const paintUrl = variables.field(url).paint;

const nameLine = new NameLine(
  (name) => post({ type: "rename", name }),
  (target) => post({ type: "codegen", request: editor.request, target })
);
const params = new RowsTable(el("params"), el<HTMLButtonElement>("params-bulk"), "param", variables, () => {
  showUrl();
  editor.changed();
});
const headers = new HeadersPane(editor);
const auth = new AuthPane(editor);
const body = new BodyPane(editor);
const settings = new SettingsPane(editor);
const split = new Split((beside) => {
  view.beside = beside;
  post({ type: "view", view });
});
const answer = new AnswerView(el("answer"), split.corner, {
  copy: (text) => post({ type: "copyResponse", text }),
  save: () => post({ type: "saveResponse" }),
  wrap: (wrap) => {
    view.wrap = wrap;
    post({ type: "view", view });
  },
});
const selectTab = tabList(el("reqTabs"), (name) => {
  document.querySelectorAll<HTMLElement>(".pane").forEach((pane) => (pane.hidden = pane.id !== `pane-${name}`));
  el("reqScroll").scrollTop = 0;
});
selectTab("params");

/**
 * The rows and the address before somebody types in it. Each key press is compared with them, because
 * on the way from one name to another there is none, and then nothing tells whose description it was.
 */
let beforeTyping: { rows: KeyValue[]; inUrl: KeyValue[] } = { rows: [], inUrl: [] };
function startTyping(): void {
  beforeTyping = { rows: [...(editor.request?.params ?? [])], inUrl: splitUrl(url.value).params };
}

function showUrl(): void {
  url.value = joinUrl(editor.request.url, editor.request.params);
  paintUrl();
}

const inUse = (rows: KeyValue[]): number => rows.filter((row) => row.enabled && row.key.trim() !== "").length;

/** What the tabs say about what is in them, and what depends on more than one of them. */
function paint(): void {
  const { request } = editor;
  method.value = request.method;
  method.className = `mono m-${request.method}`;
  const unknown = variables.unknownIn(url.value);
  el("url-note").textContent = unknown.length > 0 ? `No value for: ${unknown.join(", ")}` : "";
  const dot = (): HTMLElement => h("span", { class: "dot", title: "In use" }, h("span", { class: "visually-hidden" }, "in use"));
  const count = (rows: KeyValue[]): HTMLElement | "" =>
    inUse(rows) > 0 ? h("span", { class: "count" }, String(inUse(rows))) : "";
  el("mark-params").replaceChildren(count(request.params));
  el("mark-headers").replaceChildren(count(request.headers));
  el("mark-auth").replaceChildren(request.auth.kind === "none" ? "" : dot());
  el("mark-body").replaceChildren(request.body.mode === "none" ? "" : dot());
  el("mark-settings").replaceChildren(request.settings ? dot() : "");
  headers.paint();
  body.paint();
}

function setPlace(place: Place): void {
  nameLine.place = place;
  variables.set(place.collection, place.variables);
}

function load(request: RequestDef): void {
  editor.request = request;
  showUrl();
  startTyping();
  params.show(request.params);
  [headers, auth, body, settings].forEach((part) => part.load());
  paint();
}

function setSending(on: boolean): void {
  isSending = on;
  sendButton.textContent = on ? "Cancel" : "Send";
  sendButton.className = on ? "stop" : "primary";
  sendButton.title = on ? "Stop waiting for the answer" : `Send the request (${MOD}+Enter)`;
  el("progress").hidden = !on;
}

function send(): void {
  if (editor.request && !isSending) {
    setSending(true);
    sentAt = Date.now();
    post({ type: "send", request: editor.request });
  }
}

/** In a low tab, request and answer scroll together, and the answer can be out of sight. */
function showAnswer(): void {
  const both = el("split");
  both.scrollTop = both.scrollHeight;
}

const quoted = (names: string[]): string => names.map((name) => `{{${name}}}`).join(", ");

function receive(message: ToRequestPage): void {
  switch (message.type) {
    case "load":
      Object.assign(view, message.view);
      split.beside = view.beside;
      answer.wrap(view.wrap);
      settings.defaultTimeout = message.timeoutMs;
      setPlace(message.place);
      return load(message.request);
    case "place":
      setPlace(message.place);
      return paint();
    case "saved":
      nameLine.state = message.isSaved ? "Saved" : "Not saved";
      return;
    case "pending":
      setSending(true);
      return answer.wait();
    case "response": {
      setSending(false);
      const { response, missing } = message;
      showAnswer();
      const unknown = missing.length > 0 ? `Sent as it is, because it is not defined: ${quoted(missing)}.` : "";
      return answer.show(response, [unknown, response.notice].filter(Boolean).join(" "));
    }
    case "failed":
      setSending(false);
      showAnswer();
      return answer.fail(message.message);
  }
}

method.addEventListener("change", () => {
  editor.request.method = method.value as Method;
  editor.changed();
});
url.addEventListener("focus", startTyping);
url.addEventListener("input", () => {
  const { base, params: typed } = splitUrl(url.value);
  editor.request.url = base;
  editor.request.params = mergeFromUrl(beforeTyping.rows, typed, beforeTyping.inUrl);
  params.show(editor.request.params);
  editor.changed();
});
url.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !hasMod(event) && !event.isComposing) {
    event.preventDefault();
    send();
  }
});
window.addEventListener("keydown", (event) => {
  if (hasMod(event) && event.key === "Enter") {
    event.preventDefault();
    send();
  }
});
sendButton.addEventListener("click", () => {
  if (!isSending) {
    send();
  } else if (Date.now() - sentAt > DOUBLE_CLICK) {
    post({ type: "cancel" });
  }
});
el("vars").addEventListener("click", () => post({ type: "variables" }));
window.addEventListener("message", ({ data }) => receive(data as ToRequestPage));

setSending(false);
answer.empty();
post({ type: "ready" });
