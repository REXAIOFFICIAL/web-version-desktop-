// app.js - Static client-side implementation of REX AI behavior
// Notes: Stores brain in localStorage under key "rex_brain_v1"
// Replace or proxy API calls server-side for production security.

const BRAIN_KEY = "rex_brain_v1";
const CONFIG_KEY = "rex_config_v1";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function $(id){return document.getElementById(id)}

// --- state & utils
let state = {
  apiKey: "",
  model: "deepseek/deepseek-r1-0528-qwen3-8b:free",
  brain: {}
};

function loadState(){
  const cfg = localStorage.getItem(CONFIG_KEY);
  if(cfg){
    try{
      const parsed = JSON.parse(cfg);
      state.apiKey = parsed.apiKey || "";
      state.model = parsed.model || state.model;
    }catch(e){}
  }
  const brainRaw = localStorage.getItem(BRAIN_KEY);
  try{
    state.brain = brainRaw ? JSON.parse(brainRaw) : {};
  }catch(e){
    state.brain = {};
  }
}

function saveConfig(){
  localStorage.setItem(CONFIG_KEY, JSON.stringify({apiKey:state.apiKey, model:state.model}));
  renderStatus();
}

function saveBrain(){ localStorage.setItem(BRAIN_KEY, JSON.stringify(state.brain)); renderStatus(); }

function nowISO(){ return new Date().toISOString(); }

function cleanQuery(q){
  const patterns = [
    /^who is\s+/i, /^what is\s+/i, /^what are\s+/i, /^where is\s+/i, /^when is\s+/i, /^why is\s+/i, /^how is\s+/i,
    /^who are\s+/i, /^where are\s+/i, /^when are\s+/i, /^why are\s+/i, /^how are\s+/i,
    /^tell me about\s+/i, /^can you tell me\s+/i, /^do you know\s+/i, /^i want to know about\s+/i,
    /^search for\s+/i, /^find\s+/i, /^look up\s+/i, /^define\s+/i, /^what does\s+/i, /^how does\s+/i, /^what do\s+/i
  ];
  let c = q.trim().toLowerCase();
  for(const p of patterns) c = c.replace(p,"");
  return c.replace(/\s+/g," ").trim();
}

// --- UI rendering
function renderStatus(){
  $("statusModel").textContent = state.model;
  $("statusApi").textContent = state.apiKey ? "set" : "not set";
  $("statusBrain").textContent = Object.keys(state.brain).length;
}

function appendMessage(kind, text){
  const display = $("chatDisplay");
  const wrap = document.createElement("div");
  wrap.className = `msg ${kind}`;
  const who = document.createElement("span");
  who.className="who";
  who.textContent = kind === "bot" ? "REX AI:" : kind === "error" ? "ERROR:" : "You:";
  const body = document.createElement("div");
  body.className = "body";
  body.textContent = text;
  wrap.appendChild(who);
  wrap.appendChild(body);
  display.appendChild(wrap);
  display.scrollTop = display.scrollHeight;
}

// --- brain operations
function searchBrain(query){
  const cleaned = cleanQuery(query);
  if(!cleaned) return null;
  if(state.brain[cleaned]) return state.brain[cleaned];
  for(const k of Object.keys(state.brain)){
    if(k.includes(cleaned) || cleaned.includes(k)) return state.brain[k];
  }
  return null;
}

function storeInBrain(query, responseData){
  const cleaned = cleanQuery(query) || query.toLowerCase().trim();
  state.brain[cleaned] = {
    original_query: query,
    response: responseData.response || "",
    source: responseData.source || "OpenRouter",
    timestamp: responseData.timestamp || nowISO(),
    success: !!responseData.success
  };
  saveBrain();
}

// --- API call
async function askOpenRouter(query){
  if(!state.apiKey) return {success:false, error:`No API key set. Save your key in the config.`};
  const payload = {
    model: state.model,
    messages: [{role:"user", content: query}],
    max_tokens: 1000,
    temperature: 0.7
  };
  try{
    const resp = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {"Authorization": `Bearer ${state.apiKey}`, "Content-Type": "application/json"},
      body: JSON.stringify(payload)
    });
    if(!resp.ok){
      const text = await resp.text();
      return {success:false, error:`API Error ${resp.status}: ${text}`, source:"OpenRouter API"};
    }
    const data = await resp.json();
    const aiText = data.choices?.[0]?.message?.content || "";
    const usage = data.usage ? `(Tokens: ${data.usage.total_tokens || "N/A"})` : "";
    return {success:true, response: aiText, source:"GPT-4o via OpenRouter", timestamp: nowISO(), token_info: usage};
  }catch(e){
    return {success:false, error: `Error: ${e.message}`, source:"OpenRouter API"};
  }
}

