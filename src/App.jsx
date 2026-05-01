import { subscribeToData, saveData } from "./firebase.js";
import { useState, useEffect, useRef } from "react";

const USERS = {
  all: { name: "Tous", color: "#9b59b6", emoji: "👨‍👩‍👧‍👦", initial: "★" },
  A: { name: "Geo", color: "#e8627a", emoji: "👨", initial: "G" },
  B: { name: "Marianne", color: "#6c8ef5", emoji: "👩", initial: "M" },
  C: { name: "Diane", color: "#f5a623", emoji: "👧", initial: "D" },
  D: { name: "Simon", color: "#4caf87", emoji: "👦", initial: "S" },
};

const FAMILY_MEMBERS = ["A","B","C","D"];

const CATEGORIES = [
  { id: "rdv", label: "Rendez-vous", icon: "📅" },
  { id: "reunion", label: "Réunion", icon: "🤝" },
  { id: "medecin", label: "Médecin", icon: "🩺" },
  { id: "sport", label: "Sport", icon: "🏃" },
  { id: "ecole", label: "École", icon: "🏫" },
  { id: "vacances_sco", label: "Vac. scolaires", icon: "📚" },
  { id: "sortie", label: "Sortie", icon: "🎉" },
  { id: "courses", label: "Courses", icon: "🛒" },
  { id: "vacances", label: "Vacances", icon: "✈️" },
  { id: "famille", label: "Famille", icon: "👨‍👩‍👧" },
  { id: "anniversaire", label: "Anniversaire", icon: "🎂" },
  { id: "medicament", label: "Médicament", icon: "💊" },
  { id: "autre", label: "Autre", icon: "📌" },
];

const RECURRENCE_OPTIONS = [
  { id: "none", label: "Aucune" },
  { id: "daily", label: "Quotidien" },
  { id: "weekly", label: "Hebdo" },
  { id: "monthly", label: "Mensuel" },
  { id: "yearly", label: "Annuel" },
];

const REMINDER_OPTIONS = [
  { id: "none", label: "Aucun" },
  { id: "15", label: "15 min" },
  { id: "30", label: "30 min" },
  { id: "60", label: "1h" },
  { id: "1440", label: "Veille" },
];

// Vacances scolaires Toulon — Zone B (Académie de Nice) officiel
const SCHOOL_HOLIDAYS = [
  // 2024-2025
  { label: "Toussaint 2024", start: "2024-10-19", end: "2024-11-03" },
  { label: "Noël 2024",      start: "2024-12-21", end: "2025-01-05" },
  { label: "Hiver 2025",     start: "2025-02-08", end: "2025-02-23" },
  { label: "Printemps 2025", start: "2025-04-05", end: "2025-04-22" },
  { label: "Été 2025",       start: "2025-07-05", end: "2025-08-31" },
  // 2025-2026
  { label: "Toussaint 2025", start: "2025-10-18", end: "2025-11-02" },
  { label: "Noël 2025",      start: "2025-12-20", end: "2026-01-04" },
  { label: "Hiver 2026",     start: "2026-02-14", end: "2026-03-01" },
  { label: "Printemps 2026", start: "2026-04-11", end: "2026-04-26" },
  { label: "Été 2026",       start: "2026-07-04", end: "2026-08-31" },
];

const DAYS_FR = ["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
const MONTHS_FR = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];

