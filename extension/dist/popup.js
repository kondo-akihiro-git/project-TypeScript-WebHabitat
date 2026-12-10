(() => {
  // src/shared/types.ts
  var DEFAULT_SETTINGS = {
    enabled: true,
    all: false,
    sites: [],
    disabledHosts: [],
    character: "caterpillar",
    seenIntro: false
  };

  // src/licensing/license.ts
  var API_BASE = "https://api.web-habitat.example";
  var PUBLIC_KEY_B64 = "REPLACE_WITH_ED25519_PUBLIC_KEY_RAW_BASE64";
  var GRACE_MS = 14 * 24 * 3600 * 1e3;
  var b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  async function verifyToken(pubB64, payload, sigB64) {
    try {
      const key = await crypto.subtle.importKey("raw", b64(pubB64), { name: "Ed25519" }, false, ["verify"]);
      return await crypto.subtle.verify({ name: "Ed25519" }, key, b64(sigB64), new TextEncoder().encode(payload));
    } catch {
      return false;
    }
  }
  var payloadOf = (keyHash, installId2, exp) => `${keyHash}.${installId2}.${exp}`;
  async function sha256Hex(s) {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  async function installId() {
    const st = await chrome.storage.local.get("installId");
    if (st.installId) return st.installId;
    const id = crypto.randomUUID();
    await chrome.storage.local.set({ installId: id });
    return id;
  }
  async function activate(key, pub = PUBLIC_KEY_B64) {
    key = key.trim().toUpperCase();
    if (!/^WH-[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/.test(key)) return { ok: false, error: "format" };
    const id = await installId();
    let res;
    try {
      res = await fetch(`${API_BASE}/license/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, installId: id }) });
    } catch {
      return { ok: false, error: "network" };
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.valid) return { ok: false, error: j.error || "invalid" };
    const keyHash = await sha256Hex(key);
    if (!await verifyToken(pub, payloadOf(keyHash, id, j.exp), j.sig)) return { ok: false, error: "signature" };
    const ent = { valid: true, key, exp: j.exp, token: j.sig, checkedAt: Date.now() };
    await chrome.storage.local.set({ entitlement: ent });
    return { ok: true };
  }

  // src/popup/popup.ts
  var $ = (id) => document.getElementById(id);
  var SITE = "https://web-habitat.example";
  var API = "https://api.web-habitat.example";
  async function activeTab() {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    return t;
  }
  var get = async () => ({ ...DEFAULT_SETTINGS, ...(await chrome.storage.local.get("settings")).settings || {} });
  var save = (s) => chrome.storage.local.set({ settings: s });
  (async () => {
    if (new URLSearchParams(location.search).has("welcome")) $("welcome").style.display = "block";
    const tab = await activeTab();
    let url = null;
    try {
      url = new URL(tab.url);
    } catch {
    }
    const web = !!url && /^https?:$/.test(url.protocol);
    $("host").textContent = web ? url.hostname : "";
    let s = await get();
    const render = async () => {
      s = await get();
      $("enabled").checked = s.enabled;
      $("scope").value = s.all ? "all" : "site";
      $("hideHere").checked = !!url && s.disabledHosts.includes(url.hostname);
      const ent = (await chrome.storage.local.get("entitlement")).entitlement;
      $("plan").textContent = ent?.valid ? "\u6709\u6599\u7248" : "\u7121\u6599\u7248";
      $("plan").className = "badge" + (ent?.valid ? "" : " free");
      $("buyBox").style.display = ent?.valid ? "none" : "block";
    };
    await render();
    $("enabled").onchange = async (e) => {
      s.enabled = e.target.checked;
      await save(s);
    };
    $("hideHere").onchange = async (e) => {
      if (!url) return;
      const on = e.target.checked;
      s.disabledHosts = on ? [.../* @__PURE__ */ new Set([...s.disabledHosts, url.hostname])] : s.disabledHosts.filter((h) => h !== url.hostname);
      await save(s);
    };
    $("scope").onchange = async (e) => {
      const v = e.target.value;
      if (v === "all") {
        const ok = await chrome.permissions.request({ origins: ["<all_urls>"] });
        s.all = ok;
      } else {
        s.all = false;
        if (url && web) {
          const pat = `${url.origin}/*`;
          if (await chrome.permissions.request({ origins: [pat] })) s.sites = [.../* @__PURE__ */ new Set([...s.sites, pat])];
        }
      }
      await save(s);
      await render();
    };
    $("try").onclick = async () => {
      if (!web) {
        $("msg").textContent = "\u3053\u306E\u30DA\u30FC\u30B8\u3067\u306F\u4F7F\u7528\u3067\u304D\u307E\u305B\u3093\u3002";
        return;
      }
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["dist/content.js"] });
      window.close();
    };
    $("buy").onclick = async () => {
      const r = await fetch(`${API}/checkout/create`, { method: "POST" }).then((r2) => r2.json()).catch(() => null);
      if (r?.url) chrome.tabs.create({ url: r.url });
      else $("msg").textContent = "\u8CFC\u5165\u30DA\u30FC\u30B8\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u5F8C\u3067\u3082\u3046\u4E00\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044\u3002";
    };
    $("act").onclick = async () => {
      $("msg").textContent = "\u78BA\u8A8D\u4E2D\u2026";
      const r = await activate($("key").value);
      $("msg").textContent = r.ok ? "\u8A8D\u8A3C\u3057\u307E\u3057\u305F\u3002\u6709\u6599\u6A5F\u80FD\u304C\u4F7F\u3048\u307E\u3059\u3002" : { format: "\u30AD\u30FC\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002", network: "\u901A\u4FE1\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002", invalid: "\u3053\u306E\u30AD\u30FC\u306F\u7121\u52B9\u3067\u3059\u3002", limit: "\u8A8D\u8A3C\u3067\u304D\u308B\u7AEF\u672B\u6570\u306E\u4E0A\u9650\u3067\u3059\u3002", signature: "\u5FDC\u7B54\u3092\u691C\u8A3C\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002" }[r.error] || "\u8A8D\u8A3C\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002";
      await render();
    };
    $("opts").onclick = (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: SITE + "/support.html" });
    };
  })();
})();
