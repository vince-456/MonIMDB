(function (global) {
    'use strict';

    const DATABASE_NAME = 'monimdb-local-data';
    const DATABASE_VERSION = 3;
    const STORE_NAME = 'datasets';
    const METADATA_STORE = 'metadata';
    const SETTINGS_STORE = 'settings';
    let databasePromise = null;

    function openDatabase() {
        if (databasePromise) return databasePromise;

        databasePromise = new Promise(function (resolve, reject) {
            if (!global.indexedDB) {
                reject(new Error("Ce navigateur ne prend pas en charge le stockage local IndexedDB."));
                return;
            }

            const request = global.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

            request.onupgradeneeded = function () {
                const database = request.result;
                if (!database.objectStoreNames.contains(STORE_NAME)) {
                    database.createObjectStore(STORE_NAME, { keyPath: 'id' });
                }
                if (!database.objectStoreNames.contains(METADATA_STORE)) {
                    database.createObjectStore(METADATA_STORE, { keyPath: 'id' });
                }
                if (!database.objectStoreNames.contains(SETTINGS_STORE)) {
                    database.createObjectStore(SETTINGS_STORE, { keyPath: 'id' });
                }
            };

            request.onsuccess = function () {
                const database = request.result;
                database.onversionchange = function () {
                    database.close();
                    databasePromise = null;
                };
                resolve(database);
            };

            request.onerror = function () {
                reject(request.error || new Error("Impossible d'ouvrir la base de données locale."));
            };

            request.onblocked = function () {
                reject(new Error("La base de données est bloquée par un autre onglet MonIMDB. Fermez les autres onglets puis réessayez."));
            };
        }).catch(function (error) {
            databasePromise = null;
            throw error;
        });

        return databasePromise;
    }

    function readRecord(id) {
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(STORE_NAME, 'readonly');
                const request = transaction.objectStore(STORE_NAME).get(id);

                request.onsuccess = function () {
                    resolve(request.result || null);
                };
                request.onerror = function () {
                    reject(request.error || new Error("Impossible de lire les données locales."));
                };
                transaction.onabort = function () {
                    reject(transaction.error || new Error("Lecture des données interrompue."));
                };
            });
        });
    }

    function getDataset() {
        return readRecord('current');
    }

    function getBackup() {
        return readRecord('backup');
    }

    function saveDataset(dataset) {
        if (!dataset || !Array.isArray(dataset.rows) || !Array.isArray(dataset.headers)) {
            return Promise.reject(new Error("Les données à enregistrer ne sont pas valides."));
        }

        const now = new Date().toISOString();
        const record = {
            id: 'current',
            rows: dataset.rows,
            headers: dataset.headers,
            fileName: dataset.fileName || 'IMDb.csv',
            importedAt: now,
            rowCount: dataset.rows.length
        };

        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(STORE_NAME, 'readwrite');
                const store = transaction.objectStore(STORE_NAME);
                const previousRequest = store.get('current');

                previousRequest.onsuccess = function () {
                    const previous = previousRequest.result;
                    if (previous) {
                        store.put(Object.assign({}, previous, {
                            id: 'backup',
                            backupAt: now
                        }));
                    }
                    store.put(record);
                };

                previousRequest.onerror = function () {
                    try { transaction.abort(); } catch (error) { }
                    reject(previousRequest.error || new Error("Impossible de préparer le remplacement des données."));
                };

                transaction.oncomplete = function () {
                    resolve(record);
                };
                transaction.onerror = function () {
                    reject(transaction.error || new Error("L'enregistrement des données a échoué."));
                };
                transaction.onabort = function () {
                    reject(transaction.error || new Error("L'enregistrement des données a été annulé."));
                };
            });
        });
    }

    function restoreBackup() {
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(STORE_NAME, 'readwrite');
                const store = transaction.objectStore(STORE_NAME);
                const currentRequest = store.get('current');
                const backupRequest = store.get('backup');
                let current = null;
                let backup = null;
                let currentReady = false;
                let backupReady = false;
                let restoredRecord = null;

                function swapWhenReady() {
                    if (!currentReady || !backupReady) return;

                    if (!backup) {
                        restoredRecord = null;
                        return;
                    }

                    const now = new Date().toISOString();
                    restoredRecord = Object.assign({}, backup, {
                        id: 'current',
                        importedAt: now,
                        restoredAt: now
                    });
                    store.put(restoredRecord);

                    if (current) {
                        store.put(Object.assign({}, current, {
                            id: 'backup',
                            backupAt: now
                        }));
                    }
                }

                currentRequest.onsuccess = function () {
                    current = currentRequest.result || null;
                    currentReady = true;
                    swapWhenReady();
                };
                backupRequest.onsuccess = function () {
                    backup = backupRequest.result || null;
                    backupReady = true;
                    swapWhenReady();
                };
                currentRequest.onerror = function () {
                    try { transaction.abort(); } catch (error) { }
                    reject(currentRequest.error || new Error("Impossible de lire les données actuelles."));
                };
                backupRequest.onerror = function () {
                    try { transaction.abort(); } catch (error) { }
                    reject(backupRequest.error || new Error("Impossible de lire la sauvegarde."));
                };

                transaction.oncomplete = function () {
                    resolve(restoredRecord);
                };
                transaction.onerror = function () {
                    reject(transaction.error || new Error("La restauration a échoué."));
                };
                transaction.onabort = function () {
                    reject(transaction.error || new Error("La restauration a été annulée."));
                };
            });
        });
    }



    function getAllMetadata() {
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(METADATA_STORE, 'readonly');
                const request = transaction.objectStore(METADATA_STORE).getAll();
                request.onsuccess = function () { resolve(request.result || []); };
                request.onerror = function () { reject(request.error || new Error("Impossible de lire les informations personnelles.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("Lecture des informations personnelles interrompue.")); };
            });
        });
    }

    function getMetadata(constId) {
        if (!constId) return Promise.resolve(null);
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(METADATA_STORE, 'readonly');
                const request = transaction.objectStore(METADATA_STORE).get(String(constId));
                request.onsuccess = function () { resolve(request.result || null); };
                request.onerror = function () { reject(request.error || new Error("Impossible de lire cette fiche personnelle.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("Lecture de la fiche interrompue.")); };
            });
        });
    }

    function saveMetadata(constId, metadata) {
        if (!constId || !metadata || typeof metadata !== 'object') {
            return Promise.reject(new Error("Les informations personnelles à enregistrer sont invalides."));
        }
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(METADATA_STORE, 'readwrite');
                const store = transaction.objectStore(METADATA_STORE);
                const request = store.get(String(constId));
                let saved = null;
                request.onsuccess = function () {
                    const previous = request.result || {};
                    saved = Object.assign({}, previous, metadata, {
                        id: String(constId),
                        createdAt: previous.createdAt || new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    });
                    store.put(saved);
                };
                request.onerror = function () {
                    try { transaction.abort(); } catch (error) { }
                    reject(request.error || new Error("Impossible de préparer l'enregistrement de cette fiche."));
                };
                transaction.oncomplete = function () { resolve(saved); };
                transaction.onerror = function () { reject(transaction.error || new Error("L'enregistrement des informations personnelles a échoué.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("L'enregistrement des informations personnelles a été annulé.")); };
            });
        });
    }

    function deleteMetadata(constId) {
        if (!constId) return Promise.resolve(false);
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(METADATA_STORE, 'readwrite');
                transaction.objectStore(METADATA_STORE).delete(String(constId));
                transaction.oncomplete = function () { resolve(true); };
                transaction.onerror = function () { reject(transaction.error || new Error("La suppression des informations personnelles a échoué.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("La suppression des informations personnelles a été annulée.")); };
            });
        });
    }






    function replaceAllMetadata(records) {
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(METADATA_STORE, 'readwrite');
                const store = transaction.objectStore(METADATA_STORE);
                store.clear();
                (Array.isArray(records) ? records : []).forEach(function (record) {
                    if (!record || !record.id) return;
                    store.put(Object.assign({}, record, { id: String(record.id) }));
                });
                transaction.oncomplete = function () { resolve(true); };
                transaction.onerror = function () { reject(transaction.error || new Error("Impossible de restaurer les informations personnelles.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("La restauration des informations personnelles a été annulée.")); };
            });
        });
    }

    function getSetting(id) {
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(SETTINGS_STORE, 'readonly');
                const request = transaction.objectStore(SETTINGS_STORE).get(String(id));
                request.onsuccess = function () { resolve(request.result ? request.result.value : null); };
                request.onerror = function () { reject(request.error || new Error("Impossible de lire ce paramètre local.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("Lecture du paramètre interrompue.")); };
            });
        });
    }

    function saveSetting(id, value) {
        if (!id) return Promise.reject(new Error("Le nom du paramètre est manquant."));
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(SETTINGS_STORE, 'readwrite');
                transaction.objectStore(SETTINGS_STORE).put({ id: String(id), value: value, updatedAt: new Date().toISOString() });
                transaction.oncomplete = function () { resolve(true); };
                transaction.onerror = function () { reject(transaction.error || new Error("Impossible d'enregistrer ce paramètre.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("Enregistrement du paramètre annulé.")); };
            });
        });
    }

    function deleteSetting(id) {
        return openDatabase().then(function (database) {
            return new Promise(function (resolve, reject) {
                const transaction = database.transaction(SETTINGS_STORE, 'readwrite');
                transaction.objectStore(SETTINGS_STORE).delete(String(id));
                transaction.oncomplete = function () { resolve(true); };
                transaction.onerror = function () { reject(transaction.error || new Error("Impossible d'effacer ce paramètre.")); };
                transaction.onabort = function () { reject(transaction.error || new Error("Suppression du paramètre annulée.")); };
            });
        });
    }


    global.ImdbDatabase = Object.freeze({
        getDataset: getDataset,
        getBackup: getBackup,
        saveDataset: saveDataset,
        restoreBackup: restoreBackup,
        getAllMetadata: getAllMetadata,
        getMetadata: getMetadata,
        saveMetadata: saveMetadata,
        deleteMetadata: deleteMetadata,
        replaceAllMetadata: replaceAllMetadata,
        getSetting: getSetting,
        saveSetting: saveSetting,
        deleteSetting: deleteSetting
    });
})(window);