// --- loading overlay
function showLoading(){ $("loading").classList.remove("hidden"); }
function hideLoading(){ $("loading").classList.add("hidden"); }

// --- modal helpers (history/manage)
function createModal(title, bodyElem, footerElem){
  const root = $("modalRoot");
  root.innerHTML = "";
  const container = document.createElement("div");
  container.className = "modal";
  const h = document.createElement("div");
  h.style.display="flex";h.style.justifyContent="space-between";h.style.alignItems="center";
  const t = document.createElement("div"); t.textContent = title; t.style.fontWeight=700;
  const closeBtn = document.createElement("button"); closeBtn.className="link-btn"; closeBtn.textContent="Close";
  closeBtn.onclick = ()=> root.innerHTML="";
  h.appendChild(t); h.appendChild(closeBtn);
  container.appendChild(h);
  const body = document.createElement("div"); body.className="modal-body"; body.appendChild(bodyElem);
  container.appendChild(body);
  if(footerElem) container.appendChild(footerElem);
  root.appendChild(container);
}

// --- build history UI
function openHistory(){
  const wrap = document.createElement("div");
  const qRow = document.createElement("div"); qRow.className="row";
  const search = document.createElement("input"); search.placeholder="Filter..."; search.style.flex="1";
  qRow.appendChild(search);
  wrap.appendChild(qRow);

  const list = document.createElement("div"); list.style.display="flex"; list.style.gap="12px";
  const left = document.createElement("div"); left.style.width="40%";
  const right = document.createElement("div"); right.style.flex="1";

  const listbox = document.createElement("div"); listbox.style.background="#001018"; listbox.style.padding="8px"; listbox.style.borderRadius="6px"; listbox.style.maxHeight="50vh"; listbox.style.overflow="auto";
  left.appendChild(listbox);

  const details = document.createElement("pre"); details.style.whiteSpace="pre-wrap"; details.style.background="#001018"; details.style.padding="8px"; details.style.borderRadius="6px"; details.style.color="var(--text)";
  right.appendChild(details);

  function refreshList(){
    const q = (search.value||"").trim().toLowerCase();
    listbox.innerHTML="";
    const keys = Object.keys(state.brain).sort((a,b)=>(state.brain[b].timestamp||"").localeCompare(state.brain[a].timestamp||""));
    for(const k of keys){
      const entry = state.brain[k];
      const label = entry.original_query || k;
      if(q && !k.includes(q) && !label.toLowerCase().includes(q)) continue;
      const item = document.createElement("div");
      item.style.padding="6px"; item.style.cursor="pointer"; item.style.borderBottom="1px solid rgba(255,255,255,0.03)";
      item.textContent = `${label} — ${entry.timestamp||""}`;
      item.onclick = ()=>{
        details.textContent = `Original Query: ${entry.original_query || ""}\nTimestamp: ${entry.timestamp || ""}\nSource: ${entry.source || ""}\nSuccess: ${entry.success}\n\nResponse:\n${entry.response || ""}`;
      };
      item.oncontextmenu = (ev)=>{
        ev.preventDefault();
        if(confirm("Delete this entry?")){
          delete state.brain[k];
          saveBrain();
          refreshList();
          details.textContent = "";
        }
      };
      listbox.appendChild(item);
    }
  }
  search.oninput = refreshList;
  refreshList();

  left.appendChild(listbox);
  list.appendChild(left);
  list.appendChild(right);
  wrap.appendChild(list);

  const footer = document.createElement("div"); footer.style.marginTop="8px";
  const exportBtn = document.createElement("button"); exportBtn.className="btn primary"; exportBtn.textContent="Export Keys";
  exportBtn.onclick = ()=>{
    const keys = Object.keys(state.brain);
    if(!keys.length){ alert("No keys to export."); return; }
    const txt = keys.join("\n");
    const out = window.open("", "_blank");
    out.document.write(`<pre>${txt.replace(/</g,"&lt;")}</pre>`);
  };
  footer.appendChild(exportBtn);

  createModal("History — Brain Entries", wrap, footer);
}

