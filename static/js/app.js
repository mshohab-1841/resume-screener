"use strict";

// ── Tab switching ──────────────────────────────────────────────────────
document.querySelectorAll(".nav-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".nav-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("tab-" + tab.dataset.tab).classList.add("active");
    if (tab.dataset.tab === "history") loadHistory();
  });
});

// ── File upload ────────────────────────────────────────────────────────
const dropZone    = document.getElementById("dropZone");
const resumeInput = document.getElementById("resumeInput");
const filePill    = document.getElementById("filePill");
const fileName    = document.getElementById("fileName");
const removeFile  = document.getElementById("removeFile");
let   selectedFile = null;

dropZone.addEventListener("click", () => resumeInput.click());
dropZone.addEventListener("dragover",  e => { e.preventDefault(); dropZone.classList.add("dragging"); });
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragging"));
dropZone.addEventListener("drop", e => {
  e.preventDefault(); dropZone.classList.remove("dragging");
  const f = e.dataTransfer.files[0];
  if (f) setFile(f);
});
resumeInput.addEventListener("change", () => { if (resumeInput.files[0]) setFile(resumeInput.files[0]); });
removeFile.addEventListener("click", clearFile);

function setFile(f) {
  if (!f.name.toLowerCase().endsWith(".pdf")) { showError("Only PDF files are supported."); return; }
  if (f.size > 5 * 1024 * 1024)               { showError("File exceeds 5 MB limit.");       return; }
  selectedFile = f;
  fileName.textContent = f.name;
  filePill.classList.remove("d-none");
  dropZone.classList.add("d-none");
  hideError();
}
function clearFile() {
  selectedFile = null;
  resumeInput.value = "";
  filePill.classList.add("d-none");
  dropZone.classList.remove("d-none");
}

// ── Char counter ───────────────────────────────────────────────────────
const jobDesc   = document.getElementById("jobDesc");
const charCount = document.getElementById("charCount");
jobDesc.addEventListener("input", () => {
  charCount.textContent = jobDesc.value.length.toLocaleString() + " characters";
});

// ── Analyse ────────────────────────────────────────────────────────────
const analyseBtn    = document.getElementById("analyseBtn");
const btnText       = analyseBtn.querySelector(".btn-text");
const btnLoading    = analyseBtn.querySelector(".btn-loading");
const errorBox      = document.getElementById("errorBox");
const errorMsg      = document.getElementById("errorMsg");
const resultEmpty   = document.getElementById("resultEmpty");
const resultContent = document.getElementById("resultContent");

analyseBtn.addEventListener("click", analyse);

async function analyse() {
  hideError();
  if (!selectedFile)          { showError("Please upload a resume PDF.");         return; }
  if (!jobDesc.value.trim())  { showError("Please paste a job description.");     return; }
  if (jobDesc.value.length < 50) { showError("Job description seems too short."); return; }

  setLoading(true);

  const fd = new FormData();
  fd.append("resume",          selectedFile);
  fd.append("job_description", jobDesc.value);

  try {
    const res  = await fetch("/api/analyse", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) { showError(data.error || "Server error."); return; }
    renderResult(data);
  } catch (e) {
    showError("Network error — is the server running?");
  } finally {
    setLoading(false);
  }
}

function setLoading(on) {
  analyseBtn.disabled = on;
  btnText.classList.toggle("d-none", on);
  btnLoading.classList.toggle("d-none", !on);
}

