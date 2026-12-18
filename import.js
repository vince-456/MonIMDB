(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        const fileInput = document.getElementById('csvFileInput');
        const chooseButton = document.getElementById('chooseCsvButton');
        const dropZone = document.getElementById('csvDropZone');
        const message = document.getElementById('importMessage');
        const emptyState = document.getElementById('emptyDatasetState');
        const loadedState = document.getElementById('loadedDatasetState');
        const datasetCount = document.getElementById('datasetCount');
        const datasetFileName = document.getElementById('datasetFileName');
        const datasetImportedAt = document.getElementById('datasetImportedAt');
        const continueActions = document.getElementById('continueActions');
        const restoreButton = document.getElementById('restoreBackupButton');
        const importMode = document.getElementById('importMode');
        const exportButton = document.getElementById('exportBackupButton');
        const backupInput = document.getElementById('backupFileInput');
        const importBackupButton = document.getElementById('importBackupButton');

        let isImporting = false;

        function setMessage(text, type) {
            message.textContent = text || '';
            message.className = 'import-message' + (type ? ' ' + type : '');
        }

        function formatDate(value) {
            if (!value) return 'Date inconnue';
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) return 'Date inconnue';
            return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
        }

        function parseLocalStorage(key, fallback) {
            try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
            catch (error) { return fallback; }
        }

        async function refreshStatus() {
            const dataset = await ImdbDatabase.getDataset();
            const backup = await ImdbDatabase.getBackup();

            if (dataset) {
                emptyState.hidden = true;
                loadedState.hidden = false;
                continueActions.hidden = false;
                datasetCount.textContent = new Intl.NumberFormat('fr-FR').format(dataset.rowCount || dataset.rows.length) + ' titres enregistrés';
                datasetFileName.textContent = dataset.fileName || 'Fichier IMDb';
                datasetImportedAt.textContent = 'Importé le ' + formatDate(dataset.importedAt);
                if (!message.classList.contains('success')) setMessage('', '');
                if (window.location.search) window.history.replaceState({}, document.title, window.location.pathname);
            } else {
                emptyState.hidden = false;
                loadedState.hidden = true;
                continueActions.hidden = true;
            }
            restoreButton.hidden = !backup;
        }

        function setBusy(busy) {
            isImporting = busy;
            chooseButton.disabled = busy;
            fileInput.disabled = busy;
            dropZone.classList.toggle('is-disabled', busy);
            chooseButton.textContent = busy ? 'IMPORT EN COURS…' : 'CHOISIR UN FICHIER CSV';
            if (exportButton) exportButton.disabled = busy;
            if (importBackupButton) importBackupButton.disabled = busy;
        }

        function canonicalizeHeaders(sourceHeaders) {
            const aliases = {
                'const': 'Const',
                'your rating': 'Your Rating',
                'title': 'Title',
                'title type': 'Title Type',
                'title_type': 'Title Type',
                'titletype': 'Title Type',
                'type': 'Title Type'
            };
            const rename = {};
            const finalHeaders = [];
            sourceHeaders.forEach(function (sourceHeader) {
                const cleaned = String(sourceHeader || '').replace(/^\uFEFF/, '').trim();
                const aliasKey = cleaned.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
                const canonical = aliases[aliasKey] || aliases[cleaned.toLowerCase()] || cleaned;
                rename[sourceHeader] = canonical;
                if (cleaned && !finalHeaders.includes(canonical)) finalHeaders.push(canonical);
            });
            return { headers: finalHeaders, rename: rename };
        }

        function mergeDatasets(current, importedRows, importedHeaders) {
            const headers = Array.from(new Set([...(current.headers || []), ...importedHeaders]));
            const byId = new Map();
            (current.rows || []).forEach(function (row) {
                if (row && row.Const) byId.set(String(row.Const), Object.assign({}, row));
            });
            let added = 0;
            let updated = 0;
            importedRows.forEach(function (incoming) {
                const id = String(incoming.Const || '');
                if (!id) return;
                const existing = byId.get(id);
                if (!existing) {
                    byId.set(id, Object.assign({}, incoming));
                    added++;
                    return;
                }
                let changed = false;
                Object.keys(incoming).forEach(function (key) {
                    const value = incoming[key];
                    if (value !== '' && value !== null && value !== undefined && existing[key] !== value) {
                        existing[key] = value;
                        changed = true;
                    }
                });
                if (changed) updated++;
            });
            return { rows: Array.from(byId.values()), headers, added, updated };
        }

        function parseAndStoreFile(file) {
            if (!file) return;
            if (!/\.csv$/i.test(file.name || '')) {
                setMessage('Sélectionne un fichier au format .csv.', 'error');
                return;
            }
            if (isImporting) return;
            setBusy(true);
            setMessage('Lecture et vérification du fichier…', 'loading');

            Papa.parse(file, {
                header: true,
                skipEmptyLines: 'greedy',
                transformHeader: function (header) { return String(header || '').replace(/^\uFEFF/, '').trim(); },
                complete: async function (results) {
                    try {
                        const sourceHeaders = results.meta && results.meta.fields ? results.meta.fields : [];
                        const normalized = canonicalizeHeaders(sourceHeaders);
                        const headers = normalized.headers;
                        const required = ['Const', 'Your Rating', 'Title'];
                        const missing = required.filter(name => !headers.includes(name));
                        if (missing.length) {
                            throw new Error('Ce fichier ne semble pas être un export IMDb Ratings. Colonne(s) manquante(s) : ' + missing.join(', ') + '.');
                        }

                        const rows = [];
                        const seenIds = new Set();
                        (results.data || []).forEach(function (sourceRow) {
                            const row = {};
                            sourceHeaders.forEach(function (sourceHeader) {
                                const canonical = normalized.rename[sourceHeader];
                                if (canonical) row[canonical] = sourceRow[sourceHeader] == null ? '' : sourceRow[sourceHeader];
                            });
                            row.Const = String(row.Const || '').trim();
                            row.Title = String(row.Title || '').trim();
                            row['Your Rating'] = String(row['Your Rating'] == null ? '' : row['Your Rating']).trim();
                            if (!row.Const || !row.Title || !row['Your Rating'] || seenIds.has(row.Const)) return;
                            seenIds.add(row.Const);
                            rows.push(row);
                        });
                        if (!rows.length) throw new Error('Aucun titre valide n’a été trouvé dans ce fichier.');

                        const current = await ImdbDatabase.getDataset();
                        const mode = importMode ? importMode.value : 'replace';
                        let finalRows = rows;
                        let finalHeaders = headers;
                        let messageSummary = '';

                        if (current && mode === 'merge') {
                            const merged = mergeDatasets(current, rows, headers);
                            finalRows = merged.rows;
                            finalHeaders = merged.headers;
                            messageSummary = 'Fusion terminée : ' + new Intl.NumberFormat('fr-FR').format(merged.added) + ' ajout(s), ' +
                                new Intl.NumberFormat('fr-FR').format(merged.updated) + ' mise(s) à jour, ' +
                                new Intl.NumberFormat('fr-FR').format(finalRows.length) + ' éléments au total.';
                        } else if (current) {
                            const accepted = window.confirm(
                                'Un jeu de données est déjà enregistré (' +
                                new Intl.NumberFormat('fr-FR').format(current.rowCount || current.rows.length) +
                                ' titres). Le nouvel import va le remplacer. Une sauvegarde de l’ancien import sera conservée. Continuer ?'
                            );
                            if (!accepted) {
                                setMessage('Import annulé. Tes données précédentes n’ont pas été modifiées.', 'info');
                                setBusy(false);
                                fileInput.value = '';
                                return;
                            }
                            messageSummary = new Intl.NumberFormat('fr-FR').format(finalRows.length) + ' titres importés. L’ancien import est conservé comme sauvegarde.';
                        } else {
                            messageSummary = new Intl.NumberFormat('fr-FR').format(finalRows.length) + ' titres importés avec succès.';
                        }

                        await ImdbDatabase.saveDataset({ rows: finalRows, headers: finalHeaders, fileName: file.name });
                        const warningCount = results.errors ? results.errors.length : 0;
                        if (warningCount) messageSummary += ' ' + warningCount + ' avertissement(s) de lecture.';
                        if (!headers.includes('Title Type')) {
                            messageSummary += ' Attention : la colonne « Title Type » est absente ; certains contenus ne pourront pas être classés précisément sans elle.';
                        }
                        messageSummary += ' Tes données restent enregistrées dans ce navigateur.';
                        setMessage(messageSummary, 'success');
                        await refreshStatus();
                    } catch (error) {
                        console.error(error);
                        setMessage(error && error.message ? error.message : 'Une erreur est survenue pendant l’import.', 'error');
                    } finally {
                        setBusy(false);
                        fileInput.value = '';
                    }
                },
                error: function (error) {
                    console.error(error);
                    setMessage('Impossible de lire ce fichier CSV : ' + (error.message || 'erreur inconnue') + '.', 'error');
                    setBusy(false);
                    fileInput.value = '';
                }
            });
        }

        async function exportBackup() {
            try {
                const dataset = await ImdbDatabase.getDataset();
                if (!dataset) throw new Error('Aucune bibliothèque IMDb à sauvegarder.');
                const metadata = await ImdbDatabase.getAllMetadata();
                const backup = {
                    format: 'monimdb-backup',
                    version: 1,
                    exportedAt: new Date().toISOString(),
                    dataset: dataset,
                    metadata: metadata,
                    visuals: parseLocalStorage('myVisuals', []),
                    defaultTableConfig: parseLocalStorage('myDefaultTableConfig', {}),
                    defaultGraphConfig: parseLocalStorage('myDefaultGraphConfig', {})
                };
                const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'MonIMDB-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json';
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
                setMessage('Sauvegarde complète exportée : bibliothèque, fiches personnelles et visuels.', 'success');
            } catch (error) {
                setMessage(error.message || 'Impossible de créer la sauvegarde.', 'error');
            }
        }

        async function importBackup(file) {
            if (!file) return;
            setBusy(true);
            setMessage('Vérification de la sauvegarde…', 'loading');
            try {
                const backup = JSON.parse(await file.text());
                if (backup.format !== 'monimdb-backup' || !backup.dataset ||
                    !Array.isArray(backup.dataset.rows) || !Array.isArray(backup.dataset.headers)) {
                    throw new Error('Ce fichier ne correspond pas à une sauvegarde MonIMDB valide.');
                }
                if (!window.confirm('Restaurer cette sauvegarde ? La bibliothèque actuelle sera conservée comme sauvegarde précédente.')) return;
                await ImdbDatabase.saveDataset({
                    rows: backup.dataset.rows,
                    headers: backup.dataset.headers,
                    fileName: backup.dataset.fileName || 'Sauvegarde MonIMDB'
                });
                if (Array.isArray(backup.metadata)) {
                    await ImdbDatabase.replaceAllMetadata(backup.metadata);
                }
                if (Array.isArray(backup.visuals)) localStorage.setItem('myVisuals', JSON.stringify(backup.visuals));
                if (backup.defaultTableConfig && typeof backup.defaultTableConfig === 'object') localStorage.setItem('myDefaultTableConfig', JSON.stringify(backup.defaultTableConfig));
                if (backup.defaultGraphConfig && typeof backup.defaultGraphConfig === 'object') localStorage.setItem('myDefaultGraphConfig', JSON.stringify(backup.defaultGraphConfig));
                setMessage('Sauvegarde restaurée. Bibliothèque, informations personnelles et visuels récupérés.', 'success');
                await refreshStatus();
                if (window.createNavbar) window.createNavbar();
            } catch (error) {
                console.error(error);
                setMessage(error.message || 'La restauration de la sauvegarde a échoué.', 'error');
            } finally {
                setBusy(false);
                if (backupInput) backupInput.value = '';
            }
        }

        chooseButton.addEventListener('click', function () { if (!isImporting) fileInput.click(); });
        fileInput.addEventListener('change', function () { parseAndStoreFile(fileInput.files && fileInput.files[0]); });
        ['dragenter', 'dragover'].forEach(function (eventName) {
            dropZone.addEventListener(eventName, function (event) {
                event.preventDefault();
                if (!isImporting) dropZone.classList.add('is-dragging');
            });
        });
        ['dragleave', 'drop'].forEach(function (eventName) {
            dropZone.addEventListener(eventName, function (event) {
                event.preventDefault();
                dropZone.classList.remove('is-dragging');
            });
        });
        dropZone.addEventListener('drop', function (event) {
            if (isImporting) return;
            const files = event.dataTransfer && event.dataTransfer.files;
            if (files && files.length) parseAndStoreFile(files[0]);
        });

        restoreButton.addEventListener('click', async function () {
            if (!window.confirm('Restaurer le précédent import ? Le jeu de données actuel deviendra la nouvelle sauvegarde.')) return;
            restoreButton.disabled = true;
            try {
                const restored = await ImdbDatabase.restoreBackup();
                setMessage(restored ? 'La sauvegarde précédente a été restaurée.' : 'Aucune sauvegarde précédente n’est disponible.', restored ? 'success' : 'info');
                await refreshStatus();
            } catch (error) {
                setMessage(error.message || 'La restauration a échoué.', 'error');
            } finally {
                restoreButton.disabled = false;
            }
        });

        if (exportButton) exportButton.addEventListener('click', exportBackup);
        if (importBackupButton && backupInput) {
            importBackupButton.addEventListener('click', function () { backupInput.click(); });
            backupInput.addEventListener('change', function () { importBackup(backupInput.files && backupInput.files[0]); });
        }

        const reason = new URLSearchParams(window.location.search).get('reason');
        if (reason === 'missing-data') setMessage('Commence par importer ton fichier IMDb Ratings pour accéder aux tableaux et graphiques.', 'info');
        if (reason === 'storage-error') setMessage('Impossible de lire les données locales. Vérifie les paramètres de stockage de ton navigateur puis réessaie.', 'error');

        refreshStatus().catch(function (error) {
            console.error(error);
            setMessage(error && error.message ? error.message : 'Impossible d’accéder au stockage local du navigateur.', 'error');
        });
    });
})();
