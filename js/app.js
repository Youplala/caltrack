const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const MEALS = ['Petit-déj','Déjeuner','Snack','Dîner'];
const MEAL_ICONS = ['☕','🥗','🍫','🌙'];
const MEAL_TYPES = ['petit_dej','dejeuner','snack','diner'];
const MEAL_TYPE_MAP = {petit_dej:0,dejeuner:1,snack:2,diner:3};
const DEFAULTS = {weight:81,height:173,age:25,activity:1,deficit:1,protPct:30,carbPct:40,fatPct:30,target_kcal:1950};
const ACTIVITY_MULT=[1.2,1.375,1.55], DEFICIT=[250,500,750];

function localDateKey(d=new Date()){
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
function dateFromKey(key){ const [y,m,d]=key.split('-').map(Number); return new Date(y,m-1,d); }
function addDays(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
function todayKey(){ return localDateKey(new Date()); }
function getSettings(){ try{return {...DEFAULTS,...JSON.parse(localStorage.getItem('ct_settings')||'{}')}}catch{return {...DEFAULTS}} }
function saveSettings(s){ localStorage.setItem('ct_settings', JSON.stringify(s)); }
function calcBMR(s){ return 10*s.weight + 6.25*s.height - 5*s.age + 5; }
function calcTDEE(s){ return Math.round(calcBMR(s)*ACTIVITY_MULT[s.activity]); }
function calcTarget(s){ return s.target_kcal || Math.round(calcTDEE(s)-DEFICIT[s.deficit]); }
function macroGrams(s){ const t=calcTarget(s); return {prot:Math.round(t*s.protPct/100/4), carb:Math.round(t*s.carbPct/100/4), fat:Math.round(t*s.fatPct/100/9)}; }
function emptyDay(){ return {meals:[[],[],[],[]]}; }
function getDayData(key=todayKey()){ try{return JSON.parse(localStorage.getItem('ct_'+key)) || emptyDay()}catch{return emptyDay()} }
function saveDayData(key,d){ localStorage.setItem('ct_'+key, JSON.stringify(d)); }
function sumDay(d){ let cal=0,p=0,c=0,f=0; (d.meals||[]).forEach(m=>(m||[]).forEach(i=>{cal+=Number(i.cal)||0;p+=Number(i.p)||0;c+=Number(i.c)||0;f+=Number(i.f)||0})); return {cal,p,c,f}; }
function fmt0(n){ return String(Math.round(Number(n)||0)); }
function fmt1(n){ const v=Math.round((Number(n)||0)*10)/10; return Number.isInteger(v) ? String(v) : v.toFixed(1); }
function escapeHtml(s=''){ return String(s).replace(/[&<>\"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
async function api(url, opts={}){ return fetch(url, {cache:'no-store', ...opts}); }

/* shared bottom-sheet helper: every modal gets a grabber + consistent open animation */
function showModal(html){ $('#modal').innerHTML = `<div class="grabber"></div>${html}`; $('#modal-overlay').classList.add('show'); }

async function syncDay(date=todayKey()){
  try{
    const r = await api('/api/day?date='+encodeURIComponent(date));
    if(!r.ok) return;
    const dayData = await r.json();
    const converted=emptyDay();
    for(const meal of (dayData.meals||[])){
      const idx=MEAL_TYPE_MAP[meal.type]; if(idx===undefined) continue;
      for(const item of (meal.items||[])) converted.meals[idx].push({
        id:item.id, meal_id:meal.id, name:item.name, cal:item.kcal||0, p:item.protein||0, c:item.carbs||0, f:item.fat||0, portion:item.quantity||''
      });
    }
    saveDayData(date, converted);
  }catch(e){ console.log('syncDay unavailable', e); }
}
async function syncFromAPI(){
  try{
    const pr = await api('/api/profile');
    if(pr.ok){
      const profile = await pr.json(); const s=getSettings();
      if(profile.target_kcal) s.target_kcal = profile.target_kcal;
      if(profile.weight_kg) s.weight = profile.weight_kg;
      if(profile.height_cm) s.height = profile.height_cm;
      if(profile.age) s.age = profile.age;
      if(profile.protein_ratio) s.protPct = Math.round(profile.protein_ratio*100);
      if(profile.carbs_ratio) s.carbPct = Math.round(profile.carbs_ratio*100);
      if(profile.fat_ratio) s.fatPct = Math.round(profile.fat_ratio*100);
      saveSettings(s);
    }
  }catch(e){}
  await syncDay(todayKey());
}

function renderHeaderDate(){
  const d=new Date();
  const days=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  const months=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
  const h=d.getHours();
  const greeting = h<5 ? 'Bonne nuit' : h<12 ? 'Bonjour' : h<18 ? 'Bon après-midi' : 'Bonsoir';
  $('#greeting').textContent = greeting;
  $('#today-date').textContent = `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
}
function renderSummary(){
  const s=getSettings(), target=calcTarget(s), mg=macroGrams(s), data=getDayData(), sum=sumDay(data);
  const consumed=Math.round(sum.cal), remaining=target-consumed, over=consumed>target, pct=Math.min(consumed/target,1);
  $('#ring-consumed').textContent = fmt0(consumed);
  $('#ring-consumed').classList.toggle('over', over);
  const rem=$('#ring-remaining');
  rem.textContent = remaining>=0 ? `${fmt0(remaining)} kcal restantes` : `${fmt0(Math.abs(remaining))} kcal au-dessus`;
  rem.classList.toggle('over', over);
  const ring=$('#ring'); ring.style.strokeDashoffset = String(553 - 553*pct); ring.classList.toggle('over', over);
  const macroRows=[['prot','Protéines',sum.p,mg.prot],['carb','Glucides',sum.c,mg.carb],['fat','Lipides',sum.f,mg.fat]];
  $('#macros').innerHTML = macroRows.map(([cls,label,val,max])=>`
    <div class="macro ${cls}"><div class="macro-label">${label}</div><div class="macro-bar"><div class="macro-fill" style="width:${Math.min((val/max)*100,100)}%"></div></div><div class="macro-value">${fmt1(val)}g</div><div class="macro-target">/ ${fmt0(max)}g</div></div>`).join('');
}
function renderMeals(){
  const data=getDayData();
  $('#meals').innerHTML = MEALS.map((name,idx)=>{
    const items=(data.meals&&data.meals[idx]) || [];
    const total=items.reduce((a,i)=>a+(Number(i.cal)||0),0);
    const rows = items.length
      ? items.map((it,j)=>`<div class="food-row"><div class="food-main"><div class="food-name">${escapeHtml(it.name)}</div><div class="food-macros">P ${fmt1(it.p)} · G ${fmt1(it.c)} · L ${fmt1(it.f)}${it.portion?` · ${escapeHtml(it.portion)}`:''}</div></div><div class="food-kcal">${fmt0(it.cal)}</div><button class="delete-btn" onclick="deleteItem(${idx},${j})" aria-label="Supprimer">×</button></div>`).join('')
      : '<div class="empty row"><span>Rien pour l’instant — touchez +</span></div>';
    return `<section class="card meal-card m${idx}">
      <div class="meal-head"><span class="meal-icon">${MEAL_ICONS[idx]}</span><div class="meal-title"><div class="meal-name">${name}</div><div class="meal-kcal">${fmt0(total)} kcal</div></div><button class="add-btn" onclick="openAdd(${idx})" aria-label="Ajouter">+</button></div>
      ${rows}
    </section>`;
  }).join('');
}
function renderToday(){ renderHeaderDate(); renderSummary(); renderMeals(); }

window.openAdd = function(idx){
  showModal(`<h2>Ajouter — ${MEALS[idx]}</h2>
    <input id="f-name" placeholder="Aliment ou plat" autocomplete="off">
    <div class="form-row"><input id="f-cal" type="number" inputmode="numeric" placeholder="kcal"><input id="f-portion" placeholder="portion"></div>
    <div class="form-row"><input id="f-p" type="number" inputmode="decimal" step="0.1" placeholder="protéines"><input id="f-c" type="number" inputmode="decimal" step="0.1" placeholder="glucides"></div>
    <input id="f-f" type="number" inputmode="decimal" step="0.1" placeholder="lipides">
    <label class="check-row"><input id="f-save-dish" type="checkbox"> Enregistrer aussi comme plat</label>
    <button class="primary" onclick="saveItem(${idx})">Ajouter</button><button class="secondary" onclick="closeModal()">Annuler</button>`);
  setTimeout(()=>$('#f-name')?.focus(), 80);
}
window.closeModal = function(){ $('#modal-overlay').classList.remove('show'); }
window.saveItem = async function(idx){
  const item={name:$('#f-name').value.trim()||'Aliment', cal:+$('#f-cal').value||0, p:+$('#f-p').value||0, c:+$('#f-c').value||0, f:+$('#f-f').value||0, portion:$('#f-portion').value.trim()||'1 portion'};
  const date=todayKey(); const d=getDayData(date); d.meals[idx].push(item); saveDayData(date,d); closeModal(); renderToday();
  try{
    await api('/api/meal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date,meal_type:MEAL_TYPES[idx],note:'Ajout via CalTrack UI',items:[{name:item.name,kcal:item.cal,protein:item.p,carbs:item.c,fat:item.f,quantity:item.portion}]})});
    if($('#f-save-dish')?.checked){ await createDishFromItem(item); }
    await syncDay(date); renderToday();
  }catch(e){}
}
async function createDishFromItem(item){
  await api('/api/dish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:item.name,kcal:item.cal,protein:item.p,carbs:item.c,fat:item.f,default_quantity:item.portion,description:'Ajouté depuis CalTrack mobile'})});
}
window.deleteItem = async function(idx,j){
  const date=todayKey(), d=getDayData(date), item=d.meals[idx][j];
  d.meals[idx].splice(j,1); saveDayData(date,d); renderToday();
  if(item && item.id){ try{ await api('/api/meal/item?id='+item.id,{method:'DELETE'}); }catch(e){} }
}
window.doRefresh = async function(){ const b=$('#refresh-btn'); b.classList.remove('spinning'); void b.offsetWidth; b.classList.add('spinning'); await syncFromAPI(); renderToday(); };

function contributionClass(kcal,target){ if(kcal<=0) return 'none'; return kcal>target ? 'red' : 'green'; }
function renderCalendar(days,target){
  const byDate = new Map(days.map(d=>[d.date,d]));
  const weeks=15, tk=todayKey();
  const today=dateFromKey(tk);
  const mondayIdx=(today.getDay()+6)%7;            // 0 = Monday … 6 = Sunday
  const weekEnd=addDays(today, 6-mondayIdx);        // Sunday of the current week
  const start=addDays(weekEnd, -(weeks*7-1));       // first visible Monday
  const weekdays=['L','M','M','J','V','S','D'];
  const cells=[];
  for(let d=start; d<=weekEnd; d=addDays(d,1)){
    if(d>today){ cells.push('<button class="cal-cell blank" disabled></button>'); continue; }
    const key=localDateKey(d), row=byDate.get(key), kcal=row?.total_kcal||0;
    const cls=contributionClass(kcal,target), isToday=key===tk?' today':'';
    cells.push(`<button class="cal-cell ${cls}${isToday}" title="${key} · ${fmt0(kcal)} kcal" onclick="openDayDetail('${key}')"><span>${d.getDate()}</span></button>`);
  }
  return `<div class="cal-weekdays">${weekdays.map(w=>`<span>${w}</span>`).join('')}</div>
    <div class="calendar-grid">${cells.join('')}</div>
    <div class="calendar-legend"><span><i class="dot none"></i>aucun</span><span><i class="dot green"></i>dans l'objectif</span><span><i class="dot red"></i>au-dessus</span></div>`;
}
window.openDayDetail = async function(date){
  const r=await api('/api/day?date='+date); const day=r.ok?await r.json():null; if(!day) return;
  const target=day.target?.target_kcal||1950, over=day.totals.kcal>target;
  const meals=(day.meals||[]).map(m=>`<div class="day-meal"><b>${MEALS[MEAL_TYPE_MAP[m.type]]||m.type}</b><span class="k">${fmt0(m.totals.kcal)} kcal</span></div>${(m.items||[]).map(i=>`<div class="day-item"><span>${escapeHtml(i.name)}</span><span>${fmt0(i.kcal)} kcal</span></div>`).join('')}`).join('')
    || '<div class="empty"><span class="ico">🍃</span><span>Aucun repas enregistré.</span></div>';
  const d=dateFromKey(date);
  const days=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  const months=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  showModal(`<div class="day-total ${over?'bad':'good'}">${fmt0(day.totals.kcal)} kcal</div>
    <div class="day-sub">${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} · objectif ${fmt0(target)} kcal</div>
    ${meals}<button class="secondary" onclick="closeModal()">Fermer</button>`);
}
function renderHistory(){
  $('#history-content').innerHTML='<section class="card"><h3>Calendrier des calories</h3><div id="hist-calendar" class="muted">Chargement…</div></section>';
  api('/api/history?days=120').then(r=>r.ok?r.json():null).then(h=>{
    const rows=(h&&h.days)||[], target=(h&&h.target)||1950;
    const logged = rows.filter(d=>(d.total_kcal||0)>0);
    const avg = logged.length ? Math.round(logged.reduce((a,d)=>a+(d.total_kcal||0),0)/logged.length) : 0;
    const inGoal = logged.filter(d=>(d.total_kcal||0)<=target).length;
    $('#hist-calendar').classList.remove('muted');
    $('#hist-calendar').innerHTML = renderCalendar(rows,target);
    $('#history-content').insertAdjacentHTML('beforeend',
      `<div class="hist-stats"><div class="card stat-card"><b>${logged.length}</b><span>jours loggés</span></div><div class="card stat-card"><b>${avg}</b><span>kcal / jour</span></div><div class="card stat-card"><b>${inGoal}</b><span>dans l'objectif</span></div></div>`);
  }).catch(()=>{$('#hist-calendar').textContent='Historique indisponible.'});
}

function mealTypePicker(dish){
  return MEALS.map((m,i)=>`<button class="meal-choice" onclick="useDish(${dish.id},${i})"><span class="ico">${MEAL_ICONS[i]}</span>${m}</button>`).join('');
}
window.openUseDish = function(id){
  const dish = window.__dishes.find(d=>d.id===id); if(!dish) return;
  showModal(`<h2>${escapeHtml(dish.name)}</h2>
    <div class="dish-modal-kcal"><span class="chip">${fmt0(dish.kcal)} kcal</span><span class="chip">P ${fmt1(dish.protein)}g</span><span class="chip">G ${fmt1(dish.carbs)}g</span><span class="chip">L ${fmt1(dish.fat)}g</span></div>
    <p class="muted">Ajouter à quel repas aujourd'hui ?</p>
    <div class="meal-choice-grid">${mealTypePicker(dish)}</div>
    <button class="secondary" onclick="closeModal()">Annuler</button>`);
}
window.useDish = async function(id, idx){
  await api('/api/dish/use',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dish_id:id,date:todayKey(),meal_type:MEAL_TYPES[idx]})});
  closeModal(); await syncDay(todayKey()); renderToday();
  $$('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page==='today'));
  $$('.page').forEach(p=>p.classList.toggle('active',p.id==='page-today'));
}
window.openNewDish = function(){
  showModal(`<h2>Nouveau plat</h2>
    <input id="d-name" placeholder="Nom du plat" autocomplete="off">
    <div class="form-row"><input id="d-kcal" type="number" inputmode="numeric" placeholder="kcal"><input id="d-qty" placeholder="portion" value="1 portion"></div>
    <div class="form-row"><input id="d-p" type="number" inputmode="decimal" step="0.1" placeholder="protéines"><input id="d-c" type="number" inputmode="decimal" step="0.1" placeholder="glucides"></div>
    <input id="d-f" type="number" inputmode="decimal" step="0.1" placeholder="lipides">
    <textarea id="d-desc" placeholder="Note optionnelle"></textarea>
    <button class="primary" onclick="saveDish()">Créer le plat</button><button class="secondary" onclick="closeModal()">Annuler</button>`);
  setTimeout(()=>$('#d-name')?.focus(), 80);
}
window.saveDish = async function(){
  const name=$('#d-name').value.trim();
  if(!name){ $('#d-name').focus(); return; }
  await api('/api/dish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,kcal:+$('#d-kcal').value||0,protein:+$('#d-p').value||0,carbs:+$('#d-c').value||0,fat:+$('#d-f').value||0,default_quantity:$('#d-qty').value.trim()||'1 portion',description:$('#d-desc').value.trim()})});
  closeModal(); renderDishes();
}
function renderDishes(){
  $('#dishes-content').innerHTML='<section class="card dishes-top"><div><h3>Bibliothèque</h3><p class="muted">Ajoutez un plat à aujourd’hui en 1 tap.</p></div><button class="primary small" onclick="openNewDish()">+ Plat</button></section><div id="dish-list" class="muted">Chargement…</div>';
  api('/api/dishes').then(r=>r.ok?r.json():[]).then(rows=>{
    window.__dishes = rows;
    const list=$('#dish-list'); list.classList.remove('muted');
    list.innerHTML = rows.length
      ? rows.map(d=>`<article class="card dish-card" onclick="openUseDish(${d.id})"><div class="dish-main"><div class="dish-avatar">🍽️</div><div style="min-width:0"><h4>${escapeHtml(d.name)}</h4><p class="dish-sub">${escapeHtml(d.default_quantity||'1 portion')} · utilisé ${d.times_used||0}×</p></div></div><div class="dish-side"><b>${fmt0(d.kcal)}</b><span>kcal</span></div></article>`).join('')
      : '<section class="card"><div class="empty"><span class="ico">🍽️</span><span>Aucun plat enregistré.</span><span class="muted">Créez-en un avec « + Plat ».</span></div></section>';
  }).catch(()=>{$('#dish-list').textContent='Plats indisponibles.'});
}
function renderSettings(){
  const s=getSettings();
  $('#settings-content').innerHTML=`<section class="card"><h3>Objectif quotidien</h3>
    <label class="field-label" for="target">Calories cibles par jour</label>
    <input id="target" type="number" inputmode="numeric" value="${calcTarget(s)}">
    <button class="primary" onclick="saveTarget()">Enregistrer</button>
    <div class="settings-meta"><span>TDEE estimé</span><span>${calcTDEE(s)} kcal</span></div></section>`;
}
window.saveTarget=function(){ const s=getSettings(); s.target_kcal=+$('#target').value||1950; saveSettings(s); renderToday(); const b=$('#settings-content .primary'); if(b){ b.textContent='Enregistré ✓'; setTimeout(()=>b.textContent='Enregistrer',1400); } };

$$('.nav button').forEach(b=>b.addEventListener('click',()=>{
  $$('.nav button').forEach(x=>x.classList.toggle('active',x===b));
  $$('.page').forEach(p=>p.classList.toggle('active',p.id==='page-'+b.dataset.page));
  if(b.dataset.page==='today') renderToday(); else if(b.dataset.page==='history') renderHistory(); else if(b.dataset.page==='dishes') renderDishes(); else renderSettings();
}));
$('#modal-overlay').addEventListener('click', e=>{ if(e.target.id==='modal-overlay') closeModal(); });

if('serviceWorker' in navigator){ navigator.serviceWorker.getRegistrations().then(regs=>regs.forEach(r=>r.unregister())).catch(()=>{}); }
await syncFromAPI();
renderToday();