function toKey(y, m, d) {
  return `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
}
function getMonthDays(year, month) {
  const start = (new Date(year,month,1).getDay()+6)%7;
  const end = new Date(year,month+1,0).getDate();
  const days = Array(start).fill(null);
  for(let d=1;d<=end;d++) days.push(d);
  return days;
}
function isInHoliday(year, month, day) {
  const date = toKey(year, month, day);
  return SCHOOL_HOLIDAYS.find(h => date >= h.start && date <= h.end) || null;
}
function getEventsForDay(allEvents, birthdays, year, month, day, filterUser) {
  const key = toKey(year,month,day);
  const date = new Date(year,month,day);
  let result = [...(allEvents[key]||[])];
  Object.entries(allEvents).forEach(([srcKey,evList]) => {
    evList.forEach(ev => {
      if(!ev.recurrence||ev.recurrence==="none"||srcKey===key) return;
      const [sy,sm,sd] = srcKey.split("-").map(Number);
      const src = new Date(sy,sm-1,sd);
      if(src>=date) return;
      let match = false;
      if(ev.recurrence==="daily") match=true;
      if(ev.recurrence==="weekly"&&src.getDay()===date.getDay()) match=true;
      if(ev.recurrence==="monthly"&&src.getDate()===date.getDate()) match=true;
      if(ev.recurrence==="yearly"&&src.getDate()===date.getDate()&&src.getMonth()===date.getMonth()) match=true;
      if(match) result.push({...ev,_recurring:true,_srcKey:srcKey});
    });
  });
  birthdays.forEach(b => {
    if(!b.date) return;
    const [bm,bd] = b.date.split("-").map(Number);
    if(bm===month+1&&bd===day) {
      const age = b.year ? year-b.year : null;
      result.push({title:`🎂 ${b.name}${age?` (${age} ans)`:""}`,category:"anniversaire",user:"A",_birthday:true});
    }
  });
  if(filterUser && filterUser!=="all") result = result.filter(ev=>ev.user===filterUser||ev._birthday);
  return result;
}

function Dot({color}){ return <span style={{display:"inline-block",width:7,height:7,borderRadius:"50%",background:color,margin:"0 1px",flexShrink:0}}/>; }

// ─── MAIN APP ────────────────────────────────────────────────────────────────
export default function App() {
  const today = new Date();
  const [year,setYear] = useState(today.getFullYear());
  const [month,setMonth] = useState(today.getMonth());
  const [events,setEvents] = useState({});
  const [birthdays,setBirthdays] = useState([]);
  const [tasks,setTasks] = useState({});
  const [meds,setMeds] = useState([]);
  const [medLogs,setMedLogs] = useState({});
  const [shopping,setShopping] = useState([]); // [{id,name,qty,done,user}]
  const [selectedDay,setSelectedDay] = useState(null);
  const [showModal,setShowModal] = useState(false);
  const [editEvent,setEditEvent] = useState(null);
  const [currentUser,setCurrentUser] = useState("A");
  const [filterUser,setFilterUser] = useState("all");
  const [saving,setSaving] = useState(false);
  const [view,setView] = useState("calendar"); // calendar | agenda | meds | shopping
  const [modalTab,setModalTab] = useState("events");
  const [showBdManager,setShowBdManager] = useState(false);
  const [showMedManager,setShowMedManager] = useState(false);
  const [notifications,setNotifications] = useState([]);
  const timer = useRef(null);
  const unsubRef = useRef(null);

  function applyData(d){
    setEvents(d.events||{});setBirthdays(d.birthdays||[]);
    setTasks(d.tasks||{});setMeds(d.meds||[]);setMedLogs(d.medLogs||{});
    setShopping(d.shopping||[]);
  }

  useEffect(()=>{
    // Écoute temps réel Firebase
    unsubRef.current = subscribeToData(applyData);
    return () => unsubRef.current && unsubRef.current();
  },[]);

  useEffect(()=>{
    function check(){
      const now=new Date();
      Object.entries(events).forEach(([key,evList])=>{
        evList.forEach(ev=>{
          if(!ev.time||!ev.reminder||ev.reminder==="none") return;
          const [y,m,d]=key.split("-").map(Number);
          const [h,mi]=ev.time.split(":").map(Number);
          const evT=new Date(y,m-1,d,h,mi);
          const diff=(evT-now)/60000;
          const rm=parseInt(ev.reminder);
          if(diff>0&&diff<=rm&&diff>rm-1)
            setNotifications(n=>[...n,{text:`⏰ ${ev.title} dans ${rm<60?rm+"min":rm/60+"h"}`,id:ev.title+key}]);
        });
      });
    }
    check(); timer.current=setInterval(check,60000);
    return()=>clearInterval(timer.current);
  },[events]);

  async function persist(e,b,t,m,ml,sh){
    setSaving(true);
    try{ await saveData({events:e,birthdays:b,tasks:t,meds:m,medLogs:ml,shopping:sh}); }catch(err){console.error(err);}
    setTimeout(()=>setSaving(false),700);
  }
  const save=(ne=events,nb=birthdays,nt=tasks,nm=meds,nml=medLogs,nsh=shopping)=>{
    setEvents(ne);setBirthdays(nb);setTasks(nt);setMeds(nm);setMedLogs(nml);setShopping(nsh);
    persist(ne,nb,nt,nm,nml,nsh);
  };

  // Event CRUD
  function addOrUpdateEvent(ev){
    const key=toKey(year,month,selectedDay);
    const list=[...(events[key]||[])];
    if(editEvent!==null) list[editEvent]=ev; else list.push(ev);
    save({...events,[key]:list});setEditEvent(null);
  }
  function deleteEvent(key,idx){
    const list=[...(events[key]||[])];list.splice(idx,1);
    const ne={...events};if(!list.length)delete ne[key];else ne[key]=list;
    save(ne);
  }
  // Task CRUD
  function addTask(key,text,uid){
    const list=[...(tasks[key]||[]),{text,done:false,user:uid,id:Date.now()}];
    save(events,birthdays,{...tasks,[key]:list});
  }
  function toggleTask(key,idx){
    const list=[...(tasks[key]||[])];list[idx]={...list[idx],done:!list[idx].done};
    save(events,birthdays,{...tasks,[key]:list});
  }
  function deleteTask(key,idx){
    const list=[...(tasks[key]||[])];list.splice(idx,1);
    const nt={...tasks};if(!list.length)delete nt[key];else nt[key]=list;
    save(events,birthdays,nt);
  }
  // Med log toggle
  function toggleMedLog(date,medId,time){
    const dayLog={...(medLogs[date]||{})};
    const times=[...(dayLog[medId]||[])];
    const idx=times.indexOf(time);
    if(idx>=0) times.splice(idx,1); else times.push(time);
    dayLog[medId]=times;
    const nml={...medLogs,[date]:dayLog};
    save(events,birthdays,tasks,meds,nml);
  }

  // Shopping CRUD
  function addShoppingItem(name,qty,uid){
    const nsh=[...shopping,{id:Date.now(),name:name.trim(),qty:qty.trim(),done:false,user:uid}];
    save(events,birthdays,tasks,meds,medLogs,nsh);
  }
  function toggleShoppingItem(id){
    const nsh=shopping.map(i=>i.id===id?{...i,done:!i.done}:i);
    save(events,birthdays,tasks,meds,medLogs,nsh);
  }
  function deleteShoppingItem(id){
    const nsh=shopping.filter(i=>i.id!==id);
    save(events,birthdays,tasks,meds,medLogs,nsh);
  }
  function deleteAllDone(){
    const nsh=shopping.filter(i=>!i.done);
    save(events,birthdays,tasks,meds,medLogs,nsh);
  }
  function deleteAll(){
    save(events,birthdays,tasks,meds,medLogs,[]);
  }

  const days=getMonthDays(year,month);
  const selectedKey=selectedDay?toKey(year,month,selectedDay):null;
  const selectedEvs=selectedDay?getEventsForDay(events,birthdays,year,month,selectedDay,filterUser):[];
  const selectedTasks=selectedKey?(tasks[selectedKey]||[]):[];

  function getAgenda(){
    const items=[];const now=new Date();
    for(let i=0;i<60;i++){
      const d=new Date(now);d.setDate(now.getDate()+i);
      const key=toKey(d.getFullYear(),d.getMonth(),d.getDate());
      const evs=getEventsForDay(events,birthdays,d.getFullYear(),d.getMonth(),d.getDate(),filterUser);
      const tks=(tasks[key]||[]).filter(t=>filterUser==="all"||t.user===filterUser);
      if(evs.length||tks.length) items.push({date:d,key,evs,tks});
    }
    return items;
  }

  const agendaItems=getAgenda();
  const filterU=USERS[filterUser];

  return (
    <div style={{minHeight:"100vh",background:"#fdf6f9",fontFamily:"'Georgia',serif",maxWidth:430,margin:"0 auto"}}>

      {/* Notifications */}
      {notifications.map((n,i)=>(
        <div key={n.id+i} style={{position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",zIndex:999,background:"#2d2d3a",color:"white",borderRadius:14,padding:"10px 18px",fontSize:14,boxShadow:"0 4px 20px #0004",display:"flex",gap:10,alignItems:"center",whiteSpace:"nowrap"}}>
          {n.text}
          <button onClick={()=>setNotifications(ns=>ns.filter((_,j)=>j!==i))} style={{border:"none",background:"none",color:"white",fontSize:16,cursor:"pointer"}}>✕</button>
        </div>
      ))}

      {/* HEADER */}
      <div style={{background:"linear-gradient(135deg,#e8627a 0%,#c84b6a 40%,#6c8ef5 100%)",padding:"14px 14px 10px",borderRadius:"0 0 26px 26px",boxShadow:"0 4px 24px #e8627a33"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
          <div>
            <div style={{color:"white",fontSize:19,fontWeight:"bold"}}>👨‍👩‍👧‍👦 Planning Famille</div>
            <div style={{color:"rgba(255,255,255,0.75)",fontSize:10}}>⚡ Sync temps réel Firebase {saving&&"· Enregistrement…"}</div>
          </div>
          <div style={{display:"flex",gap:5}}>
            
            <button onClick={()=>setShowMedManager(true)} style={{border:"none",background:"rgba(255,255,255,0.2)",borderRadius:10,padding:"7px 10px",color:"white",cursor:"pointer",fontSize:15}}>💊</button>
            <button onClick={()=>setShowBdManager(true)} style={{border:"none",background:"rgba(255,255,255,0.2)",borderRadius:10,padding:"7px 10px",color:"white",cursor:"pointer",fontSize:15}}>🎂</button>
          </div>
        </div>

        {/* Who am I (saisie) */}
        <div style={{fontSize:10,color:"rgba(255,255,255,0.7)",marginBottom:3}}>Je suis :</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:3,marginBottom:8}}>
          {FAMILY_MEMBERS.map(id=>{const u=USERS[id];return(
            <button key={id} onClick={()=>setCurrentUser(id)}
              style={{border:"none",borderRadius:10,padding:"5px 2px",cursor:"pointer",fontSize:11,fontWeight:currentUser===id?"bold":"normal",background:currentUser===id?"white":"rgba(255,255,255,0.15)",color:currentUser===id?u.color:"white",transition:"all 0.2s"}}>
              {u.emoji} {u.name}
            </button>
          );})}
        </div>

        {/* Filter by member */}
        <div style={{fontSize:10,color:"rgba(255,255,255,0.7)",marginBottom:3}}>Voir le planning de :</div>
        <div style={{display:"flex",overflowX:"auto",gap:4,paddingBottom:2}}>
          {Object.entries(USERS).map(([id,u])=>(
            <button key={id} onClick={()=>setFilterUser(id)}
              style={{border:`2px solid ${filterUser===id?"white":"transparent"}`,borderRadius:20,padding:"4px 10px",cursor:"pointer",fontSize:11,fontWeight:filterUser===id?"bold":"normal",background:filterUser===id?"white":"rgba(255,255,255,0.12)",color:filterUser===id?u.color:"white",whiteSpace:"nowrap",transition:"all 0.2s",flexShrink:0}}>
              {u.emoji} {u.name}
            </button>
          ))}
        </div>

        {/* View tabs */}
        <div style={{display:"flex",background:"rgba(255,255,255,0.15)",borderRadius:12,padding:3,gap:2,marginTop:8}}>
          {[["calendar","📆"],["agenda","📋"],["shopping","🛒"],["meds","💊"]].map(([v,l])=>(
            <button key={v} onClick={()=>setView(v)}
              style={{flex:1,border:"none",borderRadius:9,padding:"5px 0",cursor:"pointer",fontSize:13,background:view===v?"white":"transparent",color:view===v?"#c84b6a":"white",fontWeight:view===v?"bold":"normal"}}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Filter badge */}
      {filterUser!=="all"&&(
        <div style={{margin:"10px 12px 0",background:filterU.color+"18",border:`1.5px solid ${filterU.color}44`,borderRadius:12,padding:"6px 12px",display:"flex",alignItems:"center",gap:8,fontSize:13}}>
          <span>{filterU.emoji}</span>
          <span style={{color:filterU.color,fontWeight:"bold"}}>Planning de {filterU.name}</span>
          <button onClick={()=>setFilterUser("all")} style={{marginLeft:"auto",border:"none",background:"none",color:filterU.color,cursor:"pointer",fontSize:16}}>✕</button>
        </div>
      )}

      <div style={{padding:"12px 12px"}}>

        {/* ── CALENDAR VIEW ── */}
        {view==="calendar"&&(<>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
            <button onClick={()=>{if(month===0){setYear(y=>y-1);setMonth(11);}else setMonth(m=>m-1);}} style={{border:"none",background:"white",borderRadius:12,width:34,height:34,fontSize:18,cursor:"pointer",boxShadow:"0 2px 8px #0001"}}>‹</button>
            <span style={{fontWeight:"bold",fontSize:16,color:"#2d2d3a"}}>{MONTHS_FR[month]} {year}</span>
            <button onClick={()=>{if(month===11){setYear(y=>y+1);setMonth(0);}else setMonth(m=>m+1);}} style={{border:"none",background:"white",borderRadius:12,width:34,height:34,fontSize:18,cursor:"pointer",boxShadow:"0 2px 8px #0001"}}>›</button>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2,marginBottom:3}}>
            {DAYS_FR.map(d=><div key={d} style={{textAlign:"center",fontSize:10,color:"#bbb",fontWeight:"bold"}}>{d}</div>)}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2}}>
            {days.map((day,i)=>{
              if(!day) return <div key={i}/>;
              const hol=isInHoliday(year,month,day);
              const dayEvs=getEventsForDay(events,birthdays,year,month,day,filterUser);
              const dayTasks=tasks[toKey(year,month,day)]||[];
              const filteredTasks=filterUser==="all"?dayTasks:dayTasks.filter(t=>t.user===filterUser);
              const isToday=day===today.getDate()&&month===today.getMonth()&&year===today.getFullYear();
              return(
                <button key={i} onClick={()=>{setSelectedDay(day);setEditEvent(null);setShowModal(true);setModalTab("events");}}
                  style={{border:"none",borderRadius:10,padding:"6px 2px 4px",background:isToday?"linear-gradient(135deg,#e8627a,#c84b6a)":hol?"#fff8e1":"white",color:isToday?"white":"#2d2d3a",cursor:"pointer",boxShadow:isToday?"0 4px 14px #e8627a44":"0 1px 4px #0001",display:"flex",flexDirection:"column",alignItems:"center",gap:2,minHeight:48,position:"relative"}}>
                  <span style={{fontSize:12,fontWeight:isToday?"bold":"500"}}>{day}</span>
                  {hol&&!isToday&&<span style={{fontSize:7,color:"#f5a623",fontWeight:"bold"}}>📚</span>}
                  <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:1}}>
                    {dayEvs.slice(0,3).map((ev,j)=><Dot key={j} color={USERS[ev.user]?.color||"#aaa"}/>)}
                  </div>
                  {filteredTasks.length>0&&<span style={{fontSize:7,color:isToday?"rgba(255,255,255,0.7)":"#ccc"}}>✓{filteredTasks.length}</span>}
                </button>
              );
            })}
          </div>

          {/* School holidays legend */}
          <div style={{marginTop:12,background:"#fff8e1",borderRadius:12,padding:"8px 12px"}}>
            <div style={{fontSize:11,fontWeight:"bold",color:"#f5a623",marginBottom:4}}>📚 Vacances scolaires à venir</div>
            {SCHOOL_HOLIDAYS.filter(h=>h.end>=toKey(year,month,1)).slice(0,3).map((h,i)=>(
              <div key={i} style={{fontSize:11,color:"#888",display:"flex",justifyContent:"space-between"}}>
                <span>{h.label}</span>
                <span>{h.start.split("-").reverse().slice(0,2).join("/")} → {h.end.split("-").reverse().slice(0,2).join("/")}</span>
              </div>
            ))}
          </div>

          <div style={{display:"flex",flexWrap:"wrap",gap:6,justifyContent:"center",marginTop:10}}>
            {FAMILY_MEMBERS.map(id=>{const u=USERS[id];return(
              <div key={id} style={{display:"flex",alignItems:"center",gap:3,fontSize:11,color:"#666"}}>
                <span style={{width:8,height:8,borderRadius:"50%",background:u.color,display:"inline-block"}}/>
                {u.emoji} {u.name}
              </div>
            );})}
          </div>
        </>)}

        {/* ── AGENDA VIEW ── */}
        {view==="agenda"&&(
          <div>
            <div style={{fontWeight:"bold",fontSize:15,color:"#2d2d3a",marginBottom:10}}>Prochains événements</div>
            {agendaItems.length===0
              ?<div style={{textAlign:"center",color:"#bbb",fontSize:14,marginTop:40}}>Aucun événement à venir 📭</div>
              :agendaItems.map(({date,key,evs,tks})=>(
                <div key={key} style={{marginBottom:12}}>
                  <div style={{fontSize:10,color:"#c84b6a",fontWeight:"bold",marginBottom:4,textTransform:"uppercase",letterSpacing:1}}>
                    {DAYS_FR[(date.getDay()+6)%7]} {date.getDate()} {MONTHS_FR[date.getMonth()]}
                    {isInHoliday(date.getFullYear(),date.getMonth(),date.getDate())&&<span style={{marginLeft:6,color:"#f5a623"}}>📚 {isInHoliday(date.getFullYear(),date.getMonth(),date.getDate()).label}</span>}
                  </div>
                  {evs.map((ev,idx)=>{
                    const cat=CATEGORIES.find(c=>c.id===ev.category)||CATEGORIES[12];
                    const u=USERS[ev.user];
                    return(
                      <div key={idx} style={{background:"white",borderRadius:11,padding:"8px 11px",marginBottom:4,display:"flex",alignItems:"center",gap:8,boxShadow:"0 1px 5px #0001",borderLeft:`4px solid ${u?.color||"#ddd"}`}}>
                        <span style={{fontSize:16}}>{cat.icon}</span>
                        <div style={{flex:1}}>
                          <div style={{fontWeight:"bold",fontSize:13}}>{ev.title}</div>
                          <div style={{fontSize:10,color:"#aaa"}}>{ev.time&&`🕐 ${ev.time} `}{ev._recurring&&"🔁"}</div>
                        </div>
                        <span style={{fontSize:13}}>{u?.emoji}</span>
                      </div>
                    );
                  })}
                  {tks.map((t,idx)=>(
                    <div key={idx} style={{background:"white",borderRadius:11,padding:"7px 11px",marginBottom:4,display:"flex",alignItems:"center",gap:8,opacity:t.done?0.5:1,borderLeft:"4px solid #e0e0e0"}}>
                      <span>{t.done?"✅":"⬜"}</span>
                      <span style={{flex:1,fontSize:13,textDecoration:t.done?"line-through":"none"}}>{t.text}</span>
                      <span style={{fontSize:12}}>{USERS[t.user]?.emoji}</span>
                    </div>
                  ))}
                </div>
              ))
            }
          </div>
        )}

        {/* ── SHOPPING VIEW ── */}
        {view==="shopping"&&(
          <ShoppingList
            items={shopping}
            currentUser={currentUser}
            onAdd={addShoppingItem}
            onToggle={toggleShoppingItem}
            onDelete={deleteShoppingItem}
            onDeleteDone={deleteAllDone}
            onDeleteAll={deleteAll}
          />
        )}

        {/* ── MEDS VIEW ── */}
        {view==="meds"&&(
          <MedsDashboard meds={meds} medLogs={medLogs} filterUser={filterUser} onToggle={toggleMedLog} onManage={()=>setShowMedManager(true)}/>
        )}
      </div>

      {/* ── DAY MODAL ── */}
      {showModal&&selectedDay&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:100,display:"flex",alignItems:"flex-end"}} onClick={()=>{setShowModal(false);setEditEvent(null);setSelectedDay(null);}}>
          <div style={{background:"white",borderRadius:"22px 22px 0 0",width:"100%",maxWidth:430,margin:"0 auto",padding:"16px 14px 30px",maxHeight:"88vh",overflowY:"auto"}} onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
              <div>
                <span style={{fontWeight:"bold",fontSize:16,color:"#2d2d3a"}}>
                  {DAYS_FR[(new Date(year,month,selectedDay).getDay()+6)%7]} {selectedDay} {MONTHS_FR[month]}
                </span>
                {isInHoliday(year,month,selectedDay)&&<div style={{fontSize:11,color:"#f5a623"}}>📚 Vacances {isInHoliday(year,month,selectedDay).label}</div>}
              </div>
              <button onClick={()=>{setShowModal(false);setEditEvent(null);}} style={{border:"none",background:"#f0f0f0",borderRadius:50,width:30,height:30,fontSize:16,cursor:"pointer"}}>✕</button>
            </div>
            <div style={{display:"flex",background:"#f5f5f5",borderRadius:11,padding:3,gap:2,marginBottom:12}}>
              {[["events","📅 Événements"],["tasks","✅ Tâches"],["meds","💊 Médicaments"]].map(([t,l])=>(
                <button key={t} onClick={()=>setModalTab(t)}
                  style={{flex:1,border:"none",borderRadius:8,padding:"6px 0",cursor:"pointer",fontSize:11,background:modalTab===t?"white":"transparent",color:modalTab===t?"#c84b6a":"#888",fontWeight:modalTab===t?"bold":"normal",boxShadow:modalTab===t?"0 1px 4px #0001":"none"}}>
                  {l}
                </button>
              ))}
            </div>

            {modalTab==="events"&&(<>
              {selectedEvs.map((ev,idx)=>{
                const cat=CATEGORIES.find(c=>c.id===ev.category)||CATEGORIES[12];
                const u=USERS[ev.user];
                if(ev._birthday) return(
                  <div key={idx} style={{background:"#fff8e1",borderRadius:11,padding:"9px 11px",marginBottom:7,display:"flex",alignItems:"center",gap:9}}>
                    <span style={{fontSize:18}}>🎂</span><span style={{fontWeight:"bold",fontSize:13}}>{ev.title}</span>
                  </div>
                );
                return(
                  <div key={idx} style={{background:"#fdf6f9",borderRadius:11,padding:"9px 11px",marginBottom:7,borderLeft:`4px solid ${u?.color||"#ddd"}`}}>
                    <div style={{display:"flex",alignItems:"flex-start",gap:7}}>
                      <span style={{fontSize:17}}>{cat.icon}</span>
                      <div style={{flex:1}}>
                        <div style={{fontWeight:"bold",fontSize:13}}>{ev.title}</div>
                        <div style={{fontSize:10,color:"#aaa"}}>
                          {ev.time&&`🕐 ${ev.time} `}
                          {ev.reminder&&ev.reminder!=="none"&&`🔔 ${REMINDER_OPTIONS.find(r=>r.id===ev.reminder)?.label} `}
                          {ev.recurrence&&ev.recurrence!=="none"&&`🔁 ${RECURRENCE_OPTIONS.find(r=>r.id===ev.recurrence)?.label}`}
                        </div>
                        {ev.note&&<div style={{fontSize:11,color:"#bbb"}}>{ev.note}</div>}
                        <div style={{fontSize:10,color:u?.color,marginTop:2}}>{u?.emoji} {u?.name}</div>
                      </div>
                      {!ev._recurring&&(
                        <div style={{display:"flex",gap:3}}>
                          <button onClick={()=>setEditEvent(idx)} style={{border:"none",background:"#f0f0f0",borderRadius:7,padding:"3px 7px",cursor:"pointer",fontSize:11}}>✏️</button>
                          <button onClick={()=>deleteEvent(selectedKey,idx)} style={{border:"none",background:"#ffe0e5",borderRadius:7,padding:"3px 7px",cursor:"pointer",fontSize:11}}>🗑️</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <EventForm
                key={editEvent!==null?"e"+editEvent:"new"}
                initial={editEvent!==null?(events[selectedKey]||[])[editEvent]:null}
                currentUser={currentUser}
                onSave={ev=>{addOrUpdateEvent(ev);}}
                onCancel={()=>setEditEvent(null)}
                isEdit={editEvent!==null}
              />
            </>)}

            {modalTab==="tasks"&&(
              <TaskPanel tasks={selectedTasks} currentUser={currentUser}
                onAdd={t=>addTask(selectedKey,t,currentUser)}
                onToggle={i=>toggleTask(selectedKey,i)}
                onDelete={i=>deleteTask(selectedKey,i)}
              />
            )}

            {modalTab==="meds"&&(
              <MedsDayPanel meds={meds} medLogs={medLogs} date={selectedKey} onToggle={toggleMedLog} filterUser={filterUser}/>
            )}
          </div>
        </div>
      )}

      {showBdManager&&<BirthdayManager birthdays={birthdays} onSave={nb=>{save(events,nb);}} onClose={()=>setShowBdManager(false)}/>}
      {showMedManager&&<MedManager meds={meds} onSave={nm=>{save(events,birthdays,tasks,nm);}} onClose={()=>setShowMedManager(false)}/>}
    </div>
  );
}

// ─── SHOPPING LIST ────────────────────────────────────────────────────────────
function ShoppingList({items,currentUser,onAdd,onToggle,onDelete,onDeleteDone,onDeleteAll}){
  const [name,setName]=useState("");
  const [qty,setQty]=useState("");
  const doneItems=items.filter(i=>i.done);
  const todoItems=items.filter(i=>!i.done);

  function handleAdd(){
    if(!name.trim()) return;
    onAdd(name,qty,currentUser);
    setName("");setQty("");
  }

  return(
    <div>
      {/* Header */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
        <div style={{fontWeight:"bold",fontSize:15,color:"#2d2d3a"}}>🛒 Liste de courses</div>
        <div style={{display:"flex",gap:6}}>
          {doneItems.length>0&&(
            <button onClick={onDeleteDone}
              style={{border:"none",background:"#fff0e0",borderRadius:9,padding:"5px 10px",cursor:"pointer",fontSize:11,color:"#e67e22",fontWeight:"bold"}}>
              🗑️ Achetés ({doneItems.length})
            </button>
          )}
          {items.length>0&&(
            <button onClick={onDeleteAll}
              style={{border:"none",background:"#ffe0e5",borderRadius:9,padding:"5px 10px",cursor:"pointer",fontSize:11,color:"#c84b6a",fontWeight:"bold"}}>
              🗑️ Tout
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {items.length>0&&(
        <div style={{marginBottom:14}}>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"#aaa",marginBottom:4}}>
            <span>{doneItems.length} / {items.length} achetés</span>
            <span>{Math.round(doneItems.length/items.length*100)}%</span>
          </div>
          <div style={{height:6,background:"#f0f0f0",borderRadius:99,overflow:"hidden"}}>
            <div style={{height:"100%",width:`${doneItems.length/items.length*100}%`,background:"linear-gradient(90deg,#4caf87,#2ecc71)",borderRadius:99,transition:"width 0.4s"}}/>
          </div>
        </div>
      )}

      {/* Empty state */}
      {items.length===0&&(
        <div style={{textAlign:"center",color:"#ccc",fontSize:14,marginTop:30,marginBottom:20}}>
          <div style={{fontSize:40,marginBottom:8}}>🛒</div>
          La liste est vide !
        </div>
      )}

      {/* Items à acheter */}
      {todoItems.length>0&&(
        <div style={{marginBottom:10}}>
          <div style={{fontSize:11,color:"#888",fontWeight:"bold",marginBottom:6,textTransform:"uppercase",letterSpacing:1}}>À acheter</div>
          {todoItems.map(item=>{
            const u=USERS[item.user];
            return(
              <div key={item.id} style={{display:"flex",alignItems:"center",gap:10,background:"white",borderRadius:13,padding:"11px 13px",marginBottom:7,boxShadow:"0 1px 6px #0001",borderLeft:`4px solid ${u?.color||"#ddd"}`}}>
                <button onClick={()=>onToggle(item.id)} style={{border:"2px solid #ddd",background:"none",borderRadius:"50%",width:24,height:24,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,flexShrink:0}}>
                  &nbsp;
                </button>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,fontWeight:"500",color:"#2d2d3a"}}>{item.name}</div>
                  {item.qty&&<div style={{fontSize:11,color:"#aaa"}}>{item.qty}</div>}
                </div>
                <span style={{fontSize:13}}>{u?.emoji}</span>
                <button onClick={()=>onDelete(item.id)} style={{border:"none",background:"none",color:"#ddd",fontSize:16,cursor:"pointer",padding:"0 2px"}}>✕</button>
              </div>
            );
          })}
        </div>
      )}

      {/* Items achetés */}
      {doneItems.length>0&&(
        <div style={{marginBottom:14}}>
          <div style={{fontSize:11,color:"#4caf87",fontWeight:"bold",marginBottom:6,textTransform:"uppercase",letterSpacing:1}}>✓ Achetés</div>
          {doneItems.map(item=>{
            const u=USERS[item.user];
            return(
              <div key={item.id} style={{display:"flex",alignItems:"center",gap:10,background:"#f5fdf8",borderRadius:13,padding:"11px 13px",marginBottom:7,opacity:0.7,borderLeft:"4px solid #4caf87"}}>
                <button onClick={()=>onToggle(item.id)} style={{border:"2px solid #4caf87",background:"#4caf87",borderRadius:"50%",width:24,height:24,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:"white",flexShrink:0}}>✓</button>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,color:"#aaa",textDecoration:"line-through"}}>{item.name}</div>
                  {item.qty&&<div style={{fontSize:11,color:"#ccc"}}>{item.qty}</div>}
                </div>
                <span style={{fontSize:13}}>{u?.emoji}</span>
                <button onClick={()=>onDelete(item.id)} style={{border:"none",background:"none",color:"#ddd",fontSize:16,cursor:"pointer",padding:"0 2px"}}>✕</button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add form */}
      <div style={{background:"#f9f0f4",borderRadius:14,padding:12,marginTop:4}}>
        <div style={{fontWeight:"bold",color:"#c84b6a",fontSize:12,marginBottom:8}}>➕ Ajouter un article</div>
        <div style={{display:"flex",gap:7,marginBottom:7}}>
          <input value={name} onChange={e=>setName(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter"&&name.trim()) handleAdd();}}
            placeholder="Article *"
            style={{flex:2,border:"1.5px solid #eee",borderRadius:9,padding:"8px 11px",fontSize:13,outline:"none",fontFamily:"Georgia,serif"}}/>
          <input value={qty} onChange={e=>setQty(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter"&&name.trim()) handleAdd();}}
            placeholder="Quantité"
            style={{flex:1,border:"1.5px solid #eee",borderRadius:9,padding:"8px 8px",fontSize:13,outline:"none",fontFamily:"Georgia,serif"}}/>
        </div>
        <button onClick={handleAdd} disabled={!name.trim()}
          style={{width:"100%",border:"none",borderRadius:11,padding:"9px 0",background:name.trim()?"linear-gradient(135deg,#e8627a,#c84b6a)":"#eee",color:name.trim()?"white":"#bbb",fontSize:13,fontWeight:"bold",cursor:name.trim()?"pointer":"default"}}>
          ➕ Ajouter
        </button>
      </div>
    </div>
  );
}

// ─── EVENT FORM ───────────────────────────────────────────────────────────────
function EventForm({initial,currentUser,onSave,onCancel,isEdit}){
  const [title,setTitle]=useState(initial?.title||"");
  const [time,setTime]=useState(initial?.time||"");
  const [note,setNote]=useState(initial?.note||"");
  const [category,setCategory]=useState(initial?.category||"autre");
  const [user,setUser]=useState(initial?.user||currentUser);
  const [recurrence,setRecurrence]=useState(initial?.recurrence||"none");
  const [reminder,setReminder]=useState(initial?.reminder||"none");

  const inp={width:"100%",border:"1.5px solid #eee",borderRadius:9,padding:"8px 11px",fontSize:13,marginBottom:7,boxSizing:"border-box",outline:"none",fontFamily:"Georgia,serif",background:"white"};

  return(
    <div style={{marginTop:12,background:"#f9f0f4",borderRadius:14,padding:12}}>
      <div style={{fontWeight:"bold",color:"#c84b6a",marginBottom:8,fontSize:13}}>{isEdit?"✏️ Modifier":"➕ Ajouter un événement"}</div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4,marginBottom:8}}>
        {FAMILY_MEMBERS.map(id=>{const u=USERS[id];return(
          <button key={id} onClick={()=>setUser(id)}
            style={{border:`2px solid ${user===id?u.color:"#ddd"}`,borderRadius:9,padding:"4px 0",background:user===id?u.color+"18":"white",color:user===id?u.color:"#999",cursor:"pointer",fontSize:11,fontWeight:user===id?"bold":"normal"}}>
            {u.emoji} {u.name}
          </button>
        );})}
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:8}}>
        {CATEGORIES.map(c=>(
          <button key={c.id} onClick={()=>setCategory(c.id)}
            style={{border:`2px solid ${category===c.id?"#c84b6a":"#eee"}`,borderRadius:8,padding:"2px 7px",background:category===c.id?"#fde8ed":"white",cursor:"pointer",fontSize:10,color:category===c.id?"#c84b6a":"#888"}}>
            {c.icon} {c.label}
          </button>
        ))}
      </div>
      <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Titre *" style={inp}/>
      <input type="time" value={time} onChange={e=>setTime(e.target.value)} style={inp}/>
      <input value={note} onChange={e=>setNote(e.target.value)} placeholder="Note (optionnel)" style={inp}/>
      <div style={{marginBottom:7}}>
        <div style={{fontSize:11,color:"#888",marginBottom:4}}>🔔 Rappel</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:3}}>
          {REMINDER_OPTIONS.map(r=>(
            <button key={r.id} onClick={()=>setReminder(r.id)}
              style={{border:`2px solid ${reminder===r.id?"#6c8ef5":"#eee"}`,borderRadius:8,padding:"2px 8px",background:reminder===r.id?"#eef1ff":"white",cursor:"pointer",fontSize:10,color:reminder===r.id?"#6c8ef5":"#888"}}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div style={{marginBottom:10}}>
        <div style={{fontSize:11,color:"#888",marginBottom:4}}>🔁 Répéter</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:3}}>
          {RECURRENCE_OPTIONS.map(r=>(
            <button key={r.id} onClick={()=>setRecurrence(r.id)}
              style={{border:`2px solid ${recurrence===r.id?"#4caf87":"#eee"}`,borderRadius:8,padding:"2px 8px",background:recurrence===r.id?"#e8f8f2":"white",cursor:"pointer",fontSize:10,color:recurrence===r.id?"#4caf87":"#888"}}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div style={{display:"flex",gap:7}}>
        {isEdit&&<button onClick={onCancel} style={{flex:1,border:"1.5px solid #ddd",borderRadius:11,padding:9,background:"white",cursor:"pointer",fontSize:13,color:"#888"}}>Annuler</button>}
        <button onClick={()=>{if(!title.trim())return;onSave({title:title.trim(),time,note,category,user,recurrence,reminder});if(!isEdit){setTitle("");setTime("");setNote("");setCategory("autre");setRecurrence("none");setReminder("none");}}}
          disabled={!title.trim()}
          style={{flex:2,border:"none",borderRadius:11,padding:9,background:title.trim()?"linear-gradient(135deg,#e8627a,#c84b6a)":"#eee",color:title.trim()?"white":"#bbb",cursor:title.trim()?"pointer":"default",fontSize:13,fontWeight:"bold"}}>
          {isEdit?"✅ Enregistrer":"➕ Ajouter"}
        </button>
      </div>
    </div>
  );
}

// ─── TASK PANEL ───────────────────────────────────────────────────────────────
function TaskPanel({tasks,currentUser,onAdd,onToggle,onDelete}){
  const [text,setText]=useState("");
  return(
    <div>
      {!tasks.length&&<div style={{textAlign:"center",color:"#ccc",fontSize:13,margin:"8px 0 12px"}}>Aucune tâche pour ce jour 📝</div>}
      {tasks.map((t,i)=>(
        <div key={i} style={{display:"flex",alignItems:"center",gap:8,background:"#f9f9f9",borderRadius:11,padding:"9px 11px",marginBottom:7,opacity:t.done?0.55:1}}>
          <button onClick={()=>onToggle(i)} style={{border:"none",background:"none",fontSize:19,cursor:"pointer",flexShrink:0}}>{t.done?"✅":"⬜"}</button>
          <span style={{flex:1,fontSize:13,textDecoration:t.done?"line-through":"none"}}>{t.text}</span>
          <span>{USERS[t.user]?.emoji}</span>
          <button onClick={()=>onDelete(i)} style={{border:"none",background:"none",color:"#ddd",fontSize:15,cursor:"pointer"}}>✕</button>
        </div>
      ))}
      <div style={{display:"flex",gap:7,marginTop:8}}>
        <input value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&text.trim()){onAdd(text.trim());setText("");}}} placeholder="Nouvelle tâche…"
          style={{flex:1,border:"1.5px solid #eee",borderRadius:9,padding:"8px 11px",fontSize:13,outline:"none",fontFamily:"Georgia,serif"}}/>
        <button onClick={()=>{if(text.trim()){onAdd(text.trim());setText("");}}} style={{border:"none",borderRadius:9,padding:"0 14px",background:"linear-gradient(135deg,#e8627a,#c84b6a)",color:"white",fontSize:19,cursor:"pointer"}}>+</button>
      </div>
    </div>
  );
}

// ─── MEDS DASHBOARD ───────────────────────────────────────────────────────────
function MedsDashboard({meds,medLogs,filterUser,onToggle,onManage}){
  const todayStr=toKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
  const visible=filterUser==="all"?meds:meds.filter(m=>m.user===filterUser);
  if(!visible.length) return(
    <div style={{textAlign:"center",marginTop:40}}>
      <div style={{fontSize:40,marginBottom:10}}>💊</div>
      <div style={{color:"#bbb",fontSize:14,marginBottom:16}}>Aucun médicament enregistré</div>
      <button onClick={onManage} style={{border:"none",borderRadius:12,padding:"10px 20px",background:"linear-gradient(135deg,#e8627a,#c84b6a)",color:"white",fontSize:14,cursor:"pointer"}}>+ Ajouter un médicament</button>
    </div>
  );
  return(
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
        <div style={{fontWeight:"bold",fontSize:15,color:"#2d2d3a"}}>Traitements en cours</div>
        <button onClick={onManage} style={{border:"none",background:"#f0f0f0",borderRadius:10,padding:"6px 10px",cursor:"pointer",fontSize:12}}>⚙️ Gérer</button>
      </div>
      {visible.map(med=>{
        const u=USERS[med.user];
        const todayLog=medLogs[todayStr]?.[med.id]||[];
        const allTaken=med.times.length>0&&med.times.every(t=>todayLog.includes(t));
        return(
          <div key={med.id} style={{background:"white",borderRadius:14,padding:"12px 14px",marginBottom:10,boxShadow:"0 2px 8px #0001",borderLeft:`4px solid ${u?.color||"#ddd"}`}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
              <span style={{fontSize:20}}>💊</span>
              <div style={{flex:1}}>
                <div style={{fontWeight:"bold",fontSize:14}}>{med.name}</div>
                <div style={{fontSize:11,color:"#aaa"}}>{u?.emoji} {u?.name} · {med.dose} · {med.frequency}</div>
              </div>
              {allTaken&&<span style={{fontSize:16}}>✅</span>}
            </div>
            {med.times.length>0&&(
              <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                {med.times.map(t=>{
                  const taken=todayLog.includes(t);
                  return(
                    <button key={t} onClick={()=>onToggle(todayStr,med.id,t)}
                      style={{border:`2px solid ${taken?"#4caf87":"#eee"}`,borderRadius:10,padding:"5px 12px",background:taken?"#e8f8f2":"#f9f9f9",cursor:"pointer",fontSize:12,color:taken?"#4caf87":"#888",fontWeight:taken?"bold":"normal"}}>
                      {taken?"✓ ":""}{t}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MedsDayPanel({meds,medLogs,date,onToggle,filterUser}){
  const visible=filterUser==="all"?meds:meds.filter(m=>m.user===filterUser);
  if(!visible.length) return <div style={{textAlign:"center",color:"#ccc",fontSize:13,marginTop:16}}>Aucun médicament enregistré 💊</div>;
  return(
    <div>
      {visible.map(med=>{
        const u=USERS[med.user];
        const dayLog=medLogs[date]?.[med.id]||[];
        return(
          <div key={med.id} style={{background:"#f9f9f9",borderRadius:12,padding:"10px 12px",marginBottom:8,borderLeft:`4px solid ${u?.color||"#ddd"}`}}>
            <div style={{fontWeight:"bold",fontSize:13,marginBottom:5}}>{med.name} <span style={{fontSize:11,color:"#aaa",fontWeight:"normal"}}>· {med.dose}</span></div>
            <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
              {(med.times.length?med.times:["Pris"]).map(t=>{
                const taken=dayLog.includes(t);
                return(
                  <button key={t} onClick={()=>onToggle(date,med.id,t)}
                    style={{border:`2px solid ${taken?"#4caf87":"#eee"}`,borderRadius:9,padding:"4px 10px",background:taken?"#e8f8f2":"white",cursor:"pointer",fontSize:12,color:taken?"#4caf87":"#888"}}>
                    {taken?"✅ ":"⬜ "}{t}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── MED MANAGER ──────────────────────────────────────────────────────────────
function MedManager({meds,onSave,onClose}){
  const [list,setList]=useState([...meds]);
  const [name,setName]=useState("");
  const [user,setUser]=useState("A");
  const [dose,setDose]=useState("");
  const [freq,setFreq]=useState("");
  const [times,setTimes]=useState([""]);

  const inp={width:"100%",border:"1.5px solid #eee",borderRadius:9,padding:"8px 11px",fontSize:13,marginBottom:7,boxSizing:"border-box",outline:"none",fontFamily:"Georgia,serif"};

  function addMed(){
    if(!name.trim()) return;
    setList(l=>[...l,{id:Date.now(),name:name.trim(),user,dose:dose.trim(),frequency:freq.trim(),times:times.filter(t=>t.trim())}]);
    setName("");setDose("");setFreq("");setTimes([""]);
  }

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:200,display:"flex",alignItems:"flex-end"}} onClick={onClose}>
      <div style={{background:"white",borderRadius:"22px 22px 0 0",width:"100%",maxWidth:430,margin:"0 auto",padding:"16px 14px 30px",maxHeight:"82vh",overflowY:"auto"}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
          <span style={{fontWeight:"bold",fontSize:16}}>💊 Médicaments</span>
          <button onClick={onClose} style={{border:"none",background:"#f0f0f0",borderRadius:50,width:30,height:30,fontSize:16,cursor:"pointer"}}>✕</button>
        </div>
        {list.map((m,i)=>{
          const u=USERS[m.user];
          return(
            <div key={m.id} style={{background:"#f0f8ff",borderRadius:12,padding:"10px 12px",marginBottom:7,display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:18}}>💊</span>
              <div style={{flex:1}}>
                <div style={{fontWeight:"bold",fontSize:13}}>{m.name}</div>
                <div style={{fontSize:11,color:"#aaa"}}>{u?.emoji} {u?.name} · {m.dose} · {m.frequency}</div>
                {m.times.length>0&&<div style={{fontSize:10,color:"#bbb"}}>⏰ {m.times.join(", ")}</div>}
              </div>
              <button onClick={()=>setList(l=>l.filter((_,j)=>j!==i))} style={{border:"none",background:"none",color:"#ddd",fontSize:16,cursor:"pointer"}}>✕</button>
            </div>
          );
        })}
        <div style={{background:"#f0f8ff",borderRadius:14,padding:12,marginTop:8}}>
          <div style={{fontWeight:"bold",color:"#6c8ef5",marginBottom:8,fontSize:12}}>➕ Ajouter un médicament</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4,marginBottom:7}}>
            {FAMILY_MEMBERS.map(id=>{const u=USERS[id];return(
              <button key={id} onClick={()=>setUser(id)}
                style={{border:`2px solid ${user===id?u.color:"#ddd"}`,borderRadius:9,padding:"4px 0",background:user===id?u.color+"18":"white",color:user===id?u.color:"#999",cursor:"pointer",fontSize:11,fontWeight:user===id?"bold":"normal"}}>
                {u.emoji} {u.name}
              </button>
            );})}
          </div>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Nom du médicament *" style={inp}/>
          <input value={dose} onChange={e=>setDose(e.target.value)} placeholder="Dosage (ex: 500mg)" style={inp}/>
          <input value={freq} onChange={e=>setFreq(e.target.value)} placeholder="Fréquence (ex: 2×/jour)" style={inp}/>
          <div style={{fontSize:11,color:"#888",marginBottom:4}}>⏰ Horaires de prise</div>
          {times.map((t,i)=>(
            <div key={i} style={{display:"flex",gap:5,marginBottom:5}}>
              <input type="time" value={t} onChange={e=>{const nt=[...times];nt[i]=e.target.value;setTimes(nt);}}
                style={{flex:1,border:"1.5px solid #eee",borderRadius:9,padding:"7px 10px",fontSize:13,outline:"none"}}/>
              {times.length>1&&<button onClick={()=>setTimes(ts=>ts.filter((_,j)=>j!==i))} style={{border:"none",background:"none",color:"#ddd",fontSize:16,cursor:"pointer"}}>✕</button>}
            </div>
          ))}
          <button onClick={()=>setTimes(t=>[...t,""])} style={{border:"1.5px dashed #ddd",background:"none",borderRadius:9,padding:"5px 12px",cursor:"pointer",fontSize:12,color:"#aaa",marginBottom:8}}>+ Ajouter un horaire</button>
          <button onClick={addMed} disabled={!name.trim()}
            style={{width:"100%",border:"none",borderRadius:11,padding:9,background:name.trim()?"linear-gradient(135deg,#6c8ef5,#9b59b6)":"#eee",color:name.trim()?"white":"#bbb",fontSize:13,fontWeight:"bold",cursor:"pointer"}}>
            ➕ Ajouter
          </button>
        </div>
        <button onClick={()=>{onSave(list);onClose();}}
          style={{width:"100%",border:"none",borderRadius:11,padding:10,background:"linear-gradient(135deg,#e8627a,#c84b6a)",color:"white",fontSize:13,fontWeight:"bold",cursor:"pointer",marginTop:10}}>
          ✅ Enregistrer
        </button>
      </div>
    </div>
  );
}

// ─── BIRTHDAY MANAGER ─────────────────────────────────────────────────────────
function BirthdayManager({birthdays,onSave,onClose}){
  const [list,setList]=useState([...birthdays]);
  const [name,setName]=useState("");
  const [bMonth,setBMonth]=useState("");
  const [bDay,setBDay]=useState("");
  const [bdYear,setBdYear]=useState("");
  const inp={width:"100%",border:"1.5px solid #eee",borderRadius:9,padding:"8px 11px",fontSize:13,marginBottom:7,boxSizing:"border-box",outline:"none",fontFamily:"Georgia,serif"};
  function add(){
    if(!name.trim()||!bMonth||!bDay) return;
    setList(l=>[...l,{name:name.trim(),date:`${String(bMonth).padStart(2,"0")}-${String(bDay).padStart(2,"0")}`,year:bdYear?parseInt(bdYear):null,id:Date.now()}]);
    setName("");setBMonth("");setBDay("");setBdYear("");
  }
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:200,display:"flex",alignItems:"flex-end"}} onClick={onClose}>
      <div style={{background:"white",borderRadius:"22px 22px 0 0",width:"100%",maxWidth:430,margin:"0 auto",padding:"16px 14px 30px",maxHeight:"78vh",overflowY:"auto"}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
          <span style={{fontWeight:"bold",fontSize:16}}>🎂 Anniversaires</span>
          <button onClick={onClose} style={{border:"none",background:"#f0f0f0",borderRadius:50,width:30,height:30,fontSize:16,cursor:"pointer"}}>✕</button>
        </div>
        {!list.length&&<div style={{textAlign:"center",color:"#ccc",fontSize:13,marginBottom:10}}>Aucun anniversaire</div>}
        {list.map((b,i)=>(
          <div key={b.id||i} style={{display:"flex",alignItems:"center",gap:8,background:"#fff8e1",borderRadius:11,padding:"9px 11px",marginBottom:7}}>
            <span style={{fontSize:17}}>🎂</span>
            <div style={{flex:1}}>
              <div style={{fontWeight:"bold",fontSize:13}}>{b.name}</div>
              <div style={{fontSize:11,color:"#aaa"}}>{b.date?.split("-").reverse().join("/")} {b.year&&`· né(e) en ${b.year}`}</div>
            </div>
            <button onClick={()=>setList(l=>l.filter((_,j)=>j!==i))} style={{border:"none",background:"none",color:"#ddd",fontSize:15,cursor:"pointer"}}>✕</button>
          </div>
        ))}
        <div style={{background:"#fff8e1",borderRadius:14,padding:12,marginTop:6}}>
          <div style={{fontWeight:"bold",color:"#f5a623",marginBottom:7,fontSize:12}}>➕ Ajouter</div>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Prénom *" style={inp}/>
          <div style={{display:"flex",gap:6,marginBottom:7}}>
            <input type="number" value={bMonth} onChange={e=>setBMonth(e.target.value)} placeholder="Mois *" min="1" max="12" style={{flex:1,border:"1.5px solid #eee",borderRadius:9,padding:"8px 10px",fontSize:13,outline:"none"}}/>
            <input type="number" value={bDay} onChange={e=>setBDay(e.target.value)} placeholder="Jour *" min="1" max="31" style={{flex:1,border:"1.5px solid #eee",borderRadius:9,padding:"8px 10px",fontSize:13,outline:"none"}}/>
          </div>
          <input type="number" value={bdYear} onChange={e=>setBdYear(e.target.value)} placeholder="Année de naissance (optionnel)" style={inp}/>
          <button onClick={add} disabled={!name.trim()||!bMonth||!bDay}
            style={{width:"100%",border:"none",borderRadius:11,padding:9,background:name.trim()&&bMonth&&bDay?"linear-gradient(135deg,#f5a623,#e8627a)":"#eee",color:name.trim()&&bMonth&&bDay?"white":"#bbb",fontSize:13,fontWeight:"bold",cursor:"pointer"}}>
            ➕ Ajouter
          </button>
        </div>
        <button onClick={()=>{onSave(list);onClose();}}
          style={{width:"100%",border:"none",borderRadius:11,padding:10,background:"linear-gradient(135deg,#e8627a,#c84b6a)",color:"white",fontSize:13,fontWeight:"bold",cursor:"pointer",marginTop:10}}>
          ✅ Enregistrer
        </button>
      </div>
    </div>
  );
}
