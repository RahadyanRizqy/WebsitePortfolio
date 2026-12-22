(() => {
    'use strict';

    const doc = document;
    const root = doc.documentElement;
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const prefersReducedMotion = () => reducedMotionQuery.matches;

    /* ---------------------------------------------------------------------
       Theme toggle
       --------------------------------------------------------------------- */
    const THEME_KEY = 'portfolio-theme';
    const themeToggle = doc.getElementById('theme-toggle');

    function applyTheme(theme) {
        root.dataset.theme = theme;
        const isLight = theme === 'light';
        const meta = doc.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', isLight ? '#e8eaf2' : '#1a1b26');
        if (themeToggle) {
            const label = isLight ? 'Switch to dark theme' : 'Switch to light theme';
            themeToggle.setAttribute('aria-label', label);
            themeToggle.setAttribute('title', label);
        }
    }

    function initTheme() {
        let saved = null;
        try {
            saved = localStorage.getItem(THEME_KEY);
        } catch (e) { /* storage unavailable */ }
        applyTheme(saved === 'light' ? 'light' : 'dark');

        if (!themeToggle) return;
        themeToggle.addEventListener('click', () => {
            const next = root.dataset.theme === 'light' ? 'dark' : 'light';
            applyTheme(next);
            try {
                localStorage.setItem(THEME_KEY, next);
            } catch (e) { /* storage unavailable */ }
        });
    }

    /* ---------------------------------------------------------------------
       Mobile navigation
       --------------------------------------------------------------------- */
    const navbar = doc.querySelector('.navbar');
    const navToggle = doc.getElementById('nav-toggle');
    const navMenu = doc.getElementById('nav-menu');
    const desktopMedia = window.matchMedia('(min-width: 861px)');

    function setNavOpen(open) {
        if (!navToggle || !navMenu) return;
        navToggle.setAttribute('aria-expanded', String(open));
        navMenu.classList.toggle('is-open', open);
        doc.body.classList.toggle('nav-open', open);
    }

    function initNav() {
        if (!navToggle || !navMenu) return;

        navToggle.addEventListener('click', () => {
            setNavOpen(navToggle.getAttribute('aria-expanded') !== 'true');
        });

        navMenu.addEventListener('click', (event) => {
            if (event.target.closest('a')) setNavOpen(false);
        });

        doc.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && navMenu.classList.contains('is-open')) {
                setNavOpen(false);
                navToggle.focus();
            }
        });

        doc.addEventListener('click', (event) => {
            if (!navMenu.classList.contains('is-open')) return;
            if (!event.target.closest('.navbar')) setNavOpen(false);
        });

        const onBreakpointChange = (event) => {
            if (event.matches) setNavOpen(false);
        };
        if (typeof desktopMedia.addEventListener === 'function') {
            desktopMedia.addEventListener('change', onBreakpointChange);
        } else if (typeof desktopMedia.addListener === 'function') {
            desktopMedia.addListener(onBreakpointChange);
        }
    }

    /* ---------------------------------------------------------------------
       Scroll progress, navbar state, active link, back-to-top
       --------------------------------------------------------------------- */
    const progressBar = doc.getElementById('scroll-progress-bar');
    const toTop = doc.getElementById('to-top');
    const navLinks = Array.from(doc.querySelectorAll('.nav-link'));
    const sections = navLinks
        .map((link) => doc.querySelector(link.getAttribute('href')))
        .filter(Boolean);

    let scrollTicking = false;

    function updateActiveSection(scrollY) {
        if (!sections.length) return;
        const viewport = window.innerHeight;
        const docHeight = root.scrollHeight;
        let currentId = sections[0].id;

        sections.forEach((section) => {
            if (scrollY >= section.offsetTop - viewport * 0.35) {
                currentId = section.id;
            }
        });

        if (scrollY + viewport >= docHeight - 2) {
            currentId = sections[sections.length - 1].id;
        }

        navLinks.forEach((link) => {
            const isActive = link.getAttribute('href') === `#${currentId}`;
            link.classList.toggle('active', isActive);
            if (isActive) {
                link.setAttribute('aria-current', 'location');
            } else {
                link.removeAttribute('aria-current');
            }
        });
    }

    function handleScroll() {
        if (scrollTicking) return;
        scrollTicking = true;

        window.requestAnimationFrame(() => {
            const scrollY = window.scrollY || window.pageYOffset;
            const scrollable = root.scrollHeight - window.innerHeight;
            const progress = scrollable > 0 ? Math.min(scrollY / scrollable, 1) : 0;

            if (progressBar) progressBar.style.width = `${(progress * 100).toFixed(2)}%`;
            if (navbar) navbar.classList.toggle('is-scrolled', scrollY > 8);
            if (toTop) toTop.classList.toggle('is-visible', scrollY > 600);

            updateActiveSection(scrollY);
            scrollTicking = false;
        });
    }

    function initScrollEffects() {
        window.addEventListener('scroll', handleScroll, { passive: true });
        window.addEventListener('resize', handleScroll);
        handleScroll();

        if (toTop) {
            toTop.addEventListener('click', () => {
                window.scrollTo({
                    top: 0,
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth'
                });
            });
        }
    }

    /* ---------------------------------------------------------------------
       Reveal on scroll + counters
       --------------------------------------------------------------------- */
    function initReveal() {
        const items = Array.from(doc.querySelectorAll('[data-reveal]'));
        if (!items.length) return;

        items.forEach((el) => {
            const parent = el.parentElement;
            if (!parent) return;
            const siblings = Array.from(parent.children).filter((child) => child.hasAttribute('data-reveal'));
            const index = siblings.indexOf(el);
            if (siblings.length > 1 && (parent.classList.contains('projects-grid') || parent.classList.contains('contact-grid') || parent.classList.contains('about-stats'))) {
                el.style.setProperty('--reveal-delay', `${(index % 3) * 80}ms`);
            }
        });

        if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
            items.forEach((el) => el.classList.add('is-visible'));
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            });
        }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

        items.forEach((el) => observer.observe(el));
    }

    function initCounters() {
        const counters = Array.from(doc.querySelectorAll('[data-count]'));
        if (!counters.length) return;

        const render = (el, value) => {
            const output = el.querySelector('.stat-value');
            if (output) output.textContent = `${value}${el.dataset.suffix || ''}`;
        };

        if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
            counters.forEach((el) => render(el, Number(el.dataset.count)));
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                observer.unobserve(el);

                const target = Number(el.dataset.count);
                const duration = 1200;
                const start = performance.now();

                const frame = (now) => {
                    const progress = Math.min((now - start) / duration, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);
                    render(el, Math.round(target * eased));
                    if (progress < 1) window.requestAnimationFrame(frame);
                };

                window.requestAnimationFrame(frame);
            });
        }, { threshold: 0.5 });

        counters.forEach((el) => observer.observe(el));
    }

    /* ---------------------------------------------------------------------
       Tech stack filters + search
       --------------------------------------------------------------------- */
    function initSkillFilters() {
        const grid = doc.getElementById('skill-grid');
        if (!grid) return;

        const icons = Array.from(grid.querySelectorAll('.skill-icon'));
        const filterButtons = Array.from(doc.querySelectorAll('#skill-filters .chip'));
        const searchInput = doc.getElementById('skill-search');
        const countEl = doc.getElementById('skills-count');
        const emptyEl = doc.getElementById('skills-empty');
        const resetBtn = doc.getElementById('skill-reset');
        const state = { category: 'all', query: '' };

        const apply = () => {
            const query = state.query.trim().toLowerCase();
            let visible = 0;

            icons.forEach((icon) => {
                const inCategory = state.category === 'all' || icon.dataset.category === state.category;
                const haystack = `${icon.dataset.name || ''} ${icon.dataset.tip || ''}`.toLowerCase();
                const matchesQuery = !query || haystack.includes(query);
                const show = inCategory && matchesQuery;
                icon.classList.toggle('is-hidden', !show);
                if (show) visible += 1;
            });

            if (countEl) {
                countEl.textContent = `Showing ${visible} of ${icons.length} technologies`;
            }
            if (emptyEl) emptyEl.hidden = visible !== 0;
        };

        const setCategory = (category) => {
            state.category = category;
            filterButtons.forEach((button) => {
                const active = button.dataset.filter === category;
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-pressed', String(active));
            });
            apply();
        };

        filterButtons.forEach((button) => {
            button.addEventListener('click', () => setCategory(button.dataset.filter));
        });

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                state.query = searchInput.value;
                apply();
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (searchInput) searchInput.value = '';
                state.query = '';
                setCategory('all');
                if (searchInput) searchInput.focus();
            });
        }

        apply();
    }

    /* ---------------------------------------------------------------------
       Project filters
       --------------------------------------------------------------------- */
    function initProjectFilters() {
        const grid = doc.getElementById('projects-grid');
        if (!grid) return;

        const cards = Array.from(grid.querySelectorAll('.project-card'));
        const filterButtons = Array.from(doc.querySelectorAll('#project-filters .chip'));
        const countEl = doc.getElementById('projects-count');
        const emptyEl = doc.getElementById('projects-empty');

        const apply = (category, animate = true) => {
            let visible = 0;

            cards.forEach((card) => {
                const show = category === 'all' || card.dataset.category === category;
                card.classList.toggle('is-hidden', !show);

                if (show) {
                    visible += 1;
                    if (animate && !prefersReducedMotion()) {
                        card.classList.remove('is-entering');
                        void card.offsetWidth;
                        card.classList.add('is-entering');
                    }
                } else {
                    card.classList.remove('is-entering');
                }
            });

            if (countEl) {
                countEl.textContent = `Showing ${visible} of ${cards.length} projects`;
            }
            if (emptyEl) emptyEl.hidden = visible !== 0;
        };

        grid.addEventListener('animationend', (event) => {
            const card = event.target.closest('.project-card');
            if (card) card.classList.remove('is-entering');
        });

        filterButtons.forEach((button) => {
            button.addEventListener('click', () => {
                filterButtons.forEach((chip) => {
                    const active = chip === button;
                    chip.classList.toggle('is-active', active);
                    chip.setAttribute('aria-pressed', String(active));
                });
                apply(button.dataset.filter);
            });
        });

        apply('all', false);
    }

    /* ---------------------------------------------------------------------
       Typewriter
       --------------------------------------------------------------------- */
    function initTypewriter() {
        const output = doc.getElementById('typed-text');
        if (!output) return;

        let phrases = [];
        try {
            phrases = JSON.parse(output.dataset.phrases || '[]').filter((p) => typeof p === 'string' && p);
        } catch (e) { /* invalid data-phrases */ }
        if (!phrases.length) return;

        if (prefersReducedMotion() || phrases.length === 1) {
            output.textContent = phrases[0];
            return;
        }

        const TYPE_MS = 65;
        const DELETE_MS = 32;
        const HOLD_MS = 1900;
        const GAP_MS = 420;

        let phraseIndex = 0;
        let charIndex = 0;
        let deleting = false;

        const step = () => {
            const phrase = phrases[phraseIndex];

            if (!deleting) {
                charIndex += 1;
                output.textContent = phrase.slice(0, charIndex);
                if (charIndex >= phrase.length) {
                    deleting = true;
                    window.setTimeout(step, HOLD_MS);
                    return;
                }
                window.setTimeout(step, TYPE_MS + Math.random() * 45);
            } else {
                charIndex -= 1;
                output.textContent = phrase.slice(0, charIndex);
                if (charIndex <= 0) {
                    deleting = false;
                    phraseIndex = (phraseIndex + 1) % phrases.length;
                    window.setTimeout(step, GAP_MS);
                    return;
                }
                window.setTimeout(step, DELETE_MS);
            }
        };

        window.setTimeout(step, 900);
    }

    /* ---------------------------------------------------------------------
       Title marquee (kept from the original site)
       --------------------------------------------------------------------- */
    function initTitleMarquee() {
        const baseText = doc.body.dataset.titleMarquee || '';
        if (prefersReducedMotion() || !baseText.trim()) return;

        let pos = 0;

        const tick = () => {
            doc.title = baseText.slice(pos) + baseText.slice(0, pos);
            pos += 1;
            if (pos > baseText.length) {
                pos = 0;
                window.setTimeout(tick, 2000);
                return;
            }
            window.setTimeout(tick, 180);
        };

        window.setTimeout(tick, 1200);
    }

    /* ---------------------------------------------------------------------
       Copy email + toast
       --------------------------------------------------------------------- */
    const toastContainer = doc.getElementById('toast-container');

    function showToast(message, iconClass = 'fa-check') {
        if (!toastContainer) return;

        const toast = doc.createElement('div');
        toast.className = 'toast';

        const icon = doc.createElement('i');
        icon.className = `fas ${iconClass}`;
        icon.setAttribute('aria-hidden', 'true');

        const text = doc.createElement('span');
        text.textContent = message;

        toast.append(icon, text);
        toastContainer.appendChild(toast);

        window.setTimeout(() => {
            toast.classList.add('is-leaving');
            window.setTimeout(() => toast.remove(), 260);
        }, 2600);
    }

    async function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (e) { /* fall through to legacy copy */ }
        }

        try {
            const textarea = doc.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.top = '-1000px';
            textarea.style.opacity = '0';
            doc.body.appendChild(textarea);
            textarea.select();
            const ok = doc.execCommand('copy');
            textarea.remove();
            return ok;
        } catch (e) {
            return false;
        }
    }

    function initCopyEmail() {
        const button = doc.getElementById('copy-email');
        if (!button) return;

        const icon = button.querySelector('i');
        let resetTimer = null;

        button.addEventListener('click', async () => {
            const email = button.dataset.email || '';
            const copied = await copyText(email);

            if (!copied) {
                showToast('Could not copy — please copy it manually', 'fa-circle-exclamation');
                return;
            }

            button.classList.add('is-copied');
            button.setAttribute('aria-label', 'Email copied');
            if (icon) icon.className = 'fas fa-check';
            showToast('Email copied to clipboard');

            window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
                button.classList.remove('is-copied');
                button.setAttribute('aria-label', 'Copy email address');
                if (icon) icon.className = 'fas fa-copy';
            }, 2000);
        });
    }

    /* ---------------------------------------------------------------------
       Footer year
       --------------------------------------------------------------------- */
    function initFooterYear() {
        const yearEl = doc.getElementById('year');
        if (yearEl) yearEl.textContent = String(new Date().getFullYear());
    }

    function init() {
        initTheme();
        initNav();
        initScrollEffects();
        initReveal();
        initCounters();
        initSkillFilters();
        initProjectFilters();
        initTypewriter();
        initTitleMarquee();
        initCopyEmail();
        initFooterYear();
    }

    if (doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
