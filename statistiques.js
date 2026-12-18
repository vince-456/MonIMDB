(function () {
    'use strict';
    const A = window.MonIMDBAnalytics;
    const $ = id => document.getElementById(id);
    const number = A.number;
    let rows = [];
    let metadataById = new Map();
    const charts = Object.create(null);

    function runtimeText(minutes) {
        const totalHours = Math.floor(minutes / 60);
        const days = Math.floor(totalHours / 24);
        const hours = totalHours % 24;
        if (days) return days + ' j ' + hours + ' h';
        return totalHours + ' h';
    }

    function releaseYear(row) {
        const match = String(row && row.Year || '').match(/(?:18|19|20|21)\d{2}/);
        if (!match) return NaN;
        const year = Number(match[0]);
        return Number.isInteger(year) && year >= 1880 && year <= 2100 ? year : NaN;
    }

    function draw(id, type, labels, values, options) {
        const canvas = $(id);
        if (!canvas || !window.Chart) return;
        if (charts[id]) charts[id].destroy();
        const config = options || {};
        const scales = config.scales || {
            x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 16, maxRotation: 0 } },
            y: { beginAtZero: true, ticks: { precision: 0 } }
        };
        charts[id] = new Chart(canvas, {
            type,
            data: {
                labels,
                datasets: [{
                    data: values,
                    backgroundColor: type === 'line' ? 'rgba(198,167,94,.14)' : 'rgba(198,167,94,.72)',
                    borderColor: '#c6a75e',
                    borderWidth: type === 'line' ? 2 : 1,
                    borderRadius: type === 'bar' ? 5 : 0,
                    fill: type === 'line',
                    tension: .28,
                    pointRadius: type === 'line' ? 2 : 0,
                    maxBarThickness: config.maxBarThickness || 22
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: 'index' },
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: config.tooltipCallbacks || {} }
                },
                scales
            }
        });
    }

    function render() {
        const selectedType = $('statsType').value;
        const selected = rows.filter(row => selectedType === 'all' ||
            A.matchesType(row, selectedType, metadataById.get(String(row.Const || ''))));
        const ratings = selected
            .map(row => number(row['Your Rating']))
            .filter(value => Number.isFinite(value) && value >= 1 && value <= 10);
        const minutes = selected
            .map(row => number(row['Runtime (mins)'] || row.Runtime))
            .filter(value => Number.isFinite(value) && value > 0);

        $('sCount').textContent = A.format(selected.length);
        $('sAverage').textContent = ratings.length ? A.format(A.average(ratings), 1) + '/10' : '—';
        $('sMedian').textContent = ratings.length ? A.format(A.median(ratings), 1) + '/10' : '—';
        $('sRuntime').textContent = minutes.length ? runtimeText(minutes.reduce((sum, value) => sum + value, 0)) : '—';

        const yearCounts = new Map();
        const decadeCounts = new Map();
        const decadeRatings = new Map();
        let yearMissing = 0;
        selected.forEach(row => {
            const year = releaseYear(row);
            if (!Number.isFinite(year)) {
                yearMissing++;
                return;
            }
            const decade = Math.floor(year / 10) * 10;
            yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
            decadeCounts.set(decade, (decadeCounts.get(decade) || 0) + 1);
            const rating = number(row['Your Rating']);
            if (Number.isFinite(rating) && rating >= 1 && rating <= 10) {
                if (!decadeRatings.has(decade)) decadeRatings.set(decade, []);
                decadeRatings.get(decade).push(rating);
            }
        });

        const years = Array.from(yearCounts.entries()).sort((a, b) => a[0] - b[0]);
        draw('statsYearCountChart', 'bar',
            years.map(([year]) => String(year)),
            years.map(([, count]) => count),
            {
                maxBarThickness: 14,
                scales: {
                    x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 18, maxRotation: 45, minRotation: 0 } },
                    y: { beginAtZero: true, ticks: { precision: 0 } }
                },
                tooltipCallbacks: { label: item => A.format(item.raw) + ' élément(s)' }
            }
        );

        const decades = Array.from(decadeCounts.entries()).sort((a, b) => a[0] - b[0]);
        draw('statsDecadeCountChart', 'bar',
            decades.map(([decade]) => 'Années ' + decade),
            decades.map(([, count]) => count),
            { tooltipCallbacks: { label: item => A.format(item.raw) + ' élément(s)' } }
        );

        const noteCounts = Array.from({ length: 10 }, () => 0);
        ratings.forEach(rating => noteCounts[Math.round(rating) - 1]++);
        draw('statsRatingChart', 'bar',
            ['1','2','3','4','5','6','7','8','9','10'],
            noteCounts,
            { tooltipCallbacks: { label: item => A.format(item.raw) + ' note(s)' } }
        );

        const decadeAverages = Array.from(decadeRatings.entries())
            .map(([decade, values]) => ({ decade, count: values.length, average: A.average(values) }))
            .filter(item => item.count >= 3)
            .sort((a, b) => a.decade - b.decade);
        draw('statsDecadeChart', 'bar',
            decadeAverages.map(item => 'Années ' + item.decade),
            decadeAverages.map(item => Number(item.average.toFixed(2))),
            {
                scales: {
                    x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 16, maxRotation: 0 } },
                    y: { min: 0, max: 10, ticks: { stepSize: 2 } }
                },
                tooltipCallbacks: {
                    label: item => A.format(item.raw, 1) + '/10 · ' +
                        A.format(decadeAverages[item.dataIndex].count) + ' note(s)'
                }
            }
        );

        let status = A.format(selected.length) + ' élément(s) analysé(s), dont ' +
            A.format(years.reduce((sum, [, count]) => sum + count, 0)) + ' avec une année de sortie exploitable et ' +
            A.format(ratings.length) + ' note(s) personnelle(s).';
        if (yearMissing) status += ' Année absente ou invalide : ' + A.format(yearMissing) + '.';
        if (!window.Chart) status = 'Le moteur de graphiques n’a pas pu être chargé. Vérifie ta connexion puis actualise la page.';
        $('statsFilterStatus').textContent = status;
    }

    async function init() {
        try {
            const [data, metadata] = await Promise.all([
                ImdbDatabase.getDataset(),
                ImdbDatabase.getAllMetadata()
            ]);
            if (!data || !Array.isArray(data.rows) || !data.rows.length) {
                $('statsFilterStatus').textContent = 'Importe un export IMDb dans la section Données pour commencer.';
                return;
            }
            rows = data.rows.filter(row => row && row.Title);
            metadataById = new Map((metadata || []).map(item => [String(item.id), item]));
            $('statsType').addEventListener('change', render);
            $('statsReset').addEventListener('click', () => {
                $('statsType').value = 'all';
                render();
            });
            render();
        } catch (error) {
            $('statsFilterStatus').textContent = 'Erreur de chargement : ' + (error.message || String(error));
        }
    }

    document.addEventListener('DOMContentLoaded', init);
})();