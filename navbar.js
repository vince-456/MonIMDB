(function () {
    'use strict';

    function readVisuals() {
        try {
            const value = JSON.parse(localStorage.getItem('myVisuals') || '[]');
            return Array.isArray(value) ? value : [];
        } catch (error) {
            console.warn('Impossible de lire les visuels enregistrés :', error);
            return [];
        }
    }

    function createNavbar() {
        const container = document.getElementById('navbar');
        if (!container) return;

        const currentPath = window.location.pathname.split('/').pop() || 'index.html';
        const nav = document.createElement('header');
        nav.className = 'site-header';

        const inner = document.createElement('div');
        inner.className = 'site-nav';

        const brand = document.createElement('a');
        brand.className = 'site-brand';
        brand.href = 'index.html';
        brand.setAttribute('aria-label', 'MonIMDB — Accueil');

        const mark = document.createElement('span');
        mark.className = 'site-brand-mark';
        mark.textContent = 'M';
        const name = document.createElement('span');
        name.textContent = 'MonIMDB';
        brand.append(mark, name);

        const mobileToggle = document.createElement('button');
        mobileToggle.type = 'button';
        mobileToggle.className = 'site-nav-mobile-toggle';
        mobileToggle.textContent = '☰ Menu';
        mobileToggle.setAttribute('aria-expanded', 'false');
        mobileToggle.setAttribute('aria-label', 'Ouvrir le menu de navigation');

        const links = document.createElement('div');
        links.className = 'site-nav-links';
        const sections = [
            { label: 'Accueil', href: 'index.html', files: ['index.html'] },
            { label: 'Statistiques', href: 'statistiques.html', files: ['statistiques.html'] },
            { label: 'Profil', href: 'profil.html', files: ['profil.html'] },
            { label: 'Séries', href: 'series.html', files: ['series.html'] },
            { label: 'Explorateur', href: 'explorateur.html', files: ['explorateur.html', 'Nouveau.html', 'Tableau.html', 'graphique.html'] },
            { label: 'Données', href: 'donnees.html', files: ['donnees.html'] },
            { label: 'Crédits', href: 'credits.html', files: ['credits.html'] }
        ];

        sections.forEach(function (section) {
            const link = document.createElement('a');
            link.className = 'site-nav-link';
            link.href = section.href;
            link.textContent = section.label;
            if (section.files.includes(currentPath)) {
                link.classList.add('is-active');
                link.setAttribute('aria-current', 'page');
            }
            links.appendChild(link);
        });

        const visualsMenu = document.createElement('details');
        visualsMenu.className = 'site-visuals-menu';
        const summary = document.createElement('summary');
        summary.className = 'site-nav-link';
        summary.textContent = 'Mes visuels';
        visualsMenu.appendChild(summary);

        const popover = document.createElement('div');
        popover.className = 'site-visuals-popover';
        const visuals = readVisuals();
        if (!visuals.length) {
            const empty = document.createElement('div');
            empty.className = 'site-visuals-empty';
            empty.textContent = 'Aucun visuel enregistré pour le moment. Crée un tableau ou un graphique personnalisé depuis l’Explorateur.';
            popover.appendChild(empty);
        } else {
            visuals.forEach(function (visual, index) {
                if (!visual || typeof visual !== 'object') return;
                const entry = document.createElement('div');
                entry.className = 'site-visual-entry';
                const link = document.createElement('a');
                link.href = visual.type === 'bar' ? 'graphique.html?id=' + index : 'Tableau.html?id=' + index;
                link.textContent = visual.name || ('Visuel ' + (index + 1));
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.textContent = '×';
                remove.title = 'Supprimer ' + (visual.name || 'ce visuel');
                remove.setAttribute('aria-label', 'Supprimer ' + (visual.name || 'ce visuel'));
                remove.addEventListener('click', function () {
                    deleteVisual(null, index);
                });
                entry.append(link, remove);
                popover.appendChild(entry);
            });
        }
        visualsMenu.appendChild(popover);
        links.appendChild(visualsMenu);

        const actions = document.createElement('div');
        actions.className = 'site-nav-actions';
        const create = document.createElement('a');
        create.className = 'site-nav-cta';
        create.href = 'Nouveau.html';
        create.textContent = '+ Nouveau visuel';
        actions.appendChild(create);

        mobileToggle.addEventListener('click', function () {
            const expanded = links.classList.toggle('is-open');
            mobileToggle.setAttribute('aria-expanded', String(expanded));
            mobileToggle.textContent = expanded ? '× Fermer' : '☰ Menu';
        });

        inner.append(brand, mobileToggle, links, actions);
        nav.appendChild(inner);
        container.replaceChildren(nav);
        ensureTmdbAttribution();
    }


    function ensureTmdbAttribution() {
        if (document.getElementById('tmdb-attribution-global')) return;
        const footer = document.createElement('footer');
        footer.id = 'tmdb-attribution-global';
        footer.className = 'tmdb-attribution';
        const logo = document.createElement('img');
        logo.src = 'https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg';
        logo.alt = 'The Movie Database';
        const text = document.createElement('p');
        text.textContent = 'This product uses the TMDB API but is not endorsed or certified by TMDB. Catalogue metadata and images are supplied by TMDB when enrichment is enabled.';
        const link = document.createElement('a');
        link.href = 'https://www.themoviedb.org/';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'The Movie Database';
        text.append(document.createTextNode(' '), link);
        footer.append(logo, text);
        document.body.appendChild(footer);
    }

    function deleteVisual(event, index) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (!window.confirm('Supprimer définitivement ce visuel enregistré ?')) return;

        const visuals = readVisuals();
        if (index < 0 || index >= visuals.length) return;
        visuals.splice(index, 1);
        localStorage.setItem('myVisuals', JSON.stringify(visuals));

        const page = window.location.pathname.split('/').pop();
        const currentId = new URLSearchParams(window.location.search).get('id');
        if ((page === 'Tableau.html' || page === 'graphique.html') && currentId !== null) {
            window.location.href = 'explorateur.html';
            return;
        }
        createNavbar();
    }

    window.deleteVisual = deleteVisual;
    window.createNavbar = createNavbar;
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', createNavbar);
    } else {
        createNavbar();
    }
})();
