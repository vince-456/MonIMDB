(function(){
'use strict';
const A=window.MonIMDBAnalytics,$=id=>document.getElementById(id);
let episodes=[],metadata=[],chart=null,groups=new Map();
function makeEpisodeRow(row,index){
 const el=document.createElement('div');el.className='app-list-row';
 const rank=document.createElement('span');rank.className='app-list-rank';rank.textContent=String(index+1).padStart(2,'0');
 const main=document.createElement('div');main.className='app-list-main';
 const link=document.createElement('a');link.className='app-list-title';link.href='fiche.html?const='+encodeURIComponent(row.Const);link.textContent=row.Title;
 const sub=document.createElement('span');sub.className='app-list-sub';sub.textContent=[row.Year,row['Date Rated']].filter(Boolean).join(' · ');
 main.append(link,sub);const score=document.createElement('span');score.className='app-rating';score.textContent=A.format(A.number(row['Your Rating']),1);el.append(rank,main,score);return el;
}
function buildGroups(){
 const byId=new Map(metadata.map(item=>[String(item.id),item]));
 groups=new Map();
 let linked=0;
 episodes.forEach(row=>{
  const meta=byId.get(String(row.Const))||{};
  const name=String(meta.seriesTitle||'').trim();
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
function render(){
 const selection=$('seriesFilter').value;
 const target=selection==='all'?episodes:(groups.get(selection)||[]);
 const rated=target.map(row=>A.number(row['Your Rating'])).filter(Number.isFinite);
 $('seriesStatus').textContent=A.format(target.length)+' épisode(s) dans cette vue · '+A.format(rated.length)+' note(s) valide(s).';
 const seriesStats=Array.from(groups.entries()).map(([name,items])=>{
  const scores=items.map(row=>A.number(row['Your Rating'])).filter(Number.isFinite);
  return {name,count:scores.length,average:A.average(scores),median:A.median(scores),items};
 }).filter(x=>x.count>=2).sort((a,b)=>b.average-a.average);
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
  [item.name,A.format(item.count),A.format(item.average,2),A.format(item.median,1),best?best.row.Title+' ('+A.format(best.rating,1)+')':'—'].forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>0&&i<4)td.className='numeric';tr.appendChild(td);});
  body.appendChild(tr);
 });
 if(!seriesStats.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent='Aucune série ne possède encore au moins deux épisodes associés avec une note valide.';tr.appendChild(td);body.appendChild(tr);}
 t.appendChild(body);table.appendChild(t);
 const best=$('seriesBest');best.replaceChildren();
 target.map(row=>({row,rating:A.number(row['Your Rating'])})).filter(x=>Number.isFinite(x.rating)).sort((a,b)=>b.rating-a.rating).slice(0,8).forEach((x,i)=>best.appendChild(makeEpisodeRow(x.row,i)));
 const unlinked=$('unlinkedEpisodes');unlinked.replaceChildren();
 const byId=new Map(metadata.map(item=>[String(item.id),item]));
 episodes.filter(row=>!String((byId.get(String(row.Const))||{}).seriesTitle||'').trim()).slice(0,10).forEach((row,i)=>unlinked.appendChild(makeEpisodeRow(row,i)));
 if(!unlinked.childElementCount){const note=document.createElement('div');note.className='app-empty';note.textContent='Tous les épisodes de la bibliothèque sont associés à une série.';unlinked.appendChild(note);}
}
async function init(){
 try{
  const [dataset,meta]=await Promise.all([ImdbDatabase.getDataset(),ImdbDatabase.getAllMetadata()]);
  if(!dataset){$('seriesStatus').textContent='Importe ton export IMDb pour analyser tes séries.';return;}
  episodes=(dataset.rows||[]).filter(row=>A.typeOf(row)==='episode');metadata=meta||[];
  buildGroups();$('seriesFilter').addEventListener('change',render);render();
 }catch(error){$('seriesStatus').textContent='Erreur de chargement : '+error.message;}
}
document.addEventListener('DOMContentLoaded',init);
})();
