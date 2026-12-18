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

        let isImporting = false;

        function setMessage(text, type) {
            message.textContent = text || '';
            message.className = 'import-message' + (type ? ' ' + type : '');
        }

        function formatDate(value) {
            if (!value) return 'Date inconnue';
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) return 'Date inconnue';
            return new Intl.DateTimeFormat('fr-FR', {
                dateStyle: 'medium',
                timeStyle: 'short'
            }).format(date);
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
                // A stale redirect parameter must not display an error after the
                // local database has loaded successfully.
                // The data has loaded successfully. A stale query parameter
                // must never leave the page looking blocked.
                if (!message.classList.contains('success')) {
                    setMessage('', '');
                }
                if (window.location.search) {
                    window.history.replaceState({}, document.title, window.location.pathname);
                }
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
        }

        function canonicalizeHeaders(sourceHeaders) {
            const aliases = {
                'const': 'Const',
                'your rating': 'Your Rating',
                'title': 'Title'
            };
            const rename = {};
            const finalHeaders = [];

            sourceHeaders.forEach(function (sourceHeader) {
                const cleaned = String(sourceHeader || '').replace(/^\uFEFF/, '').trim();
                const canonical = aliases[cleaned.toLowerCase()] || cleaned;
                rename[sourceHeader] = canonical;
                if (cleaned && !finalHeaders.includes(canonical)) {
                    finalHeaders.push(canonical);
                }
            });

            return { headers: finalHeaders, rename: rename };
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
                transformHeader: function (header) {
                    return String(header || '').replace(/^\uFEFF/, '').trim();
                },
                complete: async function (results) {
                    try {
                        const sourceHeaders = results.meta && results.meta.fields ? results.meta.fields : [];
                        const normalized = canonicalizeHeaders(sourceHeaders);
                        const headers = normalized.headers;
                        const required = ['Const', 'Your Rating', 'Title'];
                        const missing = required.filter(function (name) {
                            return !headers.includes(name);
                        });

                        if (missing.length) {
                            throw new Error('Ce fichier ne semble pas être un export IMDb Ratings. Colonne(s) manquante(s) : ' + missing.join(', ') + '.');
                        }

                        const rows = [];
                        const seenIds = new Set();
                        (results.data || []).forEach(function (sourceRow) {
                            const row = {};
                            sourceHeaders.forEach(function (sourceHeader) {
                                const canonical = normalized.rename[sourceHeader];
                                if (!canonical) return;
                                row[canonical] = sourceRow[sourceHeader] == null ? '' : sourceRow[sourceHeader];
                            });

                            row.Const = String(row.Const || '').trim();
                            row.Title = String(row.Title || '').trim();
                            row['Your Rating'] = String(row['Your Rating'] == null ? '' : row['Your Rating']).trim();

                            if (!row.Const || !row.Title || !row['Your Rating']) return;
                            if (seenIds.has(row.Const)) return;
                            seenIds.add(row.Const);
                            rows.push(row);
                        });

                        if (!rows.length) {
                            throw new Error('Aucun titre valide n’a été trouvé dans ce fichier.');
                        }

                        const current = await ImdbDatabase.getDataset();
                        if (current) {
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
                        }

                        await ImdbDatabase.saveDataset({
                            rows: rows,
                            headers: headers,
                            fileName: file.name
                        });

                        const warningCount = results.errors ? results.errors.length : 0;
                        let successMessage = new Intl.NumberFormat('fr-FR').format(rows.length) + ' titres importés avec succès. Tes données sont enregistrées dans ce navigateur.';
                        if (warningCount) {
                            successMessage += ' Papa Parse a signalé ' + warningCount + ' avertissement(s) pendant la lecture.';
                        }
                        setMessage(successMessage, 'success');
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

        chooseButton.addEventListener('click', function () {
            if (!isImporting) fileInput.click();
        });

        fileInput.addEventListener('change', function () {
            parseAndStoreFile(fileInput.files && fileInput.files[0]);
        });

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
            const accepted = window.confirm('Restaurer le précédent import ? Le jeu de données actuel deviendra la nouvelle sauvegarde.');
            if (!accepted) return;

            restoreButton.disabled = true;
            try {
                const restored = await ImdbDatabase.restoreBackup();
                if (!restored) {
                    setMessage('Aucune sauvegarde précédente n’est disponible.', 'info');
                } else {
                    setMessage('La sauvegarde précédente a été restaurée.', 'success');
                }
                await refreshStatus();
            } catch (error) {
                console.error(error);
                setMessage(error && error.message ? error.message : 'La restauration a échoué.', 'error');
            } finally {
                restoreButton.disabled = false;
            }
        });

        const reason = new URLSearchParams(window.location.search).get('reason');
        if (reason === 'missing-data') {
            setMessage('Commence par importer ton fichier IMDb Ratings pour accéder aux tableaux et graphiques.', 'info');
        } else if (reason === 'storage-error') {
            setMessage('Impossible de lire les données locales. Vérifie les paramètres de stockage de ton navigateur puis réessaie.', 'error');
        }

        refreshStatus().catch(function (error) {
            console.error(error);
            setMessage(error && error.message ? error.message : 'Impossible d’accéder au stockage local du navigateur.', 'error');
        });
    });
})();