// --- manage brain UI
function openBrainManager(){
  const wrap = document.createElement("div");
  const search = document.createElement("input"); search.placeholder="Filter..."; search.style.width="100%";
  wrap.appendChild(search);

  const listbox = document.createElement("div"); listbox.style.marginTop="8px"; listbox.style.maxHeight="50vh"; listbox.style.overflow="auto"; listbox.style.background="#001018"; listbox.style.padding="8px"; listbox.style.borderRadius="6px";
  wrap.appendChild(listbox);

  function refresh(){
    const q = (search.value||"").trim().toLowerCase();
    listbox.innerHTML="";
    const keys = Object.keys(state.brain).sort((a,b)=>(state.brain[b].timestamp||"").localeCompare(state.brain[a].timestamp||""));
    keys.forEach((k, idx) => {
      const entry = state.brain[k];
      const label = entry.original_query || k;
      if(q && !k.includes(q) && !label.toLowerCase().includes(q)) return;
      const row = document.createElement("div"); row.style.display="flex"; row.style.justifyContent="space-between"; row.style.alignItems="center"; row.style.padding="6px"; row.style.borderBottom="1px solid rgba(255,255,255,0.03)";
      const left = document.createElement("div"); left.textContent = `${label} — ${entry.timestamp||""}`; left.style.flex="1";
      const del = document.createElement("button"); del.className="btn"; del.textContent="Delete"; del.onclick = ()=>{
        if(confirm("Delete selected brain entry?")){
          delete state.brain[k];
          saveBrain();
          refresh();
        }
      };
      row.appendChild(left); row.appendChild(del);
      listbox.appendChild(row);
    });
  }
  search.oninput = refresh;

  const footer = document.createElement("div"); footer.style.marginTop="8px";
  const deleteAll = document.createElement("button"); deleteAll.className="btn"; deleteAll.style.background="var(--error)"; deleteAll.style.color="#101010"; deleteAll.textContent="Delete All";
  deleteAll.onclick = ()=>{
    if(!Object.keys(state.brain).length){ alert("Brain is already empty."); return; }
    if(confirm("Delete ALL entries in brain? This cannot be undone.")){
      state.brain = {};
      saveBrain();
      refresh();
    }
  };
  footer.appendChild(deleteAll);

  refresh();
  createModal("Manage Brain", wrap, footer);
}

// --- init & events wiring
function init(){
  loadState();
  // wire inputs
  $("apiKey").value = state.apiKey;
  $("modelName").value = state.model;
  renderStatus();

  $("saveConfig").onclick = ()=>{
    state.apiKey = $("apiKey").value.trim();
    state.model = $("modelName").value.trim() || state.model;
    saveConfig();
    alert("Configuration saved.");
  };

  $("viewHistory").onclick = openHistory;
  $("manageBrain").onclick = openBrainManager;

  $("sendBtn").onclick = onSend;
  $("clearBtn").onclick = ()=>{
    if(confirm("Clear chat display? (brain will not be deleted)")){
      $("chatDisplay").innerHTML="";
    }
  };
  $("userInput").onkeydown = (e)=>{ if(e.key === "Enter") onSend(); };

  renderStatus();
  appendMessage("bot","Hello. I am REX AI. Ask me anything.");
}

async function onSend(){
  const q = $("userInput").value.trim();
  if(!q) return;
  appendMessage("user", q);
  $("userInput").value = "";

  const hit = searchBrain(q);
  if(hit){
    appendMessage("bot", "[FROM MEMORY] " + (hit.response||""));
    renderStatus();
    return;
  }

  showLoading();
  const resp = await askOpenRouter(q);
  hideLoading();

  if(resp.success){
    appendMessage("bot", resp.response);
    storeInBrain(q, resp);
  }else{
    appendMessage("error", resp.error || "Unknown error");
    // temporary status flicker
    const prev = $("statusBar").textContent;
    $("statusBar").textContent = "Error contacting API";
    setTimeout(()=>{ renderStatus(); }, 2500);
  }
}

// start
document.addEventListener("DOMContentLoaded", init);
