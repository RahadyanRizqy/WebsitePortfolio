'use strict';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';

function validate(content) {
    const errors = [];
    const req = (cond, msg) => { if (!cond) errors.push(msg); };

    if (!isObj(content)) return ['Content must be a JSON object.'];

    const sections = ['site', 'nav', 'hero', 'about', 'skills', 'projects', 'contact', 'footer'];
    sections.forEach((key) => req(isObj(content[key]), `Section "${key}" is missing.`));
    if (errors.length) return errors;

    const { site, hero, skills, projects, contact } = content;

    req(isStr(site.title) && site.title.trim(), 'Site title is required.');
    req(isStr(hero.name) && hero.name.trim(), 'Hero name is required.');
    req(Array.isArray(hero.typedPhrases), 'Hero typed phrases must be a list.');

    const categoryIds = (section, label) => {
        const cats = Array.isArray(section.categories) ? section.categories : [];
        req(Array.isArray(section.categories), `${label} categories must be a list.`);
        const ids = new Set();
        cats.forEach((c, i) => {
            const ok = isObj(c) && isStr(c.id) && /^[a-z0-9-]+$/.test(c.id);
            req(ok, `${label} category #${i + 1} needs an id with lowercase letters, numbers or dashes.`);
            if (ok) {
                req(c.id !== 'all', `${label} category id "all" is reserved.`);
                req(!ids.has(c.id), `${label} category id "${c.id}" is duplicated.`);
                ids.add(c.id);
            }
        });
        return ids;
    };

    const skillCats = categoryIds(skills, 'Skill');
    (Array.isArray(skills.items) ? skills.items : []).forEach((s, i) => {
        const name = isObj(s) && s.name ? s.name : `#${i + 1}`;
        req(isObj(s) && isStr(s.name) && s.name.trim(), `Tech stack item #${i + 1} needs a name.`);
        req(isObj(s) && isStr(s.icon) && s.icon.trim(), `Tech stack "${name}" needs an icon.`);
        req(isObj(s) && skillCats.has(s.category), `Tech stack "${name}" has an unknown category "${isObj(s) ? s.category : ''}".`);
    });
    req(Array.isArray(skills.items), 'Tech stack items must be a list.');

    const projectCats = categoryIds(projects, 'Project');
    (Array.isArray(projects.items) ? projects.items : []).forEach((p, i) => {
        const title = isObj(p) && p.title ? p.title : `#${i + 1}`;
        req(isObj(p) && isStr(p.title) && p.title.trim(), `Project #${i + 1} needs a title.`);
        req(isObj(p) && projectCats.has(p.category), `Project "${title}" has an unknown category "${isObj(p) ? p.category : ''}".`);
        if (isObj(p) && Array.isArray(p.links)) {
            p.links.forEach((l, j) => req(isObj(l) && isStr(l.url) && l.url.trim(), `Project "${title}" link #${j + 1} needs a URL.`));
        }
    });
    req(Array.isArray(projects.items), 'Project items must be a list.');

    if (contact.email) {
        req(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email), 'Contact email is not a valid address.');
    }

    return errors;
}

module.exports = { validate };
