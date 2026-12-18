(function(){
'use strict';
const A=window.MonIMDBAnalytics,$=id=>document.getElementById(id);
let episodes=[],metadataById=new Map(),chart=null,groups=new Map();
function getEpisodeMeta(row){
 return metadataById.get(String(row.Const))||{};
}
function getSeriesTitle(row){
 const meta=getEpisodeMeta(row),tmdb=meta.tmdb||{};
 return String(meta.seriesTitle||(tmdb.mediaType==='episode'?tmdb.title:'')||'').trim();
}
function makePoster(path,alt){
 if(!path)return null;
 const img=document.createElement('img');
 img.className='app-poster';
 img.src='https://image.tmdb.org/t/p/w185'+path;
 img.alt=alt||'Affiche TMDB';
 img.loading='lazy';
 img.style.width='34px';
 img.style.height='50px';
 img.style.marginRight='8px';
 img.style.verticalAlign='middle';
 img.onerror=()=>img.remove();
 return img;
}
function seasonNumber(row){
 const meta=getEpisodeMeta(row);
 const value=meta.seasonNumber!=null?meta.seasonNumber:(meta.tmdb&&meta.tmdb.seasonNumber);
 return value==null||value===''?null:Number(value);
}
function episodeNumber(row){
 const meta=getEpisodeMeta(row);
 const value=meta.episodeNumber!=null?meta.episodeNumber:(meta.tmdb&&meta.tmdb.episodeNumber);
 return value==null||value===''?null:Number(value);
}
function makeEpisodeRow(row,index){
 const el=document.createElement('div');el.className='app-list-row';
 const rank=document.createElement('span');rank.className='app-list-rank';rank.textContent=String(index+1).padStart(2,'0');
 const meta=getEpisodeMeta(row),tmdb=meta.tmdb||{};
 const poster=makePoster(tmdb.posterPath,'Affiche de '+(getSeriesTitle(row)||row.Title));
 if(poster)el.appendChild(poster);
 const main=document.createElement('div');main.className='app-list-main';
 const link=document.createElement('a');link.className='app-list-title';link.href='fiche.html?const='+encodeURIComponent(row.Const);link.textContent=row.Title;
 const sub=document.createElement('span');sub.className='app-list-sub';
 const season=seasonNumber(row),episode=episodeNumber(row),seriesName=getSeriesTitle(row);
 const position=season!=null?'S'+String(season).padStart(2,'0')+(episode!=null?' · E'+String(episode).padStart(2,'0'):''):'';
 sub.textContent=[seriesName,position,row.Year,row['Date Rated']].filter(Boolean).join(' · ');
 main.append(link,sub);const score=document.createElement('span');score.className='app-rating';score.textContent=A.format(A.number(row['Your Rating']),1);el.append(rank,main,score);return el;
}
function buildGroups(){
 const byId=metadataById;
 groups=new Map();
 let linked=0;
 episodes.forEach(row=>{
  const meta=byId.get(String(row.Const))||{};
  const name=getSeriesTitle(row);
  if(!name)return;
  linked++;
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(row);
 });
 $('episodeCount').textContent=A.format(episodes.length);
 $('linkedCount').textContent=A.format(linked);
 $('seriesCount').textContent=A.format(groups.size);
 const ratings=episodes.map(row=>A.number(row['Your Rating'])).filter(Number.isFinite);
 $('episodeAverage').textContent=A.format(A.average(ratings),1);
 const select=$('seriesFilter');
 Array.from(select.options).slice(1).forEach(o=>o.remove());
 Array.from(groups.keys()).sort((a,b)=>a.localeCompare(b,'fr')).forEach(name=>{
  const option=document.createElement('option');option.value=name;option.textContent=name;select.appendChild(option);
 });
}

function renderEpisodeTable(target){
 const query=String($('episodeSearch').value||'').trim().toLocaleLowerCase('fr');
 const visible=target.filter(row=>{
  if(!query)return true;
  const meta=getEpisodeMeta(row);
  return [row.Title,getSeriesTitle(row),row['Original Title']].join(' ').toLocaleLowerCase('fr').includes(query);
 }).slice().sort((a,b)=>{
  const nameA=getSeriesTitle(a);
  const nameB=getSeriesTitle(b);
  if(nameA!==nameB)return nameA.localeCompare(nameB,'fr');
  const sA=seasonNumber(a),sB=seasonNumber(b);
  if(sA==null&&sB!=null)return 1;if(sA!=null&&sB==null)return -1;
  if(sA!=null&&sB!=null&&sA!==sB)return sA-sB;
  const eA=episodeNumber(a),eB=episodeNumber(b);
  if(eA==null&&eB!=null)return 1;if(eA!=null&&eB==null)return -1;
  if(eA!=null&&eB!=null&&eA!==eB)return eA-eB;
  return String(a.Title||'').localeCompare(String(b.Title||''),'fr');
 });
 $('episodeResultsCount').textContent=A.format(visible.length)+' / '+A.format(target.length);
 const host=$('episodeTable');host.replaceChildren();
 const table=document.createElement('table');table.className='app-table';
 table.innerHTML='<thead><tr><th>Épisode</th><th>Série</th><th>Saison</th><th>Épisode n°</th><th>Ta note</th><th>Note IMDb</th><th>Écart</th></tr></thead>';
 const body=document.createElement('tbody');
 visible.forEach(row=>{
  const meta=getEpisodeMeta(row),mine=A.number(row['Your Rating']),imdb=A.number(row['IMDb Rating']);
  const season=seasonNumber(row),episode=episodeNumber(row),diff=mine-imdb;
  const tr=document.createElement('tr');
  const titleTd=document.createElement('td'),link=document.createElement('a');
  const poster=makePoster((meta.tmdb||{}).posterPath,'Affiche de '+(getSeriesTitle(row)||row.Title));
  if(poster)titleTd.appendChild(poster);
  link.href='fiche.html?const='+encodeURIComponent(row.Const);link.className='app-text-link';link.textContent=row.Title||'Titre inconnu';titleTd.appendChild(link);
  const values=[
   getSeriesTitle(row)||'Non associé',
   season==null?'—':String(season),
   episode==null?'—':String(episode),
   A.format(mine,1),A.format(imdb,1),
   Number.isFinite(diff)?(diff>0?'+':'')+A.format(diff,1):'—'
  ];
  tr.appendChild(titleTd);
  values.forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>=3)td.className='numeric';tr.appendChild(td);});
  body.appendChild(tr);
 });
 if(!visible.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.textContent='Aucun épisode ne correspond à cette recherche.';tr.appendChild(td);body.appendChild(tr);}
 table.appendChild(body);host.appendChild(table);
}

