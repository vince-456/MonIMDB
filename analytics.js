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
    function normalizeType(value) {
        return String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '');
    }
    function readTitleType(row) {
        if (!row || typeof row !== 'object') return '';
        if (row['Title Type'] !== undefined && row['Title Type'] !== null && String(row['Title Type']).trim()) {
            return String(row['Title Type']).trim();
        }
        const key = Object.keys(row).find(name => {
            const normalized = normalizeType(name);
            return normalized === 'titletype' || normalized === 'type';
        });
        return key ? String(row[key] || '').trim() : '';
    }
    function typeOf(row, metadata) {
        const rawType = readTitleType(row);
        const value = normalizeType(rawType);
        if (value === 'tvepisode' || value === 'episode') return 'episode';
        if (value === 'tvminiseries' || value === 'miniseries' || value === 'miniserie') return 'mini';
        if (value === 'tvmovie' || value === 'telefilm' || value === 'televisionmovie' || value === 'tvfilm') return 'telefilm';
        if (value === 'movie' || value === 'film' || value === 'featurefilm' || value === 'theatricalmovie') return 'film';
        if (value === 'tvseries' || value === 'series' || value === 'webseries' || value === 'tvwebseries') return 'series';
        if (value === 'short' || value === 'shortfilm' || value === 'tvshort') return 'short';
        if (value === 'tvspecial' || value === 'special' || value === 'tvpilot' || value === 'pilot') return 'special';
        if (value === 'video') return 'video';
        if (value === 'videogame' || value === 'game') return 'game';
        if (!rawType) {
            const tmdb = metadata && (metadata.tmdb || metadata);
            const mediaType = normalizeType(tmdb && tmdb.mediaType);
            if (mediaType === 'episode') return 'episode';
            if (mediaType === 'tv') return 'series';
            if (mediaType === 'movie') return 'film';
        }
        return 'other';
    }
    function typeLabel(type) {
        return ({
            film: 'Film',
            telefilm: 'Téléfilm',
            episode: 'Épisode',
            series: 'Série',
            mini: 'Mini-série',
            short: 'Format court',
            special: 'Spécial TV',
            video: 'Vidéo',
            game: 'Jeu vidéo',
            other: 'Autre format'
        })[type] || 'Autre format';
    }
    function matchesType(row, selectedType, metadata) {
        if (selectedType === 'all') return true;
        const actualType = typeOf(row, metadata);
        if (selectedType === 'other') {
            return !['film', 'telefilm', 'episode', 'series', 'mini'].includes(actualType);
        }
        return actualType === selectedType;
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
        return type === 'all' ? rows.slice() : rows.filter(row => matchesType(row, type));
    }
    global.MonIMDBAnalytics = Object.freeze({ number, average, median, typeOf, typeLabel, matchesType, split, date, format, filterType });
})(window);
