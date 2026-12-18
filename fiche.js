(function(){
'use strict';
const $=id=>document.getElementById(id),A=window.MonIMDBAnalytics;
let record=null, constId='';
function fact(label,value){
 const span=document.createElement('span');span.className='app-filter-chip';span.style.cursor='default';span.textContent=label+' · '+(value||'—');return span;
}
function status(text,type){$('recordStatus').textContent=text;$('recordStatus').className='app-status'+(type?' '+type:'');}
async function init(){
 const params=new URLSearchParams(location.search);constId=params.get('const')||'';
 if(!constId){$('recordError').hidden=false;$('recordError').textContent='Aucun identifiant IMDb n’a été transmis à cette fiche.';return;}
 try{
  const dataset=await ImdbDatabase.getDataset();
  if(!dataset){$('recordError').hidden=false;$('recordError').textContent='Aucune bibliothèque IMDb enregistrée. Importe ton CSV depuis la page Données.';return;}
  record=(dataset.rows||[]).find(row=>String(row.Const)===constId);
  if(!record){$('recordError').hidden=false;$('recordError').textContent='Cette œuvre ne figure pas dans la bibliothèque actuellement enregistrée.';return;}
  $('recordContent').hidden=false;
  $('recordTitle').textContent=record.Title||'Fiche d’œuvre';
  $('recordSubtitle').textContent=[A.typeLabel(A.typeOf(record)),record.Year,record['Original Title']].filter(Boolean).join(' · ');
  $('recordOriginalTitle').textContent=record['Original Title']||record.Title||'—';
  const facts=$('recordFacts');
  [
   ['Ma note',record['Your Rating']?record['Your Rating']+'/10':'—'],
   ['Note IMDb',record['IMDb Rating']||'—'],
   ['Durée',record['Runtime (mins)']||record.Runtime||'—'],
   ['Genres',record.Genres||'—'],
   ['Réalisateur',record.Directors||'—'],
   ['Votes IMDb',record['Num Votes']||'—'],
   ['Identifiant',record.Const]
  ].forEach(([label,value])=>facts.appendChild(fact(label,value)));
  const url=record.URL||('https://www.imdb.com/title/'+encodeURIComponent(constId)+'/');
  $('imdbLink').href=url;
  const metadata=await ImdbDatabase.getMetadata(constId)||{};
  renderTmdbDetails(metadata.tmdb||null);
 }catch(error){$('recordError').hidden=false;$('recordError').textContent='Erreur lors du chargement de cette fiche : '+error.message;}
}

function renderTmdbDetails(tmdb){
 if(!tmdb||tmdb.status!=='enriched')return;
 const panel=$('tmdbRecordPanel');panel.hidden=false;panel.style.display='grid';
 const poster=$('recordPoster');
 if(tmdb.posterPath){
  poster.src='https://image.tmdb.org/t/p/w342'+tmdb.posterPath;
  poster.alt='Affiche de '+(tmdb.title||record.Title);
  poster.style.display='block';
  poster.onerror=()=>{poster.style.display='none';};
 }
 $('recordOverview').textContent=tmdb.overview||'Aucun synopsis disponible pour cette fiche.';
 const details=[];
 if(tmdb.releaseDate)details.push('Date de sortie : '+tmdb.releaseDate);
 if(tmdb.directors&&tmdb.directors.length)details.push('Réalisation : '+tmdb.directors.join(', '));
 if(tmdb.creators&&tmdb.creators.length)details.push('Création : '+tmdb.creators.join(', '));
 if(tmdb.countries&&tmdb.countries.length)details.push('Pays : '+tmdb.countries.join(', '));
 if(tmdb.languages&&tmdb.languages.length)details.push('Langues : '+tmdb.languages.join(', '));
 if(tmdb.cast&&tmdb.cast.length)details.push('Distribution : '+tmdb.cast.slice(0,8).map(person=>person.name).filter(Boolean).join(', '));
 if(tmdb.numberOfSeasons)details.push('Saisons : '+tmdb.numberOfSeasons);
 if(tmdb.numberOfEpisodes)details.push('Épisodes : '+tmdb.numberOfEpisodes);
 const list=$('recordTmdbDetails');list.replaceChildren();
 details.forEach(value=>{const line=document.createElement('div');line.textContent=value;list.appendChild(line);});
 if(tmdb.tmdbId){
  $('recordTmdbLink').href='https://www.themoviedb.org/'+(tmdb.mediaType==='movie'?'movie': 'tv')+'/'+tmdb.tmdbId;
  $('recordTmdbLink').hidden=false;
 }
}

document.addEventListener('DOMContentLoaded',init);
})();
