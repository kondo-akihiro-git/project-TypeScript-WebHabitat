(() => {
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
  async function refresh(pub = PUBLIC_KEY_B64) {
    const { entitlement } = await chrome.storage.local.get("entitlement");
    if (!entitlement?.key) return;
    const id = await installId();
    const sigOk = await verifyToken(pub, payloadOf(await sha256Hex(entitlement.key), id, entitlement.exp), entitlement.token);
    const now = Date.now();
    if (!sigOk) {
      await chrome.storage.local.set({ entitlement: { valid: false } });
      return;
    }
    if (now > entitlement.exp - 3 * 24 * 3600 * 1e3) {
      const r = await activate(entitlement.key, pub);
      if (!r.ok && r.error !== "network" && r.error !== "signature") {
        await chrome.storage.local.set({ entitlement: { valid: false } });
        return;
      }
    }
    const e2 = (await chrome.storage.local.get("entitlement")).entitlement;
    const valid = now < e2.exp + GRACE_MS;
    if (valid !== e2.valid) await chrome.storage.local.set({ entitlement: { ...e2, valid } });
  }

  // src/shared/types.ts
  var DEFAULT_SETTINGS = {
    enabled: true,
    all: false,
    sites: [],
    disabledHosts: [],
    character: "caterpillar",
    seenIntro: false
  };

  // src/background/sw.ts
  var SCRIPT_ID = "wh-content";
  async function sync() {
    const { settings } = await chrome.storage.local.get("settings");
    const s = { ...DEFAULT_SETTINGS, ...settings || {} };
    const matches = s.all ? ["<all_urls>"] : s.sites;
    const have = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] }).catch(() => []);
    if (have.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    if (!s.enabled || !matches.length) return;
    const granted = [];
    for (const m of matches) if (await chrome.permissions.contains({ origins: [m] })) granted.push(m);
    if (!granted.length) return;
    await chrome.scripting.registerContentScripts([{ id: SCRIPT_ID, js: ["dist/content.js"], matches: granted, runAt: "document_idle", persistAt: void 0 }].map(({ persistAt, ...r }) => ({ ...r, persistAcrossSessions: true })));
  }
  chrome.runtime.onInstalled.addListener(async (d) => {
    if (d.reason === "install") {
      await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
      chrome.tabs.create({ url: chrome.runtime.getURL("dist/popup.html?welcome=1") });
    }
    chrome.alarms.create("license", { periodInMinutes: 12 * 60 });
    sync();
  });
  chrome.runtime.onStartup.addListener(() => {
    sync();
    refresh();
  });
  chrome.storage.onChanged.addListener((c, a) => {
    if (a === "local" && c.settings) sync();
  });
  chrome.permissions.onAdded.addListener(sync);
  chrome.permissions.onRemoved.addListener(sync);
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === "license") refresh();
  });
})();
