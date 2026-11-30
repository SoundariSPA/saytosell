// SayToSell front end: browser speech-to-text (Web Speech API), no keys needed.
const $ = (s, r = document) => r.querySelector(s);
let leads = [];
let current = null;
let industry = "All";

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

async function init() {
  const status = await fetch("/api/status").then((r) => r.json());
  const mode = $("#mode");
  mode.textContent = status.ai ? "AI on (Claude)" : "AI key not set · offline formatter";
  if (status.ai) mode.classList.add("on");
  leads = await fetch("/api/leads").then((r) => r.json());
  renderFilters();
  renderLeads();
}

function renderFilters() {
  const box = $("#filters");
  box.innerHTML = "";
  for (const name of ["All", ...new Set(leads.map((l) => l.industry))]) {
    const b = document.createElement("button");
    b.textContent = name;
    if (name === industry) b.className = "on";
    b.onclick = () => { industry = name; renderFilters(); renderLeads(); };
    box.append(b);
  }
}

function renderLeads() {
  const ul = $("#leads");
  ul.innerHTML = "";
  for (const l of leads.filter((x) => industry === "All" || x.industry === industry)) {
    const li = document.createElement("li");
    if (current && current.id === l.id) li.className = "active";
    const badge = document.createElement("span");
    badge.className = "badge " + l.status;
    badge.textContent = l.status;
    const name = document.createElement("b");
    name.textContent = l.name;
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = l.industry;
    name.append(tag);
    const sm = document.createElement("small");
    sm.textContent = `${l.interest} · ${l.time}`;
    li.append(badge, name, sm);
    li.onclick = () => openLead(l);
    ul.append(li);
  }
}

function speak(text, lang = "en-IN") {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  speechSynthesis.speak(u);
}

function openLead(lead) {
  current = lead;
  renderLeads();
  const work = $("#work");
  work.innerHTML = "";
  work.append($("#workTpl").content.cloneNode(true));
  for (const el of work.querySelectorAll("[data-f]")) el.textContent = lead[el.dataset.f];

  $("#hear").onclick = () =>
    speak(`${lead.name} asked about ${lead.interest}. They said: ${lead.message}`);

  const mic = $("#mic");
  const spoken = $("#spoken");
  if (!SR) {
    mic.disabled = true;
    mic.textContent = "🎙️ Voice not supported here";
    $("#micNote").textContent = "Open in Chrome or Edge for voice. You can still type.";
  } else {
    let rec = null;
    mic.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = $("#inLang").value;
      rec.interimResults = true;
      rec.continuous = true;
      const base = spoken.value ? spoken.value + " " : "";
      rec.onresult = (e) => {
        let txt = "";
        for (const r of e.results) txt += r[0].transcript;
        spoken.value = base + txt;
      };
      rec.onerror = (e) => { $("#micNote").textContent = "Mic error: " + e.error; };
      rec.onend = () => {
        rec = null;
        mic.classList.remove("listening");
        mic.textContent = "🎙️ Tap and speak";
        if (spoken.value.trim()) $("#make").click();
      };
      rec.start();
      mic.classList.add("listening");
      mic.textContent = "⏹️ Listening… tap to stop";
      $("#micNote").textContent = "Speak naturally, like a voice note.";
    };
  }

  $("#make").onclick = async () => {
    const btn = $("#make");
    btn.disabled = true;
    btn.textContent = "Making reply…";
    try {
      const r = await fetch("/api/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: lead.id, spoken: spoken.value, outLang: $("#outLang").value }),
      }).then((r) => r.json());
      if (r.error) { $("#replyMode").textContent = r.error; return; }
      $("#reply").value = r.reply;
      $("#replyMode").textContent = "Made with: " + r.mode + ". You can edit before sending.";
      lead.status = "drafted";
      renderLeads();
      updateWa();
    } finally {
      btn.disabled = false;
      btn.textContent = "✨ Make reply";
    }
  };

  $("#reply").oninput = updateWa;
  $("#wa").onclick = () => {
    fetch("/api/sent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId: lead.id }) });
    lead.status = "replied";
    renderLeads();
  };

  function updateWa() {
    const text = $("#reply").value.trim();
    const wa = $("#wa");
    wa.classList.toggle("disabled", !text);
    wa.href = `https://wa.me/${lead.phone}?text=${encodeURIComponent(text)}`;
  }
}

init();
