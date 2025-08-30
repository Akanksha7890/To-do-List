  // ------- Storage Keys -------
    const STORE_KEY = "todo.tasks.v1";

    // ------- State -------
    /** @type {Array<{id:string,title:string,completed:boolean,priority:'low'|'medium'|'high', due?:string, created:number}>} */
    let tasks = [];
    let filter = "all";
    let query = "";

    // ------- Elements -------
    const listEl   = document.getElementById("list");
    const inputEl  = document.getElementById("taskInput");
    const prioEl   = document.getElementById("priority");
    const dueEl    = document.getElementById("due");
    const addBtn   = document.getElementById("addBtn");
    const errorEl  = document.getElementById("error");
    const countEl  = document.getElementById("count");
    const clearBtn = document.getElementById("clearDone");
    const chips    = [...document.querySelectorAll(".chip")];
    const searchEl = document.getElementById("search");
    const toastEl  = document.getElementById("toast");
    const exportBtn= document.getElementById("saveExport");
    const importBtn= document.getElementById("importBtn");
    const importFile= document.getElementById("importFile");

    // ------- Init -------
    load();
    render();

    // ------- Event Listeners -------
    addBtn.addEventListener("click", onAdd);
    inputEl.addEventListener("keydown", e => { if (e.key === "Enter") onAdd(); });
    chips.forEach(ch => ch.addEventListener("click", () => setFilter(ch.dataset.filter)));
    clearBtn.addEventListener("click", clearCompleted);
    searchEl.addEventListener("input", () => { query = searchEl.value.trim().toLowerCase(); render(); });
    exportBtn.addEventListener("click", exportJSON);
    importBtn.addEventListener("click", () => importFile.click());
    importFile.addEventListener("change", importJSON);

    // ------- Core Functions -------
    function onAdd(){
      const title = inputEl.value.trim();
      const priority = prioEl.value;
      const due = dueEl.value;

      // Validation
      if(!title){
        showError("Task cannot be empty.");
        return;
      }
      if(title.length > 200){
        showError("Please keep the task under 200 characters.");
        return;
      }

      const task = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()+Math.random()),
        title, completed:false, priority,
        due: due || undefined,
        created: Date.now()
      };
      tasks.push(task);
      save();
      render();
      inputEl.value = "";
      // keep last chosen priority and date as is (useful UX)
      showToast("Task added");
      inputEl.focus();
    }

    function toggle(id){
      const t = tasks.find(x => x.id === id);
      if(!t) return;
      t.completed = !t.completed;
      save(); render();
      showToast(t.completed ? "Marked completed" : "Marked active");
    }

    function remove(id){
      const t = tasks.find(x => x.id === id);
      if(!t) return;
      if(!confirm("Delete this task?")) return;
      tasks = tasks.filter(x => x.id !== id);
      save(); render();
      showToast("Task deleted");
    }

    function startInlineEdit(li, task){
      // Prevent multiple editors
      if(li.dataset.editing === "1") return;
      li.dataset.editing = "1";

      const titleEl = li.querySelector(".title");
      const old = task.title;
      const input = document.createElement("input");
      input.type = "text";
      input.value = old;
      input.className = "title";
      input.style.background = "#0b1220";
      input.style.border = "1px solid #2b3b57";
      input.style.padding = "8px";
      input.style.borderRadius = "8px";
      input.style.width = "100%";

      titleEl.replaceWith(input);
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);

      const done = (saveIt) => {
        if(saveIt){
          const v = input.value.trim();
          if(!v){ showToast("Title cannot be empty"); input.focus(); return; }
          task.title = v;
          save();
        }
        li.dataset.editing = "0";
        render();
      };

      input.addEventListener("keydown", e => {
        if(e.key === "Enter") done(true);
        if(e.key === "Escape") done(false);
      });
      input.addEventListener("blur", () => done(true));
    }

    function setFilter(f){
      filter = f;
      chips.forEach(ch => {
        const on = ch.dataset.filter === f;
        ch.classList.toggle("active", on);
        ch.setAttribute("aria-selected", String(on));
      });
      render();
    }

    function clearCompleted(){
      const had = tasks.some(t => t.completed);
      tasks = tasks.filter(t => !t.completed);
      save(); render();
      showToast(had ? "Cleared completed tasks" : "Nothing to clear");
    }

    function exportJSON(){
      const blob = new Blob([JSON.stringify(tasks,null,2)], {type:"application/json"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "todo-backup.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported JSON");
    }

    function importJSON(e){
      const file = e.target.files?.[0];
      if(!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try{
          const data = JSON.parse(reader.result);
          if(!Array.isArray(data)) throw new Error("Invalid file");
          // basic shape check
          const mapped = data.map(x => ({
            id: x.id || String(Date.now()+Math.random()),
            title: String(x.title ?? "").slice(0,200),
            completed: !!x.completed,
            priority: ["low","medium","high"].includes(x.priority) ? x.priority : "medium",
            due: x.due || undefined,
            created: Number(x.created) || Date.now()
          }));
          tasks = mapped;
          save(); render();
          showToast("Imported tasks");
        }catch(err){
          showError("Could not import file.");
        }
        importFile.value = "";
      };
      reader.readAsText(file);
    }

    // ------- Rendering -------
    function render(){
      // filter + search + sort (by completed, priority, due date, created)
      const prioRank = {high:0, medium:1, low:2};
      let view = tasks
        .filter(t => filter === "all" ? true : filter === "active" ? !t.completed : t.completed)
        .filter(t => !query || t.title.toLowerCase().includes(query));
      view.sort((a,b) => {
        if (a.completed !== b.completed) return a.completed - b.completed; // active first
        const pr = prioRank[a.priority] - prioRank[b.priority];
        if (pr) return pr;
        const ad = a.due ? new Date(a.due).getTime() : Infinity;
        const bd = b.due ? new Date(b.due).getTime() : Infinity;
        if (ad !== bd) return ad - bd;
        return a.created - b.created;
      });

      listEl.innerHTML = "";
      view.forEach(t => {
        const li = document.createElement("li");
        li.className = "item" + (t.completed ? " completed" : "");
        li.setAttribute("data-id", t.id);

        const left = document.createElement("div");
        left.className = "left";
        const cb = document.createElement("input");
        cb.type = "checkbox"; cb.checked = t.completed; cb.ariaLabel = "Mark completed";
        cb.addEventListener("change", () => toggle(t.id));
        left.appendChild(cb);

        const textWrap = document.createElement("div");
        const title = document.createElement("div");
        title.className = "title" + (t.completed ? " completed" : "");
        title.textContent = t.title;
        title.title = "Double-click to edit";
        title.addEventListener("dblclick", () => startInlineEdit(li, t));
        textWrap.appendChild(title);

        const meta = document.createElement("div");
        meta.className = "meta";
        const b = document.createElement("span");
        b.className = "badge " + (t.priority === "high" ? "prio-high" : t.priority === "medium" ? "prio-med" : "prio-low");
        b.textContent = `Priority: ${cap(t.priority)}`;
        meta.appendChild(b);
        if(t.due){
          const due = document.createElement("span");
          due.className = "badge";
          const overdue = new Date(t.due) < new Date() && !t.completed;
          due.textContent = "Due: " + formatDate(t.due) + (overdue ? " (overdue)" : "");
          if(overdue){ due.style.borderColor="rgba(255,107,107,.6)"; due.style.background="rgba(255,107,107,.1)"; }
          meta.appendChild(due);
        }
        textWrap.appendChild(meta);
        left.appendChild(textWrap);

        const actions = document.createElement("div");
        actions.className = "actions";
        const editBtn = document.createElement("button");
        editBtn.className = "icon-btn"; editBtn.textContent = "Edit";
        editBtn.title = "Edit task";
        editBtn.addEventListener("click", () => startInlineEdit(li, t));
        const delBtn = document.createElement("button");
        delBtn.className = "icon-btn btn-danger"; delBtn.textContent = "Delete";
        delBtn.title = "Delete task";
        delBtn.addEventListener("click", () => remove(t.id));
        actions.append(editBtn, delBtn);

        li.append(left, actions);
        listEl.appendChild(li);
      });

      // counts
      const total = tasks.length;
      const remaining = tasks.filter(t=>!t.completed).length;
      countEl.textContent = `${total} item${total!==1?'s':''} • ${remaining} remaining`;
    }

    // ------- Persistence -------
    function save(){
      localStorage.setItem(STORE_KEY, JSON.stringify(tasks));
    }
    function load(){
      try{
        const raw = localStorage.getItem(STORE_KEY);
        if(!raw) return;
        const data = JSON.parse(raw);
        if(Array.isArray(data)) tasks = data;
      }catch{ /* ignore */ }
    }

    // ------- UI Helpers -------
    let toastTimer;
    function showToast(msg){
      toastEl.textContent = msg;
      toastEl.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(()=> toastEl.classList.remove("show"), 1600);
    }
    function showError(msg){
      errorEl.textContent = msg;
      errorEl.style.display = "block";
      setTimeout(()=> errorEl.style.display = "none", 2000);
    }
    function cap(s){ return s[0].toUpperCase()+s.slice(1); }
    function formatDate(s){
      const d = new Date(s+"T00:00:00");
      return d.toLocaleDateString(undefined, {year:"numeric", month:"short", day:"2-digit"});
    }
 