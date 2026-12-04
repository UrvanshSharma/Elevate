// Main frontend application for the Elevate platform
(function (root) {
  "use strict";

  const Data = root.ElevateData || require("./data");
  const Utils = root.ElevateUtils || require("./utils");
  const { mergeProjects } = root.ElevateProjects || require("./projects");
  const Auth = root.ElevateAuth || require("./auth");

  // Mutable application state initialized from seed data
  const state = {
    searchQuery: "",
    data: JSON.parse(JSON.stringify(Data.SEED_DATA)),
    skills: (Data.DEFAULT_SKILLS || []).slice(),
    driveSource: null,
    serverHasGeminiKey: false
  };

  // Render student skill tags
  function renderSkills(skillsArray) {
    const container = Utils.byId("student-skills");
    if (!container) return;

    const list = Array.isArray(skillsArray) ? skillsArray : state.skills;
    let htmlContent = "";
    for (let i = 0; i < list.length; i++) {
      const skill = list[i];
      htmlContent += `<span class="skill-tag-editorial">${Utils.escapeHtml(skill)}</span>`;
    }
    container.innerHTML = htmlContent;
  }

  function getCurrentUser() {
    return Auth.getCurrentUser();
  }

  function applySessionData(user = getCurrentUser()) {
    state.skills = user ? (user.skills || []) : Data.DEFAULT_SKILLS.slice();
    const data = user || Data.SEED_DATA;
    state.data.projects = mergeProjects(data.projects || []);
    state.data.certificates = [...(data.certificates || [])];
    state.data.resumes = [...(data.resumes || [])];
    if (!state.data.resumes.length && user?.resumeName) {
      state.data.resumes.push({ title: "Resume - " + user.resumeName, status: "Saved" });
    }
    renderSkills(state.skills);
    renderResumes();
    renderCertificates();
    renderProjects();
  }

  // Render placement drive cards with search filter
  function renderCompanies(query) {
    const container = Utils.byId("company-list");
    if (!container) return;

    if (typeof query === "string") {
      state.searchQuery = query.toLowerCase().trim();
    }

    const isReal = Boolean(getCurrentUser());
    const companies = state.data.companies || [];

    // If real student has no drives loaded yet and query is empty
    if (isReal && companies.length === 0 && !state.searchQuery) {
      container.innerHTML = `
        <div class="nested-subcard p-4 text-center my-3 w-100">
          <p class="text-secondary small mb-3">No placement drives available.</p>
          <div class="d-flex justify-content-center gap-2 flex-wrap">
            <button type="button" class="btn btn-sm btn-primary rounded-pill fw-bold" onclick="ElevateApp.fetchLiveOpportunities(true)">Search Again ↻</button>
          </div>
        </div>
      `;
      return;
    }

    const filtered = [];
    for (let i = 0; i < companies.length; i++) {
      const comp = companies[i];
      const compName = comp.companyName || comp.name || "";
      const fullText = (compName + " " + (comp.role || "") + " " + (comp.eligibility || "")).toLowerCase();
      if (fullText.includes(state.searchQuery)) {
        filtered.push(comp);
      }
    }

    if (filtered.length === 0) {
      container.innerHTML = `<div class="nested-subcard text-secondary small w-100 p-3 text-center">No matching company drives found for "${Utils.escapeHtml(state.searchQuery)}".</div>`;
      return;
    }

    let htmlContent = "";

    for (let i = 0; i < filtered.length; i++) {
      const c = filtered[i];
      const companyName = c.companyName || c.name || "Company";
      const initials = (c.logoText || (typeof Utils.getUserInitials === "function" ? Utils.getUserInitials(companyName) : "CO") || "CO").slice(0, 2).toUpperCase();
      const salaryText = c.salary || "";

      let applyButtonHtml = "";
      if (c.isDemo || c.applyUrl === "#sample-demo" || c.isSampleMock) {
        applyButtonHtml = `<button type="button" class="btn btn-outline-warning btn-sm fw-bold rounded-pill text-warning border-warning" onclick="ElevateApp.openGeminiModal();">Gemini settings</button>`;
      } else if (typeof c.applyUrl === "string" && /^https?:\/\//i.test(c.applyUrl)) {
        applyButtonHtml = `<a href="${Utils.escapeHtml(c.applyUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-secondary btn-sm fw-bold rounded-pill text-white border-secondary d-inline-flex align-items-center gap-1" title="Open direct application link">Apply Directly ↗</a>`;
      } else {
        applyButtonHtml = `<button type="button" class="btn btn-outline-secondary btn-sm fw-bold rounded-pill text-white border-secondary" onclick="document.getElementById('open-auth').click();">Apply via Elevate →</button>`;
      }

      htmlContent += `
        <div class="placement-brick nested-subcard" role="article" aria-label="${Utils.escapeHtml(companyName)} drive details">
          <!-- Top Bar: Logo & Status Badge -->
          <div class="brick-top-bar mb-3">
            <div class="company-logo-box" aria-label="${Utils.escapeHtml(companyName)} logo">
              <span class="company-logo-initials">${Utils.escapeHtml(initials)}</span>
            </div>
            <span class="badge-status-lime">${Utils.escapeHtml(c.status || "Open Drive")}</span>
          </div>

          <!-- Primary Brick Info (Always Visible) -->
          <div class="brick-primary-info">
            <h5 class="brick-company-name mb-1">${Utils.escapeHtml(companyName)}</h5>
            <p class="brick-role-title mb-2">${Utils.escapeHtml(c.role || "Software Role")}</p>
            ${salaryText ? `
            <div class="brick-salary-tag mb-2 d-inline-flex align-items-center gap-1" title="Package / Stipend">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true">
                <line x1="12" y1="1" x2="12" y2="23"/>
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
              </svg>
              <span>${Utils.escapeHtml(salaryText)}</span>
            </div>
            ` : ''}
            <div class="brick-idle-hint d-flex align-items-center gap-2">
              <span class="brick-hint-dot"></span>
              <span>Hover for eligibility &amp; apply &darr;</span>
            </div>
          </div>

          <!-- Full Details (Revealed on Hover / Tap) -->
          <div class="brick-expanded-details">
            <div class="brick-divider my-2"></div>
            ${salaryText ? `
            <div class="brick-detail-group mb-2">
              <span class="brick-detail-label">PACKAGE / STIPEND</span>
              <p class="brick-detail-value brick-salary-highlight mb-0">${Utils.escapeHtml(salaryText)}</p>
            </div>
            ` : ''}
            <div class="brick-detail-group mb-2">
              <span class="brick-detail-label">ELIGIBILITY &amp; TECH STACK</span>
              <p class="brick-detail-value mb-0">${Utils.escapeHtml(c.eligibility || "Eligible for 2026 Batch")}</p>
            </div>
            <div class="brick-detail-group mb-3">
              <span class="brick-detail-label">APPLICATION DEADLINE</span>
              <div class="brick-deadline-tag d-flex align-items-center gap-1">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"/>
                  <polyline points="12 6 12 12 16 14"/>
                </svg>
                <span>${Utils.escapeHtml(c.deadline || "Open Drive")}</span>
              </div>
            </div>
            <div class="brick-action-btn">
              ${applyButtonHtml}
            </div>
          </div>
        </div>
      `;
    }
    container.innerHTML = htmlContent;

    // Support touch devices or click to toggle details with automatic closing
    const bricks = container.querySelectorAll(".placement-brick");
    bricks.forEach(function (brick) {
      brick.addEventListener("click", function (e) {
        if (e.target.closest("a, button")) return;
        const wasExpanded = brick.classList.contains("is-expanded");
        bricks.forEach(function (b) { b.classList.remove("is-expanded"); });
        if (!wasExpanded) {
          brick.classList.add("is-expanded");
        }
      });

      // Automatically close when mouse leaves the card
      brick.addEventListener("pointerleave", function (event) {
        if (event.pointerType === "mouse") brick.classList.remove("is-expanded");
      });
    });

  }

  // Sample drives used when Gemini API is offline
  const OFFLINE_SAMPLE_COMPANIES = (Data.SEED_DATA?.companies || []).map(company => ({ ...company, isSampleMock: true }));

  let guestKey = "";
  let driveRequest = 0;
  function getGeminiApiKey() {
    const user = getCurrentUser();
    if (!user) return guestKey;
    // Older clients cached personal keys locally. Use only the signed-in account's copy until it is saved.
    if (!user.hasGeminiKey) return localStorage.getItem("elevate_gemini_api_key_" + user.email.toLowerCase()) || "";
    return "";
  }

  function hasGeminiApiKey() {
    return Boolean(getCurrentUser()?.hasGeminiKey || getGeminiApiKey() || state.serverHasGeminiKey);
  }

  // Check if backend server has Gemini API key configured in .env
  async function checkServerGeminiStatus() {
    try {
      const resp = await fetch("/api/health");
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.hasGeminiKey) {
          state.serverHasGeminiKey = true;
          updateGeminiBadge();
          if (root.ElevateAuth && typeof root.ElevateAuth.updateGeminiStatus === "function") {
            root.ElevateAuth.updateGeminiStatus(true);
          }
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  // Update Gemini badge status on UI
  function updateGeminiBadge() {
    const badge = Utils.byId("live-feed-badge");
    if (!badge) return;
    const offline = state.driveSource === "offline" || !hasGeminiApiKey();
    badge.classList.toggle("badge-offline", offline);
    if (state.driveSource === "gemini") badge.textContent = "AI suggestions · Check employer listing";
    else if (offline) badge.textContent = "Offline · Sample drives";
    else badge.textContent = "Gemini available";
  }

  // Open Gemini API key modal
  function openGeminiModal() {
    const input = Utils.byId("gemini-key-input");
    const statusMsg = Utils.byId("gemini-key-status-msg");
    const key = getCurrentUser()?.hasGeminiKey || getGeminiApiKey();
    if (input) input.value = "";
    if (statusMsg) {
      if (key) {
        statusMsg.style.color = "#00f3a4";
        statusMsg.textContent = "Using your personal key.";
      } else if (state.serverHasGeminiKey) {
        statusMsg.style.color = "#00f3a4";
        statusMsg.textContent = "Using the server key.";
      } else {
        statusMsg.style.color = "#ff5c5c";
        statusMsg.textContent = "No key configured.";
      }
    }
    const modalEl = Utils.byId("gemini-key-modal");
    if (!modalEl) return;

    if (typeof bootstrap !== "undefined" && bootstrap.Modal) {
      bootstrap.Modal.getOrCreateInstance(modalEl).show();
      return;
    }

    modalEl.style.display = "block";
    modalEl.classList.add("show");
    modalEl.removeAttribute("aria-hidden");
    modalEl.setAttribute("aria-modal", "true");
  }

  // Close Gemini API key modal
  function hideGeminiModal() {
    const modalEl = Utils.byId("gemini-key-modal");
    if (!modalEl) return;

    if (typeof bootstrap !== "undefined" && bootstrap.Modal) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
      return;
    }

    modalEl.style.display = "none";
    modalEl.classList.remove("show");
    modalEl.setAttribute("aria-hidden", "true");
    modalEl.removeAttribute("aria-modal");
  }

  // Save or clear user's Gemini key
  async function saveGeminiKey(key) {
    const trimmed = (key || "").trim();
    const user = getCurrentUser();

    const token = Auth.getToken();
    if (user && token) {
      try {
        const response = await Auth.sessionFetch("/api/user/gemini-key", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ geminiApiKey: trimmed })
        }, token);
        const data = await response.json();
        if (token !== Auth.getToken()) return;
        if (!response.ok) throw new Error(data.error || "Could not save key. Please retry.");
        localStorage.removeItem("elevate_gemini_api_key_" + user.email.toLowerCase());
        Auth.cacheProfile({ ...getCurrentUser(), hasGeminiKey: data.hasGeminiKey });
      } catch (error) {
        Utils.byId("gemini-key-status-msg").textContent = error.message;
        return;
      }
    } else if (!user) {
      guestKey = trimmed;
    } else return;
    localStorage.removeItem("elevate_gemini_api_key");
    updateGeminiBadge();
    hideGeminiModal();
    fetchLiveOpportunities();
  }

  // Clear Gemini API key
  async function clearGeminiKey() {
    await saveGeminiKey("");
  }

  // Fetch live placement drives from server
  async function fetchLiveOpportunities() {
    const request = ++driveRequest;
    const token = Auth.getToken();
    const badge = Utils.byId("live-feed-badge");
    if (badge) badge.textContent = "Checking placement drives…";
    let companies = OFFLINE_SAMPLE_COMPANIES;
    let source = "offline";
    let warning;
    try {
      const headers = {};
      const key = getGeminiApiKey();
      if (key) headers["x-gemini-key"] = key;
      const response = await Auth.sessionFetch("/api/drives/live", { headers }, token);
      if (response.ok) {
        const payload = await response.json();
        if (Array.isArray(payload.drives) && payload.drives.length) {
          companies = payload.drives;
          source = payload.source;
          warning = payload.warning;
        }
      }
    } catch { /* The bundled sample remains available offline. */ }
    if (request !== driveRequest || token !== Auth.getToken()) return;
    state.data.companies = companies.slice();
    renderCompanies();
    state.driveSource = source;
    updateGeminiBadge();
    if (badge && warning) badge.textContent = warning + " Showing sample drives.";
    return state.data.companies;
  }

  // Format an asset item row (resumes and certificates)
  function renderAssetRow(title, subtitle, badge) {
    return `
      <div class="asset-item-row">
        <div>
          <strong class="d-block small text-white">${Utils.escapeHtml(title || "")}</strong>
          <small style="color:var(--text-muted); font-size:0.75rem; font-family:var(--font-mono);">${Utils.escapeHtml(subtitle || "")}</small>
        </div>
        <span class="badge-status-lime">${Utils.escapeHtml(badge || "")}</span>
      </div>
    `;
  }

  function renderResumeRow(r) {
    return r ? renderAssetRow(r.title || "Resume", r.detail || "", r.status || "Active") : "";
  }

  function renderCertRow(c) {
    return c ? renderAssetRow(c.title || "Certification", c.issuer || c.detail || "", c.tag || c.status || "Credential") : "";
  }

  // Handle disclosure drawer for stacked items
  function attachStackDrawerListeners(container) {
    if (!container) return;
    const stack = container.querySelector(".asset-stack-brick");
    if (stack) {
      stack.addEventListener("click", function (e) {
        if (e.target.closest("a, button, input")) return;
        stack.classList.toggle("is-expanded");
      });
      stack.addEventListener("pointerleave", function (event) {
        if (event.pointerType === "mouse") stack.classList.remove("is-expanded");
      });
    }
  }

  // Generic drawer stack renderer for asset bricks (resumes & certificates)
  function renderAssetStack(containerId, items, rowRenderer, emptyMsg, itemLabel) {
    const container = Utils.byId(containerId);
    if (!container) return;

    if (items.length === 0) {
      container.innerHTML = `
        <div class="p-3 text-center nested-subcard my-2" style="background:var(--bg-canvas); border:1px dashed var(--border-subtle); border-radius:12px;">
          <small class="text-secondary" style="font-family:var(--font-mono); font-size:0.75rem;">${emptyMsg}</small>
        </div>
      `;
      return;
    }

    if (items.length === 1) {
      container.innerHTML = rowRenderer(items[0]);
      return;
    }

    const topItem = items[0];
    const remainingItems = items.slice(1);
    const drawerItemsHtml = remainingItems.map(rowRenderer).join("");

    container.innerHTML = `
      <div class="asset-stack-brick" tabindex="0" role="region" aria-label="${Utils.escapeHtml(itemLabel)} stack">
        ${rowRenderer(topItem)}
        <div class="asset-idle-hint" title="Hover to view all ${Utils.escapeHtml(itemLabel)}">
          <div class="d-flex align-items-center gap-2">
            <span class="brick-hint-dot"></span>
            <span style="font-family:var(--font-mono); font-size:0.75rem; color:var(--text-secondary); font-weight:600;">+${remainingItems.length}, Hover to reveal</span>
          </div>
          <span style="font-family:var(--font-mono); font-size:0.75rem; color:var(--accent-coral);">&darr;</span>
        </div>
        <div class="asset-expanded-drawer d-flex flex-column gap-2 mt-2">
          ${drawerItemsHtml}
        </div>
      </div>
    `;

    attachStackDrawerListeners(container);
  }

  // Render active and backup resume versions
  function renderResumes() {
    renderAssetStack(
      "resume-list",
      state.data.resumes || [],
      renderResumeRow,
      'No resumes uploaded.',
      "versions"
    );
  }

  // Render verified credentials and course certifications
  function renderCertificates() {
    const certificates = state.data.certificates;

    renderAssetStack(
      "certificate-grid",
      certificates,
      renderCertRow,
      'No certifications added.',
      "certifications"
    );
  }

  // Render featured student projects
  function renderProjects() {
    const container = Utils.byId("project-grid");
    if (!container) return;

    const projects = state.data.projects;

    if (projects.length === 0) {
      container.innerHTML = `
        <div class="col-12">
          <div class="nested-subcard p-4 text-center my-2" style="background:var(--bg-canvas); border:1px dashed var(--border-subtle); border-radius:14px;">
            <p class="text-white fw-bold mb-1">No projects added.</p>
          </div>
        </div>
      `;
      return;
    }

    const escape = Utils.escapeHtml;
    const tags = list => list.map(tag => `<span class="skill-tag-editorial">${escape(tag)}</span>`).join("");
    container.innerHTML = projects.map(p => {
      const stack = p.stack || [];
      const description = p.points?.length
        ? `<ul>${p.points.map(point => `<li>${escape(point)}</li>`).join("")}</ul>`
        : p.desc ? `<p>${escape(p.desc)}</p>` : "";
      const extraTags = stack.length > 4 ? `<div class="project-tags">${tags(stack.slice(4))}</div>` : "";
      return `<div class="col-md-6"><article class="nested-subcard project-card">
        <header><h5>${escape(p.name)}</h5>${p.status ? `<span class="badge-status-cyan">${escape(p.status)}</span>` : ""}</header>
        ${stack.length ? `<div class="project-tags">${tags(stack.slice(0, 4))}</div>` : ""}
        ${description || extraTags ? `<details><summary>Project details</summary>${description}${extraTags}</details>` : ""}
      </article></div>`;
    }).join("");

    for (const details of container.querySelectorAll("details")) {
      const card = details.closest("article");
      card.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") details.open = true;
      });
      card.addEventListener("pointerleave", event => {
        if (event.pointerType === "mouse") details.open = false;
      });
      card.addEventListener("keydown", event => {
        if (event.key === "Escape") details.open = false;
      });
    }
  }

  // Render all dashboard sections
  function renderAll() {
    renderSkills(state.skills);
    renderCompanies();
    renderResumes();
    renderCertificates();
    renderProjects();
  }

  // Show temporary toast message
  let statusTimer;
  function showStatusMessage(text, isError = false) {
    const statusMsg = Utils.byId("upload-status");
    if (!statusMsg) return;

    statusMsg.textContent = text;
    statusMsg.classList.toggle("text-danger", isError);
    statusMsg.classList.toggle("text-success", !isError);
    statusMsg.classList.remove("d-none");
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () {
      statusMsg.classList.add("d-none");
    }, 3000);
  }

  function navigateWorkspace(path) {
    if (location.pathname === path) return;
    if (root.ElevateRoutes) root.ElevateRoutes.navigate(path);
    else history.replaceState(null, "", path);
  }

  function showDashboard() {
    if (!location.pathname.startsWith("/dashboard")) navigateWorkspace("/dashboard/profile");
    renderAll();
  }

  function showLanding() {
    navigateWorkspace("/");
  }

  function applyResumeParseResult(result) {
    Auth.cacheProfile(result.user);
    applySessionData(getCurrentUser());
  }

  async function reanalyzeResume() {
    const user = getCurrentUser();
    if (!user) return showStatusMessage("Sign in to re-analyze your résumé.");

    showStatusMessage("Analyzing your resume…");

    const token = Auth.getToken();
    try {
      const apiKey = getGeminiApiKey();

      const res = await Auth.sessionFetch("/api/resume/reparse", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { "x-gemini-key": apiKey } : {})
        },
        body: JSON.stringify({})
      }, token);

      const parseResult = await res.json();
      if (token !== Auth.getToken()) return;
      if (!res.ok) return showStatusMessage(parseResult.error || "Could not re-analyze your resume.", true);
      applyResumeParseResult(parseResult);
      showStatusMessage(parseResult.warning || "Updated your profile from " + parseResult.filename + ".", Boolean(parseResult.warning));
    } catch (err) {
      console.warn("Re-analyze error:", err);
      if (token === Auth.getToken()) showStatusMessage("Re-analysis failed. Please try again.", true);
    }
  }

  function bindProjectForm() {
    const form = Utils.byId("add-project-form");
    const toggle = Utils.byId("btn-toggle-add-project");
    const feedback = Utils.byId("project-feedback");
    const fields = form.querySelector("fieldset");
    let ownerToken = Auth.getToken();

    function showForm(open) {
      form.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      feedback.textContent = "";
      if (open) form.elements.namedItem("name").focus();
      else {
        form.reset();
        toggle.focus({ preventScroll: true });
      }
    }
    window.addEventListener("elevate:profile", () => {
      if (ownerToken === Auth.getToken()) return;
      ownerToken = Auth.getToken();
      if (!form.hidden) showForm(false);
      feedback.textContent = "";
    });
    toggle.addEventListener("click", () => showForm(form.hidden));
    Utils.byId("btn-cancel-project").addEventListener("click", () => showForm(false));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (fields.disabled) return;
      const values = new FormData(form);
      const project = {
        name: values.get("name").trim(),
        desc: values.get("desc").trim(),
        stack: [...new Set(values.get("stack").split(",").map(tag => tag.trim()).filter(Boolean))],
        status: values.get("status")
      };
      const token = Auth.getToken();
      fields.disabled = toggle.disabled = true;
      try {
        if (getCurrentUser()) {
          const user = await Auth.addProject(project);
          if (token !== Auth.getToken()) return;
          state.data.projects = user.projects;
        } else {
          state.data.projects = mergeProjects([...state.data.projects, project]);
        }
        renderProjects();
        toggle.disabled = false;
        showForm(false);
        feedback.textContent = token ? "Project saved." : "Project added for this demo visit.";
      } catch (error) {
        if (token === Auth.getToken()) feedback.textContent = error.message || "Could not save your project. Please try again.";
      } finally {
        fields.disabled = toggle.disabled = false;
      }
    });
  }

  function bindResumeActions() {
    const uploadBtn = Utils.byId("upload-resume");
    const fileInput = Utils.byId("resume-file");
    const downloadBtn = Utils.byId("download-resume");
    const reanalyzeBtn = Utils.byId("btn-reanalyze-resume");

    reanalyzeBtn?.addEventListener("click", reanalyzeResume);

    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener("click", function () {
        fileInput.click();
      });

      fileInput.addEventListener("change", async function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const token = Auth.getToken();
        if (!token) {
          showStatusMessage("Sign in to save a résumé to your profile.");
          fileInput.value = "";
          return;
        }
        const formData = new FormData();
        formData.append("resume", file);
        const apiKey = getGeminiApiKey();
        uploadBtn.disabled = true;
        showStatusMessage("Uploading " + file.name + "…");
        try {
          const response = await Auth.sessionFetch("/api/resume/parse", {
            method: "POST", headers: apiKey ? { "x-gemini-key": apiKey } : {},
            body: formData
          }, token);
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Upload failed. Please try again.");
          if (!result.resumeId) throw new Error("Your résumé was not saved. Sign in again and retry.");
          if (token !== Auth.getToken()) return;
          applyResumeParseResult(result);
          showStatusMessage("Saved " + file.name + "." + (result.warning ? " " + result.warning : ""), Boolean(result.warning));
        } catch (error) { if (token === Auth.getToken()) showStatusMessage(error.message, true); }
        finally { uploadBtn.disabled = false; fileInput.value = ""; }
      });
    }

    if (downloadBtn) {
      downloadBtn.addEventListener("click", async function () {
        const token = Auth.getToken();
        if (!token) { showStatusMessage("Sign in to download your saved résumé."); return; }
        try {
          const response = await Auth.sessionFetch("/api/resume/download", {}, token);
          if (!response.ok) throw new Error(response.status === 404 ? "No saved résumé was found in your account." : "Could not download your résumé.");
          const file = await response.blob();
          if (token !== Auth.getToken()) return;
          const disposition = response.headers.get("Content-Disposition") || "";
          const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i);
          const quotedName = disposition.match(/filename="((?:\\.|[^"\\])*)"/i);
          const filename = encodedName ? decodeURIComponent(encodedName[1]) : quotedName?.[1].replace(/\\(.)/g, "$1");
          const url = URL.createObjectURL(file);
          const link = document.createElement("a");
          link.href = url;
          link.download = filename || getCurrentUser()?.resumeName || "resume";
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (error) { if (token === Auth.getToken()) showStatusMessage(error.message); }
      });
    }
  }

  function bindCertificateForm() {
    const form = Utils.byId("add-cert-form");
    const toggle = Utils.byId("btn-toggle-add-cert");
    if (!form || !toggle) return;

    const titleInput = Utils.byId("cert-input-title");
    const issuerInput = Utils.byId("cert-input-issuer");
    const tagInput = Utils.byId("cert-input-tag");
    const save = Utils.byId("btn-save-cert");
    let ownerToken = Auth.getToken();

    function resetForm() {
      form.reset();
      form.classList.add("d-none");
    }
    window.addEventListener("elevate:profile", () => {
      if (ownerToken === Auth.getToken()) return;
      ownerToken = Auth.getToken();
      resetForm();
      Utils.byId("upload-status").classList.add("d-none");
    });
    toggle.addEventListener("click", () => {
      const hidden = form.classList.toggle("d-none");
      if (!hidden) titleInput.focus();
    });
    Utils.byId("btn-cancel-cert")?.addEventListener("click", resetForm);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const title = titleInput.value.trim();
      const issuer = issuerInput.value.trim();
      if (save.disabled || !title || !issuer) return;
      const certificate = { title, issuer, tag: tagInput.value.trim() || "Credential" };

      if (getCurrentUser()) {
        const token = Auth.getToken();
        const controls = [...form.elements, toggle];
        controls.forEach(control => { control.disabled = true; });
        try {
          const user = await Auth.addCertificate(certificate);
          if (token !== Auth.getToken()) return;
          state.data.certificates = user.certificates;
        } catch (error) {
          if (token === Auth.getToken()) showStatusMessage(error.message);
          return;
        } finally {
          controls.forEach(control => { control.disabled = false; });
        }
      } else {
        state.data.certificates.unshift(certificate);
      }
      renderCertificates();
      resetForm();
      showStatusMessage("Added certification: " + title);
    });
  }

  function bindNavigation() {
    Utils.byId("hero-btn-launch")?.addEventListener("click", () => {
      if (getCurrentUser()) showDashboard();
      else Utils.byId("open-auth")?.click();
    });
    Utils.byId("hero-btn-demo")?.addEventListener("click", showDashboard);
    Utils.byId("topbar-brand-link")?.addEventListener("click", () => {
      if (getCurrentUser()) showDashboard();
      else showLanding();
    });
  }

  function bindGeminiControls() {
    Utils.byId("live-feed-badge")?.addEventListener("click", openGeminiModal);
    Utils.byId("btn-clear-gemini-key")?.addEventListener("click", clearGeminiKey);
    Utils.byId("btn-save-gemini-key")?.addEventListener("click", () => {
      const key = Utils.byId("gemini-key-input")?.value || "";
      if (key.trim()) saveGeminiKey(key);
      else Utils.byId("gemini-key-status-msg").textContent = "Enter a key or choose Remove Key.";
    });
  }

  function bindEvents() {
    bindResumeActions();
    bindProjectForm();
    bindCertificateForm();
    bindNavigation();
    bindGeminiControls();
    Utils.byId("company-search")?.addEventListener("input", event => renderCompanies(event.target.value));
    Utils.byId("btn-sync-drives")?.addEventListener("click", () => fetchLiveOpportunities(true));

    document.addEventListener("click", event => {
      for (const selector of [".asset-stack-brick", ".placement-brick"]) {
        if (!event.target.closest(selector)) {
          document.querySelectorAll(selector + ".is-expanded").forEach(item => item.classList.remove("is-expanded"));
        }
      }
    });
  }

  // Initialize application on page load
  function init() {
    Auth.init({
      defaultStudent: Data.SEED_DATA.defaultStudent,
      defaultSkills: Data.DEFAULT_SKILLS,
      formatCgpa: Utils.formatCgpa,
      renderSkills,
      onSessionChanged(user) {
        guestKey = "";
        state.driveSource = null;
        updateGeminiBadge();
        applySessionData(user);
        window.dispatchEvent(new Event("elevate:profile"));
        if (user) {
          showDashboard();
          fetchLiveOpportunities();
        } else {
          state.data.companies = Data.SEED_DATA.companies.slice();
          renderCompanies();
        }
      }
    });
    const activeUser = getCurrentUser();
    applySessionData(activeUser);
    renderAll();
    bindEvents();
    updateGeminiBadge();
    checkServerGeminiStatus();

    // If an active session exists, take user straight to the workspace
    if (activeUser || location.pathname.startsWith("/dashboard")) {
      showDashboard();
    } else {
      showLanding();
    }
  }

  // Automatically initialize when DOM is ready
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }

  const ElevateApp = {
    init: init,
    showDashboard: showDashboard,
    showLanding: showLanding,
    renderAll: renderAll,
    renderSkills: renderSkills,
    renderCompanies: renderCompanies,
    renderResumes: renderResumes,
    renderCertificates: renderCertificates,
    renderProjects: renderProjects,
    showStatusMessage: showStatusMessage,
    fetchLiveOpportunities: fetchLiveOpportunities,
    fetchFromGeminiApi: fetchLiveOpportunities,
    openGeminiModal: openGeminiModal,
    hideGeminiModal: hideGeminiModal,
    saveGeminiKey: saveGeminiKey,
    clearGeminiKey: clearGeminiKey,
    hasGeminiApiKey: hasGeminiApiKey,
    checkServerGeminiStatus: checkServerGeminiStatus,
    getState: function () { return state; }
  };

  root.ElevateApp = ElevateApp;
  root.ElevateDashboard = ElevateApp; // Backward compatibility alias
  if (typeof module !== "undefined" && module.exports) {
    module.exports = ElevateApp;
  }
})(typeof window !== "undefined" ? window : globalThis);