function render(){
 const selection=$('seriesFilter').value;
 const target=selection==='all'?episodes:(groups.get(selection)||[]);
 renderEpisodeTable(target);
 const rated=target.map(row=>A.number(row['Your Rating'])).filter(Number.isFinite);
 $('seriesStatus').textContent=A.format(target.length)+' épisode(s) dans cette vue · '+A.format(rated.length)+' note(s) valide(s).';
 const seriesStats=Array.from(groups.entries()).map(([name,items])=>{
  const scores=items.map(row=>A.number(row['Your Rating'])).filter(Number.isFinite);
  return {name,count:scores.length,average:A.average(scores),median:A.median(scores),items};
 }).filter(x=>x.count>=3).sort((a,b)=>b.average-a.average);
 if(chart)chart.destroy();
 if(window.Chart){
  const shown=seriesStats.slice(0,12).reverse();
  chart=new Chart($('seriesChart'),{type:'bar',data:{labels:shown.map(x=>x.name),datasets:[{data:shown.map(x=>Number(x.average.toFixed(2))),backgroundColor:'rgba(198,167,94,.7)',borderRadius:5}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>A.format(c.raw,1)+'/10 · '+shown[c.dataIndex].count+' épisodes'}}},scales:{x:{min:0,max:10},y:{grid:{display:false}}}}});
 }
 const table=$('seriesTable');table.replaceChildren();const t=document.createElement('table');t.className='app-table';
 t.innerHTML='<thead><tr><th>Série</th><th>Épisodes notés</th><th>Moyenne</th><th>Médiane</th><th>Meilleur épisode</th></tr></thead>';
 const body=document.createElement('tbody');
 seriesStats.forEach(item=>{
  const best=item.items.map(row=>({row,rating:A.number(row['Your Rating'])})).filter(x=>Number.isFinite(x.rating)).sort((a,b)=>b.rating-a.rating)[0];
  const tr=document.createElement('tr');
  tr.style.cursor='pointer';
  tr.title='Afficher cette série';
  const nameCell=document.createElement('td');
  const posterPath=item.items.map(row=>{const tmdb=getEpisodeMeta(row).tmdb||{};return tmdb.posterPath;}).find(Boolean);
  const seriesPoster=makePoster(posterPath,'Affiche de '+item.name);
  if(seriesPoster)nameCell.appendChild(seriesPoster);
  const nameLabel=document.createElement('span');nameLabel.textContent=item.name;nameCell.appendChild(nameLabel);tr.appendChild(nameCell);
  [A.format(item.count),A.format(item.average,2),A.format(item.median,1),best?best.row.Title+' ('+A.format(best.rating,1)+')':'—'].forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>0&&i<3)td.className='numeric';tr.appendChild(td);});
  tr.addEventListener('click',()=>{$('seriesFilter').value=item.name;render();});
  body.appendChild(tr);
 });
 if(!seriesStats.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent='Aucune série ne possède encore au moins trois épisodes associés avec une note valide.';tr.appendChild(td);body.appendChild(tr);}
 t.appendChild(body);table.appendChild(t);

 const seasonGroups=new Map();
 target.forEach(row=>{
  const meta=getEpisodeMeta(row);
  const name=getSeriesTitle(row);
  const season=seasonNumber(row);
  if(!name||season==null||!Number.isFinite(season))return;
  const key=name+'|'+season;
  if(!seasonGroups.has(key))seasonGroups.set(key,{name,season,items:[]});
  seasonGroups.get(key).items.push(row);
 });
 const seasonRows=Array.from(seasonGroups.values()).map(item=>{
  const scores=item.items.map(row=>A.number(row['Your Rating'])).filter(Number.isFinite);
  const best=item.items.map(row=>({row,rating:A.number(row['Your Rating'])})).filter(x=>Number.isFinite(x.rating)).sort((a,b)=>b.rating-a.rating)[0];
  return {name:item.name,season:item.season,count:scores.length,average:A.average(scores),median:A.median(scores),best};
 }).filter(item=>item.count>=3).sort((a,b)=>a.name.localeCompare(b.name,'fr')||a.season-b.season);
 const seasonHost=$('seasonTable');seasonHost.replaceChildren();
 const seasonTable=document.createElement('table');seasonTable.className='app-table';
 seasonTable.innerHTML='<thead><tr><th>Série</th><th>Saison</th><th>Épisodes notés</th><th>Moyenne</th><th>Médiane</th><th>Meilleur épisode</th></tr></thead>';
 const seasonBody=document.createElement('tbody');
 seasonRows.forEach(item=>{
  const tr=document.createElement('tr');tr.style.cursor='pointer';tr.title='Filtrer sur cette série';
  [item.name,String(item.season),A.format(item.count),A.format(item.average,2),A.format(item.median,1),item.best?item.best.row.Title+' ('+A.format(item.best.rating,1)+')':'—'].forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>1&&i<5)td.className='numeric';tr.appendChild(td);});
  tr.addEventListener('click',()=>{$('seriesFilter').value=item.name;render();});
  seasonBody.appendChild(tr);
 });
 if(!seasonRows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='Aucune saison identifiée pour cette sélection. Les numéros de saison peuvent être ajoutés dans la fiche de chaque épisode ou récupérés via TMDB.';tr.appendChild(td);seasonBody.appendChild(tr);}
 seasonTable.appendChild(seasonBody);seasonHost.appendChild(seasonTable);

 const best=$('seriesBest');best.replaceChildren();
 target.map(row=>({row,rating:A.number(row['Your Rating'])})).filter(x=>Number.isFinite(x.rating)).sort((a,b)=>b.rating-a.rating).slice(0,8).forEach((x,i)=>best.appendChild(makeEpisodeRow(x.row,i)));
 const unlinked=$('unlinkedEpisodes');unlinked.replaceChildren();
 episodes.filter(row=>!getSeriesTitle(row)).slice(0,10).forEach((row,i)=>unlinked.appendChild(makeEpisodeRow(row,i)));
 if(!unlinked.childElementCount){const note=document.createElement('div');note.className='app-empty';note.textContent='Tous les épisodes de la bibliothèque sont associés à une série.';unlinked.appendChild(note);}
}
async function init(){
 try{
  const [dataset,meta]=await Promise.all([ImdbDatabase.getDataset(),ImdbDatabase.getAllMetadata()]);
  if(!dataset){$('seriesStatus').textContent='Importe ton export IMDb pour analyser tes séries.';return;}
  metadataById=new Map((meta||[]).map(item=>[String(item.id),item]));
  episodes=(dataset.rows||[]).filter(row=>A.typeOf(row,metadataById.get(String(row.Const||'')))==='episode');
  buildGroups();$('seriesFilter').addEventListener('change',render);render();
 }catch(error){$('seriesStatus').textContent='Erreur de chargement : '+error.message;}
}
document.addEventListener('DOMContentLoaded',init);
})();
