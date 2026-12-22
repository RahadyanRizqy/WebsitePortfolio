'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { render } = require('./render');
const { validate } = require('./validate');

const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'data', 'content.json');
const BACKUP_DIR = path.join(ROOT, 'data', 'backups');
const ADMIN_DIR = path.join(__dirname, 'admin');
const INDEX_FILE = path.join(ROOT, 'index.html');
const ENV_FILE = path.join(ROOT, '.env');

// Minimal .env loader (KEY=VALUE lines). Real environment variables win.
function loadEnv(file) {
    if (!fs.existsSync(file)) return;
    fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line) => {
        const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
        if (!match || line.trim().startsWith('#')) return;
        let value = match[2].trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    });
}

loadEnv(ENV_FILE);

const HOST = process.env.CMS_HOST || '127.0.0.1';
const PORT = Number(process.env.CMS_PORT || process.env.PORT || 3000);
const ADMIN_USER = process.env.ADMIN_USER || '';
const ADMIN_PASS = process.env.ADMIN_PASS || process.env.CMS_PASSWORD || '';
const AUTH_ENABLED = Boolean(ADMIN_USER && ADMIN_PASS);
const SESSION_COOKIE = 'cms_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_BACKUPS = 20;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ASSET_DIRS = { root: 'assets', icons: 'assets/icons', projects: 'assets/projects' };
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.svg', '.webp', '.gif', '.ico']);

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.md': 'text/plain; charset=utf-8'
};

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
    const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(payload);
}

