(function () {
    var SUPPORTED = ['en', 'ro'];
    var STORAGE_KEY = 'cv-lang';
    var GH_LIMIT = 6;

    var data = null;
    var lang = 'en';
    var ghEvents = null;
    var ghError = false;
    var ghOrgs = null;

    function pickInitialLang() {
        var fromUrl = new URLSearchParams(window.location.search).get('lang');
        if (SUPPORTED.indexOf(fromUrl) !== -1) return fromUrl;

        try {
            var saved = localStorage.getItem(STORAGE_KEY);
            if (SUPPORTED.indexOf(saved) !== -1) return saved;
        } catch (e) { }

        var browser = (navigator.language || 'en').slice(0, 2).toLowerCase();
        return browser === 'ro' ? 'ro' : 'en';
    }

    function plain(text) {
        return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function tr(value) {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            return value[lang] !== undefined ? value[lang] : value.en;
        }
        return value;
    }

    function label(key) {
        return (data.labels[lang] || data.labels.en)[key] || '';
    }

    function el(tag, attrs, children) {
        var node = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (key) {
            if (key === 'className') node.className = attrs[key];
            else node.setAttribute(key, attrs[key]);
        });
        (children || []).forEach(function (child) {
            if (child === null || child === undefined || child === '') return;
            node.append(child instanceof Node ? child : String(child));
        });
        return node;
    }

    function link(href, text) {
        var external = /^https?:/.test(href);
        return el('a', external ? { href: href, target: '_blank', rel: 'noopener' } : { href: href }, [text]);
    }

    function fill(id, nodes) {
        var target = document.getElementById(id);
        target.textContent = '';
        nodes.forEach(function (node) { target.appendChild(node); });
    }

    function toggleSection(id, items) {
        document.getElementById(id).hidden = !items || items.length === 0;
    }

    function formatDate(value) {
        if (value === null || value === undefined || value === '') return label('present');
        var match = /^(\d{4})(?:-(\d{2}))?$/.exec(value);
        if (!match) return value;
        if (!match[2]) return match[1];
        var date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
        return plain(date.toLocaleDateString(lang === 'ro' ? 'ro-RO' : 'en-GB', { month: 'short', year: 'numeric' }));
    }

    function period(item) {
        return formatDate(item.start) + ' – ' + formatDate(item.end);
    }

    function initials(name) {
        return String(name || '').split(/\s+/).filter(Boolean).map(function (part) { return part[0]; }).join('').slice(0, 2).toUpperCase();
    }

    function hostOf(url) {
        try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
    }

    function renderHeader() {
        var c = data.contact || {};
        document.title = data.name + ' — CV';
        document.getElementById('cv-name').textContent = data.name;
        document.getElementById('cv-initials').textContent = initials(data.name);
        document.getElementById('cv-title').textContent = tr(data.title) || '';

        var items = [];
        if (c.email) items.push(['email', link('mailto:' + c.email, c.email)]);
        if (c.phone) items.push(['phone', link('tel:' + c.phone.replace(/\s+/g, ''), c.phone)]);
        if (c.location) items.push(['location', tr(c.location)]);
        if (c.github) items.push(['github', link('https://github.com/' + c.github, 'github.com/' + c.github)]);
        if (c.linkedin) items.push(['linkedin', link(c.linkedin, 'LinkedIn')]);

        fill('cv-contact', items.map(function (item) { return el('li', { className: item[0] }, [item[1]]); }));
        document.getElementById('cv-footer').textContent = '© ' + new Date().getFullYear() + ' ' + data.name;
    }

    function renderSummary() {
        var text = tr(data.summary);
        document.getElementById('cv-summary').textContent = text || '';
        toggleSection('section-profile', text ? [text] : []);
    }

    function renderHighlights() {
        var items = data.highlights || [];
        toggleSection('cv-highlights', items);
        fill('cv-highlights', items.map(function (item) {
            return el('li', {}, [el('strong', {}, [tr(item.value)]), el('span', {}, [tr(item.label)])]);
        }));
    }

    function renderExperience() {
        var items = data.experience || [];
        toggleSection('section-experience', items);
        fill('cv-experience', items.map(function (job) {
            var highlights = tr(job.highlights) || [];
            return el('article', { className: 'entry' }, [
                el('div', { className: 'entry-head' }, [
                    el('div', {}, [
                        el('h3', {}, [tr(job.role)]),
                        job.company ? el('span', { className: 'org' }, [tr(job.company)]) : null
                    ]),
                    el('span', { className: 'period' }, [period(job)])
                ]),
                highlights.length ? el('ul', {}, highlights.map(function (h) { return el('li', {}, [h]); })) : null
            ]);
        }));
    }

    function renderEducation() {
        var items = data.education || [];
        toggleSection('section-education', items);
        fill('cv-education', [el('div', { className: 'edu' }, items.map(function (school) {
            return el('article', { className: 'entry' }, [
                el('h3', {}, [tr(school.degree)]),
                school.school ? el('span', { className: 'org' }, [tr(school.school)]) : null,
                el('span', { className: 'period' }, [period(school)])
            ]);
        }))]);
    }

    function renderSkills() {
        var skills = data.skills || [];
        var groups = Array.isArray(skills)
            ? [{ items: skills }]
            : [
                { title: label('skillsPrimary'), items: skills.primary || [] },
                { title: label('skillsSecondary'), items: skills.secondary || [], secondary: true },
                { title: label('skillsSoft'), items: skills.soft || [], secondary: true }
            ];
        groups = groups.filter(function (group) { return group.items.length; });

        toggleSection('section-skills', groups);
        fill('cv-skills', groups.map(function (group) {
            return el('div', { className: 'skill-group' + (group.secondary ? ' secondary' : '') }, [
                group.title ? el('h4', {}, [group.title]) : null,
                el('ul', { className: 'tags' }, group.items.map(function (skill) { return el('li', {}, [tr(skill)]); }))
            ]);
        }));
    }

    function renderProjects() {
        var items = data.projects || [];
        toggleSection('section-projects', items);
        fill('cv-projects', items.map(function (project, index) {
            var description = tr(project.description);
            var tech = project.tech || [];
            var attrs = { className: 'project' + (index === 0 ? ' featured' : '') + (project.status === 'wip' ? ' is-wip' : '') };
            if (project.url) {
                attrs.href = project.url;
                attrs.target = '_blank';
                attrs.rel = 'noopener';
            }
            return el(project.url ? 'a' : 'article', attrs, [
                el('div', { className: 'project-head' }, [
                    el('div', {}, [
                        el('h3', {}, [
                            tr(project.name),
                            project.status === 'wip' ? el('span', { className: 'wip' }, [label('wip')]) : null
                        ]),
                        project.url ? el('span', { className: 'host' }, [hostOf(project.url)]) : null
                    ]),
                    project.url ? el('span', { className: 'arrow', 'aria-hidden': 'true' }) : null
                ]),
                description ? el('p', {}, [description]) : null,
                tech.length ? el('ul', { className: 'tags' }, tech.map(function (t) { return el('li', {}, [t]); })) : null
            ]);
        }));
    }

    function renderLanguages() {
        var items = data.languages || [];
        toggleSection('section-languages', items);
        fill('cv-languages', items.map(function (item) {
            var level = tr(item.level);
            return el('li', {}, [el('strong', {}, [tr(item.name)]), level ? el('span', { className: 'level' }, [level]) : null]);
        }));
    }

    function renderLabels() {
        document.querySelectorAll('[data-label]').forEach(function (node) {
            node.textContent = label(node.getAttribute('data-label'));
        });
    }

    function describeEvent(event) {
        var p = event.payload || {};
        switch (event.type) {
            case 'PushEvent': return label('ghPush');
            case 'CreateEvent':
                if (p.ref_type === 'branch') return label('ghCreateBranch').replace('{ref}', p.ref);
                if (p.ref_type === 'tag') return label('ghCreateTag').replace('{ref}', p.ref);
                return label('ghCreateRepo');
            case 'PullRequestEvent':
                if (p.action === 'closed') return p.pull_request && p.pull_request.merged ? label('ghPrMerged') : label('ghPrClosed');
                return label('ghPrOpened');
            case 'IssuesEvent': return label('ghIssue');
            case 'WatchEvent': return label('ghStar');
            case 'ForkEvent': return label('ghFork');
            case 'ReleaseEvent': return label('ghRelease');
            case 'PublicEvent': return label('ghPublic');
            default: return label('ghOther');
        }
    }

    function timeAgo(dateString) {
        var seconds = (new Date(dateString) - Date.now()) / 1000;
        var units = [
            ['year', 31536000], ['month', 2592000], ['week', 604800],
            ['day', 86400], ['hour', 3600], ['minute', 60]
        ];
        var rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
        for (var i = 0; i < units.length; i++) {
            if (Math.abs(seconds) >= units[i][1]) {
                return plain(rtf.format(Math.round(seconds / units[i][1]), units[i][0]));
            }
        }
        return plain(rtf.format(0, 'minute'));
    }

    function renderActivity() {
        var status = function (key) { return [el('li', { className: 'gh-status' }, [label(key)])]; };

        if (ghError) return fill('gh-list', status('ghError'));
        if (!ghEvents) return fill('gh-list', status('loading'));
        if (ghEvents.length === 0) return fill('gh-list', status('ghEmpty'));

        fill('gh-list', ghEvents.map(function (event) {
            return el('li', {}, [
                el('span', {}, [describeEvent(event) + ' ', link('https://github.com/' + event.repo.name, event.repo.name)]),
                el('time', {
                    datetime: event.created_at,
                    title: plain(new Date(event.created_at).toLocaleString(lang))
                }, [timeAgo(event.created_at)])
            ]);
        }));
    }

    function renderAchievements() {
        var items = data.githubAchievements || [];
        document.getElementById('gh-achievements-block').hidden = items.length === 0;
        fill('gh-achievements', items.map(function (item) {
            var description = tr(item.description);
            return el('li', { title: description || '' }, [
                el('span', { className: 'badge' }, [
                    el('img', { src: item.image, alt: 'Achievement: ' + item.name, width: '56', height: '56', loading: 'lazy' }),
                    item.tier ? el('span', { className: 'tier' }, [item.tier]) : null
                ]),
                el('span', { className: 'badge-name' }, [item.name])
            ]);
        }));
    }

    function renderOrgs() {
        var block = document.getElementById('gh-orgs-block');
        block.hidden = !ghOrgs || ghOrgs.length === 0;
        if (block.hidden) return;
        fill('gh-orgs', ghOrgs.map(function (org) {
            var a = link('https://github.com/' + org.login, '');
            a.append(
                el('img', { src: org.avatar_url + '&s=64', alt: '', width: '32', height: '32', loading: 'lazy' }),
                el('span', {}, [org.login])
            );
            return el('li', {}, [a]);
        }));
    }

    function loadOrgs(user) {
        fetch('https://api.github.com/users/' + encodeURIComponent(user) + '/orgs', {
            headers: { 'Accept': 'application/vnd.github+json' }
        })
            .then(function (res) {
                if (!res.ok) throw new Error(res.status);
                return res.json();
            })
            .then(function (orgs) {
                ghOrgs = orgs;
                renderOrgs();
            })
            .catch(function () { });
    }

    function loadActivity() {
        var user = data.contact && data.contact.github;
        if (!user) {
            document.getElementById('section-github').hidden = true;
            return;
        }

        loadOrgs(user);

        fetch('https://api.github.com/users/' + encodeURIComponent(user) + '/events/public?per_page=30', {
            headers: { 'Accept': 'application/vnd.github+json' }
        })
            .then(function (res) {
                if (!res.ok) throw new Error(res.status);
                return res.json();
            })
            .then(function (events) {
                ghEvents = events.slice().sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); }).slice(0, GH_LIMIT);
                renderActivity();
            })
            .catch(function () {
                ghError = true;
                renderActivity();
            });
    }

    function render() {
        renderLabels();
        renderHeader();
        renderSummary();
        renderHighlights();
        renderExperience();
        renderEducation();
        renderSkills();
        renderProjects();
        renderLanguages();
        renderActivity();
        renderOrgs();
        renderAchievements();
    }

    function setLang(newLang) {
        lang = newLang;
        document.documentElement.lang = lang;

        document.querySelectorAll('[data-set-lang]').forEach(function (btn) {
            var active = btn.getAttribute('data-set-lang') === lang;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', active);
        });

        try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { }

        var url = new URL(window.location.href);
        url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);

        if (data) render();
    }

    function setTheme(theme) {
        var dark = theme === 'dark';
        document.documentElement.classList.toggle('dark', dark);
        document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#0c1321' : '#f6f8fc');
        document.getElementById('theme-toggle').setAttribute('aria-pressed', dark);
        try { localStorage.setItem('cv-theme', theme); } catch (e) { }
    }

    document.getElementById('theme-toggle').addEventListener('click', function () {
        setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
    });

    document.querySelectorAll('[data-set-lang]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            setLang(btn.getAttribute('data-set-lang'));
        });
    });

    fetch('data.json', { cache: 'no-cache' })
        .then(function (res) {
            if (!res.ok) throw new Error(res.status);
            return res.json();
        })
        .then(function (json) {
            data = json;
            setLang(pickInitialLang());
            loadActivity();
        })
        .catch(function () {
            document.querySelector('.cv').textContent = 'Could not load data.json / Nu s-a putut incarca data.json';
        });
})();
