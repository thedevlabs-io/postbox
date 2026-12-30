// ABOUTME: Markup of the request tab: name, address bar, tabs of the request, and the answer.
// ABOUTME: Styles are in requestStyle.ts. The tables and fields are filled by src/page/request.

import { answerStyles } from "./answerStyle";
import { pageHtml } from "./pageHtml";
import { requestStyles } from "./requestStyle";
import type { PageAssets } from "./theme";
import { variableFieldStyles } from "./variableField";

const tab = (name: string, label: string, isOpen = false): string =>
  `<button role="tab" id="tab-${name}" data-tab="${name}" aria-controls="pane-${name}" aria-selected="${isOpen}">${label}<span class="mark" id="mark-${name}"></span></button>`;

const paneStart = (name: string, isOpen = false): string =>
  `<div class="pane" id="pane-${name}" role="tabpanel" aria-labelledby="tab-${name}"${isOpen ? "" : " hidden"}>`;

const field = (id: string, label: string, placeholder: string): string => /* html */ `
  <div class="form-row">
    <label for="${id}">${label}</label>
    <input class="mono" id="${id}" placeholder="${placeholder}" spellcheck="false" autocomplete="off">
  </div>`;

const setting = (id: string, label: string, hint: string, control: string): string => /* html */ `
  <div class="setting">
    <div><label for="${id}">${label}</label><p class="hint" id="${id}-hint">${hint}</p></div>
    ${control}
  </div>`;

const bulkEdit = (rows: string): string =>
  `<span class="spacer"></span><button class="quiet" id="${rows}-bulk"></button>`;

