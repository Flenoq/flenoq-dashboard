import { createServer as httpServer } from "node:http";
import { createServer as viteServer } from "vite";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

const candidates = [process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean);
let chromeBin;
for (const path of candidates) { try { await access(path); chromeBin = path; break; } catch {} }
if (!chromeBin) throw Error("Set CHROME_BIN to an installed Chrome/Chromium executable");
if (typeof WebSocket !== "function") throw Error("Node 22+ is required");

const tenant = "11111111-1111-1111-1111-111111111111";
const workspace = "22222222-2222-2222-2222-222222222222";
const requests = [];
const mutations = [];
const mock = httpServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  requests.push(path);
  if(req.method==="POST"){
    let body="";req.on("data",chunk=>body+=chunk);req.on("end",()=>{
      mutations.push({path,body:JSON.parse(body),csrf:req.headers["x-csrf-token"]});
      const payload = path.endsWith("/templates/compile")
        ? {subject:"Hola Ada",html:"<p>Hola Ada</p>",text:"Hola Ada"}
        : {id:"44444444-4444-4444-4444-444444444444",secret:"smoke-secret"};
      res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify(payload));
    });return;
  }
  const responses = {
    "/auth/options": { setup_stage: "complete", bootstrap_required: false, oidc: false },
    "/v1/me": { id: "33333333-3333-3333-3333-333333333333", local: true, email: "smoke@example.test" },
    "/auth/mfa": { local: true, enabled: false },
    "/v1/mcp/connections": [],
    "/v1/tenants": [{ id: tenant, name: "Smoke tenant", role: "owner" }],
    ["/v1/tenants/" + tenant + "/workspaces"]: [{ id: workspace, name: "Smoke workspace", state: "active" }],
  };
  const base = "/v1/tenants/" + tenant + "/workspaces/" + workspace;
  if(path===base+"/webhooks") responses[path]=[];
  if(path===base+"/automations") responses[path]={items:[],next_cursor:""};
  if(path===base+"/web-analytics/settings") responses[path]={enabled:false,identify_enabled:false,origins:[],excluded_paths:[],attribution:"last_touch",window_days:30,goals:[]};
  if(path===base+"/web-analytics/annotations") responses[path]=[];
  if(path===base+"/web-analytics/report") responses[path]={items:[],sessions:0,attribution:"last_touch",window_days:30};
  if(path===base+"/metrics/overview") responses[path]={from:"2026-01-01T00:00:00Z",to:"2026-01-31T00:00:00Z",messages:{total:0,accepted:0,failed:0,held:0,delivered:0,hard_bounce:0,complaint:0},contacts:0,campaigns:0,tracking:{observed_opens:0,observed_clicks:0},series:[]};
  if(path===base+"/campaigns") responses[path]={items:[],next_cursor:""};
  if(path===base+"/notifications") responses[path]=[];
  if(path===base+"/templates") responses[path]={items:[],next_cursor:""};
  if(path===base+"/blocks") responses[path]=[];
  if(path===base+"/providers") responses[path]={items:[]};
  if(path===base+"/provider-purposes") responses[path]={};
  if(path===base+"/test-mode") responses[path]={enabled:false};
  if(path===base+"/senders") responses[path]={items:[]};
  if(path===base+"/sender-policy") responses[path]={require_verified:false};
  if(path===base+"/delivery/web-version") responses[path]={enabled:false};
  if(path===base+"/delivery/settings") responses[path]={track_opens:false,track_clicks:false,allowed_hosts:[]};
  if(path===base+"/delivery/metrics") responses[path]={};
  if(path===base+"/delivery/domain") responses[path]={domain:""};
  const data = responses[path] ?? (path === base + "/messages" || path === base + "/contacts"
    ? { items: [], next_cursor: "" } : path === base + "/lists" ? [] : undefined);
  res.writeHead(data === undefined ? 404 : 200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data ?? { error: "unmocked" }));
});
await new Promise(resolve => mock.listen(0, "127.0.0.1", resolve));
process.env.FLENOQ_INTERNAL_URL = "http://127.0.0.1:" + mock.address().port;
const profile = await mkdtemp(join(tmpdir(), "flenoq-browser-smoke-"));
let vite, chrome, ws;
async function until(fn, description, timeout = 15000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { const result = await fn(); if (result) return result; } catch (e) { last = e; }
    await sleep(100);
  }
  throw Error("Timed out: " + description + (last ? " (" + last.message + ")" : ""));
}
try {
  vite = await viteServer({ server: { host: "127.0.0.1", port: 0, strictPort: true }, logLevel: "error" });
  await vite.listen();
  const origin = "http://127.0.0.1:" + vite.httpServer.address().port;
  chrome = spawn(chromeBin, ["--headless=new", "--disable-gpu", "--no-first-run",
    "--no-default-browser-check", "--disable-background-networking", "--remote-debugging-port=0",
    "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  const active = await until(async () => {
    const s = await readFile(join(profile, "DevToolsActivePort"), "utf8");
    return s.split("\n")[0];
  }, "Chrome debugging port");
  const targets = await (await fetch("http://127.0.0.1:" + active + "/json/list")).json();
  ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (!msg.id) return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(Error(msg.error.message)); else p.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.text);
    return r.result.value;
  };
  const key = async (key, code, windowsVirtualKeyCode) => {
    const p = { key, code, windowsVirtualKeyCode };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...p, ...(key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...p });
  };
  const enter = () => key("Enter", "Enter", 13);
  const tab = () => key("Tab", "Tab", 9);
  const focus = async selector => {
    assert.equal(await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); if(!el)return false; el.focus(); return document.activeElement===el; })()`), true, "focus " + selector);
  };
  const url = origin + "/tenants/" + tenant + "/workspaces/" + workspace + "/messages";
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator,'language',{get:()=> window.name==='es'?'es-ES':'en-US'}); Object.defineProperty(navigator,'languages',{get:()=> window.name==='es'?['es-ES','es']:['en-US','en']});" });
  const metrics = (width, height, mobile) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await metrics(1280, 900, false);
  await send("Page.navigate", { url });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Messages'"), "desktop messages");
  await send("Page.navigate", { url: origin + "/workspace?" + new URLSearchParams({ tenant, workspace, view: "messages" }) });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Messages' && location.pathname === '/tenants/" + tenant + "/workspaces/" + workspace + "/messages' && location.search === ''"), "legacy workspace query redirect");
  await until(() => evaluate("document.body.innerText.includes('No messages yet')"), "empty messages state");
  await until(() => evaluate("document.querySelector('.sidebar-switcher')?.innerText.includes('Smoke tenant') && document.querySelector('.sidebar-switcher')?.innerText.includes('Smoke workspace')"), "workspace context");
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Home')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-group-toggle')].some(b => b.textContent.trim() === 'Marketing')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-group-toggle')].some(b => b.textContent.trim() === 'Notifications')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Transactional')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Campaigns')"), false);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Tenant settings')"), false);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Internal members')"), false);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-group-toggle')].some(b => b.textContent.trim() === 'Content')"), true);
  assert.equal(await evaluate("document.documentElement.lang"), "en");
  const ax = await send("Accessibility.getFullAXTree");
  assert(ax.nodes.some(n => n.role?.value === "button" && n.name?.value?.includes("Account") && n.name?.value?.includes("smoke@example.test")), "account control must show the current user");
  await tab();
  assert.equal(await evaluate("document.activeElement?.textContent?.trim()"), "Skip to content");
  await focus(".shell-nav a[aria-current=page]");
  await tab();
  assert.equal(await evaluate("document.activeElement?.textContent?.trim()"), "Content");
  // Open the compose form through keyboard, then check its accessible labels.
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Send message').focus()");
  await enter();
  await until(() => evaluate("!!document.querySelector('textarea')"), "compose form");
  const labels = await evaluate("Array.from(document.querySelectorAll('input,textarea')).filter(e=>e.getBoundingClientRect().width && e.type!=='hidden').map(e=>Array.from(e.labels||[]).map(l=>l.textContent.trim()).join(' '))");
  assert(labels.includes("Recipient") && labels.includes("Subject") && labels.includes("HTML"), JSON.stringify(labels));
  await evaluate("document.querySelector('.dialog-close')?.click()");
  await until(() => evaluate("!document.querySelector('.messages-drawer')"), "compose drawer closed");
  await focus(".sidebar-switcher button");
  await enter();
  await until(() => evaluate("[...document.querySelectorAll('.ui-dropdown-label')].some(el => el.textContent.trim() === 'Workspaces')"), "workspace switcher");
  assert.equal(await evaluate("[...document.querySelectorAll('.ui-dropdown-label')].some(el => el.textContent.trim() === 'Tenants')"), false);
  await send("Page.navigate", { url: origin + "/" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Home' && location.pathname === '/tenants/" + tenant + "/workspaces/" + workspace + "'"), "single tenant auto entry");
  assert.equal(await evaluate("[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Custom')"), true);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='7 days').click()");
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Home' && [...document.querySelectorAll('button')].some(b => b.getAttribute('aria-pressed')==='true' && b.textContent.trim()==='7 days')"), "home period stays on page");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Custom').click()");
  await until(() => evaluate("!!document.querySelector('.home-custom input[type=date]')"), "custom period fields");
  await send("Page.navigate", { url: origin + "/tenants/" + tenant });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Workspaces'"), "tenant overview");
  await until(() => evaluate("document.querySelector('.sidebar-switcher')?.innerText.includes('Smoke tenant')"), "tenant context");
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Campaigns')"), false);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Workspaces')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Internal members')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'OAuth connections')"), false);
  await send("Page.navigate", { url: origin + "/settings/profile" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Personal data' && location.pathname === '/settings/profile'"), "profile personal data");
  assert.equal(await evaluate("document.body.innerText.includes('smoke@example.test')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'Security')"), true);
  assert.equal(await evaluate("[...document.querySelectorAll('.shell-nav a')].some(a => a.textContent.trim() === 'OAuth')"), true);
  await send("Page.navigate", { url: origin + "/settings/security" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Security'"), "profile security");
  await send("Page.navigate", { url: origin + "/settings/mcp" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'OAuth' && location.pathname === '/settings/mcp'"), "legacy oauth path");
  await metrics(390, 844, true);
  await send("Page.navigate", { url });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Messages' && innerWidth <= 800"), "mobile messages");
  await focus(".mobile-menu-toggle");
  await enter();
  await until(() => evaluate("document.querySelector('.mobile-menu-toggle')?.getAttribute('aria-expanded') === 'true'"), "mobile navigation expanded");
  await focus(".shell-account button.sidebar-dropdown-trigger");
  await enter();
  await until(() => evaluate("[...document.querySelectorAll('[role=menuitem]')].some(el => el.textContent.trim() === 'Profile')"), "account profile option");
  assert.equal(await evaluate("[...document.querySelectorAll('[role=menuitem]')].some(el => el.textContent.trim() === 'Change password')"), false);
  await evaluate("Array.from(document.querySelectorAll('[role=menuitem]')).find(el => el.textContent.trim() === 'Profile').click()");
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Personal data'"), "profile from account menu");
  await evaluate("document.querySelector('.language .ui-select-trigger').click()");
  await until(() => evaluate("[...document.querySelectorAll('[role=option]')].some(el => el.textContent.trim() === 'Español')"), "profile language options");
  await evaluate("Array.from(document.querySelectorAll('[role=option]')).find(el => el.textContent.trim() === 'Español').click()");
  await until(() => evaluate("document.documentElement.lang === 'es'"), "Spanish locale");
  assert.equal(await evaluate("document.querySelector('h1')?.textContent"), "Datos personales");
  await evaluate("window.name='es'");
  await send("Page.navigate", { url });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Mensajes'"), "messages after language change");
  await focus(".mobile-menu-toggle");
  await enter();
  await until(() => evaluate("document.querySelector('.mobile-menu-toggle')?.getAttribute('aria-expanded') === 'true'"), "mobile navigation after language change");
  await evaluate("document.querySelectorAll('.shell-group-toggle[aria-expanded=false]').forEach(button => button.click())");
  await focus(".shell-nav a[href$='/contacts']");
  await enter();
  await until(() => evaluate("location.pathname.endsWith('/contacts')"), "keyboard navigation to contacts");
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Contactos'"), "localized contacts");
  await send("Page.navigate", { url: origin + "/tenants/" + tenant + "/workspaces/" + workspace + "/notifications" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Notificaciones transaccionales'"), "transactional notifications page");
  await until(() => requests.some(p => p.endsWith("/notifications")), "notifications API");
  await until(() => evaluate("[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Nueva definición')"), "empty notifications action");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Nueva definición').click()");
  await until(() => evaluate("!!document.querySelector('.provider-drawer input[name=key]')"), "notification drawer");
  await evaluate("document.querySelector('.dialog-close')?.click()");
  await until(() => evaluate("!document.querySelector('.provider-drawer')"), "notification drawer closed");
  await send("Page.navigate", { url: origin + "/tenants/" + tenant + "/workspaces/" + workspace + "/templates" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Plantillas'"), "templates without notifications");
  assert.equal(await evaluate("document.body.innerText.includes('Notificaciones transaccionales')"), false);
  await until(() => evaluate("[...document.querySelectorAll('a')].some(a => a.textContent.trim() === 'Nueva plantilla')"), "new template action");
  await evaluate("[...document.querySelectorAll('a')].find(a => a.textContent.trim() === 'Nueva plantilla').click()");
  await until(() => evaluate("location.pathname.endsWith('/templates/new') && document.querySelector('h1')?.textContent === 'Nueva plantilla'"), "visual template editor");
  await until(() => evaluate("!!document.querySelector('.email-editor-library') && !!document.querySelector('.email-editor-canvas') && !!document.querySelector('.email-editor-preview iframe')"), "editor library canvas and preview");
  await evaluate("[...document.querySelectorAll('.email-editor-chip')].find(b => b.textContent.trim() === 'Texto').click()");
  await until(() => evaluate("document.querySelectorAll('.email-node-text').length >= 3"), "click inserts a text block");
  await evaluate(`(() => {
    const source = [...document.querySelectorAll('.email-editor-chip')].find(b => b.textContent.trim() === 'Sección');
    const target = document.querySelector('.email-node-section');
    const dt = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: rect.top + 4 }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: rect.top + 4 }));
  })()`);
  await until(() => evaluate("document.querySelectorAll('.email-node-section').length >= 2 && document.querySelector('.email-node-section .email-node-copy')?.textContent === 'Texto'"), "drop inserts a section above");
  await evaluate("[...document.querySelectorAll('button')].find(b => b.textContent.includes('Código')).click()");
  await until(() => evaluate("!!document.querySelector('.email-editor-code .monaco-editor')"), "code mode source editor");
  await until(() => evaluate(`(() => {
    const pane = document.querySelector('.email-editor-code');
    const source = document.querySelector('.email-editor-source');
    const main = document.querySelector('.shell-content');
    return pane && source && main && pane.getBoundingClientRect().width > main.getBoundingClientRect().width - 8
      && source.getBoundingClientRect().width > 360;
  })()`), "code editor fills the workspace");
  await send("Page.navigate", { url: origin + "/tenants/" + tenant + "/workspaces/" + workspace + "/smtp" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Proveedores de salida'"), "outgoing providers page");
  assert.equal(await evaluate("document.body.innerText.includes('Modo de pruebas')"), false);
  assert.equal(await evaluate("document.body.innerText.includes('Marca del workspace')"), false);
  assert.equal(await evaluate("document.body.innerText.includes('Remitentes verificados')"), false);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Añadir proveedor').click()");
  await until(() => evaluate("[...document.querySelectorAll('.provider-catalog-card')].some(b => b.textContent.includes('Relay SMTP de pruebas'))"), "provider catalog");
  await evaluate("[...document.querySelectorAll('.provider-catalog-card')].find(b => b.querySelector('strong')?.textContent === 'SMTP').click()");
  await until(() => evaluate("document.body.innerText.includes('Dirección From') && !!document.querySelector('.field-info-button')"), "from address help");
  assert.equal(await evaluate("document.querySelector('button[type=submit]')?.disabled"), true);
  await evaluate("document.querySelector('#provider-tls').click()");
  await until(() => evaluate(`(() => {
    const item = [...document.querySelectorAll('[role=option]')].find(option => option.textContent.trim() === 'TLS');
    if (!item) return false;
    const rect = item.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return !!top && (top === item || item.contains(top));
  })()`), "tls option above drawer");
  await evaluate("[...document.querySelectorAll('[role=option]')].find(option => option.textContent.trim() === 'TLS').click()");
  await until(() => evaluate("document.querySelector('input[name=tls]')?.value === 'implicit' && document.querySelector('#provider-tls')?.textContent.trim() === 'TLS'"), "tls selection");
  await until(() => evaluate("getComputedStyle(document.querySelector('.provider-drawer')).pointerEvents === 'auto' && document.querySelector('.provider-drawer')?.getAttribute('aria-hidden') !== 'true'"), "drawer stays usable");
  await send("Page.navigate", { url: origin + "/tenants/" + tenant + "/workspaces/" + workspace + "/delivery" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Entregabilidad' && document.body.innerText.includes('Remitentes verificados')"), "verified senders on delivery");
  await send("Page.navigate", { url: origin + "/tenants/" + tenant + "/workspaces/" + workspace + "/advanced" });
  await until(() => evaluate("document.querySelector('h1')?.textContent === 'Avanzado' && document.body.innerText.includes('Modo de pruebas')"), "advanced test mode");
  for(const [view,title,suffix] of [["webhooks","Webhooks","/webhooks"],["automations","Automatizaciones","/automations"],["analytics","Analítica web","/web-analytics/report"]]){
    // Open the mobile navigation after each full-page navigation.
    await focus(".mobile-menu-toggle");await enter();
    await evaluate("document.querySelectorAll('.shell-group-toggle[aria-expanded=false]').forEach(button => button.click())");
    await focus(".shell-nav a[href$='/"+view+"']");await enter();
    await until(()=>evaluate("document.querySelector('h1')?.textContent === "+JSON.stringify(title)),title);
    await until(()=>requests.some(p=>p.endsWith(suffix)),suffix);
    if(view==="webhooks"){
      await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Crear webhook').click()");
      await until(()=>evaluate("!!document.querySelector('input[name=url]')"),"webhook form");
      await evaluate("document.querySelector('input[name=url]').value='https://example.com/events'; document.querySelector('input[name=kind]').click(); document.querySelector('form.workspace-form').requestSubmit()");
      await until(()=>mutations.some(item => item.path.endsWith("/webhooks")),"webhook creation");
      assert.deepEqual(mutations.find(item => item.path.endsWith("/webhooks")).body,{url:"https://example.com/events",kinds:["message.queued"],enabled:true});
      await until(()=>evaluate("!!document.querySelector('input[readonly]')"),"one-time secret");
    }
  }
  assert(requests.includes("/auth/options") && requests.some(p=>p.endsWith("/messages")), "mock API was not used");
  console.log("UX-01 smoke passed: desktop/mobile, keyboard navigation, form labels, English/Spanish.");
} finally {
  ws?.close();
  if (chrome && chrome.exitCode === null) {
    chrome.kill();
    await new Promise(resolve => { chrome.once("exit", resolve); setTimeout(resolve, 2000).unref(); });
  }
  await vite?.close();
  await new Promise(resolve => mock.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
