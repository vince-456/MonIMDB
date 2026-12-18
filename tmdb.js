(function(){
'use strict';
const $=id=>document.getElementById(id);
let running=false, tokenSaved=false, stopRequested=false;
const API='https://api.themoviedb.org/3';
function status(message,type){$('tmdbStatus').textContent=message;$('tmdbStatus').className='app-status'+(type?' '+type:'');}
function progress(done,total){
 const pct=total?Math.round(done/total*100):0;
 $('tmdbProgressBar').style.width=pct+'%';
 $('tmdbProgressText').textContent=done+' / '+total+' · '+pct+' %';
}
function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
async function request(path,token){
 const response=await fetch(API+path,{method:'GET',headers:{'Authorization':'Bearer '+token,'Accept':'application/json'}});
 let data=null;
 try{data=await response.json();}catch(error){}
 if(!response.ok){
  const message=(data&&data.status_message)||response.statusText||'Erreur API';
  const error=new Error('TMDB '+response.status+' : '+message);error.status=response.status;throw error;
 }
 return data||{};
}
async function activeToken(){
 const typed=$('tmdbToken').value.trim();
 if(typed){await ImdbDatabase.saveSetting('tmdbAccessToken',typed);tokenSaved=true;$('tmdbToken').value='';$('tmdbToken').placeholder='Token enregistré localement';}
 const stored=await ImdbDatabase.getSetting('tmdbAccessToken');
 if(!stored)throw new Error('Ajoute ton API Read Access Token TMDB avant de continuer.');
 return stored;
}
function mapCredits(detail,isTv){
 const credits=detail.credits||detail.aggregate_credits||{};
 const cast=Array.isArray(credits.cast)?credits.cast.slice(0,20).map(person=>({
  name:person.name,
  character:person.character||((person.roles||[]).map(r=>r.character).filter(Boolean).join(', ')),
  id:person.id,
  profilePath:person.profile_path||null
 })):((detail.aggregate_credits&&detail.aggregate_credits.cast)||[]).slice(0,20).map(person=>({
  name:person.name,
  character:(person.roles||[]).map(r=>r.character).filter(Boolean).join(', '),
  id:person.id,
  profilePath:person.profile_path||null
 }));
 const directors=[];
 if(detail.credits&&Array.isArray(detail.credits.crew)){
  detail.credits.crew.filter(person=>person.job==='Director').forEach(person=>{if(person.name&&!directors.includes(person.name))directors.push(person.name);});
 }
 const creators=(detail.created_by||[]).map(person=>person.name).filter(Boolean);
 const companies=(detail.production_companies||[]).map(company=>company.name).filter(Boolean);
 const networks=(detail.networks||[]).map(network=>network.name).filter(Boolean);
 return {cast,directors,creators,companies,networks};
}
async function enrichItem(row,token,metadata){
 const id=String(row.Const||'').trim();
 const find=await request('/find/'+encodeURIComponent(id)+'?external_source=imdb_id&language=fr-FR',token);
 const movie=(find.movie_results||[])[0];
 const tv=(find.tv_results||[])[0];
 const episode=(find.tv_episode_results||[])[0];
 let kind='',detail={},mapped={},episodeInfo=null;
 if(movie){
  kind='movie';
  detail=await request('/movie/'+movie.id+'?append_to_response=credits&language=fr-FR',token);
  mapped=mapCredits(detail,false);
 }else if(tv){
  kind='tv';
  detail=await request('/tv/'+tv.id+'?append_to_response=aggregate_credits,credits&language=fr-FR',token);
  mapped=mapCredits(detail,true);
 }else if(episode&&episode.show_id){
  kind='episode';
  detail=await request('/tv/'+episode.show_id+'?append_to_response=aggregate_credits,credits&language=fr-FR',token);
  mapped=mapCredits(detail,true);
  episodeInfo={
   episodeId:episode.id,
   episodeName:episode.name||row.Title,
   seasonNumber:episode.season_number,
   episodeNumber:episode.episode_number,
   airDate:episode.air_date||null
  };
 }else{
  const next=Object.assign({},metadata,{tmdb:{status:'not_found',checkedAt:new Date().toISOString()}});
  await ImdbDatabase.saveMetadata(id,next);
  return {found:false};
 }
 const genreNames=(detail.genres||[]).map(item=>item.name).filter(Boolean);
 const countries=(detail.production_countries||[]).map(item=>item.name).filter(Boolean);
 const originCountries=(detail.origin_country||[]).filter(Boolean);
 const languages=(detail.spoken_languages||[]).map(item=>item.english_name||item.name||item.iso_639_1).filter(Boolean);
 if(!languages.length&&detail.original_language)languages.push(detail.original_language);
 const data={
  status:'enriched',
  mediaType:kind,
  tmdbId:detail.id||movie&&movie.id||tv&&tv.id||episode&&episode.id,
  title:detail.title||detail.name||row.Title,
  originalTitle:detail.original_title||detail.original_name||'',
  overview:detail.overview||'',
  tagline:detail.tagline||'',
  posterPath:detail.poster_path||episode&&episode.still_path||null,
  backdropPath:detail.backdrop_path||null,
  releaseDate:detail.release_date||detail.first_air_date||null,
  genres:genreNames,
  countries:countries.length?countries:originCountries,
  languages:languages,
  productionCompanies:mapped.companies,
  networks:mapped.networks,
  collection:detail.belongs_to_collection?{
   id:detail.belongs_to_collection.id,
   name:detail.belongs_to_collection.name,
   posterPath:detail.belongs_to_collection.poster_path||null,
   backdropPath:detail.belongs_to_collection.backdrop_path||null
  }:null,
  directors:mapped.directors,
  creators:mapped.creators,
  cast:mapped.cast,
  runtime:detail.runtime||null,
  episodeRuntime:detail.episode_run_time||[],
  numberOfSeasons:detail.number_of_seasons||null,
  numberOfEpisodes:detail.number_of_episodes||null,
  seriesId:episode?episode.show_id:(kind==='tv'?detail.id:null),
  seasonNumber:episodeInfo?episodeInfo.seasonNumber:null,
  episodeNumber:episodeInfo?episodeInfo.episodeNumber:null,
  episodeName:episodeInfo?episodeInfo.episodeName:null,
  episodeAirDate:episodeInfo?episodeInfo.airDate:null,
  enrichedAt:new Date().toISOString(),
  source:'TMDB'
 };
 const updated=Object.assign({},metadata,{tmdb:data});
 if(kind==='episode'&&!String(metadata.seriesTitle||'').trim())updated.seriesTitle=detail.name||'';
 await ImdbDatabase.saveMetadata(id,updated);
 return {found:true,kind};
}
async function saveToken(){
 const typed=$('tmdbToken').value.trim();
 if(!typed){status('Colle d’abord ton API Read Access Token dans le champ.','error');return;}
 try{await ImdbDatabase.saveSetting('tmdbAccessToken',typed);tokenSaved=true;$('tmdbToken').value='';$('tmdbToken').placeholder='Token enregistré localement';status('Token enregistré dans le stockage local de ce navigateur. Il ne sera pas exporté dans les sauvegardes.','success');}
 catch(error){status(error.message,'error');}
}
async function testToken(){
 try{
  status('Test de connexion à TMDB…','loading');
  const token=await activeToken();
  await request('/configuration',token);
  status('Connexion réussie. TMDB accepte le token.','success');
 }catch(error){status(error.message,'error');}
}
async function clearToken(){
 if(!window.confirm('Effacer le token TMDB enregistré dans ce navigateur ?'))return;
 try{await ImdbDatabase.deleteSetting('tmdbAccessToken');tokenSaved=false;$('tmdbToken').value='';$('tmdbToken').placeholder='Colle ton token TMDB ici';status('Token effacé du stockage local.','success');}
 catch(error){status(error.message,'error');}
}
async function runBatch(){
 if(running)return;
 running=true;
 $('runTmdbBatch').disabled=true;
 if($('runTmdbAll'))$('runTmdbAll').disabled=true;
 if($('stopTmdb'))$('stopTmdb').disabled=true;
 try{
  const token=await activeToken();
  const dataset=await ImdbDatabase.getDataset();
  if(!dataset||!Array.isArray(dataset.rows))throw new Error('Aucune bibliothèque IMDb à enrichir.');
  const metadata=await ImdbDatabase.getAllMetadata();
  const byId=new Map((metadata||[]).map(item=>[String(item.id),item]));
  const retryMissing=$('tmdbRetryMissing').checked;
  const candidates=dataset.rows.filter(row=>{
   const meta=byId.get(String(row.Const))||{};
   if(meta.tmdb&&meta.tmdb.enrichedAt)return false;
   if(meta.tmdb&&meta.tmdb.status==='not_found'&&!retryMissing)return false;
   return Boolean(row.Const);
  });
  const limit=Number($('tmdbBatchSize').value)||25;
  const batch=candidates.slice(0,limit);
  if(!batch.length){
   status('Toutes les entrées ont été enrichies ou vérifiées. Active « Réessayer les titres non trouvés » pour relancer les correspondances manquantes.','success');
   progress(0,0);return;
  }
  let enriched=0,notFound=0,errors=0;
  progress(0,batch.length);
  status('Enrichissement en cours : les résultats sont sauvegardés au fur et à mesure…','loading');
  for(let i=0;i<batch.length;i++){
   const row=batch[i],existing=byId.get(String(row.Const))||{};
   try{
    const result=await enrichItem(row,token,existing);
    if(result.found)enriched++;else notFound++;
    const stored=await ImdbDatabase.getMetadata(row.Const);
    if(stored)byId.set(String(row.Const),stored);
   }catch(error){
    errors++;
    const errorMeta=Object.assign({},existing,{tmdb:{status:'error',error:error.message,checkedAt:new Date().toISOString()}});
    await ImdbDatabase.saveMetadata(row.Const,errorMeta);
    if(error.status===401||error.status===403||error.status===429){
     progress(i+1,batch.length);
     status('Arrêt du lot après '+(i+1)+' œuvre(s). '+error.message+' Vérifie le token ou réessaie plus tard.','error');
     return;
    }
   }
   progress(i+1,batch.length);
   status('Enrichissement : '+(i+1)+' / '+batch.length+' · '+enriched+' trouvé(s) · '+notFound+' sans correspondance · '+errors+' erreur(s).','loading');
   await wait(180);
  }
  status('Lot terminé : '+enriched+' œuvre(s) enrichie(s), '+notFound+' sans correspondance, '+errors+' erreur(s). Tu peux lancer le lot suivant.','success');
 }catch(error){status(error.message||'L’enrichissement a échoué.','error');}
 finally{
  running=false;
  $('runTmdbBatch').disabled=false;
  if($('runTmdbAll'))$('runTmdbAll').disabled=false;
  if($('stopTmdb'))$('stopTmdb').disabled=true;
 }
}
async function runAll(){
 if(running)return;
 running=true;
 stopRequested=false;
 $('runTmdbBatch').disabled=true;
 $('runTmdbAll').disabled=true;
 $('stopTmdb').disabled=false;
 try{
  const token=await activeToken();
  const dataset=await ImdbDatabase.getDataset();
  if(!dataset||!Array.isArray(dataset.rows))throw new Error('Aucune bibliothèque IMDb à enrichir.');
  const metadata=await ImdbDatabase.getAllMetadata();
  const byId=new Map((metadata||[]).map(item=>[String(item.id),item]));
  const retryMissing=$('tmdbRetryMissing').checked;
  const candidates=dataset.rows.filter(row=>{
   const meta=byId.get(String(row.Const))||{};
   if(meta.tmdb&&meta.tmdb.enrichedAt)return false;
   if(meta.tmdb&&meta.tmdb.status==='not_found'&&!retryMissing)return false;
   return Boolean(row.Const);
  });
  if(!candidates.length){
   status('Toutes les entrées ont déjà été enrichies ou vérifiées. Active « Réessayer les titres non trouvés » pour relancer les correspondances manquantes.','success');
   progress(0,0);return;
  }
  let enriched=0,notFound=0,errors=0,completed=0,fatalError='';
  progress(0,candidates.length);
  status('Enrichissement complet lancé : '+candidates.length+' entrée(s) à traiter. Les fiches sont sauvegardées au fur et à mesure.','loading');
  for(let i=0;i<candidates.length;i++){
   if(stopRequested)break;
   const row=candidates[i],existing=byId.get(String(row.Const))||{};
   try{
    const result=await enrichItem(row,token,existing);
    if(result.found)enriched++;else notFound++;
    const stored=await ImdbDatabase.getMetadata(row.Const);
    if(stored)byId.set(String(row.Const),stored);
   }catch(error){
    errors++;
    const errorMeta=Object.assign({},existing,{tmdb:{status:'error',error:error.message,checkedAt:new Date().toISOString()}});
    await ImdbDatabase.saveMetadata(row.Const,errorMeta);
    if([401,403,429].includes(error.status)||error.status===undefined||error.status>=500){
     fatalError=error.message;
     completed=i+1;
     progress(completed,candidates.length);
     break;
    }
   }
   completed=i+1;
   progress(completed,candidates.length);
   status('Enrichissement complet : '+completed+' / '+candidates.length+' · '+enriched+' trouvé(s) · '+notFound+' sans correspondance · '+errors+' erreur(s).','loading');
   await wait(250);
  }
  if(fatalError){
   status('Traitement interrompu par l’API : '+fatalError+'. Les fiches déjà traitées sont conservées ; tu peux reprendre plus tard.','error');
  }else if(stopRequested){
   status('Arrêt demandé. '+completed+' / '+candidates.length+' entrée(s) traitée(s). Les fiches déjà enrichies sont sauvegardées ; relance pour reprendre.','info');
  }else{
   status('Enrichissement complet terminé : '+enriched+' œuvre(s) enrichie(s), '+notFound+' sans correspondance, '+errors+' erreur(s).','success');
  }
 }catch(error){
  status(error.message||'L’enrichissement complet a échoué.','error');
 }finally{
  running=false;
  $('runTmdbBatch').disabled=false;
  $('runTmdbAll').disabled=false;
  $('stopTmdb').disabled=true;
 }
}
async function init(){
 try{
  const token=await ImdbDatabase.getSetting('tmdbAccessToken');
  if(token){tokenSaved=true;$('tmdbToken').placeholder='Token déjà enregistré localement';status('Un token est déjà enregistré sur cet appareil. Tu peux tester la connexion ou lancer un lot.','success');}
 }catch(error){status(error.message,'error');}
 $('saveTmdbToken').addEventListener('click',saveToken);
 $('testTmdbToken').addEventListener('click',testToken);
 $('clearTmdbToken').addEventListener('click',clearToken);
 $('runTmdbBatch').addEventListener('click',runBatch);
 $('runTmdbAll').addEventListener('click',runAll);
 $('stopTmdb').addEventListener('click',function(){
  stopRequested=true;
  $('stopTmdb').disabled=true;
  status('Arrêt demandé : le traitement s’arrêtera après l’œuvre actuellement en cours…','loading');
 });
}
document.addEventListener('DOMContentLoaded',init);
})();
