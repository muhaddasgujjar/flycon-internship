let allSubmissions = [];

document.addEventListener("DOMContentLoaded", async () => {
  await checkAuth();
  await loadSubmissions();

  document.getElementById("refreshBtn").addEventListener("click", loadSubmissions);
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("searchInput").addEventListener("input", renderTable);
  document.getElementById("domainFilter").addEventListener("change", renderTable);
});

async function checkAuth() {
  const res = await fetch("/admin/check");
  const data = await res.json();
  if (!data.isAdmin) {
    window.location.href = "/admin/login.html";
  }
}

async function logout() {
  await fetch("/admin/logout", { method: "POST" });
  window.location.href = "/admin/login.html";
}

async function loadSubmissions() {
  const res = await fetch("/api/submissions");
  if (res.status === 401) {
    window.location.href = "/admin/login.html";
    return;
  }
  allSubmissions = await res.json();
  updateStats();
  renderTable();
}

function updateStats() {
  document.getElementById("statTotal").textContent = allSubmissions.length;
  document.getElementById("statUiux").textContent = allSubmissions.filter(s => s.domain === "UI/UX Designing").length;
  document.getElementById("statFrontend").textContent = allSubmissions.filter(s => s.domain === "Frontend Development").length;
  document.getElementById("statBackend").textContent = allSubmissions.filter(s => s.domain === "Backend Development").length;
  document.getElementById("statAi").textContent = allSubmissions.filter(s => s.domain === "Artificial Intelligence").length;
  document.getElementById("statMl").textContent = allSubmissions.filter(s => s.domain === "Machine Learning").length;
}

function renderTable() {
  const search = document.getElementById("searchInput").value.toLowerCase().trim();
  const domainFilter = document.getElementById("domainFilter").value;

  const filtered = allSubmissions.filter((s) => {
    const fullName = `${s.firstName} ${s.lastName}`.toLowerCase();
    const matchesSearch = !search || fullName.includes(search) || (s.email || "").toLowerCase().includes(search);
    const matchesDomain = !domainFilter || s.domain === domainFilter;
    return matchesSearch && matchesDomain;
  }).reverse(); // newest first

  const tbody = document.getElementById("tableBody");
  const emptyState = document.getElementById("emptyState");

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    emptyState.hidden = false;
    return;
  }
  emptyState.hidden = true;

  tbody.innerHTML = filtered.map((s) => `
    <tr data-id="${s.id}">
      <td><strong>${escapeHtml(s.firstName)} ${escapeHtml(s.lastName)}</strong></td>
      <td>${escapeHtml(s.email)}</td>
      <td>${escapeHtml(s.phone) || '<span class="muted">—</span>'}</td>
      <td><span class="domain-pill">${escapeHtml(s.domain)}</span></td>
      <td>${escapeHtml(s.university) || '<span class="muted">—</span>'}</td>
      <td class="link-cell">
        ${s.linkedin ? `<a href="${escapeAttr(s.linkedin)}" target="_blank" rel="noopener">LinkedIn</a><br/>` : ""}
        ${s.portfolio ? `<a href="${escapeAttr(s.portfolio)}" target="_blank" rel="noopener">Portfolio</a>` : ""}
        ${!s.linkedin && !s.portfolio ? '<span class="muted">—</span>' : ""}
      </td>
      <td class="link-cell">
        ${s.resumeFile ? `<a href="/admin/resume/${encodeURIComponent(s.resumeFile)}">Download</a>` : '<span class="muted">—</span>'}
      </td>
      <td class="muted">${escapeHtml(s.submittedAt)}</td>
      <td><button class="btn-small danger delete-btn" data-id="${s.id}">Delete</button></td>
    </tr>
  `).join("");

  document.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", () => deleteSubmission(btn.dataset.id));
  });
}

async function deleteSubmission(id) {
  if (!confirm("Delete this application? This cannot be undone.")) return;
  const res = await fetch(`/api/submissions/${id}`, { method: "DELETE" });
  if (res.ok) {
    allSubmissions = allSubmissions.filter((s) => s.id !== id);
    updateStats();
    renderTable();
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}
