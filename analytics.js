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
    function rawType(row) {
        if (!row || typeof row !== 'object') return '';
        const key = Object.keys(row).find(name => {
            const normalized = normalizeType(name);
            return normalized === 'titletype' || normalized === 'type';
        });
        return key ? String(row[key] || '').trim() : '';
    }
    function typeOf(row, metadata) {
        const raw = rawType(row);
        const value = normalizeType(raw);

        // Recognize IMDb codes as well as readable labels and values with suffixes.
        if (value.includes('tvepisode') || value.includes('episode')) return 'episode';
        if (value.includes('tvminiseries') || value.includes('miniseries') || value.includes('miniserie')) return 'mini';
        if (value.includes('tvmovie') || value.includes('telefilm') || value.includes('televisionmovie') || value.includes('tvfilm')) return 'telefilm';
        if (value === 'movie' || value === 'film' || value.includes('featurefilm') || value.includes('theatricalmovie')) return 'film';
        if (value.includes('tvseries') || value === 'series' || value.includes('webseries') || value.startsWith('serie')) return 'series';
        if (value === 'short' || value.includes('shortfilm') || value === 'tvshort') return 'short';
        if (value.includes('tvspecial') || value === 'special' || value.includes('tvpilot') || value === 'pilot') return 'special';
        if (value.includes('videogame') || value.includes('jeuvideo') || value === 'game') return 'game';
        if (value === 'video' || value.startsWith('video')) return 'video';

        // Use enriched TMDB metadata when the source type is missing or unknown.
        const tmdb = metadata && (metadata.tmdb || metadata);
        const mediaType = normalizeType(tmdb && tmdb.mediaType);
        if (mediaType === 'episode') return 'episode';
        if (mediaType === 'tv') return 'series';
        if (mediaType === 'movie') return 'film';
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
    global.MonIMDBAnalytics = Object.freeze({ number, average, median, rawType, typeOf, typeLabel, matchesType, split, date, format, filterType });
})(window);