function readBody(req, limit) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > limit) {
                reject(Object.assign(new Error('Payload too large'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

function safeEqual(a, b) {
    const ha = crypto.createHash('sha256').update(String(a)).digest();
    const hb = crypto.createHash('sha256').update(String(b)).digest();
    return crypto.timingSafeEqual(ha, hb);
}

/* ---------------------------------------------------------------------
   Sessions + login rate limiting
   --------------------------------------------------------------------- */
const sessions = new Map(); // token -> expiresAt
const loginAttempts = new Map(); // ip -> { count, windowStart, blockedUntil }

function parseCookies(req) {
    const out = {};
    (req.headers.cookie || '').split(';').forEach((part) => {
        const idx = part.indexOf('=');
        if (idx < 0) return;
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    });
    return out;
}

function currentSession(req) {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (!token) return null;
    const expires = sessions.get(token);
    if (!expires) return null;
    if (expires < Date.now()) {
        sessions.delete(token);
        return null;
    }
    return { token, expires };
}

function authorized(req) {
    if (!AUTH_ENABLED) return true;
    return Boolean(currentSession(req));
}

function clientIp(req) {
    return (req.socket && req.socket.remoteAddress) || 'unknown';
}

// Sliding window: max 5 login attempts per IP per 15 minutes; a 6th attempt is blocked
// until the window expires. Successful login clears the counter.
function loginLimit(ip) {
    const now = Date.now();
    let entry = loginAttempts.get(ip);
    if (!entry) {
        entry = { count: 0, windowStart: now, blockedUntil: 0 };
        loginAttempts.set(ip, entry);
    }
    if (entry.blockedUntil && entry.blockedUntil > now) {
        return { blocked: true, retryAfter: Math.ceil((entry.blockedUntil - now) / 1000) };
    }
    if (entry.blockedUntil && entry.blockedUntil <= now) {
        entry.count = 0;
        entry.windowStart = now;
        entry.blockedUntil = 0;
    }
    if (now - entry.windowStart > LOGIN_WINDOW_MS) {
        entry.count = 0;
        entry.windowStart = now;
    }
    return { blocked: false, remaining: Math.max(0, LOGIN_MAX_ATTEMPTS - entry.count) };
}

function recordFailedLogin(ip) {
    const entry = loginAttempts.get(ip);
    entry.count += 1;
    if (entry.count >= LOGIN_MAX_ATTEMPTS) {
        entry.blockedUntil = Date.now() + LOGIN_WINDOW_MS;
    }
    return Math.max(0, LOGIN_MAX_ATTEMPTS - entry.count);
}

// Periodic cleanup so maps don't grow forever.
setInterval(() => {
    const now = Date.now();
    for (const [token, expires] of sessions) if (expires < now) sessions.delete(token);
    for (const [ip, entry] of loginAttempts) {
        const idle = (entry.blockedUntil || entry.windowStart) + LOGIN_WINDOW_MS;
        if (idle < now) loginAttempts.delete(ip);
    }
}, 60 * 1000).unref();

// Mutating requests must carry a custom header (forces a CORS preflight that we never approve)
// and, when present, a same-host Origin. This blocks other websites from writing via the browser.
function sameOriginWrite(req) {
    if (req.headers['x-cms-request'] !== '1') return false;
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
        return new URL(origin).host === req.headers.host;
    } catch (e) {
        return false;
    }
}

function readContent() {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function backup() {
    if (!fs.existsSync(DATA_FILE)) return;
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, `content-${stamp}.json`));
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.json')).sort();
    files.slice(0, Math.max(0, files.length - MAX_BACKUPS)).forEach((f) => fs.unlinkSync(path.join(BACKUP_DIR, f)));
}

function writeAtomic(file, data) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
}

function listAssets() {
    const result = {};
    Object.entries(ASSET_DIRS).forEach(([key, rel]) => {
        const dir = path.join(ROOT, rel);
        result[key] = fs.existsSync(dir)
            ? fs.readdirSync(dir, { withFileTypes: true })
                .filter((d) => d.isFile() && IMAGE_EXT.has(path.extname(d.name).toLowerCase()))
                .map((d) => `${rel}/${d.name}`)
                .sort()
            : [];
    });
    return result;
}

function sanitizeFileName(name) {
    const ext = path.extname(name).toLowerCase();
    const base = path.basename(name, path.extname(name))
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'file';
    return { base, ext };
}

function resolveStatic(urlPath) {
    let decoded;
    try {
        decoded = decodeURIComponent(urlPath);
    } catch (e) {
        return null;
    }
    const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
    const file = path.resolve(ROOT, rel);
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null;
    const top = path.relative(ROOT, file).split(path.sep)[0];
    // Only expose what the public site ships; never data/, cms/ or dotfiles.
    if (!['index.html', 'styles.css', 'script.js', 'assets'].includes(top)) return null;
    return file;
}

function serveFile(res, file) {
    fs.stat(file, (err, stat) => {
        if (err || !stat.isFile()) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
        const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        fs.createReadStream(file).pipe(res);
    });
}

async function handleApi(req, res, url) {
    const method = req.method;
    const route = url.pathname;

    if (method !== 'GET' && !sameOriginWrite(req)) {
        return send(res, 403, { error: 'Cross-origin write rejected' });
    }

    if (route === '/api/me' && method === 'GET') {
        const session = currentSession(req);
        return send(res, 200, { authenticated: Boolean(session) || !AUTH_ENABLED, user: session ? ADMIN_USER : null, authEnabled: AUTH_ENABLED });
    }

    if (route === '/api/login' && method === 'POST') {
        if (!AUTH_ENABLED) return send(res, 400, { error: 'Login is disabled: ADMIN_USER / ADMIN_PASS are not set in .env' });
        const ip = clientIp(req);
        const limit = loginLimit(ip);
        if (limit.blocked) {
            return send(res, 429, { error: `Too many login attempts. Try again in ${limit.retryAfter} seconds.`, retryAfter: limit.retryAfter }, 'application/json; charset=utf-8', { 'Retry-After': String(limit.retryAfter) });
        }
        let body;
        try {
            body = JSON.parse((await readBody(req, 4096)).toString('utf8'));
        } catch (e) {
            return send(res, 400, { error: 'Invalid request body' });
        }
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const okUser = safeEqual(username, ADMIN_USER);
        const okPass = safeEqual(password, ADMIN_PASS);
        if (!(okUser && okPass)) {
            const remaining = recordFailedLogin(ip);
            return send(res, 401, {
                error: remaining > 0 ? 'Invalid username or password.' : 'Too many login attempts. Try again in 15 minutes.',
                attemptsLeft: remaining
            });
        }
        loginAttempts.delete(ip);
        const token = crypto.randomBytes(32).toString('hex');
        sessions.set(token, Date.now() + SESSION_TTL_MS);
        return send(res, 200, { ok: true, user: ADMIN_USER }, 'application/json; charset=utf-8', {
            'Set-Cookie': `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
        });
    }

    if (route === '/api/logout' && method === 'POST') {
        const session = currentSession(req);
        if (session) sessions.delete(session.token);
        return send(res, 200, { ok: true }, 'application/json; charset=utf-8', {
            'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`
        });
    }

    if (!authorized(req)) {
        return send(res, 401, { error: 'Authentication required' });
    }

    if (route === '/api/content' && method === 'GET') {
        return send(res, 200, readContent());
    }

    if (route === '/api/content' && method === 'PUT') {
        const content = JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString('utf8'));
        const errors = validate(content);
        if (errors.length) return send(res, 400, { error: 'Validation failed', errors });
        const html = render(content);
        backup();
        writeAtomic(DATA_FILE, JSON.stringify(content, null, 2) + '\n');
        writeAtomic(INDEX_FILE, html);
        return send(res, 200, { ok: true, savedAt: new Date().toISOString(), bytes: html.length });
    }

    if (route === '/api/preview' && method === 'POST') {
        const content = JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString('utf8'));
        const errors = validate(content);
        const html = render(content).replace('<head>', '<head>\n    <base href="/">');
        return send(res, 200, { html, errors });
    }

    if (route === '/api/assets' && method === 'GET') {
        return send(res, 200, listAssets());
    }

    if (route === '/api/upload' && method === 'POST') {
        const dirKey = url.searchParams.get('dir') || 'root';
        const relDir = ASSET_DIRS[dirKey];
        if (!relDir) return send(res, 400, { error: 'Unknown asset folder' });
        const { base, ext } = sanitizeFileName(url.searchParams.get('name') || '');
        if (!IMAGE_EXT.has(ext)) return send(res, 400, { error: `Unsupported file type. Allowed: ${[...IMAGE_EXT].join(', ')}` });
        const body = await readBody(req, MAX_UPLOAD_BYTES);
        if (!body.length) return send(res, 400, { error: 'Empty file' });
        const dir = path.join(ROOT, relDir);
        fs.mkdirSync(dir, { recursive: true });
        let name = `${base}${ext}`;
        for (let i = 1; fs.existsSync(path.join(dir, name)); i += 1) name = `${base}-${i}${ext}`;
        fs.writeFileSync(path.join(dir, name), body);
        return send(res, 201, { path: `${relDir}/${name}` });
    }

    if (route === '/api/backups' && method === 'GET') {
        const files = fs.existsSync(BACKUP_DIR)
            ? fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.json')).sort().reverse()
            : [];
        return send(res, 200, files);
    }

    if (route === '/api/restore' && method === 'POST') {
        const { file } = JSON.parse((await readBody(req, 4096)).toString('utf8'));
        if (typeof file !== 'string' || !/^content-[\w-]+\.json$/.test(file)) return send(res, 400, { error: 'Invalid backup name' });
        const src = path.join(BACKUP_DIR, file);
        if (!fs.existsSync(src)) return send(res, 404, { error: 'Backup not found' });
        return send(res, 200, JSON.parse(fs.readFileSync(src, 'utf8')));
    }

    return send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    try {
        if (url.pathname === '/login' || url.pathname === '/login/') {
            if (AUTH_ENABLED && authorized(req)) return send(res, 302, '', 'text/plain', { Location: '/admin/' });
            return serveFile(res, path.join(ADMIN_DIR, 'login.html'));
        }

        if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

        if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
            if (!authorized(req)) {
                const wantsPage = url.pathname === '/admin' || url.pathname === '/admin/' || url.pathname.endsWith('.html');
                if (!wantsPage) return send(res, 401, 'Authentication required', 'text/plain; charset=utf-8');
                const next = encodeURIComponent(url.pathname + url.search);
                return send(res, 302, '', 'text/plain', { Location: `/login?next=${next}` });
            }
            if (url.pathname === '/admin') return send(res, 301, '', 'text/plain', { Location: '/admin/' });
            const rel = url.pathname.slice('/admin/'.length) || 'index.html';
            const file = path.resolve(ADMIN_DIR, rel);
            if (!file.startsWith(ADMIN_DIR + path.sep)) return send(res, 404, 'Not found', 'text/plain');
            return serveFile(res, file);
        }

        if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
        const file = resolveStatic(url.pathname);
        if (!file) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
        return serveFile(res, file);
    } catch (err) {
        const status = err.status || (err instanceof SyntaxError ? 400 : 500);
        if (status === 500) console.error(err);
        return send(res, status, { error: status === 500 ? 'Internal server error' : err.message });
    }
});

if (require.main === module) {
    server.listen(PORT, HOST, () => {
        console.log(`Portfolio CMS running:`);
        console.log(`  Admin  -> http://${HOST}:${PORT}/admin/`);
        console.log(`  Login  -> http://${HOST}:${PORT}/login`);
        console.log(`  Site   -> http://${HOST}:${PORT}/`);
        console.log(AUTH_ENABLED ? `  Auth   -> enabled (user: ${ADMIN_USER}, login limited to ${LOGIN_MAX_ATTEMPTS} attempts / 15 min)` : '  Auth   -> disabled (set ADMIN_USER and ADMIN_PASS in .env to require login)');
        if (!AUTH_ENABLED && HOST !== '127.0.0.1' && HOST !== 'localhost') {
            console.warn('  WARNING: CMS is exposed on a non-local host without login credentials.');
        }
    });
}

module.exports = { server };
