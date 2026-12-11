// Ağ Çiçəyim — site + admin panel server. No dependencies: needs only Node.js 18+.
// Start:  node server.js            (port 8080, or PORT=3000 node server.js)
// Login: by default username "admin", password "admin". Change both in the panel (Şifrə section).
//        Or fix them on the server: ADMIN_USER=... ADMIN_PASSWORD=... node server.js
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || Number(process.argv[2]) || 8080;   // node server.js 8081
const DATA = path.join(ROOT, "data.json");
const CONFIG = path.join(ROOT, "admin.config.json");
const UPLOADS = path.join(ROOT, "uploads");
const MAX_IMAGE = 25 * 1024 * 1024;     // 25 MB
const MAX_VIDEO = 400 * 1024 * 1024;    // 400 MB
const SESSION_HOURS = 12;

fs.mkdirSync(UPLOADS, { recursive: true });

// ---------- password ----------
function hashPassword(pw, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64).toString("hex") };
}
function readConfig() { try { return JSON.parse(fs.readFileSync(CONFIG, "utf8")); } catch { return null; } }
const DEFAULT_USER = "admin", DEFAULT_PASS = "admin";
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
// who may log in right now: env settings, then the saved config, then admin/admin
function currentUser() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_USER || DEFAULT_USER;
  return readConfig()?.user || DEFAULT_USER;
}
function checkLogin(user, pw) {
  const userOk = sameText(String(user || "").trim().toLowerCase(), currentUser().toLowerCase());
  let pwOk;
  if (process.env.ADMIN_PASSWORD) pwOk = sameText(pw, process.env.ADMIN_PASSWORD);
  else {
    const c = readConfig();
    if (!c) pwOk = sameText(pw, DEFAULT_PASS);
    else pwOk = crypto.timingSafeEqual(crypto.scryptSync(String(pw), c.salt, 64), Buffer.from(c.hash, "hex"));
  }
  return userOk && pwOk;
}
const checkPassword = pw => checkLogin(currentUser(), pw);
const usingDefault = () => !process.env.ADMIN_PASSWORD && !readConfig();

