(function () {
    'use strict';

    const fmt = new Intl.NumberFormat('fr-FR');
    const oneDecimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    let allRows = [];
    let filteredRows = [];
    let typeFilter = 'all';
    let genreFilter = '';
    let activityMode = 'year';
    let ratingChart = null;
    let activityChart = null;
    let genreChart = null;
    let metadataById = new Map();

    function number(value) {
        if (value === null || value === undefined || value === '') return NaN;
        const parsed = Number(String(value).replace(',', '.').replace(/\s/g, ''));
        return Number.isFinite(parsed) ? parsed : NaN;
    }

    function mean(values) {
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN;
    }

    function median(values) {
        if (!values.length) return NaN;
        const sorted = values.slice().sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    }

    const A = window.MonIMDBAnalytics;
    function typeOf(row) {
        return A.typeOf(row, metadataById.get(String(row && row.Const || '')));
    }
    function renderTypeDiagnostic() {
        const host = document.getElementById('typeClassificationStatus');
        if (!host) return;
        const counts = new Map();
        const rawCounts = new Map();
        let missing = 0;
        allRows.forEach(row => {
            const raw = A.rawType(row);
            if (!raw) missing++;
            else rawCounts.set(raw, (rawCounts.get(raw) || 0) + 1);
            const type = A.typeOf(row, metadataById.get(String(row.Const || '')));
            counts.set(type, (counts.get(type) || 0) + 1);
        });
        const order = ['film','telefilm','series','mini','episode','short','special','video','game','other'];
        const summary = order
            .filter(type => counts.has(type))
            .map(type => A.typeLabel(type) + ' : ' + fmt.format(counts.get(type)));
        const unknownRaw = Array.from(rawCounts.entries())
            .filter(([raw]) => A.typeOf({'Title Type': raw}) === 'other')
            .sort((x,y) => y[1]-x[1])
            .slice(0,4)
            .map(([raw,count]) => raw + ' (' + fmt.format(count) + ')');
        let message = 'Répartition détectée — ' + summary.join(' · ') + '.';
        if (missing) message += ' Champ « Title Type » vide : ' + fmt.format(missing) + ' entrée(s).';
        if (unknownRaw.length) message += ' Valeurs non reconnues : ' + unknownRaw.join(', ') + '.';
        host.textContent = message;
        host.classList.toggle('error', missing === allRows.length || (counts.get('other') || 0) > allRows.length * 0.8);
    }

    function labelType(type) {
        return A.typeLabel(type);
    }

    function splitValues(value) {
        return String(value || '').split(',').map(item => item.trim()).filter(Boolean);
    }

    function parseDate(value) {
        if (!value) return null;
        const text = String(value).trim();
        const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const date = match
            ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
            : new Date(text);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function safeText(element, value) {
        element.textContent = value == null ? '' : String(value);
    }

    function makeListRow(rank, title, subtitle, rating, constId) {
        const row = document.createElement('div');
        row.className = 'app-list-row';
        const metadata = metadataById.get(String(constId || '')) || {};
        const posterPath = metadata.tmdb && metadata.tmdb.posterPath;
        if (posterPath) {
            const poster = document.createElement('img');
            poster.className = 'app-poster';
            poster.src = 'https://image.tmdb.org/t/p/w185' + posterPath;
            poster.alt = 'Affiche de ' + (title || 'cette œuvre');
            poster.loading = 'lazy';
            row.appendChild(poster);
        }
        const rankEl = document.createElement('span');
        rankEl.className = 'app-list-rank';
        rankEl.textContent = String(rank).padStart(2, '0');
        const main = document.createElement('div');
        main.className = 'app-list-main';
        const link = document.createElement('a');
        link.className = 'app-list-title';
        link.href = 'fiche.html?const=' + encodeURIComponent(constId || '');
        link.textContent = title || 'Titre inconnu';
        const sub = document.createElement('span');
        sub.className = 'app-list-sub';
        sub.textContent = subtitle;
        main.append(link, sub);
        const score = document.createElement('span');
        score.className = 'app-rating';
        score.textContent = Number.isFinite(rating) ? oneDecimal.format(rating) : '—';
        row.append(rankEl, main, score);
        return row;
    }

    function applyFilters() {
        filteredRows = allRows.filter(row => {
            if (typeFilter !== 'all' && !A.matchesType(row, typeFilter, metadataById.get(String(row.Const || '')))) return false;
            if (genreFilter && !splitValues(row.Genres).includes(genreFilter)) return false;
            return true;
        });
        renderDashboard();
    }

    function renderStats() {
        const ratings = filteredRows.map(row => number(row['Your Rating'])).filter(Number.isFinite);
        const minutes = filteredRows.map(row => number(row['Runtime (mins)'] || row.Runtime)).filter(value => Number.isFinite(value) && value > 0);
        const films = filteredRows.filter(row => ['film', 'telefilm'].includes(typeOf(row))).length;
        const episodes = filteredRows.filter(row => typeOf(row) === 'episode').length;
        const runtime = minutes.reduce((sum, value) => sum + value, 0);

        safeText(document.getElementById('statTotal'), fmt.format(filteredRows.length));
        safeText(document.getElementById('statFilms'), fmt.format(films));
        safeText(document.getElementById('statEpisodes'), fmt.format(episodes));
        safeText(document.getElementById('statAverage'), Number.isFinite(mean(ratings)) ? oneDecimal.format(mean(ratings)) + '/10' : '—');
        safeText(document.getElementById('statMedian'), Number.isFinite(median(ratings)) ? oneDecimal.format(median(ratings)) + '/10' : '—');
        safeText(document.getElementById('statRuntime'), minutes.length ? formatRuntime(runtime) : '—');
        safeText(document.getElementById('statsScope'), genreFilter ? 'Genre : ' + genreFilter : (typeFilter === 'all' ? 'Toute la bibliothèque' : 'Filtre : ' + labelType(typeFilter)));
    }

    function formatRuntime(minutes) {
        const totalHours = Math.floor(minutes / 60);
        const days = Math.floor(totalHours / 24);
        const hours = totalHours % 24;
        if (days) return days + ' j ' + hours + ' h';
        return totalHours + ' h';
    }

    function chartDefaults() {
        if (!window.Chart) return;
        Chart.defaults.color = '#a69d88';
        Chart.defaults.font.family = "'Segoe UI', sans-serif";
        Chart.defaults.font.size = 11;
        Chart.defaults.borderColor = 'rgba(255,255,255,.07)';
    }

    function renderRatingChart() {
        const canvas = document.getElementById('ratingChart');
        if (!canvas || !window.Chart) return;
        const counts = Array.from({ length: 10 }, () => 0);
        filteredRows.forEach(row => {
            const value = number(row['Your Rating']);
            if (Number.isFinite(value) && value >= 1 && value <= 10) counts[Math.round(value) - 1]++;
        });
        if (ratingChart) ratingChart.destroy();
        ratingChart = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: ['1','2','3','4','5','6','7','8','9','10'],
                datasets: [{ data: counts, backgroundColor: 'rgba(198,167,94,.72)', hoverBackgroundColor: '#e1c47d', borderRadius: 5, maxBarThickness: 30 }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: item => fmt.format(item.raw) + ' note(s)' } } },
                scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } }
            }
        });
    }

    function renderActivityChart() {
        const canvas = document.getElementById('activityChart');
        if (!canvas || !window.Chart) return;
        const counts = new Map();
        filteredRows.forEach(row => {
            const date = parseDate(row['Date Rated']);
            if (!date) return;
            const key = activityMode === 'month'
                ? date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
                : String(date.getFullYear());
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
        const labels = sorted.map(([key]) => {
            if (activityMode === 'year') return key;
            const [year, month] = key.split('-');
            return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(Number(year), Number(month) - 1, 1));
        });
        if (activityChart) activityChart.destroy();
        activityChart = new Chart(canvas, {
            type: 'line',
            data: { labels, datasets: [{ data: sorted.map(item => item[1]), borderColor: '#c6a75e', backgroundColor: 'rgba(198,167,94,.12)', fill: true, tension: .32, pointRadius: 2, pointHoverRadius: 5 }] },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: item => fmt.format(item.raw) + ' note(s)' } } },
                scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 9, maxRotation: 0 } }, y: { beginAtZero: true, ticks: { precision: 0 } } }
            }
        });
    }

    function aggregateGenres() {
        const map = new Map();
        filteredRows.forEach(row => {
            const rating = number(row['Your Rating']);
            splitValues(row.Genres).forEach(genre => {
                if (!map.has(genre)) map.set(genre, []);
                if (Number.isFinite(rating)) map.get(genre).push(rating);
            });
        });
        return Array.from(map.entries())
            .map(([name, values]) => ({ name, count: values.length, average: mean(values) }))
            .filter(item => item.count >= 3 && Number.isFinite(item.average))
            .sort((a, b) => b.average - a.average || b.count - a.count);
    }

    function renderGenreChart() {
        const canvas = document.getElementById('genreChart');
        if (!canvas || !window.Chart) return;
        const top = aggregateGenres().slice(0, 7).reverse();
        if (genreChart) genreChart.destroy();
        genreChart = new Chart(canvas, {
            type: 'bar',
            data: { labels: top.map(item => item.name), datasets: [{ data: top.map(item => Number(item.average.toFixed(2))), backgroundColor: 'rgba(198,167,94,.66)', borderRadius: 5, maxBarThickness: 19 }] },
            options: {
                indexAxis: 'y', responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: item => oneDecimal.format(item.raw) + '/10 · ' + fmt.format(top[item.dataIndex].count) + ' notes' } } },
                scales: { x: { min: 0, max: 10, grid: { color: 'rgba(255,255,255,.06)' } }, y: { grid: { display: false } } }
            }
        });
    }

    function renderTopTitles() {
        const host = document.getElementById('topTitles');
        host.replaceChildren();
        const top = filteredRows
            .map(row => ({ row, rating: number(row['Your Rating']) }))
            .filter(item => Number.isFinite(item.rating))
            .sort((a, b) => b.rating - a.rating || number(b.row['IMDb Rating']) - number(a.row['IMDb Rating']))
            .slice(0, 8);
        if (!top.length) {
            host.textContent = 'Aucun titre noté dans cette sélection.';
            return;
        }
        top.forEach((item, index) => {
            const subtitle = [labelType(typeOf(item.row)), item.row.Year, splitValues(item.row.Genres).slice(0, 2).join(' · ')].filter(Boolean).join(' · ');
            host.appendChild(makeListRow(index + 1, item.row.Title, subtitle, item.rating, item.row.Const));
        });
    }

    function renderGenreList() {
        const host = document.getElementById('genreList');
        host.replaceChildren();
        const genres = aggregateGenres().slice(0, 7);
        if (!genres.length) {
            const empty = document.createElement('div');
            empty.className = 'app-empty';
            empty.textContent = 'Il faut au moins trois notes exploitables par genre pour afficher un classement.';
            host.appendChild(empty);
            return;
        }
        genres.forEach((item, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'app-list-row';
            button.style.width = '100%';
            button.style.textAlign = 'left';
            button.style.cursor = 'pointer';
            button.setAttribute('aria-pressed', String(genreFilter === item.name));
            const rank = document.createElement('span');
            rank.className = 'app-list-rank';
            rank.textContent = String(index + 1).padStart(2, '0');
            const main = document.createElement('span');
            main.className = 'app-list-main';
            const title = document.createElement('span');
            title.className = 'app-list-title';
            title.textContent = item.name;
            const sub = document.createElement('span');
            sub.className = 'app-list-sub';
            sub.textContent = fmt.format(item.count) + ' notes exploitables';
            main.append(title, sub);
            const score = document.createElement('span');
            score.className = 'app-rating';
            score.textContent = oneDecimal.format(item.average);
            button.append(rank, main, score);
            button.addEventListener('click', function () {
                genreFilter = genreFilter === item.name ? '' : item.name;
                updateFilterUI();
                applyFilters();
            });
            host.appendChild(button);
        });
    }


    function renderFavorites() {
        const host = document.getElementById('favoritesList');
        if (!host) return;
        host.replaceChildren();
        const favoriteRows = allRows
            .filter(row => Boolean((metadataById.get(String(row.Const)) || {}).favorite))
            .sort((a, b) => number(b['Your Rating']) - number(a['Your Rating']));
        const count = document.getElementById('favoritesCount');
        if (count) count.textContent = fmt.format(favoriteRows.length) + ' favori(s)';
        favoriteRows.slice(0, 7).forEach((row, index) => {
            const node = makeListRow(index + 1, row.Title, [labelType(typeOf(row)), row.Year, (metadataById.get(String(row.Const)) || {}).comment].filter(Boolean).join(' · ').slice(0, 110), number(row['Your Rating']), row.Const);
            host.appendChild(node);
        });
        if (!favoriteRows.length) {
            const empty = document.createElement('div');
            empty.className = 'app-empty';
            empty.textContent = 'Tu n’as pas encore ajouté de favori. Ouvre la fiche d’une œuvre pour l’ajouter à ta sélection.';
            host.appendChild(empty);
        }
    }

    function renderInsights() {
        const host = document.getElementById('insightsList');
        host.replaceChildren();
        const rated = filteredRows.map(row => ({ row, rating: number(row['Your Rating']) })).filter(item => Number.isFinite(item.rating));
        const insights = [];
        const genres = aggregateGenres();
        if (genres.length) {
            const top = genres[0];
            insights.push({ icon: '✦', title: 'Ton genre le mieux noté', body: top.name + ' obtient ' + oneDecimal.format(top.average) + '/10 sur ' + fmt.format(top.count) + ' notes.' });
        }

        const decadeMap = new Map();
        rated.forEach(({ row, rating }) => {
            const year = number(row.Year);
            if (!Number.isFinite(year) || year < 1880 || year > 2100) return;
            const decade = Math.floor(year / 10) * 10;
            if (!decadeMap.has(decade)) decadeMap.set(decade, []);
            decadeMap.get(decade).push(rating);
        });
        const decades = Array.from(decadeMap.entries()).map(([decade, values]) => ({ decade, count: values.length, average: mean(values) })).filter(item => item.count >= 5).sort((a, b) => b.average - a.average);
        if (decades.length) insights.push({ icon: '◷', title: 'Ta décennie favorite', body: 'Les années ' + decades[0].decade + ' obtiennent ' + oneDecimal.format(decades[0].average) + '/10 en moyenne (' + fmt.format(decades[0].count) + ' œuvres).' });

        const comparisons = filteredRows.map(row => ({ yours: number(row['Your Rating']), imdb: number(row['IMDb Rating']) })).filter(item => Number.isFinite(item.yours) && Number.isFinite(item.imdb));
        if (comparisons.length >= 10) {
            const difference = mean(comparisons.map(item => item.yours - item.imdb));
            const direction = difference > .15 ? 'plus généreux' : (difference < -.15 ? 'plus sévère' : 'proche');
            insights.push({ icon: '⇄', title: 'Ton rapport aux notes IMDb', body: 'Tu es en moyenne ' + direction + ' que la note publiée, avec un écart de ' + (difference > 0 ? '+' : '') + oneDecimal.format(difference) + ' point(s) sur ' + fmt.format(comparisons.length) + ' entrées comparables.' });
        } else if (comparisons.length) {
            insights.push({ icon: '⇄', title: 'Comparaison avec IMDb', body: fmt.format(comparisons.length) + ' entrée(s) possèdent les deux notes. Il en faut au moins 10 pour dégager une tendance générale.' });
        }
        const ratingsByYear = new Map();
        rated.forEach(({ row, rating }) => {
            const date = parseDate(row['Date Rated']);
            if (!date) return;
            const year = String(date.getFullYear());
            if (!ratingsByYear.has(year)) ratingsByYear.set(year, []);
            ratingsByYear.get(year).push(rating);
        });
        const ratingPeriods = Array.from(ratingsByYear.entries())
            .map(([year, values]) => ({ year, count: values.length, average: mean(values) }))
            .filter(item => item.count >= 10)
            .sort((a, b) => a.year.localeCompare(b.year));
        if (ratingPeriods.length >= 2) {
            const first = ratingPeriods[0], last = ratingPeriods[ratingPeriods.length - 1];
            const delta = last.average - first.average;
            const direction = delta > .25 ? 'progressé' : (delta < -.25 ? 'diminué' : 'est restée assez stable');
            insights.push({
                icon: '↗',
                title: 'Évolution de tes notes',
                body: 'Entre ' + first.year + ' et ' + last.year + ', ta moyenne de notation a ' + direction + ' : ' +
                    oneDecimal.format(first.average) + '/10 contre ' + oneDecimal.format(last.average) + '/10. Chaque période contient au moins 10 notes.'
            });
        }
        if (rated.length) {
            const high = rated.filter(item => item.rating >= 9).length;
            insights.push({ icon: '★', title: 'Tes coups de cœur', body: fmt.format(high) + ' œuvre(s) de cette sélection ont reçu une note de 9/10 ou plus.' });
        }

        if (!insights.length) {
            const empty = document.createElement('div');
            empty.className = 'app-empty';
            empty.textContent = 'Les données sont insuffisantes pour dégager des tendances fiables pour le moment.';
            host.appendChild(empty);
            return;
        }
        insights.forEach(item => {
            const card = document.createElement('div');
            card.className = 'app-insight';
            const icon = document.createElement('span');
            icon.className = 'app-insight-icon';
            icon.textContent = item.icon;
            const body = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = item.title;
            const text = document.createElement('p');
            text.textContent = item.body;
            body.append(title, text);
            card.append(icon, body);
            host.appendChild(card);
        });
    }

    function updateFilterUI() {
        document.querySelectorAll('[data-type-filter]').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.typeFilter === typeFilter));
        });
        const reset = document.getElementById('resetDashboardFilters');
        if (reset) reset.hidden = typeFilter === 'all' && !genreFilter;
        const badge = document.getElementById('dashboardFilterBadge');
        if (badge) badge.textContent = genreFilter ? 'Genre : ' + genreFilter : (typeFilter === 'all' ? 'Tout le catalogue' : labelType(typeFilter));
    }

    function renderDashboard() {
        renderStats();
        updateFilterUI();
        renderRatingChart();
        renderActivityChart();
        renderGenreChart();
        renderTopTitles();
        renderGenreList();
        renderFavorites();
        renderInsights();
        const count = document.getElementById('dashboardResultCount');
        if (count) safeText(count, fmt.format(filteredRows.length) + ' éléments dans cette vue');
    }

    function renderSearch(query) {
        const host = document.getElementById('dashboardSearchResults');
        host.replaceChildren();
        const normalized = String(query || '').trim().toLocaleLowerCase('fr');
        if (normalized.length < 2) {
            host.hidden = true;
            return;
        }
        const matches = allRows.filter(row => [row.Title, row['Original Title'], row.Directors, row.Genres].join(' ').toLocaleLowerCase('fr').includes(normalized)).slice(0, 8);
        host.hidden = false;
        if (!matches.length) {
            const empty = document.createElement('div');
            empty.className = 'app-empty';
            empty.textContent = 'Aucun résultat dans ta bibliothèque.';
            host.appendChild(empty);
            return;
        }
        matches.forEach((row, index) => {
            host.appendChild(makeListRow(index + 1, row.Title, [labelType(typeOf(row)), row.Year, row.Directors].filter(Boolean).join(' · '), number(row['Your Rating']), row.Const));
        });
    }

    async function init() {
        const main = document.getElementById('dashboardContent');
        const emptyState = document.getElementById('dashboardEmptyState');
        try {
            const dataset = await ImdbDatabase.getDataset();
            if (!dataset || !Array.isArray(dataset.rows) || !dataset.rows.length) {
                main.hidden = true;
                emptyState.hidden = false;
                return;
            }
            allRows = dataset.rows.filter(row => row && row.Const && row.Title);
            const savedMetadata = await ImdbDatabase.getAllMetadata();
            metadataById = new Map((savedMetadata || []).map(item => [String(item.id), item]));
            main.hidden = false;
            emptyState.hidden = true;
            renderTypeDiagnostic();
            document.getElementById('dashboardIntroCount').textContent = fmt.format(allRows.length) + ' éléments dans ta bibliothèque';
            chartDefaults();
            document.querySelectorAll('[data-type-filter]').forEach(button => {
                button.addEventListener('click', function () {
                    typeFilter = button.dataset.typeFilter;
                    applyFilters();
                });
            });
            document.getElementById('resetDashboardFilters').addEventListener('click', function () {
                typeFilter = 'all';
                genreFilter = '';
                applyFilters();
            });
            document.getElementById('activityYear').addEventListener('click', function () {
                activityMode = 'year';
                this.classList.add('is-active');
                document.getElementById('activityMonth').classList.remove('is-active');
                renderActivityChart();
            });
            document.getElementById('activityMonth').addEventListener('click', function () {
                activityMode = 'month';
                this.classList.add('is-active');
                document.getElementById('activityYear').classList.remove('is-active');
                renderActivityChart();
            });
            document.getElementById('dashboardSearch').addEventListener('input', event => renderSearch(event.target.value));
            applyFilters();
            document.getElementById('dashboardLoadedAt').textContent = 'Dernier import : ' + new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(dataset.importedAt || Date.now()));
        } catch (error) {
            console.error(error);
            main.hidden = true;
            emptyState.hidden = false;
            const message = document.getElementById('dashboardEmptyMessage');
            message.textContent = 'Impossible de lire la bibliothèque locale : ' + (error.message || String(error)) + '.';
        }
    }

    document.addEventListener('DOMContentLoaded', init);
})();