// ── Render result ──────────────────────────────────────────────────────
function renderResult(d) {
  resultEmpty.classList.add("d-none");
  resultContent.classList.remove("d-none");

  // Score ring animation
  const score = d.match_score || 0;
  const circ  = 2 * Math.PI * 50;          // r=50 → 314.16
  const offset = circ - (score / 100) * circ;
  const ring = document.getElementById("ringFill");
  ring.style.strokeDashoffset = circ;       // reset
  requestAnimationFrame(() => requestAnimationFrame(() => {
    ring.style.strokeDashoffset = offset;
  }));

  // Animate number
  let cur = 0;
  const scoreEl = document.getElementById("scoreNum");
  const step = Math.ceil(score / 60);
  const timer = setInterval(() => {
    cur = Math.min(cur + step, score);
    scoreEl.textContent = cur;
    if (cur >= score) clearInterval(timer);
  }, 16);

  // Badge colour
  const badge = document.getElementById("scoreBadge");
  badge.className = "score-badge";
  if (score >= 80)      { badge.classList.add("badge-great");   badge.textContent = "Excellent Match"; }
  else if (score >= 60) { badge.classList.add("badge-good");    badge.textContent = "Good Match"; }
  else if (score >= 40) { badge.classList.add("badge-average"); badge.textContent = "Partial Match"; }
  else                  { badge.classList.add("badge-low");     badge.textContent = "Low Match"; }

  // Ring colour
  if (score >= 80)      ring.style.stroke = "var(--accent)";
  else if (score >= 60) ring.style.stroke = "var(--accent2)";
  else if (score >= 40) ring.style.stroke = "var(--amber)";
  else                  ring.style.stroke = "var(--danger)";

  // Summary
  document.getElementById("summaryText").textContent = d.summary || "";

  // Strengths
  const sl = document.getElementById("strengthsList");
  sl.innerHTML = "";
  (d.strengths || []).forEach(s => { const li = document.createElement("li"); li.textContent = s; sl.appendChild(li); });

  // Suggestions
  const sugl = document.getElementById("suggestionsList");
  sugl.innerHTML = "";
  (d.suggestions || []).forEach(s => { const li = document.createElement("li"); li.textContent = s; sugl.appendChild(li); });

  // Keywords
  const pkw = document.getElementById("presentKw");
  const mkw = document.getElementById("missingKw");
  pkw.innerHTML = mkw.innerHTML = "";
  (d.present_keywords || []).slice(0, 12).forEach(k => {
    const c = document.createElement("span");
    c.className = "kw-chip found"; c.textContent = k; pkw.appendChild(c);
  });
  (d.missing_keywords || []).slice(0, 12).forEach(k => {
    const c = document.createElement("span");
    c.className = "kw-chip missing"; c.textContent = k; mkw.appendChild(c);
  });

  // Scroll result into view on mobile
  document.getElementById("resultPanel").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// ── History ────────────────────────────────────────────────────────────
async function loadHistory() {
  const list  = document.getElementById("historyList");
  const empty = document.getElementById("historyEmpty");
  list.innerHTML = "<p style='color:var(--muted)'>Loading…</p>";

  try {
    const res  = await fetch("/api/history");
    const data = await res.json();
    list.innerHTML = "";

    if (!data.length) { empty.classList.remove("d-none"); return; }
    empty.classList.add("d-none");

    data.forEach((r, i) => {
      const col  = r.match_score >= 80 ? "var(--accent)"
                 : r.match_score >= 60 ? "var(--accent2)"
                 : r.match_score >= 40 ? "var(--amber)"
                 : "var(--danger)";
      const card = document.createElement("div");
      card.className = "history-card";
      card.style.animationDelay = (i * 0.05) + "s";
      card.innerHTML = `
        <div class="hc-head">
          <div class="hc-name"><i class="bi bi-file-earmark-pdf" style="color:var(--accent)"></i>${escHtml(r.resume_name)}</div>
          <div class="hc-score" style="color:${col}">${r.match_score}%</div>
        </div>
        <div class="hc-jd">${escHtml(r.job_snippet)}</div>
        <div class="hc-date"><i class="bi bi-clock"></i> ${r.created_at}</div>
      `;
      list.appendChild(card);
    });
  } catch (e) {
    list.innerHTML = "<p style='color:var(--danger)'>Could not load history.</p>";
  }
}

// ── Helpers ────────────────────────────────────────────────────────────
function showError(msg) { errorMsg.textContent = msg; errorBox.classList.remove("d-none"); }
function hideError()     { errorBox.classList.add("d-none"); }
function escHtml(s)      { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
