(function(){
'use strict';
const A=window.MonIMDBAnalytics,$=id=>document.getElementById(id);
let rows=[],metadataById=new Map(),charts={};
function fieldValues(row,field){
 const meta=metadataById.get(String(row.Const))||{},tmdb=meta.tmdb||{};
 if(field==='Genres')return Array.isArray(tmdb.genres)&&tmdb.genres.length?tmdb.genres:A.split(row.Genres);
 if(field==='Directors')return Array.isArray(tmdb.directors)&&tmdb.directors.length?tmdb.directors:A.split(row.Directors);
 if(field==='Actors')return (tmdb.cast||[]).map(person=>typeof person==='string'?person:person.name).filter(Boolean);
 if(field==='Countries')return tmdb.countries||[];
 if(field==='Languages')return tmdb.languages||[];
 if(field==='Studios')return Array.from(new Set([...(tmdb.productionCompanies||[]),...(tmdb.networks||[])]));
 if(field==='Collections')return tmdb.collection&&tmdb.collection.name?[tmdb.collection.name]:[];
 return [];
}
function selectedRows(){
 const type=$('profileType').value,genre=$('profileGenre').value,decade=$('profileDecade').value,director=$('profileDirector').value;
 const actor=$('profileActor').value,country=$('profileCountry').value,language=$('profileLanguage').value;
 const studio=$('profileStudio').value,collection=$('profileCollection').value;
 return rows.filter(row=>{
  if(type!=='all'&&!A.matchesType(row,type,metadataById.get(String(row.Const||''))))return false;
  if(genre!=='all'&&!fieldValues(row,'Genres').includes(genre))return false;
  if(decade!=='all'){const y=A.number(row.Year);if(!Number.isFinite(y)||String(Math.floor(y/10)*10)!==decade)return false;}
  if(director!=='all'&&!fieldValues(row,'Directors').includes(director))return false;
  if(actor!=='all'&&!fieldValues(row,'Actors').includes(actor))return false;
  if(country!=='all'&&!fieldValues(row,'Countries').includes(country))return false;
  if(language!=='all'&&!fieldValues(row,'Languages').includes(language))return false;
  if(studio!=='all'&&!fieldValues(row,'Studios').includes(studio))return false;
  if(collection!=='all'&&!fieldValues(row,'Collections').includes(collection))return false;
  return true;
 });
}
function aggregate(items,field){
 const map=new Map();
 items.forEach(row=>{
  const rating=A.number(row['Your Rating']);if(!Number.isFinite(rating))return;
  fieldValues(row,field).forEach(name=>{if(!map.has(name))map.set(name,[]);map.get(name).push(rating);});
 });
 return Array.from(map.entries()).map(([name,values])=>({name,count:values.length,average:A.average(values),median:A.median(values)})).filter(item=>item.count>=3).sort((a,b)=>b.average-a.average||b.count-a.count);
}
function table(hostId,headers,rowsData){
 const host=$(hostId);host.replaceChildren();const t=document.createElement('table');t.className='app-table';
 const thead=document.createElement('thead'),hr=document.createElement('tr');
 headers.forEach(h=>{const th=document.createElement('th');th.textContent=h;hr.appendChild(th);});thead.appendChild(hr);t.appendChild(thead);
 const body=document.createElement('tbody');
 rowsData.forEach(values=>{const tr=document.createElement('tr');values.forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i>0)td.className='numeric';tr.appendChild(td);});body.appendChild(tr);});
 if(!rowsData.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=headers.length;td.textContent='Pas encore assez de données. Enrichis ta bibliothèque avec TMDB pour compléter ce classement.';tr.appendChild(td);body.appendChild(tr);}
 t.appendChild(body);host.appendChild(t);
}
function drawGenre(genres){
 if(!window.Chart)return;
 if(charts.genre)charts.genre.destroy();
 const list=genres.slice(0,9).reverse();
 charts.genre=new Chart($('profileGenreChart'),{type:'bar',data:{labels:list.map(x=>x.name),datasets:[{data:list.map(x=>Number(x.average.toFixed(2))),backgroundColor:'rgba(198,167,94,.7)',borderRadius:5}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>A.format(c.raw,1)+'/10 · '+list[c.dataIndex].count+' notes'}}},scales:{x:{min:0,max:10},y:{grid:{display:false}}}}});
}
function drawScatter(items){
 if(!window.Chart)return;
 if(charts.scatter)charts.scatter.destroy();
 const points=items.map(row=>({x:A.number(row['IMDb Rating']),y:A.number(row['Your Rating'])})).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
 charts.scatter=new Chart($('profileScatter'),{type:'scatter',data:{datasets:[{data:points,backgroundColor:'rgba(198,167,94,.55)',pointRadius:3,pointHoverRadius:6}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'IMDb '+A.format(c.raw.x,1)+' · Toi '+A.format(c.raw.y,1)}}},scales:{x:{min:0,max:10,title:{display:true,text:'Note IMDb'}},y:{min:0,max:10,title:{display:true,text:'Ta note'}}}}});
}
function update(){
 const selected=selectedRows(),rated=selected.map(r=>A.number(r['Your Rating'])).filter(Number.isFinite);
 const comparisons=selected.map(r=>({y:A.number(r['Your Rating']),i:A.number(r['IMDb Rating'])})).filter(x=>Number.isFinite(x.y)&&Number.isFinite(x.i));
 const difference=A.average(comparisons.map(x=>x.y-x.i));
 const genres=aggregate(selected,'Genres'),directors=aggregate(selected,'Directors');
 $('pAverage').textContent=A.format(A.average(rated),1);
 $('pDifference').textContent=Number.isFinite(difference)?(difference>0?'+':'')+A.format(difference,2):'—';
 $('pDifference').style.color=Number.isFinite(difference)&&difference<-.15?'#df8c84':'#e2ca91';
 $('pTopGenre').textContent=genres[0]?genres[0].name:'—';$('pTopDirector').textContent=directors[0]?directors[0].name:'—';
 $('profileStatus').textContent=A.format(selected.length)+' élément(s) sélectionné(s) · '+A.format(rated.length)+' notes exploitables · '+A.format(comparisons.length)+' comparaisons avec IMDb.';
 drawGenre(genres);drawScatter(selected);
 table('genreTable',['Genre','Nombre de notes','Moyenne','Médiane'],genres.map(x=>[x.name,A.format(x.count),A.format(x.average,2),A.format(x.median,1)]));
 document.querySelectorAll('#genreTable tbody tr').forEach(tr=>{
  tr.style.cursor='pointer';
  tr.title='Cliquer pour filtrer sur ce genre';
  tr.addEventListener('click',()=>{
   const name=tr.cells[0]&&tr.cells[0].textContent;
   if(name&&Array.from($('profileGenre').options).some(option=>option.value===name)){
    $('profileGenre').value=name;update();
   }
  });
 });
 table('directorTable',['Réalisateur','Œuvres notées','Moyenne','Médiane'],directors.slice(0,18).map(x=>[x.name,A.format(x.count),A.format(x.average,2),A.format(x.median,1)]));
 table('actorTable',['Acteur / actrice','Œuvres liées','Note moyenne'],aggregate(selected,'Actors').slice(0,15).map(x=>[x.name,A.format(x.count),A.format(x.average,2)]));
 table('countryTable',['Pays','Œuvres liées','Note moyenne'],aggregate(selected,'Countries').slice(0,15).map(x=>[x.name,A.format(x.count),A.format(x.average,2)]));
 table('languageTable',['Langue','Œuvres liées','Note moyenne'],aggregate(selected,'Languages').slice(0,15).map(x=>[x.name,A.format(x.count),A.format(x.average,2)]));
 table('studioTable',['Société / chaîne','Œuvres liées','Note moyenne'],aggregate(selected,'Studios').slice(0,15).map(x=>[x.name,A.format(x.count),A.format(x.average,2)]));
 table('collectionTable',['Saga / collection','Œuvres liées','Note moyenne'],aggregate(selected,'Collections').slice(0,15).map(x=>[x.name,A.format(x.count),A.format(x.average,2)]));
 const deviations=selected.map(row=>({row,d:A.number(row['Your Rating'])-A.number(row['IMDb Rating'])})).filter(x=>Number.isFinite(x.d));
 const host=$('divergenceList');host.replaceChildren();
 const picks=[...deviations.slice().sort((a,b)=>b.d-a.d).slice(0,4),...deviations.slice().sort((a,b)=>a.d-b.d).slice(0,4)];
 picks.forEach(item=>{
  const div=document.createElement('div');div.className='app-list-row';
  const main=document.createElement('div');main.className='app-list-main';
  const a=document.createElement('a');a.className='app-list-title';a.href='fiche.html?const='+encodeURIComponent(item.row.Const);a.textContent=item.row.Title;
  const sub=document.createElement('span');sub.className='app-list-sub';sub.textContent='Toi '+A.format(A.number(item.row['Your Rating']),1)+' · IMDb '+A.format(A.number(item.row['IMDb Rating']),1);
  main.append(a,sub);const score=document.createElement('span');score.className='app-rating';score.textContent=(item.d>0?'+':'')+A.format(item.d,1);score.style.color=item.d>=0?'#9bcba2':'#df8c84';div.append(main,score);host.appendChild(div);
 });
}
async function init(){
 try{
  const [data,metadata]=await Promise.all([ImdbDatabase.getDataset(),ImdbDatabase.getAllMetadata()]);
  if(!data){$('profileStatus').textContent='Importe ton export IMDb pour construire ton profil.';return;}
  rows=data.rows||[];metadataById=new Map((metadata||[]).map(item=>[String(item.id),item]));
  const genres=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Genres')))).sort((a,b)=>a.localeCompare(b,'fr'));
  genres.forEach(g=>{const o=document.createElement('option');o.value=g;o.textContent=g;$('profileGenre').appendChild(o);});
  const decades=Array.from(new Set(rows.map(r=>A.number(r.Year)).filter(y=>Number.isFinite(y)).map(y=>String(Math.floor(y/10)*10)))).sort((a,b)=>Number(b)-Number(a));
  decades.forEach(d=>{const o=document.createElement('option');o.value=d;o.textContent=d+'s';$('profileDecade').appendChild(o);});
  const directors=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Directors')))).sort((a,b)=>a.localeCompare(b,'fr'));
  directors.forEach(d=>{const o=document.createElement('option');o.value=d;o.textContent=d;$('profileDirector').appendChild(o);});
  const actors=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Actors')))).sort((a,b)=>a.localeCompare(b,'fr'));
  const countries=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Countries')))).sort((a,b)=>a.localeCompare(b,'fr'));
  const languages=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Languages')))).sort((a,b)=>a.localeCompare(b,'fr'));
  const studios=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Studios')))).sort((a,b)=>a.localeCompare(b,'fr'));
  const collections=Array.from(new Set(rows.flatMap(r=>fieldValues(r,'Collections')))).sort((a,b)=>a.localeCompare(b,'fr'));
  [['profileActor',actors],['profileCountry',countries],['profileLanguage',languages],['profileStudio',studios],['profileCollection',collections]].forEach(([id,values])=>{
   values.forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;$(id).appendChild(option);});
  });
  const filterIds=['profileType','profileGenre','profileDecade','profileDirector','profileActor','profileCountry','profileLanguage','profileStudio','profileCollection'];
  filterIds.forEach(id=>$(id).addEventListener('change',update));
  $('profileReset').addEventListener('click',()=>{filterIds.forEach(id=>$(id).value='all');update();});
  update();
 }catch(error){$('profileStatus').textContent='Erreur de chargement : '+error.message;}
}
document.addEventListener('DOMContentLoaded',init);
})();