// ---------- sessions ----------
const sessions = new Map();               // token -> expiry
function newSession() { const t = crypto.randomBytes(32).toString("hex"); sessions.set(t, Date.now() + SESSION_HOURS * 3600e3); return t; }
function getCookie(req, name) { const m = (req.headers.cookie || "").match(new RegExp("(?:^|; )" + name + "=([^;]+)")); return m ? m[1] : null; }
function authed(req) { const t = getCookie(req, "sid"); const exp = t && sessions.get(t); if (!exp) return false; if (exp < Date.now()) { sessions.delete(t); return false; } return true; }
const cookie = (t, maxAge) => `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

// login rate limit: 8 tries per 10 minutes per IP
const tries = new Map();
function tooMany(ip) { const now = Date.now(); const list = (tries.get(ip) || []).filter(t => now - t < 600e3); tries.set(ip, list); return list.length >= 8; }
function noteTry(ip) { tries.get(ip)?.push(Date.now()); }

// ---------- data validation ----------
const str = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const upath = v => (typeof v === "string" && /^uploads\/[a-z0-9][a-z0-9._-]{0,120}$/i.test(v) && fs.existsSync(path.join(ROOT, v)) ? v : "");
// event card images may also be the built-in pictures in assets/
const mediaPath = v => (typeof v === "string" && /^(uploads|assets)\/[a-z0-9][a-z0-9._-]{0,120}$/i.test(v) && fs.existsSync(path.join(ROOT, v)) ? v : "");
const tri = (o, max) => ({ az: str(o?.az, max), ru: str(o?.ru, max), en: str(o?.en, max) });
function cleanData(d) {
  d = d && typeof d === "object" ? d : {};
  const c = d.contact || {}, r = d.rating || {}, h = d.halls || {};
  const rating = Math.min(5, Math.max(0, Math.round(Number(r.value) * 10) / 10 || 0));
  return {
    demo: d.demo === true,
    contact: {
      phone: str(c.phone, 40), wa1: str(c.wa1, 40), wa2: str(c.wa2, 40),
      instagram: str(c.instagram, 60).replace(/^@/, "").replace(/[^a-z0-9._]/gi, ""),
      open: /^\d{2}:\d{2}$/.test(c.open) ? c.open : "",      // empty = hours not published
      close: /^\d{2}:\d{2}$/.test(c.close) ? c.close : "",
      address: { az: str(c.address?.az, 200), ru: str(c.address?.ru, 200), en: str(c.address?.en, 200) },
      maps: /^https:\/\/[^\s"<>]+$/.test(str(c.maps, 300)) ? str(c.maps, 300) : ""
    },
    rating: { value: rating, count: Math.max(0, Math.min(1e6, parseInt(r.count, 10) || 0)), source: str(r.source, 40) || "Google" },
    halls: { toy: upath(h.toy), banket: upath(h.banket) },
    gallery: (Array.isArray(d.gallery) ? d.gallery : []).map(upath).filter(Boolean).slice(0, 60),
    videos: (Array.isArray(d.videos) ? d.videos : []).map(v => ({ src: upath(v?.src), title: str(v?.title, 80) })).filter(v => v.src).slice(0, 30),
    instagramReels: (Array.isArray(d.instagramReels) ? d.instagramReels : [])
      .map(x => typeof x === "string" ? { id: str(x, 20), cover: "" } : { id: str(x?.id, 20), cover: upath(x?.cover) })
      .filter(r => /^[A-Za-z0-9_-]{5,20}$/.test(r.id)).slice(0, 12),
    events: (Array.isArray(d.events) ? d.events : [])
      .map(e => ({ img: mediaPath(e?.img), title: tri(e?.title, 60), text: tri(e?.text, 240) }))
      .filter(e => e.title.az || e.title.ru || e.title.en).slice(0, 12)
  };
}
async function writeData(d) {
  try { await fsp.copyFile(DATA, path.join(ROOT, "data.backup.json")); } catch {}
  const tmp = DATA + ".tmp";
  await fsp.writeFile(tmp, JSON.stringify(d, null, 2));
  await fsp.rename(tmp, DATA);
}

// ---------- uploads ----------
const SIGS = {
  jpg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: b => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: b => b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP",
  mp4: b => b.slice(4, 8).toString() === "ftyp",
  webm: b => b.slice(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
};
const KIND = { jpg: "image", png: "image", webp: "image", mp4: "video", webm: "video" };

function receiveUpload(req, res) {
  const want = new URL(req.url, "http://x").searchParams.get("kind");
  if (!["image", "video"].includes(want)) return send(res, 400, { error: "Fayl növü bilinmir." });
  const limit = want === "video" ? MAX_VIDEO : MAX_IMAGE;
  const len = Number(req.headers["content-length"] || 0);
  if (len > limit) return send(res, 413, { error: `Fayl çox böyükdür. Ən çox ${limit / 1048576} MB.` });
  const tmp = path.join(UPLOADS, ".up-" + crypto.randomBytes(8).toString("hex"));
  const out = fs.createWriteStream(tmp);
  let size = 0, head = Buffer.alloc(0), failed = false;
  const fail = (code, msg) => { if (failed) return; failed = true; out.destroy(); fs.rm(tmp, { force: true }, () => {}); send(res, code, { error: msg }); req.resume(); };
  req.on("data", chunk => {
    size += chunk.length;
    if (head.length < 16) head = Buffer.concat([head, chunk]).slice(0, 16);
    if (size > limit) return fail(413, `Fayl çox böyükdür. Ən çox ${limit / 1048576} MB.`);
    out.write(chunk);
  });
  req.on("end", () => {
    if (failed) return;
    out.end(async () => {
      const ext = Object.keys(SIGS).find(k => SIGS[k](head));
      if (!ext || KIND[ext] !== want) {
        await fsp.rm(tmp, { force: true });
        return send(res, 415, { error: want === "video" ? "Yalnız MP4 və ya WebM video yükləmək olar." : "Yalnız JPG, PNG və ya WebP şəkil yükləmək olar." });
      }
      const name = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
      await fsp.rename(tmp, path.join(UPLOADS, name));
      send(res, 200, { path: "uploads/" + name, size });
    });
  });
  req.on("error", () => fail(400, "Yükləmə yarımçıq qaldı. Yenidən cəhd edin."));
}

// ---------- static files ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".ico": "image/x-icon" };
const HIDDEN = new Set(["server.js", "admin.config.json", "data.backup.json", "start.cmd", "package.json"]);

function serveStatic(req, res) {
  let rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(ROOT, rel));
  const base = path.basename(file);
  if (!file.startsWith(ROOT + path.sep) || base.startsWith(".") || HIDDEN.has(base) || file.endsWith(".tmp")) return send(res, 404, "Not found");
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { res.writeHead(301, { Location: rel + "/" }); return res.end(); }
    if (err || !st.isFile()) return send(res, 404, "Not found");
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    const headers = { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
      "Cache-Control": /\.(html|json)$/.test(file) ? "no-cache" : "public, max-age=604800" };
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (range) {
      let start = range[1] ? +range[1] : st.size - +range[2], end = range[1] && range[2] ? +range[2] : st.size - 1;
      if (start >= st.size || start > end) { res.writeHead(416, { "Content-Range": `bytes */${st.size}` }); return res.end(); }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, "Content-Length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- helpers ----------
function send(res, code, body) {
  if (res.headersSent) return;
  const isObj = typeof body === "object";
  res.writeHead(code, { "Content-Type": isObj ? "application/json; charset=utf-8" : "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readJson(req, max = 200 * 1024) {
  return new Promise((ok, bad) => {
    let s = ""; req.on("data", c => { s += c; if (s.length > max) { bad(new Error("too big")); req.destroy(); } });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch (e) { bad(e); } });
  });
}

// ---------- API ----------
async function api(req, res, route) {
  const ip = req.socket.remoteAddress;
  // every change must come from our own admin page (blocks cross-site requests)
  if (req.method !== "GET" && req.headers["x-admin"] !== "1") return send(res, 403, { error: "Sorğu rədd edildi." });

  if (route === "me" && req.method === "GET") {
    const a = authed(req);
    return send(res, 200, a ? { authed: true, user: currentUser(), isDefault: usingDefault() } : { authed: false });
  }

  if (route === "login" && req.method === "POST") {
    if (tooMany(ip)) return send(res, 429, { error: "Çox cəhd oldu. 10 dəqiqə sonra yenidən yoxlayın." });
    const { username, password } = await readJson(req);
    if (!checkLogin(username, password)) { noteTry(ip); return send(res, 401, { error: "İstifadəçi adı və ya şifrə yanlışdır." }); }
    const t = newSession(); res.setHeader("Set-Cookie", cookie(t, SESSION_HOURS * 3600));
    return send(res, 200, { ok: true });
  }

  if (route === "logout" && req.method === "POST") {
    sessions.delete(getCookie(req, "sid")); res.setHeader("Set-Cookie", cookie("", 0));
    return send(res, 200, { ok: true });
  }

  if (!authed(req)) return send(res, 401, { error: "Yenidən daxil olun." });

  if (route === "password" && req.method === "POST") {
    if (process.env.ADMIN_PASSWORD) return send(res, 409, { error: "Giriş məlumatları serverin ayarlarında verilib, orada dəyişin." });
    const { current, next, username } = await readJson(req);
    if (!checkPassword(current)) return send(res, 403, { error: "Hazırkı şifrə yanlışdır." });
    const user = String(username || "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(user)) return send(res, 400, { error: "İstifadəçi adı 3–32 simvol olsun: latın hərfləri, rəqəm, nöqtə, defis." });
    if (typeof next !== "string" || next.length < 6) return send(res, 400, { error: "Yeni şifrə ən azı 6 simvol olmalıdır." });
    if (next.toLowerCase() === "admin") return send(res, 400, { error: "Yeni şifrə “admin” ola bilməz. Başqa şifrə seçin." });
    await fsp.writeFile(CONFIG, JSON.stringify({ user, ...hashPassword(next) }));
    return send(res, 200, { ok: true, user });
  }

  if (route === "data" && req.method === "PUT") {
    const d = cleanData(await readJson(req));
    // never save a half-empty file by accident (e.g. a broken request)
    const digits = v => String(v).replace(/\D/g, "").length;
    if (digits(d.contact.phone) < 7 || digits(d.contact.wa1) < 9) return send(res, 400, { error: "Telefon və WhatsApp nömrəsi boş ola bilməz. Məlumatlar saxlanılmadı." });
    await writeData(d);
    return send(res, 200, d);
  }

  if (route === "upload" && req.method === "POST") return receiveUpload(req, res);

  if (route === "upload" && req.method === "DELETE") {
    const p = upath(new URL(req.url, "http://x").searchParams.get("path"));
    if (!p) return send(res, 404, { error: "Fayl tapılmadı." });
    await fsp.rm(path.join(ROOT, p), { force: true });
    return send(res, 200, { ok: true });
  }

  send(res, 404, { error: "Belə əməliyyat yoxdur." });
}

http.createServer(async (req, res) => {
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  try {
    const m = /^\/api\/([a-z]+)$/.exec(new URL(req.url, "http://x").pathname);
    if (m) return await api(req, res, m[1]);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    serveStatic(req, res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "Serverdə xəta oldu, yenidən cəhd edin." });
  }
}).listen(PORT, () => {
  console.log(`Sayt:        http://localhost:${PORT}/`);
  console.log(`Admin panel: http://localhost:${PORT}/admin/`);
  if (usingDefault()) console.log("Giriş: istifadəçi adı admin, şifrə admin. Admin paneldə “Şifrə” bölməsindən dəyişin.");
});
