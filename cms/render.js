'use strict';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

// Text nodes don't need quote escaping; keeping apostrophes readable makes the output diff-friendly.
function text(value) {
    return String(value == null ? '' : value).replace(/[&<>]/g, (ch) => ESCAPES[ch]);
}

function safeUrl(value) {
    const url = String(value == null ? '' : value).trim();
    if (!url) return '#';
    if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '#';
    return url;
}

function isExternal(url) {
    return /^https?:/i.test(url);
}

function externalAttrs(url) {
    return isExternal(url) ? ' target="_blank" rel="noopener noreferrer"' : '';
}

function iconClass(value) {
    return String(value || '').replace(/[^a-z0-9 _-]/gi, '').trim();
}

// Supports `code` and [label](url) inside descriptions; everything else is escaped.
function inline(value) {
    const source = String(value == null ? '' : value);
    const pattern = /`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
    let out = '';
    let last = 0;
    let match;
    while ((match = pattern.exec(source))) {
        out += text(source.slice(last, match.index));
        if (match[1] !== undefined) {
            out += `<code>${text(match[1])}</code>`;
        } else {
            const url = safeUrl(match[3]);
            out += `<a href="${esc(url)}" class="inline-link"${externalAttrs(url)}>${text(match[2])}</a>`;
        }
        last = pattern.lastIndex;
    }
    return out + text(source.slice(last));
}

function list(items) {
    return Array.isArray(items) ? items : [];
}

function sizeAttrs(width, height) {
    const w = Number(width);
    const h = Number(height);
    return w > 0 && h > 0 ? ` width="${w}" height="${h}"` : '';
}

function indent(block, spaces) {
    const pad = ' '.repeat(spaces);
    return block.split('\n').map((line) => (line ? pad + line : line)).join('\n');
}

function renderHead(site) {
    const title = esc(site.title);
    const ogDescription = esc(site.ogDescription || site.description);
    const url = esc(safeUrl(site.url));
    const ogImage = esc(safeUrl(site.ogImage));
    return `<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${text(site.title)}</title>
    <meta name="description" content="${esc(site.description)}">
    <meta name="author" content="${esc(site.author)}">
    <meta name="theme-color" content="${esc(site.themeColor || '#1a1b26')}">
    <link rel="canonical" href="${url}">

    <meta property="og:type" content="website">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${ogDescription}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${ogImage}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${ogDescription}">
    <meta name="twitter:image" content="${ogImage}">

    <link rel="icon" href="${esc(safeUrl(site.favicon))}">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400&amp;family=Roboto+Mono:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&amp;display=swap" rel="stylesheet">
    <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" rel="stylesheet">
    <link rel="stylesheet" href="styles.css">

    <script>
        (function () {
            try {
                var saved = localStorage.getItem('portfolio-theme');
                if (saved === 'light' || saved === 'dark') {
                    document.documentElement.dataset.theme = saved;
                }
            } catch (e) { /* storage unavailable */ }
            document.documentElement.classList.add('js');
        })();
    </script>
</head>`;
}

function renderNav(nav) {
    const links = list(nav.links).map((link, i) => {
        const active = i === 0 ? ' active" aria-current="location' : '';
        return `        <li class="nav-item"><a href="${esc(safeUrl(link.href))}" class="nav-link${active}">${text(link.label)}</a></li>`;
    }).join('\n');
    const home = esc(safeUrl(list(nav.links)[0] ? nav.links[0].href : '#home'));
    return `<!-- Navigation -->
<nav class="navbar" aria-label="Primary">
    <div class="nav-container">
        <a href="${home}" class="nav-logo" aria-label="${esc(nav.logoLabel)}">
            <span class="logo-prompt">${text(nav.logoPrompt)}</span><span class="logo-name gradient-text">${text(nav.logoName)}</span>
        </a>

        <ul class="nav-menu" id="nav-menu">
${indent(links, 4)}
        </ul>

        <div class="nav-actions">
            <button type="button" class="icon-btn theme-toggle" id="theme-toggle" aria-label="Switch to light theme" title="Switch to light theme">
                <i class="fas fa-sun theme-icon-sun" aria-hidden="true"></i>
                <i class="fas fa-moon theme-icon-moon" aria-hidden="true"></i>
            </button>
            <button type="button" class="nav-toggle" id="nav-toggle" aria-label="Toggle navigation menu" aria-controls="nav-menu" aria-expanded="false">
                <span class="bar"></span>
                <span class="bar"></span>
                <span class="bar"></span>
            </button>
        </div>
    </div>
</nav>`;
}

function renderHero(hero) {
    const phrases = list(hero.typedPhrases).filter((p) => String(p).trim());
    const socials = list(hero.socials).map((s) => {
        const url = safeUrl(s.url);
        return `<li>
    <a href="${esc(url)}"${externalAttrs(url)} aria-label="${esc(s.ariaLabel || s.title)}" title="${esc(s.title)}">
        <i class="${esc(iconClass(s.icon))}" aria-hidden="true"></i>
    </a>
</li>`;
    }).join('\n');
    const badges = list(hero.floatingBadges).slice(0, 4).map((src, i) =>
        `<span class="float-badge float-badge-${i + 1}" aria-hidden="true"><img src="${esc(safeUrl(src))}" alt="" width="24" height="24"></span>`
    ).join('\n');
    const primary = hero.primaryButton || {};
    const secondary = hero.secondaryButton || {};

    return `<!-- Hero Section -->
<section id="home" class="hero">
    <div class="hero-bg" aria-hidden="true"></div>
    <div class="container hero-container">
        <div class="hero-content">
            <div class="hero-text" data-reveal>
                <p class="hero-eyebrow"><span class="prompt" aria-hidden="true">$</span> ${text(hero.eyebrow)}</p>
                <h1 class="hero-title">
                    <span class="gradient-text">${text(hero.titleHighlight)}</span><br>${text(hero.titleRest)}
                </h1>
                <p class="hero-typed" aria-hidden="true">
                    <span class="typed-prefix">&gt;</span>
                    <span id="typed-text" data-phrases="${esc(JSON.stringify(phrases))}">${text(phrases[0] || '')}</span><span class="typed-cursor"></span>
                </p>
                <p class="hero-description">
                    ${text(hero.description)}
                </p>
                <div class="hero-buttons">
                    <a href="${esc(safeUrl(primary.href))}" class="btn btn-primary">
                        ${text(primary.label)} <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </a>
                    <a href="${esc(safeUrl(secondary.href))}" class="btn btn-secondary">${text(secondary.label)}</a>
                </div>
                <ul class="hero-socials" aria-label="Social links">
${indent(socials, 20)}
                </ul>
            </div>

            <div class="hero-visual" data-reveal>
                <div class="hero-avatar">
                    <span class="orbit orbit-1" aria-hidden="true"></span>
                    <span class="orbit orbit-2" aria-hidden="true"></span>
                    <div class="avatar-frame">
                        <img src="${esc(safeUrl(hero.avatar && hero.avatar.src))}" alt="${esc(hero.avatar && hero.avatar.alt)}" width="320" height="320" fetchpriority="high">
                    </div>
${indent(badges, 20)}
                </div>
                <h2 class="hero-name">${text(hero.name)}</h2>
                <p class="hero-role-tag">${text(hero.roleTag)}</p>
            </div>
        </div>

        <a href="#about" class="scroll-cue" aria-label="Scroll to About section">
            <span class="scroll-cue-text">scroll</span>
            <span class="scroll-cue-line" aria-hidden="true"></span>
        </a>
    </div>
</section>`;
}

function sectionHeader(section) {
    const subtitle = section.subtitle ? `\n    <p class="section-subtitle">${text(section.subtitle)}</p>` : '';
    return `<header class="section-header" data-reveal>
    <span class="section-eyebrow">${text(section.eyebrow)}</span>
    <h2 class="section-title">${text(section.title)}</h2>${subtitle}
</header>`;
}

function renderAbout(about) {
    const paragraphs = list(about.paragraphs).map((p) => `<p>\n    ${text(p)}\n</p>`).join('\n');
    const interests = list(about.interests).map((i) =>
        `<span class="pill"><i class="${esc(iconClass(i.icon))}" aria-hidden="true"></i> ${text(i.label)}</span>`
    ).join('\n');
    const stats = list(about.stats).map((s) => {
        const value = Number(s.value) || 0;
        const suffix = s.suffix || '';
        return `<div class="stat" data-reveal data-count="${value}" data-suffix="${esc(suffix)}">
    <h3><span class="stat-value">${value}${text(suffix)}</span></h3>
    <p>${text(s.label)}</p>
</div>`;
    }).join('\n');
    const terminal = about.terminal || {};
    const lines = list(terminal.lines).map((line) => `<span class="t-out">${text(line)}</span>`).join('\n');

    return `<!-- About Section -->
<section id="about" class="about">
    <div class="container">
${indent(sectionHeader(about), 8)}

        <div class="about-grid">
            <div class="about-text" data-reveal>
${indent(paragraphs, 16)}
                <div class="about-tags" aria-label="Interests">
${indent(interests, 20)}
                </div>
            </div>

            <aside class="about-side">
                <div class="about-stats">
${indent(stats, 20)}
                </div>

                <div class="terminal-card" data-reveal aria-label="Current focus">
                    <div class="terminal-bar" aria-hidden="true">
                        <span class="dot dot-red"></span>
                        <span class="dot dot-yellow"></span>
                        <span class="dot dot-green"></span>
                        <span class="terminal-title">${text(terminal.title)}</span>
                    </div>
                    <pre class="terminal-body"><code><span class="t-prompt">$</span> ${text(terminal.command)}
${lines}
<span class="t-prompt">$</span> <span class="terminal-cursor" aria-hidden="true"></span></code></pre>
                </div>
            </aside>
        </div>
    </div>
</section>`;
}

function filterChips(categories) {
    return ['<button type="button" class="chip is-active" data-filter="all" aria-pressed="true">All</button>']
        .concat(list(categories).map((c) =>
            `<button type="button" class="chip" data-filter="${esc(c.id)}" aria-pressed="false">${text(c.label)}</button>`
        )).join('\n');
}

function renderSkills(skills) {
    const items = list(skills.items);
    const icons = items.map((s) => {
        const url = safeUrl(s.url);
        const label = s.ariaLabel || s.name;
        return `<a href="${esc(url)}"${externalAttrs(url)} class="skill-icon" data-category="${esc(s.category)}" data-name="${esc(s.keywords || s.name)}" data-tip="${esc(s.name)}" aria-label="${esc(label)}">
    <img src="${esc(safeUrl(s.icon))}" alt="" width="48" height="48" loading="lazy" decoding="async">
</a>`;
    }).join('\n');

    return `<!-- Skills Section -->
<section id="skills" class="skills">
    <div class="container">
${indent(sectionHeader(skills), 8)}

        <div class="skills-toolbar" data-reveal>
            <div class="filter-chips" id="skill-filters" role="group" aria-label="Filter tech stack by category">
${indent(filterChips(skills.categories), 16)}
            </div>
            <div class="skills-search">
                <i class="fas fa-search" aria-hidden="true"></i>
                <label class="sr-only" for="skill-search">Search tech stack</label>
                <input type="search" id="skill-search" placeholder="${esc(skills.searchPlaceholder)}" autocomplete="off" spellcheck="false">
            </div>
        </div>

        <p class="filter-count" id="skills-count" aria-live="polite">Showing ${items.length} of ${items.length} technologies</p>

        <div class="skill-grid" id="skill-grid">
${indent(icons, 12)}
        </div>

        <p class="skills-empty" id="skills-empty" hidden>
            ${text(skills.emptyText)}
            <button type="button" class="text-btn" id="skill-reset">Reset filters</button>
        </p>
    </div>
</section>`;
}

function renderProject(project, categories) {
    const category = list(categories).find((c) => c.id === project.category);
    const badge = `<span class="project-badge">${text(category ? category.label : project.category)}</span>`;
    const image = project.image || {};
    const media = image.src
        ? `<div class="project-image">
    <img src="${esc(safeUrl(image.src))}" alt="${esc(image.alt || project.title + ' screenshot')}"${sizeAttrs(image.width, image.height)} loading="lazy" decoding="async">
    ${badge}
</div>`
        : `<div class="project-image project-image--placeholder" aria-hidden="true">
    <i class="${esc(iconClass(project.placeholderIcon) || 'fas fa-folder-open')}"></i>
    ${badge}
</div>`;
    const tech = list(project.tech).map((t) => `<span class="tech-tag">${text(t)}</span>`).join('\n');
    const links = list(project.links).map((l) => {
        const url = safeUrl(l.url);
        return `<a href="${esc(url)}" class="project-link"${externalAttrs(url)}>
    <i class="${esc(iconClass(l.icon) || 'fas fa-link')}" aria-hidden="true"></i> ${text(l.label)}
</a>`;
    }).join('\n');

    return `<article class="project-card" data-category="${esc(project.category)}" data-reveal>
${indent(media, 4)}
    <div class="project-content">
        <h3>${text(project.title)}</h3>
        <p>${inline(project.description)}</p>
        <div class="project-tech">
${indent(tech, 12)}
        </div>
        <div class="project-links">
${indent(links, 12)}
        </div>
    </div>
</article>`;
}

function renderProjects(projects) {
    const items = list(projects.items);
    const cards = items.map((p) => renderProject(p, projects.categories)).join('\n\n');

    return `<!-- Projects Section -->
<section id="projects" class="projects">
    <div class="container">
${indent(sectionHeader(projects), 8)}

        <div class="filter-chips project-filters" id="project-filters" role="group" aria-label="Filter projects by category" data-reveal>
${indent(filterChips(projects.categories), 12)}
        </div>

        <p class="filter-count" id="projects-count" aria-live="polite">Showing ${items.length} of ${items.length} projects</p>

        <div class="projects-grid" id="projects-grid">
${indent(cards, 12)}
        </div>

        <p class="projects-empty" id="projects-empty" hidden>${text(projects.emptyText)}</p>
    </div>
</section>`;
}

function renderContact(contact) {
    const email = String(contact.email || '').trim();
    const emailItem = email ? `<div class="contact-item" data-reveal>
    <div class="contact-icon" aria-hidden="true"><i class="fas fa-envelope"></i></div>
    <div class="contact-body">
        <h3>Email</h3>
        <p><a href="mailto:${esc(email)}">${text(email)}</a></p>
    </div>
    <button type="button" class="copy-btn" id="copy-email" data-email="${esc(email)}" aria-label="Copy email address" title="Copy email address">
        <i class="fas fa-copy" aria-hidden="true"></i>
    </button>
</div>` : '';
    const links = list(contact.links).map((l) => {
        const url = safeUrl(l.url);
        return `<a class="contact-item" href="${esc(url)}"${externalAttrs(url)} data-reveal>
    <div class="contact-icon" aria-hidden="true"><i class="${esc(iconClass(l.icon))}"></i></div>
    <div class="contact-body">
        <h3>${text(l.title)}</h3>
        <p>${text(l.display)}</p>
    </div>
    <i class="fas fa-arrow-up-right-from-square contact-arrow" aria-hidden="true"></i>
</a>`;
    });
    const items = (emailItem ? [emailItem] : []).concat(links).join('\n\n');
    const cta = contact.cta || {};

    return `<!-- Contact Section -->
<section id="contact" class="contact">
    <div class="container">
${indent(sectionHeader(contact), 8)}

        <div class="contact-grid">
${indent(items, 12)}
        </div>

        <div class="contact-cta" data-reveal>
            <div>
                <h3>${text(cta.title)}</h3>
                <p>${text(cta.text)}</p>
            </div>
            <a href="${esc(safeUrl(cta.buttonHref))}" class="btn btn-primary">
                ${text(cta.buttonLabel)} <i class="fas fa-paper-plane" aria-hidden="true"></i>
            </a>
        </div>
    </div>
</section>`;
}

function renderFooter(footer) {
    const hosted = footer.hostedLabel
        ? ` | ${text(footer.hostedText)}
        <a href="${esc(safeUrl(footer.hostedUrl))}" target="_blank" rel="noopener noreferrer">${text(footer.hostedLabel)}</a>`
        : '';
    return `<!-- Footer -->
<footer class="footer">
    <div class="container footer-inner">
        <p>© <span id="year">${new Date().getFullYear()}</span> ${text(footer.owner)}${hosted}
        </p>
        <p class="footer-sub">${text(footer.subtext)}</p>
    </div>
</footer>`;
}

function render(content) {
    const c = content || {};
    const site = c.site || {};
    return `<!DOCTYPE html>
<html lang="${esc(site.lang || 'en')}" data-theme="dark">
${renderHead(site)}
<body data-title-marquee="${esc(site.titleMarquee || '')}">
    <a class="skip-link" href="#main">Skip to content</a>

    <div class="scroll-progress" aria-hidden="true">
        <span id="scroll-progress-bar"></span>
    </div>

${indent(renderNav(c.nav || {}), 4)}

    <main id="main">
${indent(renderHero(c.hero || {}), 8)}

${indent(renderAbout(c.about || {}), 8)}

${indent(renderSkills(c.skills || {}), 8)}

${indent(renderProjects(c.projects || {}), 8)}

${indent(renderContact(c.contact || {}), 8)}
    </main>

${indent(renderFooter(c.footer || {}), 4)}

    <button type="button" class="to-top" id="to-top" aria-label="Back to top" title="Back to top">
        <i class="fas fa-arrow-up" aria-hidden="true"></i>
    </button>

    <div class="toast-container" id="toast-container" aria-live="polite" aria-atomic="true"></div>

    <script src="script.js"></script>
</body>
</html>
`;
}

module.exports = { render, esc, safeUrl, inline };
