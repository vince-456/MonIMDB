(function (global) {
    'use strict';
    function number(value) {
        if (value === null || value === undefined || value === '') return NaN;
        const parsed = Number(String(value).replace(',', '.').replace(/\s/g, ''));
        return Number.isFinite(parsed) ? parsed : NaN;
    }
    function average(values) {
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN;
    }
    function median(values) {
        if (!values.length) return NaN;
        const sorted = values.slice().sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    }
    function typeOf(row) {
        const value = String(row && row['Title Type'] || '').toLowerCase();
        if (value.includes('episode')) return 'episode';
        if (value.includes('movie') || value.includes('film')) return 'film';
        if (value.includes('miniseries') || value.includes('mini-series')) return 'mini';
        if (value.includes('series') || value.includes('serie')) return 'series';
        return 'other';
    }
    function typeLabel(type) {
        return ({ film: 'Film', episode: 'Épisode', series: 'Série', mini: 'Mini-série', other: 'Autre' })[type] || 'Autre';
    }
    function split(value) {
        return String(value || '').split(',').map(value => value.trim()).filter(Boolean);
    }
    function date(value) {
        if (!value) return null;
        const text = String(value).trim();
        const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const parsed = match ? new Date(+match[1], +match[2] - 1, +match[3], 12) : new Date(text);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    function format(value, digits) {
        if (!Number.isFinite(value)) return '—';
        return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits || 0, maximumFractionDigits: digits === undefined ? 0 : digits }).format(value);
    }
    function filterType(rows, type) {
        return type === 'all' ? rows.slice() : rows.filter(row => typeOf(row) === type);
    }
    global.MonIMDBAnalytics = Object.freeze({ number, average, median, typeOf, typeLabel, split, date, format, filterType });
})(window);
