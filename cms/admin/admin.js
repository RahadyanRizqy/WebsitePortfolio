(() => {
    'use strict';

    const $ = (sel, root = document) => root.querySelector(sel);
    const state = {
        content: null,
        assets: { root: [], icons: [], projects: [] },
        section: 'site',
        dirty: false,
        previewOn: true,
        open: new Set(),
        assetTarget: null,
        assetDir: 'root'
    };

    /* ---------------------------------------------------------------------
       API helpers
       --------------------------------------------------------------------- */
    async function api(method, url, body) {
        const opts = { method, headers: { 'X-CMS-Request': '1' } };
        if (body !== undefined) {
            if (body instanceof Blob) {
                opts.body = body;
                opts.headers['Content-Type'] = 'application/octet-stream';
            } else {
                opts.headers['Content-Type'] = 'application/json';
                opts.body = JSON.stringify(body);
            }
        }
        const res = await fetch(url, opts);
        if (res.status === 401 && url !== '/api/login') {
            window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
            throw new Error('Session expired');
        }
        const type = res.headers.get('content-type') || '';
        const data = type.includes('json') ? await res.json() : await res.text();
        if (!res.ok) {
            const err = new Error((data && data.error) || `Request failed (${res.status})`);
            err.errors = data && data.errors;
            throw err;
        }
        return data;
    }

    /* ---------------------------------------------------------------------
       DOM helpers
       --------------------------------------------------------------------- */
    function h(tag, attrs, ...children) {
        const el = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (value == null || value === false) return;
            if (key === 'class') el.className = value;
            else if (key === 'text') el.textContent = value;
            else if (key === 'html') el.innerHTML = value;
            else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
            else if (value === true) el.setAttribute(key, '');
            else el.setAttribute(key, value);
        });
        children.flat().forEach((child) => {
            if (child == null || child === false) return;
            el.append(child instanceof Node ? child : document.createTextNode(String(child)));
        });
        return el;
    }

    function getPath(obj, path) {
        return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
    }

    function setPath(obj, path, value) {
        const keys = path.split('.');
        let o = obj;
        for (let i = 0; i < keys.length - 1; i += 1) {
            const k = keys[i];
            if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
            o = o[k];
        }
        o[keys[keys.length - 1]] = value;
    }

    function fieldWrap(label, control, desc) {
        return h('div', { class: 'field' },
            label ? h('label', { class: 'field-label', text: label }) : null,
            control,
            desc ? h('div', { class: 'field-desc', text: desc }) : null
        );
    }

    function changed() {
        state.dirty = true;
        setStatus('dirty', 'Unsaved changes');
        updateButtons();
        schedulePreview();
    }

    function bindInput(input, path, { transform, onAfter } = {}) {
        input.value = getPath(state.content, path) == null ? '' : getPath(state.content, path);
        input.addEventListener('input', () => {
            const raw = input.value;
            setPath(state.content, path, transform ? transform(raw) : raw);
            changed();
            if (onAfter) onAfter(raw);
        });
        return input;
    }

    /* ---------------------------------------------------------------------
       Field builders
       --------------------------------------------------------------------- */
    function textField(label, path, opts = {}) {
        const type = opts.type || 'text';
        const input = h('input', {
            type,
            placeholder: opts.placeholder || '',
            autocomplete: 'off',
            spellcheck: 'false'
        });
        bindInput(input, path, { transform: opts.transform });
        return fieldWrap(label, input, opts.desc);
    }

    function numberField(label, path, opts = {}) {
        const input = h('input', { type: 'number', min: opts.min != null ? opts.min : 0, autocomplete: 'off' });
        bindInput(input, path, { transform: (v) => (v === '' ? 0 : Number(v)) });
        return fieldWrap(label, input, opts.desc);
    }

    function textareaField(label, path, opts = {}) {
        const ta = h('textarea', { rows: opts.rows || 3, placeholder: opts.placeholder || '' });
        bindInput(ta, path);
        return fieldWrap(label, ta, opts.desc);
    }

    function selectField(label, path, options, opts = {}) {
        const select = h('select', {},
            (opts.blank ? h('option', { value: '', text: opts.blank }) : null),
            options.map((o) => h('option', { value: o.id, text: o.label }))
        );
        select.value = getPath(state.content, path) || '';
        select.addEventListener('change', () => {
            setPath(state.content, path, select.value);
            changed();
        });
        return fieldWrap(label, select, opts.desc);
    }

    function imageField(label, path, opts = {}) {
        const dir = opts.dir || 'root';
        const input = h('input', { type: 'text', placeholder: 'assets/…', autocomplete: 'off', spellcheck: 'false' });
        const preview = h('img', { class: 'img-preview', alt: '' });
        const refreshPreview = () => {
            const src = input.value.trim();
            preview.src = src ? `/${src.replace(/^\/+/, '')}` : '';
        };
        bindInput(input, path, { onAfter: refreshPreview });
        refreshPreview();
        const control = h('div', { class: 'img-ctrl' },
            input,
            preview,
            h('button', {
                type: 'button', class: 'btn ghost', title: 'Choose from assets',
                onclick: () => openAssetDialog(path, dir)
            }, h('i', { class: 'fas fa-image' }))
        );
        return fieldWrap(label, control, opts.desc);
    }

    function tagsField(label, path, opts = {}) {
        const box = h('div', { class: 'tags-box' });
        const input = h('input', { type: 'text', class: 'tag-input', placeholder: opts.placeholder || 'Add and press Enter' });
        const render = () => {
            box.textContent = '';
            const items = getPath(state.content, path) || [];
            items.forEach((tag, i) => {
                box.append(h('span', { class: 'tag' },
                    tag,
                    h('button', {
                        type: 'button', class: 'remove-tag', 'aria-label': `Remove ${tag}`,
                        onclick: () => {
                            items.splice(i, 1);
                            setPath(state.content, path, items);
                            changed();
                            render();
                        }
                    }, '✕')
                ));
            });
            box.append(input);
        };
        const add = () => {
            const value = input.value.trim();
            if (!value) return;
            const items = getPath(state.content, path) || [];
            items.push(value);
            setPath(state.content, path, items);
            input.value = '';
            changed();
            render();
            input.focus();
        };
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                add();
            } else if (event.key === 'Backspace' && !input.value) {
                const items = getPath(state.content, path) || [];
                if (items.length) {
                    items.pop();
                    setPath(state.content, path, items);
                    changed();
                    render();
                    input.focus();
                }
            }
        });
        input.addEventListener('blur', add);
        render();
        return fieldWrap(label, box, opts.desc);
    }

    function stringListField(label, path, opts = {}) {
        const wrap = h('div', { class: 'field' });
        const render = () => {
            wrap.textContent = '';
            const items = getPath(state.content, path) || [];
            const list = h('div', { class: opts.multiline ? 'phrases-list' : 'phrases-list' });
            items.forEach((value, i) => {
                const itemPath = `${path}.${i}`;
                const control = opts.multiline
                    ? h('textarea', { rows: opts.rows || 3 })
                    : h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
                bindInput(control, itemPath);
                list.append(h('div', { class: opts.multiline ? 'field' : 'phrase-row' },
                    control,
                    h('button', {
                        type: 'button', class: 'icon-btn', title: 'Remove',
                        onclick: () => {
                            items.splice(i, 1);
                            setPath(state.content, path, items);
                            changed();
                            render();
                        }
                    }, h('i', { class: 'fas fa-trash' }))
                ));
            });
            wrap.append(
                label ? h('label', { class: 'field-label', text: label }) : null,
                list,
                h('button', {
                    type: 'button', class: 'text-btn', style: 'margin-top:6px',
                    onclick: () => {
                        items.push('');
                        setPath(state.content, path, items);
                        changed();
                        render();
                    }
                }, '+ Add')
            );
            if (opts.desc) wrap.append(h('div', { class: 'field-desc', text: opts.desc }));
        };
        render();
        return wrap;
    }

    /* Generic list of objects with collapsible cards + reorder buttons. */
    function objectListField(label, path, opts) {
        const wrap = h('div', { class: 'field' });
        const render = () => {
            wrap.textContent = '';
            const items = getPath(state.content, path) || [];
            const list = h('div', { class: 'sortable-list' });
            items.forEach((item, i) => {
                const itemPath = `${path}.${i}`;
                const key = itemPath;
                const isOpen = state.open.has(key);
                const head = h('div', { class: `list-item-head${isOpen ? ' is-open' : ''}` },
                    h('i', { class: 'fas fa-chevron-right chevron' }),
                    h('span', { class: 'item-title', text: opts.title(item, i) }),
                    h('button', {
                        type: 'button', class: 'icon-btn', title: 'Move up', disabled: i === 0,
                        onclick: (e) => { e.stopPropagation(); move(items, i, -1, path); }
                    }, h('i', { class: 'fas fa-arrow-up' })),
                    h('button', {
                        type: 'button', class: 'icon-btn', title: 'Move down', disabled: i === items.length - 1,
                        onclick: (e) => { e.stopPropagation(); move(items, i, 1, path); }
                    }, h('i', { class: 'fas fa-arrow-down' })),
                    h('button', {
                        type: 'button', class: 'icon-btn', title: 'Duplicate',
                        onclick: (e) => {
                            e.stopPropagation();
                            items.splice(i + 1, 0, JSON.parse(JSON.stringify(item)));
                            setPath(state.content, path, items);
                            changed();
                            render();
                        }
                    }, h('i', { class: 'fas fa-copy' })),
                    h('button', {
                        type: 'button', class: 'icon-btn', title: 'Delete',
                        onclick: (e) => {
                            e.stopPropagation();
                            if (!confirm('Delete this item?')) return;
                            items.splice(i, 1);
                            setPath(state.content, path, items);
                            changed();
                            render();
                        }
                    }, h('i', { class: 'fas fa-trash' }))
                );
                const body = h('div', { class: `list-item-body${isOpen ? ' is-open' : ''}` });
                if (isOpen) opts.body(body, itemPath, item);
                head.addEventListener('click', () => {
                    if (state.open.has(key)) state.open.delete(key);
                    else state.open.add(key);
                    render();
                });
                list.append(h('div', { class: 'list-item' }, head, body));
            });
            wrap.append(
                label ? h('label', { class: 'field-label', text: label }) : null,
                list,
                h('button', {
                    type: 'button', class: 'add-item-btn', style: 'margin-top:8px',
                    onclick: () => {
                        items.push(opts.create());
                        setPath(state.content, path, items);
                        state.open.add(`${path}.${items.length - 1}`);
                        changed();
                        render();
                    }
                }, `+ Add ${opts.singular || 'item'}`)
            );
        };
        render();
        return wrap;
    }

    function move(items, index, dir, path) {
        const target = index + dir;
        if (target < 0 || target >= items.length) return;
        [items[index], items[target]] = [items[target], items[index]];
        setPath(state.content, path, items);
        changed();
        renderEditor();
    }

    /* ---------------------------------------------------------------------
       Section renderers
       --------------------------------------------------------------------- */
    const sections = [
        { id: 'site', label: 'Site', icon: 'fa-globe', render: renderSite },
        { id: 'nav', label: 'Navigation', icon: 'fa-bars', render: renderNav },
        { id: 'hero', label: 'Hero', icon: 'fa-house', render: renderHero },
        { id: 'about', label: 'About', icon: 'fa-user', render: renderAbout },
        { id: 'skills', label: 'Tech Stack', icon: 'fa-layer-group', render: renderSkills },
        { id: 'projects', label: 'Projects', icon: 'fa-folder-open', render: renderProjects },
        { id: 'contact', label: 'Contact', icon: 'fa-envelope', render: renderContact },
        { id: 'footer', label: 'Footer', icon: 'fa-shoe-prints', render: renderFooter }
    ];

    function renderSidebar() {
        const nav = $('#sidebar');
        nav.textContent = '';
        sections.forEach((s) => {
            nav.append(h('button', {
                type: 'button',
                class: `nav-item${state.section === s.id ? ' is-active' : ''}`,
                onclick: () => { state.section = s.id; renderSidebar(); renderEditor(); }
            }, h('i', { class: `fas ${s.icon}` }), s.label));
        });
    }

    function renderEditor() {
        const pane = $('#editor');
        pane.textContent = '';
        const section = sections.find((s) => s.id === state.section) || sections[0];
        pane.append(h('h1', { class: 'section-title' }, h('i', { class: `fas ${section.icon}` }), section.label));
        section.render(pane);
        pane.scrollTop = 0;
        $('#editor-pane').scrollTop = 0;
    }

    function renderSite(root) {
        const site = state.content.site;
        root.append(
            textField('Page title', 'site.title'),
            textareaField('Meta description', 'site.description', { rows: 2 }),
            textField('Author', 'site.author'),
            textField('Site URL', 'site.url', { type: 'url' }),
            textareaField('Open Graph description', 'site.ogDescription', { rows: 2 }),
            textField('Open Graph image URL', 'site.ogImage', { type: 'url' }),
            textField('Theme color', 'site.themeColor', { placeholder: '#1a1b26' }),
            imageField('Favicon', 'site.favicon', { dir: 'root' }),
            textField('Title marquee text', 'site.titleMarquee', { desc: 'Scrolling browser tab title. Leave empty to disable.' }),
            textField('Language', 'site.lang', { placeholder: 'en' }),
            h('div', { class: 'field-desc', text: `Editing site: ${site.url || ''}` })
        );
    }

    function renderNav(root) {
        root.append(
            textField('Logo prompt', 'nav.logoPrompt', { placeholder: '~/' }),
            textField('Logo name', 'nav.logoName'),
            textField('Logo aria-label', 'nav.logoLabel'),
            objectListField('Menu links', 'nav.links', {
                singular: 'link',
                title: (item) => item.label || '(untitled)',
                create: () => ({ label: 'New link', href: '#home' }),
                body: (body, path) => body.append(
                    textField('Label', `${path}.label`),
                    textField('Href', `${path}.href`, { placeholder: '#projects' })
                )
            })
        );
    }

    function renderHero(root) {
        root.append(
            textField('Eyebrow', 'hero.eyebrow', { placeholder: 'whoami' }),
            textField('Title highlight', 'hero.titleHighlight', { desc: 'First line, shown with gradient.' }),
            textField('Title rest', 'hero.titleRest', { desc: 'Second line of the heading.' }),
            stringListField('Typed phrases', 'hero.typedPhrases', { desc: 'Typewriter phrases shown in the hero.' }),
            textareaField('Description', 'hero.description', { rows: 3 }),
            h('h2', { class: 'field-label', text: 'Buttons' }),
            textField('Primary button label', 'hero.primaryButton.label'),
            textField('Primary button link', 'hero.primaryButton.href'),
            textField('Secondary button label', 'hero.secondaryButton.label'),
            textField('Secondary button link', 'hero.secondaryButton.href'),
            h('h2', { class: 'field-label', text: 'Social links' }),
            objectListField('Socials', 'hero.socials', {
                singular: 'social link',
                title: (item) => item.title || '(untitled)',
                create: () => ({ title: 'New', ariaLabel: '', url: 'https://', icon: 'fas fa-link' }),
                body: (body, path) => body.append(
                    textField('Title', `${path}.title`),
                    textField('URL', `${path}.url`),
                    textField('Icon class', `${path}.icon`, { desc: 'Font Awesome class, e.g. fab fa-github' }),
                    textField('Aria label', `${path}.ariaLabel`)
                )
            }),
            h('h2', { class: 'field-label', text: 'Visual' }),
            imageField('Avatar image', 'hero.avatar.src', { dir: 'root' }),
            textField('Avatar alt text', 'hero.avatar.alt'),
            stringListField('Floating badge icons', 'hero.floatingBadges', { desc: 'Up to 4 image paths.' }),
            textField('Name', 'hero.name'),
            textField('Role tag', 'hero.roleTag')
        );
    }

    function renderAbout(root) {
        root.append(
            textField('Eyebrow', 'about.eyebrow'),
            textField('Title', 'about.title'),
            stringListField('Paragraphs', 'about.paragraphs', { multiline: true, rows: 4 }),
            h('h2', { class: 'field-label', text: 'Interests' }),
            objectListField('Interests', 'about.interests', {
                singular: 'interest',
                title: (item) => item.label || '(untitled)',
                create: () => ({ icon: 'fas fa-star', label: 'New interest' }),
                body: (body, path) => body.append(
                    textField('Icon class', `${path}.icon`),
                    textField('Label', `${path}.label`)
                )
            }),
            h('h2', { class: 'field-label', text: 'Stats' }),
            objectListField('Stats', 'about.stats', {
                singular: 'stat',
                title: (item) => `${item.value || 0}${item.suffix || ''} — ${item.label || ''}`,
                create: () => ({ value: 0, suffix: '+', label: 'New stat' }),
                body: (body, path) => body.append(
                    numberField('Value', `${path}.value`),
                    textField('Suffix', `${path}.suffix`, { placeholder: '+' }),
                    textField('Label', `${path}.label`)
                )
            }),
            h('h2', { class: 'field-label', text: 'Terminal card' }),
            textField('Terminal title', 'about.terminal.title'),
            textField('Command', 'about.terminal.command'),
            stringListField('Output lines', 'about.terminal.lines')
        );
    }

    function renderSkills(root) {
        const skills = state.content.skills;
        const cats = (skills.categories || []).map((c) => ({ id: c.id, label: c.label }));
        root.append(
            textField('Eyebrow', 'skills.eyebrow'),
            textField('Title', 'skills.title'),
            textField('Subtitle', 'skills.subtitle'),
            textField('Search placeholder', 'skills.searchPlaceholder'),
            textField('Empty state text', 'skills.emptyText'),
            h('h2', { class: 'field-label', text: 'Categories' }),
            objectListField('Categories', 'skills.categories', {
                singular: 'category',
                title: (item) => `${item.label || '(untitled)'} (${item.id || '?'})`,
                create: () => ({ id: 'new-category', label: 'New category' }),
                body: (body, path) => body.append(
                    textField('ID', `${path}.id`, { desc: 'Lowercase letters, numbers and dashes.' }),
                    textField('Label', `${path}.label`)
                )
            }),
            h('h2', { class: 'field-label', text: `Technologies (${(skills.items || []).length})` }),
            objectListField('Technologies', 'skills.items', {
                singular: 'technology',
                title: (item, i) => `${item.name || '(untitled)'} · ${item.category || '?'}`,
                create: () => ({ name: 'New tech', category: cats[0] ? cats[0].id : 'tools', url: '', icon: '', ariaLabel: '', keywords: '' }),
                body: (body, path, item) => body.append(
                    textField('Name', `${path}.name`),
                    selectField('Category', `${path}.category`, cats),
                    textField('Website URL', `${path}.url`, { type: 'url' }),
                    imageField('Icon', `${path}.icon`, { dir: 'icons' }),
                    textField('Aria label', `${path}.ariaLabel`, { desc: 'Optional. Falls back to the name.' }),
                    textField('Search keywords', `${path}.keywords`, { desc: 'Optional extra words for the search box.' })
                )
            })
        );
    }

    function renderProjects(root) {
        const projects = state.content.projects;
        const cats = (projects.categories || []).map((c) => ({ id: c.id, label: c.label }));
        root.append(
            textField('Eyebrow', 'projects.eyebrow'),
            textField('Title', 'projects.title'),
            textField('Subtitle', 'projects.subtitle'),
            textField('Empty state text', 'projects.emptyText'),
            h('h2', { class: 'field-label', text: 'Categories' }),
            objectListField('Categories', 'projects.categories', {
                singular: 'category',
                title: (item) => `${item.label || '(untitled)'} (${item.id || '?'})`,
                create: () => ({ id: 'new-category', label: 'New category' }),
                body: (body, path) => body.append(
                    textField('ID', `${path}.id`),
                    textField('Label', `${path}.label`)
                )
            }),
            h('h2', { class: 'field-label', text: `Projects (${(projects.items || []).length})` }),
            objectListField('Projects', 'projects.items', {
                singular: 'project',
                title: (item) => item.title || '(untitled)',
                create: () => ({
                    title: 'New project',
                    category: cats[0] ? cats[0].id : 'web',
                    description: '',
                    image: { src: '', alt: '', width: 0, height: 0 },
                    placeholderIcon: 'fas fa-folder-open',
                    tech: [],
                    links: []
                }),
                body: (body, path) => body.append(
                    textField('Title', `${path}.title`),
                    selectField('Category', `${path}.category`, cats),
                    textareaField('Description', `${path}.description`, {
                        rows: 3,
                        desc: 'Supports `code` and [label](https://url) links.'
                    }),
                    imageField('Screenshot', `${path}.image.src`, { dir: 'projects' }),
                    textField('Screenshot alt text', `${path}.image.alt`),
                    h('div', { class: 'phrase-row' },
                        numberField('Width', `${path}.image.width`),
                        numberField('Height', `${path}.image.height`)
                    ),
                    textField('Placeholder icon', `${path}.placeholderIcon`, {
                        desc: 'Font Awesome class used when there is no screenshot.'
                    }),
                    tagsField('Tech tags', `${path}.tech`),
                    h('h2', { class: 'field-label', text: 'Links' }),
                    objectListField('Links', `${path}.links`, {
                        singular: 'link',
                        title: (item) => item.label || '(untitled)',
                        create: () => ({ label: 'GitHub', url: 'https://', icon: 'fab fa-github' }),
                        body: (b, p) => b.append(
                            textField('Label', `${p}.label`),
                            textField('URL', `${p}.url`),
                            textField('Icon class', `${p}.icon`)
                        )
                    })
                )
            })
        );
    }

    function renderContact(root) {
        root.append(
            textField('Eyebrow', 'contact.eyebrow'),
            textField('Title', 'contact.title'),
            textField('Subtitle', 'contact.subtitle'),
            textField('Email', 'contact.email', { type: 'email', desc: 'Leave empty to hide the email card.' }),
            h('h2', { class: 'field-label', text: 'Contact links' }),
            objectListField('Links', 'contact.links', {
                singular: 'contact link',
                title: (item) => item.title || '(untitled)',
                create: () => ({ title: 'New', display: '', url: 'https://', icon: 'fas fa-link' }),
                body: (body, path) => body.append(
                    textField('Title', `${path}.title`),
                    textField('Display text', `${path}.display`),
                    textField('URL', `${path}.url`),
                    textField('Icon class', `${path}.icon`)
                )
            }),
            h('h2', { class: 'field-label', text: 'Call to action' }),
            textField('CTA title', 'contact.cta.title'),
            textareaField('CTA text', 'contact.cta.text', { rows: 2 }),
            textField('Button label', 'contact.cta.buttonLabel'),
            textField('Button link', 'contact.cta.buttonHref')
        );
    }

    function renderFooter(root) {
        root.append(
            textField('Owner name', 'footer.owner'),
            textField('Hosted prefix', 'footer.hostedText', { placeholder: 'Hosted with' }),
            textField('Hosted label', 'footer.hostedLabel'),
            textField('Hosted URL', 'footer.hostedUrl', { type: 'url' }),
            textField('Sub text', 'footer.subtext')
        );
    }

    /* ---------------------------------------------------------------------
       Preview, save, status
       --------------------------------------------------------------------- */
    const frame = $('#preview-frame');
    let previewTimer = null;

    function schedulePreview() {
        if (!state.previewOn) return;
        window.clearTimeout(previewTimer);
        previewTimer = window.setTimeout(refreshPreview, 350);
    }

    async function refreshPreview() {
        if (!state.previewOn || !state.content) return;
        try {
            const { html } = await api('POST', '/api/preview', state.content);
            frame.srcdoc = html;
        } catch (e) {
            /* keep the last good preview */
        }
    }

    function setStatus(kind, text) {
        const el = $('#status');
        el.dataset.state = kind;
        el.textContent = text;
    }

    function updateButtons() {
        $('#btn-save').disabled = !state.dirty;
        $('#btn-revert').disabled = !state.dirty;
    }

    function showErrors(errors) {
        const box = $('#errors');
        if (!errors || !errors.length) {
            box.hidden = true;
            box.textContent = '';
            return;
        }
        box.textContent = '';
        box.append(
            h('strong', { text: 'Please fix the following:' }),
            h('ul', {}, errors.map((e) => h('li', { text: e })))
        );
        box.hidden = false;
        $('#editor-pane').scrollTop = 0;
    }

    function toast(message, kind = 'ok') {
        const box = $('#toasts');
        const el = h('div', { class: `toast ${kind}` },
            h('i', { class: `fas ${kind === 'ok' ? 'fa-circle-check' : 'fa-circle-exclamation'}` }),
            h('span', { text: message })
        );
        box.append(el);
        window.setTimeout(() => {
            el.classList.add('is-leaving');
            window.setTimeout(() => el.remove(), 220);
        }, 2600);
    }

    async function save() {
        if (!state.dirty) return;
        setStatus('saving', 'Saving…');
        try {
            await api('PUT', '/api/content', state.content);
            state.dirty = false;
            showErrors([]);
            setStatus('saved', 'Saved');
            updateButtons();
            toast('Saved and published index.html');
        } catch (e) {
            setStatus('error', 'Save failed');
            showErrors(e.errors || [e.message]);
            toast(e.message || 'Save failed', 'err');
        }
    }

    function discard() {
        if (!state.dirty || !confirm('Discard all unsaved changes?')) return;
        return loadContent();
    }

    async function loadContent() {
        setStatus('loading', 'Loading…');
        try {
            state.content = await api('GET', '/api/content');
            state.assets = await api('GET', '/api/assets');
            state.dirty = false;
            state.open.clear();
            showErrors([]);
            setStatus('saved', 'Saved');
            updateButtons();
            renderSidebar();
            renderEditor();
            refreshPreview();
        } catch (e) {
            setStatus('error', 'Load failed');
            toast(e.message || 'Could not load content', 'err');
        }
    }

    /* ---------------------------------------------------------------------
       Asset picker
       --------------------------------------------------------------------- */
    const assetDialog = $('#asset-dialog');

    async function openAssetDialog(path, dir) {
        state.assetTarget = path;
        state.assetDir = dir;
        try {
            state.assets = await api('GET', '/api/assets');
        } catch (e) { /* use cached */ }
        renderAssetTabs();
        renderAssetGrid();
        assetDialog.showModal();
    }

    function renderAssetTabs() {
        const tabs = $('#asset-tabs');
        tabs.textContent = '';
        Object.keys(state.assets).forEach((key) => {
            tabs.append(h('button', {
                type: 'button',
                class: `tab-btn${state.assetDir === key ? ' is-active' : ''}`,
                onclick: () => { state.assetDir = key; renderAssetTabs(); renderAssetGrid(); }
            }, key === 'root' ? 'assets/' : key));
        });
    }

    function renderAssetGrid() {
        const grid = $('#asset-grid');
        const query = ($('#asset-search').value || '').trim().toLowerCase();
        grid.textContent = '';
        const files = (state.assets[state.assetDir] || []).filter((f) => f.toLowerCase().includes(query));
        if (!files.length) {
            grid.append(h('p', { class: 'muted', text: 'No images found.' }));
            return;
        }
        files.forEach((file) => {
            grid.append(h('button', {
                type: 'button', class: 'asset-item',
                onclick: () => {
                    setPath(state.content, state.assetTarget, file);
                    changed();
                    assetDialog.close();
                    renderEditor();
                }
            }, h('img', { src: `/${file}`, alt: '', loading: 'lazy' }), file.split('/').pop()));
        });
    }

    async function uploadAsset(file) {
        if (!file) return;
        try {
            const result = await api('POST', `/api/upload?dir=${encodeURIComponent(state.assetDir)}&name=${encodeURIComponent(file.name)}`, file);
            state.assets = await api('GET', '/api/assets');
            renderAssetGrid();
            if (state.assetTarget) {
                setPath(state.content, state.assetTarget, result.path);
                changed();
                renderEditor();
            }
            assetDialog.close();
            toast(`Uploaded ${result.path}`);
        } catch (e) {
            toast(e.message || 'Upload failed', 'err');
        }
    }

    /* ---------------------------------------------------------------------
       Backups / import / export
       --------------------------------------------------------------------- */
    async function openBackups() {
        const list = $('#backup-list');
        list.textContent = '';
        let files = [];
        try {
            files = await api('GET', '/api/backups');
        } catch (e) {
            toast(e.message || 'Could not load backups', 'err');
            return;
        }
        if (!files.length) {
            list.append(h('li', { class: 'backup-item', text: 'No backups yet.' }));
        }
        files.forEach((file) => {
            list.append(h('li', {
                class: 'backup-item',
                onclick: async () => {
                    try {
                        state.content = await api('POST', '/api/restore', { file });
                        state.dirty = true;
                        setStatus('dirty', 'Unsaved changes');
                        updateButtons();
                        renderEditor();
                        refreshPreview();
                        $('#backup-dialog').close();
                        toast('Backup loaded — press Save to publish it');
                    } catch (e) {
                        toast(e.message || 'Restore failed', 'err');
                    }
                }
            }, h('i', { class: 'fas fa-clock-rotate-left' }), file.replace(/^content-|\.json$/g, '')));
        });
        $('#backup-dialog').showModal();
    }

    function exportJson() {
        const blob = new Blob([JSON.stringify(state.content, null, 2) + '\n'], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: 'portfolio-content.json' });
        document.body.append(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(a.href);
    }

    function importJson(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result));
                if (!parsed || typeof parsed !== 'object') throw new Error('Not a JSON object');
                state.content = parsed;
                state.dirty = true;
                setStatus('dirty', 'Unsaved changes');
                updateButtons();
                renderEditor();
                refreshPreview();
                toast('Content imported — review and Save');
            } catch (e) {
                toast('Invalid JSON file', 'err');
            }
        };
        reader.readAsText(file);
    }

    /* ---------------------------------------------------------------------
       Wiring
       --------------------------------------------------------------------- */
    function init() {
        $('#btn-save').addEventListener('click', save);
        $('#btn-revert').addEventListener('click', discard);
        $('#btn-preview').addEventListener('click', () => {
            state.previewOn = !state.previewOn;
            $('#layout').classList.toggle('show-preview', state.previewOn);
            $('#preview-pane').hidden = !state.previewOn;
            $('#btn-preview').setAttribute('aria-pressed', String(state.previewOn));
            if (state.previewOn) refreshPreview();
        });
        $('#btn-backups').addEventListener('click', openBackups);
        $('#btn-export').addEventListener('click', exportJson);
        $('#btn-import').addEventListener('click', () => $('#import-file').click());
        $('#import-file').addEventListener('change', (e) => { importJson(e.target.files[0]); e.target.value = ''; });

        document.querySelectorAll('.preview-devices button').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.preview-devices button').forEach((b) => b.classList.toggle('is-active', b === btn));
                frame.style.maxWidth = btn.dataset.width;
            });
        });

        $('#asset-search').addEventListener('input', renderAssetGrid);
        $('#asset-upload').addEventListener('change', (e) => { uploadAsset(e.target.files[0]); e.target.value = ''; });

        // Close dialogs when the backdrop is clicked.
        [assetDialog, $('#backup-dialog')].forEach((dialog) => {
            dialog.addEventListener('click', (event) => {
                if (event.target === dialog) dialog.close();
            });
        });

        $('#btn-logout').addEventListener('click', async () => {
            if (state.dirty && !confirm('You have unsaved changes. Log out anyway?')) return;
            try {
                await api('POST', '/api/logout');
            } catch (e) { /* redirect anyway */ }
            state.dirty = false;
            window.location.href = '/login';
        });

        api('GET', '/api/me').then((me) => {
            if (me.authEnabled) {
                $('#user-chip').hidden = false;
                $('#user-name').textContent = me.user || '';
                $('#btn-logout').hidden = false;
            }
        }).catch(() => {});

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                save();
            }
        });
        window.addEventListener('beforeunload', (e) => {
            if (state.dirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        loadContent();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
