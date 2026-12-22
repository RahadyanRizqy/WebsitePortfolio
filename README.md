# Rahadyan Rizqy — Personal Portfolio

A single-page personal portfolio website for **Rahadyan Rizqy Addhoyfurrakhman**, a Backend & DevOps engineer. The site is built entirely with static HTML, CSS, and vanilla JavaScript — no backend, no build step, and no framework.

**Live site:** [rahadyan.qzz.io](https://rahadyan.qzz.io)

## Features

- **Dark / light theme** — dark Tokyo Night palette by default, with a light variant. The preference is stored in `localStorage` and applied before first paint to avoid flashing.
- **Hero section** — intro, typewriter role phrases, animated avatar with floating tech badges, and social links.
- **About section** — bio, animated stat counters, and a terminal-style "current focus" card.
- **Tech stack** — all 47 technology icons with category filters and live search. Filtering combines category and search query and reports the visible count.
- **Projects** — 10 featured project cards with category filters, tech tags, and real repository/demo links.
- **Contact** — email (with copy-to-clipboard), LinkedIn, GitHub, and a call-to-action.
- **Navigation** — sticky glass navbar, scroll progress bar, active-section highlighting, and an accessible mobile menu (`aria-expanded`, Escape to close, focus-friendly).
- **Motion & UX** — scroll-reveal animations, animated title marquee, back-to-top button, and toast notifications. All motion respects `prefers-reduced-motion`.
- **Accessibility & SEO** — skip link, semantic landmarks, ARIA labels, visible focus states, meta description, Open Graph/Twitter tags, and canonical URL.
- **Performance** — lazy-loaded images, optimized thumbnail variants for the largest assets (originals preserved), and a zero-dependency script.

## Tech Stack

| Purpose | Technology |
| --- | --- |
| Markup | HTML5 |
| Styling | CSS (custom properties, grid, flexbox, media queries) |
| Behavior | Vanilla JavaScript (ES2017+, no dependencies) |
| Icons | Font Awesome 6 (CDN) + local SVG/PNG tech logos |
| Fonts | Google Fonts — JetBrains Mono, Roboto Mono |
| Hosting | Cloudflare Pages (static) |

## Project Structure

```text
WebsitePortfolio/
├── index.html            # Generated single-page markup (do not edit by hand)
├── styles.css            # Design tokens, layout, themes, animations, responsive rules
├── script.js             # Theme, navigation, filters, typewriter, counters, copy-email, etc.
├── data/
│   └── content.json      # Single source of truth for all site content
├── cms/
│   ├── server.js         # Zero-dependency HTTP server (static site + /api + /admin)
│   ├── render.js         # content.json -> index.html renderer
│   ├── build.js          # CLI build / --check
│   ├── validate.js       # Content validation
│   └── admin/            # Admin editor (index.html, admin.css, admin.js)
├── PRD.md                # Product requirements for the CMS
├── README.md
├── package.json          # npm scripts (cms, build, check) — no dependencies
└── assets/
    ├── developer-logo.png          # Favicon
    ├── rahadyanrizqy-logo.png      # Brand logo asset
    ├── rahadyanrizqy-profile-pic.png
    ├── icons/                      # 47+ technology logos (SVG/PNG/JPG)
    └── projects/                   # Project screenshots
```

### Assets

All original assets are kept intact. A few heavy images have smaller sibling files used by the page:

| Original | Optimized variant used on the page |
| --- | --- |
| `assets/icons/windows-server-logo.png` (6.4 MB) | `assets/icons/windows-server-logo-thumb.png` (128 px) |
| `assets/icons/json-logo.png` (2.0 MB) | `assets/icons/json-logo-thumb.png` (128 px) |
| `assets/projects/website-portfolio.png` (506 KB) | `assets/projects/website-portfolio-thumb.jpg` (900 px) |
| `assets/projects/berburu-mora.png` (663 KB) | `assets/projects/berburu-mora-thumb.jpg` (900 px) |

## Getting Started

The site needs no installation. Either open `index.html` directly in a browser or serve the folder locally for the best experience:

```powershell
# From the project root
python -m http.server 5500
```

Then open <http://localhost:5500>.

## CMS

All site content lives in [`data/content.json`](data/content.json) and `index.html` is generated from it. A small, zero-dependency Node.js CMS lets you edit everything — name, hero, about, tech stack, projects, contact, footer — from a browser with a live preview.

**Requirements:** Node.js 18+ (no `npm install` needed).

```powershell
# Start the CMS (http://127.0.0.1:3000/admin/)
npm run cms
# or
node cms/server.js
```

| URL | What it is |
| --- | --- |
| <http://127.0.0.1:3000/admin/> | Admin editor with live preview (redirects to `/login` when auth is enabled) |
| <http://127.0.0.1:3000/login> | Admin login page |
| <http://127.0.0.1:3000/> | The published site (served from `index.html`) |

**What you can edit:** site metadata (title, description, OG tags, favicon, title marquee), navigation, hero (name, role, typed phrases, buttons, socials, avatar, floating badges), about (paragraphs, interests, stats, terminal card), tech stack (categories + icons, search keywords, upload icons), projects (categories, cards, screenshots, tech tags, links), contact (email, links, CTA) and footer.

**How saving works:**

- Press **Save** (or `Ctrl+S`) to validate, write `data/content.json` and regenerate `index.html` in one step.
- Every save snapshots the previous `data/content.json` into `data/backups/` (last 20 kept). Use **Backups** in the top bar to load one back into the editor.
- **Export** downloads the content as JSON; **Import** loads a JSON file into the editor (save to publish).
- Images can be uploaded from the image picker into `assets/`, `assets/icons/` or `assets/projects/`.
- The live preview uses the same renderer as the build, so what you see is what gets published.

**Configuration (environment variables):**

| Variable | Default | Description |
| --- | --- | --- |
| `CMS_PORT` / `PORT` | `3000` | Port to listen on |
| `CMS_HOST` | `127.0.0.1` | Bind address |
| `ADMIN_USER` | *(empty)* | Admin login username |
| `ADMIN_PASS` | *(empty)* | Admin login password |
| `CMS_PASSWORD` | *(empty)* | Legacy alias for `ADMIN_PASS` (used only if `ADMIN_PASS` is empty) |

**Login:** credentials are read from `.env` in the project root (copy `.env.example` to `.env` and edit it). When `ADMIN_USER` and `ADMIN_PASS` are set, opening `/admin/` redirects to `/login`; the session lasts 8 hours and is stored in an `HttpOnly`, `SameSite=Strict` cookie. Login is rate limited to **5 attempts per IP per 15 minutes** — the 6th attempt is blocked with HTTP 429 until the window expires, and a successful login resets the counter. If neither variable is set, the CMS runs open in local mode (a warning is printed when bound to a non-local host).

```powershell
Copy-Item .env.example .env
# edit .env, then
npm run cms
```

**Rebuilding without the CMS:**

```powershell
node cms/build.js          # regenerate index.html from data/content.json
node cms/build.js --check  # verify index.html is in sync (exit code 1 if not)
```

**Deployment:** only `index.html`, `styles.css`, `script.js` and `assets/` need to be deployed. `cms/` and `data/` are authoring tools and are never served publicly by the CMS server. Commit the regenerated `index.html` along with `data/content.json`.

## Customization

The recommended way is the CMS described above. If you edit `data/content.json` directly, run `npm run build` afterwards to regenerate `index.html`. The markup notes below describe what the renderer produces.

### Add or edit a project

Project cards live in `#projects-grid` inside `index.html`. Each card is an `<article class="project-card">` with:

```html
<article class="project-card" data-category="backend" data-reveal>
    <div class="project-image">
        <img src="assets/projects/my-project.png" alt="My Project screenshot" loading="lazy" decoding="async">
        <span class="project-badge">Backend &amp; API</span>
    </div>
    <div class="project-content">
        <h3>My Project</h3>
        <p>Short description of what the project does.</p>
        <div class="project-tech">
            <span class="tech-tag">Go</span>
        </div>
        <div class="project-links">
            <a href="https://github.com/RahadyanRizqy/my-project" class="project-link" target="_blank" rel="noopener noreferrer">
                <i class="fab fa-github" aria-hidden="true"></i> GitHub
            </a>
        </div>
    </div>
</article>
```

`data-category` must be one of the filter values: `web`, `backend`, `devops`, `automation`, or `desktop`.

### Add or edit a tech icon

Tech icons live in `#skill-grid` in `index.html`. Each item needs a `data-category` (`languages`, `web`, `cloud`, `infra`, or `tools`) and a `data-name` used by the search box:

```html
<a href="https://example.com" target="_blank" rel="noopener noreferrer"
   class="skill-icon" data-category="languages" data-name="Example language"
   data-tip="Example" aria-label="Example">
    <img src="assets/icons/example-logo.svg" alt="" width="48" height="48" loading="lazy" decoding="async">
</a>
```

### Theme colors

All colors, shadows, and radii are CSS custom properties defined at the top of `styles.css`. Edit `:root` for the dark theme and `[data-theme="light"]` for the light theme.

### Links & personal data

Update the contact items (`#contact`) and social links in the hero when your email, LinkedIn, or GitHub changes. The email copy button reads its value from `data-email` on the `#copy-email` button.

## Deployment

The site is a static bundle, so any static host works. It is currently hosted on **Cloudflare Pages**:

- **Build command:** none
- **Output directory:** `/` (project root)
- **Files to deploy:** `index.html`, `styles.css`, `script.js`, `assets/`

## License

Personal project — content and project assets belong to Rahadyan Rizqy. Feel free to reference the structure, but please replace personal content and assets before reusing it.
