const fs = require('fs');
const path = require('path');

const filePath = path.join('c:', 'MonIMDB', 'graphique.html');
let content = fs.readFileSync(filePath, 'utf-8');

// 1. Remplacer renderTable() par renderChart() dans applyFilters()
content = content.replace(/currentPage = 1; sortData\(\); renderTable\(\);\s*updateStatistics\(\);/g, 'renderChart();');

// 2. Trouver la fonction renderTable et supprimer tout jusqu'à enableTitleEdit
const renderTableStart = content.indexOf('function renderTable() {');
const enableTitleEditStart = content.indexOf('function enableTitleEdit() {');

if (renderTableStart !== -1 && enableTitleEditStart !== -1) {
    const newScript = `
        let chartInstance = null;

        function renderChart() {
            const chartType = document.getElementById('chartType').value;
            const xAxis = document.getElementById('xAxis').value;
            const yAxis = document.getElementById('yAxis').value;
            const sortType = document.getElementById('sortType').value;
            const sortOrder = document.getElementById('sortOrder').value;
            const durationFormat = document.getElementById('durationFormat').value;
            
            // Afficher ou masquer le format de durée
            document.getElementById('durationFormatContainer').style.display = 
                (xAxis === 'Runtime (mins)' || yAxis.includes('runtime')) ? 'flex' : 'none';

            let dataMap = {};
            let xLabels = [];

            // 1. Agréger les données
            filteredData.forEach(row => {
                let xValues = [];
                let rawX = row[xAxis] || "";

                // Si l'axe X est Genres ou Directors, on split
                if (xAxis === "Genres" || xAxis === "Directors") {
                    xValues = rawX.split(',').map(s => s.trim()).filter(s => s);
                } else if (xAxis === 'Runtime (mins)') {
                    let mins = parseFloat(rawX);
                    if (isNaN(mins)) return;
                    if (durationFormat === 'hr') {
                        xValues = [Math.floor(mins / 60) + 'h'];
                    } else {
                        xValues = [mins];
                    }
                } else if (xAxis === 'Year' || xAxis === 'IMDb Rating' || xAxis === 'Your Rating') {
                    let num = parseFloat(rawX);
                    if (!isNaN(num)) xValues = [num];
                } else {
                    xValues = [rawX];
                }

                xValues.forEach(xVal => {
                    if (!dataMap[xVal]) {
                        dataMap[xVal] = { count: 0, sum_imdb: 0, count_imdb: 0, sum_yours: 0, count_yours: 0, sum_runtime: 0, count_runtime: 0 };
                    }
                    dataMap[xVal].count++;
                    
                    let imdb = parseFloat(row["IMDb Rating"]);
                    if (!isNaN(imdb)) { dataMap[xVal].sum_imdb += imdb; dataMap[xVal].count_imdb++; }
                    
                    let yours = parseFloat(row["Your Rating"]);
                    if (!isNaN(yours)) { dataMap[xVal].sum_yours += yours; dataMap[xVal].count_yours++; }
                    
                    let runtime = parseFloat(row["Runtime (mins)"]);
                    if (!isNaN(runtime)) { dataMap[xVal].sum_runtime += runtime; dataMap[xVal].count_runtime++; }
                });
            });

            // 2. Axes Intelligents (Remplir les trous pour Années, Notes)
            if (xAxis === 'Year' || xAxis === 'IMDb Rating' || xAxis === 'Your Rating') {
                const keys = Object.keys(dataMap).map(Number).sort((a, b) => a - b);
                if (keys.length > 0) {
                    const min = keys[0];
                    const max = keys[keys.length - 1];
                    const step = xAxis === 'IMDb Rating' ? 0.1 : 1;
                    
                    for (let i = min; i <= max; i += step) {
                        let key = xAxis === 'IMDb Rating' ? Number(i.toFixed(1)) : i;
                        if (!dataMap[key]) {
                            dataMap[key] = { count: 0, sum_imdb: 0, count_imdb: 0, sum_yours: 0, count_yours: 0, sum_runtime: 0, count_runtime: 0 };
                        }
                    }
                }
            }

            // 3. Préparer les étiquettes et valeurs
            let finalData = [];
            for (const [key, agg] of Object.entries(dataMap)) {
                let yVal = 0;
                if (yAxis === 'count') yVal = agg.count;
                else if (yAxis === 'avg_imdb') yVal = agg.count_imdb ? agg.sum_imdb / agg.count_imdb : 0;
                else if (yAxis === 'avg_yours') yVal = agg.count_yours ? agg.sum_yours / agg.count_yours : 0;
                else if (yAxis === 'sum_runtime') {
                    yVal = durationFormat === 'hr' ? agg.sum_runtime / 60 : agg.sum_runtime;
                }
                else if (yAxis === 'avg_runtime') {
                    yVal = agg.count_runtime ? (agg.sum_runtime / agg.count_runtime) : 0;
                    if (durationFormat === 'hr') yVal = yVal / 60;
                }
                
                finalData.push({ label: key, value: yVal });
            }

            // 4. Tri
            finalData.sort((a, b) => {
                let valA, valB;
                if (sortType === 'value') {
                    valA = a.value; valB = b.value;
                } else {
                    valA = a.label; valB = b.label;
                    if (!isNaN(parseFloat(valA)) && !isNaN(parseFloat(valB))) {
                        valA = parseFloat(valA); valB = parseFloat(valB);
                    } else {
                        valA = String(valA).toLowerCase(); valB = String(valB).toLowerCase();
                    }
                }
                return valA < valB ? (sortOrder === 'asc' ? -1 : 1) : (valA > valB ? (sortOrder === 'asc' ? 1 : -1) : 0);
            });

            const labels = finalData.map(d => d.label);
            const dataValues = finalData.map(d => d.value);

            // 5. Générer le graphique
            const ctx = document.getElementById('myChart').getContext('2d');
            if (chartInstance) chartInstance.destroy();

            // Générer des couleurs
            const bgColors = labels.map((_, i) => \`hsl(\${(i * 360) / labels.length}, 70%, 50%)\`);

            chartInstance = new Chart(ctx, {
                type: chartType,
                data: {
                    labels: labels,
                    datasets: [{
                        label: getLabel(yAxis),
                        data: dataValues,
                        backgroundColor: chartType === 'line' ? 'rgba(198, 167, 94, 0.2)' : bgColors,
                        borderColor: chartType === 'line' ? '#c6a75e' : bgColors,
                        borderWidth: 1,
                        fill: chartType === 'line'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: chartType === 'pie' || chartType === 'doughnut' || chartType === 'polarArea',
                            labels: { color: '#fff' }
                        }
                    },
                    scales: (chartType === 'pie' || chartType === 'doughnut' || chartType === 'polarArea' || chartType === 'radar') ? {} : {
                        x: { ticks: { color: '#ccc' }, grid: { color: '#333' } },
                        y: { ticks: { color: '#ccc' }, grid: { color: '#333' }, beginAtZero: true }
                    }
                }
            });
        }

        function saveConfig() {
            const index = Number(id);
            const visuals = JSON.parse(localStorage.getItem('myVisuals') || '[]');
            if (!isNaN(index) && visuals[index]) {
                visuals[index].savedFilters = columnFilters;
                visuals[index].savedLogicModes = logicModes;
                visuals[index].chartType = document.getElementById('chartType').value;
                visuals[index].xAxis = document.getElementById('xAxis').value;
                visuals[index].yAxis = document.getElementById('yAxis').value;
                visuals[index].sortType = document.getElementById('sortType').value;
                visuals[index].sortOrder = document.getElementById('sortOrder').value;
                visuals[index].durationFormat = document.getElementById('durationFormat').value;
                localStorage.setItem('myVisuals', JSON.stringify(visuals));
                alert('Configuration du graphique enregistrée !');
            }
        }

        function saveDefaultTableConfig() { // we just rename it to saveDefaultGraphConfig but keep the button onclick same
             saveDefaultGraphConfig();
        }

        function saveDefaultGraphConfig() {
            const def = {
                savedFilters: columnFilters,
                savedLogicModes: logicModes,
                chartType: document.getElementById('chartType').value,
                xAxis: document.getElementById('xAxis').value,
                yAxis: document.getElementById('yAxis').value,
                sortType: document.getElementById('sortType').value,
                sortOrder: document.getElementById('sortOrder').value,
                durationFormat: document.getElementById('durationFormat').value
            };
            localStorage.setItem('myDefaultGraphConfig', JSON.stringify(def));
            alert('Modèle par défaut pour graphique enregistré !');
        }

        // Restore config on load
        function restoreChartConfig() {
            if (config) {
                if (config.chartType) document.getElementById('chartType').value = config.chartType;
                if (config.xAxis) document.getElementById('xAxis').value = config.xAxis;
                if (config.yAxis) document.getElementById('yAxis').value = config.yAxis;
                if (config.sortType) document.getElementById('sortType').value = config.sortType;
                if (config.sortOrder) document.getElementById('sortOrder').value = config.sortOrder;
                if (config.durationFormat) document.getElementById('durationFormat').value = config.durationFormat;
            }
        }
        
        // Wait for parsed data to be ready, then restore config
        const originalComplete = Papa.parse;
        // The Papa parse is already called in the HTML. I'll just hook into window.onload or set a timeout to restore config since data is async
        setTimeout(() => {
             restoreChartConfig();
        }, 500); // 500ms should be enough for PapaParse, but we'll call restoreChartConfig right after applying filters.
        
`;
    
    // We want to insert `restoreChartConfig()` right after `applyFilters()` inside the Papa.parse callback.
    // The easiest way is just to add it to the bottom and let it run once PapaParse finishes.
    content = content.substring(0, renderTableStart) + newScript + content.substring(enableTitleEditStart);
    
    // Also, inside Papa.parse callback, we should call restoreChartConfig and then renderChart.
    // Currently Papa.parse complete calls applyFilters(). We changed applyFilters to call renderChart.
    // So let's just make sure restoreChartConfig is called before applyFilters in Papa.parse complete.
    content = content.replace('renderFilters();', 'restoreChartConfig(); renderFilters();');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Script appliqué avec succès.');
