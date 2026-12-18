(function () {
    'use strict';
    const A = window.MonIMDBAnalytics;
    const $ = id => document.getElementById(id);
    let rows = [];
    let metadataById = new Map();
    let charts = {};
    const number = A.number;
    function runtimeText(minutes) {
        const h = Math.floor(minutes / 60), d = Math.floor(h / 24);
        return d ? d + ' j ' + (h % 24) + ' h' : h + ' h';
    }
    function listRow(index, item) {
        const row = document.createElement('div'); row.className = 'app-list-row';
        const rank = document.createElement('span'); rank.className = 'app-list-rank'; rank.textContent = String(index).padStart(2, '0');
        const main = document.createElement('div'); main.className = 'app-list-main';
        const link = document.createElement('a'); link.className = 'app-list-title'; link.href = 'fiche.html?const=' + encodeURIComponent(item.row.Const); link.textContent = item.row.Title || 'Titre inconnu';
        const sub = document.createElement('span'); sub.className = 'app-list-sub'; sub.textContent = [A.typeLabel(A.typeOf(item.row)), item.row.Year, A.split(item.row.Genres).slice(0,2).join(' · ')].filter(Boolean).join(' · ');
        main.append(link, sub);
        const rating = document.createElement('span'); rating.className = 'app-rating'; rating.textContent = A.format(item.rating, 1);
        row.append(rank, main, rating); return row;
    }
    function draw(id, type, labels, values, options) {
        if (!window.Chart) return;
        if (charts[id]) charts[id].destroy();
        charts[id] = new Chart($(id), {
            type,
            data: { labels, datasets: [{ data: values, backgroundColor: type === 'line' ? 'rgba(198,167,94,.12)' : 'rgba(198,167,94,.7)', borderColor: '#c6a75e', fill: type === 'line', tension: .3, borderRadius: 5, pointRadius: 2, maxBarThickness: 30 }] },
            options: Object.assign({
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } }
            }, options || {})
        });
    }
    function render() {
        const type = $('statsType').value, ratedYear = $('statsRatedYear').value;
        const selected = rows.filter(row => {
            if (type !== 'all' && !A.matchesType(row, type, metadataById.get(String(row.Const || '')))) return false;
            if (ratedYear !== 'all') {
                const date = A.date(row['Date Rated']);
                if (!date || String(date.getFullYear()) !== ratedYear) return false;
            }
            return true;
        });
        const ratings = selected.map(row => number(row['Your Rating'])).filter(Number.isFinite);
        const minutes = selected.map(row => number(row['Runtime (mins)'] || row.Runtime)).filter(value => Number.isFinite(value) && value > 0);
        const high = ratings.filter(value => value >= 9).length, low = ratings.filter(value => value <= 4).length;
        $('sCount').textContent = A.format(selected.length);
        $('sAverage').textContent = A.format(A.average(ratings), 1);
        $('sMedian').textContent = A.format(A.median(ratings), 1);
        $('sHigh').textContent = ratings.length ? A.format(high / ratings.length * 100, 1) + '%' : '—';
        $('sLow').textContent = ratings.length ? A.format(low / ratings.length * 100, 1) + '%' : '—';
        $('sRuntime').textContent = minutes.length ? runtimeText(minutes.reduce((a,b)=>a+b,0)) : '—';
        $('statsFilterStatus').textContent = A.format(selected.length) + ' entrée(s) analysée(s), dont ' + A.format(ratings.length) + ' note(s) valide(s).';

        const noteCounts = Array.from({length:10},()=>0);
        ratings.forEach(value => { if (value >= 1 && value <= 10) noteCounts[Math.round(value)-1]++; });
        draw('statsRatingChart','bar',['1','2','3','4','5','6','7','8','9','10'],noteCounts);
        const activity = new Map();
        selected.forEach(row => { const date=A.date(row['Date Rated']); if(date){const key=String(date.getFullYear());activity.set(key,(activity.get(key)||0)+1);} });
        const activityEntries=Array.from(activity.entries()).sort((a,b)=>a[0].localeCompare(b[0]));
        draw('statsActivityChart','line',activityEntries.map(x=>x[0]),activityEntries.map(x=>x[1]));

        const ratingsByYear = new Map();
        selected.forEach(row => {
            const date=A.date(row['Date Rated']), rating=number(row['Your Rating']);
            if(!date||!Number.isFinite(rating))return;
            const year=String(date.getFullYear());
            if(!ratingsByYear.has(year))ratingsByYear.set(year,[]);
            ratingsByYear.get(year).push(rating);
        });
        const ratingTrend=Array.from(ratingsByYear.entries())
            .map(([year,values])=>({year,count:values.length,average:A.average(values)}))
            .filter(item=>item.count>=10)
            .sort((a,b)=>a.year.localeCompare(b.year));
        draw('statsRatingTrendChart','line',ratingTrend.map(x=>x.year),ratingTrend.map(x=>Number(x.average.toFixed(2))),{
            plugins:{legend:{display:false},tooltip:{callbacks:{label:item=>A.format(item.raw,1)+'/10 · '+A.format(ratingTrend[item.dataIndex].count)+' notes'}}},
            scales:{x:{grid:{display:false}},y:{min:0,max:10}}
        });
        const decades = new Map();
        selected.forEach(row => {
            const year=number(row.Year), rating=number(row['Your Rating']);
            if(!Number.isFinite(year)||!Number.isFinite(rating))return;
            const decade=Math.floor(year/10)*10;
            if(!decades.has(decade))decades.set(decade,[]);
            decades.get(decade).push(rating);
        });
        const watched = new Map();
        selected.forEach(row => {
            const meta = metadataById.get(String(row.Const)) || {};
            const date = A.date(meta.watchedDate);
            if (!date) return;
            const key = String(date.getFullYear());
            watched.set(key, (watched.get(key) || 0) + 1);
        });
        const watchedEntries = Array.from(watched.entries()).sort((a,b)=>a[0].localeCompare(b[0]));
        draw('statsWatchedChart','line',watchedEntries.map(x=>x[0]),watchedEntries.map(x=>x[1]));
        const decadeRows=Array.from(decades.entries()).map(([decade,values])=>({decade,count:values.length,average:A.average(values),median:A.median(values)})).filter(item=>item.count>=3).sort((a,b)=>a.decade-b.decade);
        draw('statsDecadeChart','bar',decadeRows.map(x=>String(x.decade)),decadeRows.map(x=>Number(x.average.toFixed(2))),{scales:{x:{grid:{display:false}},y:{min:0,max:10}}});
        const rated=selected.map(row=>({row,rating:number(row['Your Rating'])})).filter(item=>Number.isFinite(item.rating));
        const best=$('statsBest'),worst=$('statsWorst'); best.replaceChildren(); worst.replaceChildren();
        rated.slice().sort((a,b)=>b.rating-a.rating).slice(0,7).forEach((item,i)=>best.appendChild(listRow(i+1,item)));
        rated.slice().sort((a,b)=>a.rating-b.rating).slice(0,7).forEach((item,i)=>worst.appendChild(listRow(i+1,item)));
        const table=$('decadeTable'); table.replaceChildren();
        const t=document.createElement('table');t.className='app-table';
        t.innerHTML='<thead><tr><th>Décennie</th><th>Œuvres notées</th><th>Note moyenne</th><th>Médiane</th></tr></thead>';
        const body=document.createElement('tbody');
        decadeRows.slice().sort((a,b)=>b.average-a.average).forEach(item=>{
            const tr=document.createElement('tr');
            [item.decade+'s',A.format(item.count),A.format(item.average,2),A.format(item.median,1)].forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>0)td.className='numeric';tr.appendChild(td);});
            body.appendChild(tr);
        });
        t.appendChild(body);table.appendChild(t);
    }
    async function init() {
        try {
            const [data,metadata]=await Promise.all([ImdbDatabase.getDataset(),ImdbDatabase.getAllMetadata()]);
            if(!data){$('statsFilterStatus').textContent='Importe un export IMDb dans la section Données pour commencer.';return;}
            rows=data.rows||[];
            metadataById=new Map((metadata||[]).map(item=>[String(item.id),item]));
            const years=Array.from(new Set(rows.map(row=>{const d=A.date(row['Date Rated']);return d?String(d.getFullYear()):null;}).filter(Boolean))).sort((a,b)=>b.localeCompare(a));
            years.forEach(year=>{const option=document.createElement('option');option.value=year;option.textContent=year;$('statsRatedYear').appendChild(option);});
            $('statsType').addEventListener('change',render);$('statsRatedYear').addEventListener('change',render);
            $('statsReset').addEventListener('click',()=>{$('statsType').value='all';$('statsRatedYear').value='all';render();});
            render();
        } catch(error) {$('statsFilterStatus').textContent='Erreur de chargement : '+error.message;}
    }
    document.addEventListener('DOMContentLoaded',init);
})();