const body = /* html */ `
  <header class="name-line">
    <span class="crumb" id="collection"></span>
    <span class="muted" aria-hidden="true">/</span>
    <h1><button id="name" title="Rename"></button></h1>
    <input id="name-edit" aria-label="Name of the request" spellcheck="false" hidden>
    <span class="spacer"></span>
    <span class="hint" id="saved" role="status"></span>
    <button id="vars" title="Variables of this collection">Variables</button>
    <button id="code" aria-haspopup="menu" aria-expanded="false" aria-controls="code-menu" title="Copy this request as code">Code</button>
    <div class="menu" id="code-menu" role="menu" aria-label="Copy as" hidden>
      <button role="menuitem" data-target="curl">Copy as cURL</button>
      <button role="menuitem" data-target="fetch">Copy as JavaScript (fetch)</button>
      <button role="menuitem" data-target="axios">Copy as JavaScript (axios)</button>
    </div>
  </header>

  <div class="bar">
    <select class="mono" id="method" aria-label="HTTP method"></select>
    <input id="url" spellcheck="false" autocomplete="off" placeholder="Enter an address" aria-label="Address" aria-describedby="url-note">
    <button class="primary" id="send">Send</button>
  </div>
  <p class="visually-hidden" id="url-note"></p>

  <div class="split" id="split">
    <section class="col request" id="requestCol" aria-label="Request">
      <div class="tabs" id="reqTabs" role="tablist" aria-label="Request">
        ${tab("params", "Params", true)}
        ${tab("auth", "Authorization")}
        ${tab("headers", "Headers")}
        ${tab("body", "Body")}
        ${tab("settings", "Settings")}
      </div>
      <div class="scroll" id="reqScroll">
        ${paneStart("params", true)}
          <div class="pane-head"><h2>Query params</h2>${bulkEdit("params")}</div>
          <div class="rows" id="params"></div>
        </div>

        ${paneStart("auth")}
          <div class="auth">
            <div class="auth-type">
              <label for="authkind">Type</label>
              <select id="authkind">
                <option value="none">No auth</option>
                <option value="bearer">Bearer token</option>
                <option value="basic">Basic auth</option>
                <option value="apiKey">API key</option>
              </select>
              <p class="hint" id="auth-hint">The authorization header is made when you send the request.</p>
            </div>
            <div class="auth-fields">
              <div id="f-none"><p class="muted">This request uses no authorization.</p></div>
              <div id="f-bearer" hidden>${field("auth-token", "Token", "{{token}}")}</div>
              <div id="f-basic" hidden>${field("auth-user", "Username", "Username")}${field("auth-pass", "Password", "{{password}}")}</div>
              <div id="f-apiKey" hidden>${field("auth-header", "Key", "X-API-Key")}${field("auth-key", "Value", "{{api_key}}")}</div>
              <p class="hint" id="auth-secret" hidden>Use a secret variable here, such as <span class="mono">{{api_key}}</span>. Its value stays in VS Code's secret storage and out of exports.</p>
            </div>
          </div>
        </div>

        ${paneStart("headers")}
          <div class="pane-head"><h2>Headers</h2><button class="quiet" id="auto" aria-expanded="false" aria-controls="auto-rows"></button>${bulkEdit("headers")}</div>
          <div class="grid-frame" id="auto-rows" tabindex="0" role="group" aria-label="Headers that are added by themselves" hidden></div>
          <div class="rows" id="headers"></div>
        </div>

        ${paneStart("body")}
          <div class="pane-head" id="body-head">
            <div class="radios" role="radiogroup" aria-label="Body type">
              <label><input type="radio" name="bodymode" value="none"> none</label>
              <label><input type="radio" name="bodymode" value="form"> x-www-form-urlencoded</label>
              <label><input type="radio" name="bodymode" value="raw"> raw</label>
              <select id="rawtype" aria-label="Type of the raw body">
                <option value="json">JSON</option>
                <option value="text">Text</option>
              </select>
            </div>
            <span class="spacer"></span>
            <button class="quiet" id="format">Beautify</button>
            <button class="quiet" id="form-bulk"></button>
          </div>
          <p class="empty" id="body-none">This request has no body.</p>
          <div class="editor" id="body-editor" hidden>
            <textarea class="mono" id="body-text" spellcheck="false" aria-label="Request body" aria-describedby="body-note"></textarea>
            <div class="editor-foot hint"><span id="body-note"></span><span class="spacer"></span><span id="body-size"></span></div>
          </div>
          <div class="rows" id="form" hidden></div>
          <p class="hint" id="body-hint" hidden>GET and HEAD are sent without a body.</p>
        </div>

        ${paneStart("settings")}
          ${setting("set-timeout", "Request timeout", "How long to wait for the answer, in milliseconds.", '<input type="number" id="set-timeout" min="1" step="1000" aria-describedby="set-timeout-hint">')}
          ${setting("set-follow", "Follow redirects", "Go on to the address that a redirect names. Off shows the redirect itself.", '<span class="switch"><input type="checkbox" role="switch" id="set-follow" aria-describedby="set-follow-hint"><span class="slider"></span></span>')}
          ${setting("set-max", "Maximum number of redirects", "The call fails when the server redirects it more often.", '<input type="number" id="set-max" min="1" step="1" aria-describedby="set-max-hint">')}
        </div>
      </div>
    </section>

    <div class="gutter" id="gutter" role="separator" tabindex="0" aria-label="Size of the request"
         aria-valuemin="15" aria-valuemax="85" title="Drag to resize. Double-click to reset."></div>

    <section class="col response" aria-label="Response">
      <div class="progress" id="progress" hidden></div>
      <div class="answer" id="answer"></div>
    </section>
  </div>
`;

export function requestPanelHtml(assets: PageAssets): string {
  return pageHtml({
    assets,
    styles: variableFieldStyles + answerStyles + requestStyles,
    body,
    // The answer can be shown as a page in a sandboxed srcdoc iframe. It inherits this
    // policy and src/page/answer/preview.ts takes the fonts back, so the markup in it can
    // neither run a script nor fetch anything.
    policy: "; frame-src 'self'",
  });
}
