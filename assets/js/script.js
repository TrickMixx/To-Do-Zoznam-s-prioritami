(function(){
    "use strict";
   
    /* ============ Stav + úložisko ============ */
    const STORE_KEY = "zenith.tasks.v1";
    let memFallback = [];           // fallback ak localStorage nie je dostupný (napr. v náhľade)
    let storageOK = true;
   
    function load(){
      try{
        const raw = localStorage.getItem(STORE_KEY);
        return raw ? JSON.parse(raw) : [];
      }catch(e){ storageOK = false; return memFallback; }
    }
    function save(){
      if(storageOK){
        try{ localStorage.setItem(STORE_KEY, JSON.stringify(tasks)); return; }
        catch(e){ storageOK = false; }
      }
      memFallback = tasks;          // udrží dáta aspoň počas relácie
    }
   
    let tasks = load();
    let view = "inbox";             // inbox | dnes | nadchadzajuce | dokoncene
    let filter = "all";             // all | active | done
    let newPrio = "med";            // priorita pre novú úlohu
    let newDue = "";                // dátum pre novú úlohu (YYYY-MM-DD) alebo ""
   
    /* ============ Pomocné ============ */
    const PRIO = {
      low:  { label:"Nízka",   cls:"low",  color:"var(--p-low)"  },
      med:  { label:"Stredná", cls:"med",  color:"var(--p-med)"  },
      high: { label:"Vysoká",  cls:"high", color:"var(--p-high)" }
    };
    const PRIO_ORDER = { high:0, med:1, low:2 };
   
    const $ = (s) => document.querySelector(s);
   
    function todayStr(){
      const d = new Date(); d.setHours(0,0,0,0);
      return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    }
    function dayOf(s){ return s ? s.slice(0,10) : ""; }
   
    // Slovenské skloňovanie: "Zostáva 1 úloha", "Zostávajú 2 úlohy", "Zostáva 5 úloh"
    function counterText(n){
      let verb = "Zostáva", noun = "úloh";
      if(n === 1){ noun = "úloha"; }
      else if(n >= 2 && n <= 4){ verb = "Zostávajú"; noun = "úlohy"; }
      return verb + " " + n + " " + noun;
    }
   
    function fmtDue(s){
      const t = todayStr();
      const today = new Date(t+"T00:00:00");
      const d = new Date(s+"T00:00:00");
      const diff = Math.round((d - today) / 86400000);
      if(diff === 0) return "Dnes";
      if(diff === 1) return "Zajtra";
      if(diff === -1) return "Včera";
      return d.toLocaleDateString("sk-SK", { day:"numeric", month:"short" });
    }
    function isOverdue(t){ return t.due && !t.completed && dayOf(t.due) < todayStr(); }
   
    /* ============ Výber úloh pre aktuálny pohľad ============ */
    function baseSet(){
      const t = todayStr();
      switch(view){
        case "dnes":          return tasks.filter(x => x.due && dayOf(x.due) <= t);   // dnes + po termíne
        case "nadchadzajuce": return tasks.filter(x => x.due && dayOf(x.due) > t);
        case "dokoncene":     return tasks.filter(x => x.completed);
        default:              return tasks.slice();                                    // inbox = všetko
      }
    }
    function visibleSet(){
      let arr = baseSet();
      if(filter === "active") arr = arr.filter(x => !x.completed);
      else if(filter === "done") arr = arr.filter(x => x.completed);
      // zoradenie: nedokončené hore, potom podľa priority, potom najnovšie
      arr.sort((a,b) => {
        if(a.completed !== b.completed) return a.completed ? 1 : -1;
        if(PRIO_ORDER[a.priority] !== PRIO_ORDER[b.priority]) return PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority];
        return b.createdAt - a.createdAt;
      });
      return arr;
    }
   
    const VIEW_TITLE = { inbox:"Moje úlohy", dnes:"Dnes", nadchadzajuce:"Nadchádzajúce", dokoncene:"Dokončené" };
   
    /* ============ Render ============ */
    function render(){
      // počítadlá v bočnom paneli (aktívne úlohy)
      const t = todayStr();
      const counts = {
        inbox:          tasks.filter(x => !x.completed).length,
        dnes:           tasks.filter(x => x.due && dayOf(x.due) <= t && !x.completed).length,
        nadchadzajuce:  tasks.filter(x => x.due && dayOf(x.due) > t && !x.completed).length,
        dokoncene:      tasks.filter(x => x.completed).length
      };
      document.querySelectorAll(".nav-count").forEach(el=>{
        const n = counts[el.dataset.count] || 0;
        el.textContent = n; el.style.display = n ? "flex" : "none";
      });
   
      // hlavička
      $("#viewTitle").textContent = VIEW_TITLE[view];
      const activeInView = baseSet().filter(x => !x.completed).length;
      $("#viewSub").textContent = counterText(activeInView);
   
      // zoznam
      const wrap = $("#listWrap");
      const items = visibleSet();
      wrap.innerHTML = "";
   
      if(items.length === 0){
        wrap.appendChild(emptyState());
        syncClearBtn();
        return;
      }
   
      items.forEach(task=>{
        const p = PRIO[task.priority] || PRIO.med;
        const row = document.createElement("div");
        row.className = "task" + (task.completed ? " done" : "");
        row.dataset.id = task.id;
   
        let dueHtml = "";
        if(task.due){
          dueHtml = '<span class="due'+(isOverdue(task)?' overdue':'')+'">'
            + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'
            + fmtDue(task.due) + '</span>';
        }
   
        row.innerHTML =
          '<button class="check" aria-label="Prepnúť stav">'
          +   '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
          + '</button>'
          + '<div class="task-body">'
          +   '<span class="task-text"></span>'
          +   '<div class="task-meta">'
          +     '<span class="tag '+p.cls+'"><span class="dot"></span>'+p.label+'</span>'
          +     dueHtml
          +   '</div>'
          + '</div>'
          + '<button class="task-del" aria-label="Zmazať">'
          +   '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/></svg>'
          + '</button>';
   
        row.querySelector(".task-text").textContent = task.text;   // bezpečné vloženie textu
        row.querySelector(".check").addEventListener("click", () => toggle(task.id));
        row.querySelector(".task-del").addEventListener("click", () => remove(task.id, row));
        wrap.appendChild(row);
      });
   
      syncClearBtn();
    }
   
    function emptyState(){
      const msgs = {
        inbox:         ["Žiadne úlohy", "Pridajte svoju prvú úlohu a začnite organizovať svoj deň."],
        dnes:          ["Na dnes nič", "Žiadne úlohy s termínom na dnes. Užite si voľno."],
        nadchadzajuce: ["Žiadne nadchádzajúce", "Úlohy s budúcim termínom sa zobrazia tu."],
        dokoncene:     ["Zatiaľ nič hotové", "Dokončené úlohy nájdete na tomto mieste."]
      };
      const [h, p] = filter === "active" ? ["Žiadne aktívne úlohy","Všetko máte hotové. Skvelá práca!"]
                   : filter === "done"   ? ["Žiadne hotové úlohy","Tu sa objavia úlohy, ktoré odškrtnete."]
                   : msgs[view];
      const el = document.createElement("div");
      el.className = "empty";
      el.innerHTML =
        '<div class="em-ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 12H3M16 6H3M21 18H3"/><circle cx="18" cy="9" r="3"/></svg></div>'
        + '<h3></h3><p></p>';
      el.querySelector("h3").textContent = h;
      el.querySelector("p").textContent = p;
      return el;
    }
   
    function syncClearBtn(){
      const has = tasks.some(x => x.completed);
      $("#clearDone").disabled = !has;
    }
   
    /* ============ Akcie ============ */
    function addTask(){
      const input = $("#taskInput");
      const text = input.value.trim();
      if(!text) { input.focus(); return; }
      tasks.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2,6),
        text,
        priority: newPrio,
        completed: false,
        due: newDue || null,
        createdAt: Date.now()
      });
      save();
      // reset vstupu (prioritu necháme, dátum vyčistíme)
      input.value = "";
      setDue("");
      input.focus();
      render();
    }
   
    function toggle(id){
      const t = tasks.find(x => x.id === id);
      if(t){ t.completed = !t.completed; save(); render(); }
    }
   
    function remove(id, row){
      if(row){
        row.classList.add("removing");
        setTimeout(()=>{ tasks = tasks.filter(x => x.id !== id); save(); render(); }, 220);
      } else {
        tasks = tasks.filter(x => x.id !== id); save(); render();
      }
    }
   
    function clearCompleted(){
      if(!tasks.some(x => x.completed)) return;
      const rows = document.querySelectorAll(".task.done");
      rows.forEach(r => r.classList.add("removing"));
      setTimeout(()=>{ tasks = tasks.filter(x => !x.completed); save(); render(); }, 220);
    }
   
    /* ============ Priorita (dropdown) ============ */
    function setPrio(p){
      newPrio = p;
      const info = PRIO[p];
      $("#prioLabel").textContent = info.label;
      $("#prioDot").style.background = info.color;
      document.querySelectorAll(".prio-opt").forEach(o => o.classList.toggle("sel", o.dataset.p === p));
    }
    function setPrioMenu(open){ $("#prio").classList.toggle("open", open); }
   
    $("#prioTrigger").addEventListener("click", (e)=>{ e.stopPropagation(); setPrioMenu(!$("#prio").classList.contains("open")); });
    document.querySelectorAll(".prio-opt").forEach(opt=>{
      opt.addEventListener("click", ()=>{ setPrio(opt.dataset.p); setPrioMenu(false); });
    });
    document.addEventListener("click", ()=> setPrioMenu(false));
   
    /* ============ Dátum ============ */
    function setDue(v){
      newDue = v || "";
      const pill = $("#datePill");
      if(newDue){
        $("#dateLabel").textContent = fmtDue(newDue);
        pill.classList.add("has-date");
      } else {
        $("#dateLabel").textContent = "Dátum";
        pill.classList.remove("has-date");
      }
    }
    $("#datePill").addEventListener("click", ()=>{
      const native = $("#dateNative");
      native.value = newDue || "";
      if(typeof native.showPicker === "function"){ native.showPicker(); }
      else { native.focus(); native.click(); }
    });
    $("#dateNative").addEventListener("change", (e)=> setDue(e.target.value));
   
    /* ============ Navigácia + filtre ============ */
    $("#nav").addEventListener("click", (e)=>{
      const btn = e.target.closest(".nav-item");
      if(!btn) return;
      view = btn.dataset.view;
      document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b === btn));
      // pri pohľade "Dokončené" automaticky ukáž hotové
      if(view === "dokoncene") setFilter("done");
      else if(filter === "done") setFilter("all");
      else render();
    });
   
    function setFilter(f){
      filter = f;
      document.querySelectorAll(".filter-pill").forEach(b => b.classList.toggle("active", b.dataset.filter === f));
      render();
    }
    $("#filters").addEventListener("click", (e)=>{
      const btn = e.target.closest(".filter-pill");
      if(btn) setFilter(btn.dataset.filter);
    });
   
    /* ============ Naviazanie ovládačov ============ */
    $("#btnAdd").addEventListener("click", addTask);
    $("#taskInput").addEventListener("keydown", (e)=>{ if(e.key === "Enter") addTask(); });
    $("#clearDone").addEventListener("click", clearCompleted);
    $("#btnNew").addEventListener("click", ()=>{
      if(view === "dokoncene"){ view = "inbox"; document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active", b.dataset.view==="inbox")); }
      setFilter("all");
      $("#taskInput").focus();
    });
   
    /* ============ Štart ============ */
    setPrio(newPrio);
    setDue("");
    render();
  })();