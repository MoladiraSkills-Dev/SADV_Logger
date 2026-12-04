/**
 * ============================================================================
 * SADV LOGGER - ADMIN DASHBOARD CONTROLLER (admin/admin.js)
 * Full Staff & Telemetry Management Engine
 * ============================================================================
 */

const LOGIN_URL = "../index.html";
let currentSession = null;

let CACHED_LOGS_ARRAY = [];
let CACHED_SUMMARIES_ARRAY = [];
let CACHED_WEEKLY_ARRAY = [];
let CACHED_MONTHLY_ARRAY = [];
let CACHED_LEAVE_ARRAY = [];
let CACHED_EMPLOYEES_ARRAY = [];

document.addEventListener("DOMContentLoaded", () => {
  currentSession = requireSession("Admin", LOGIN_URL);
  if (!currentSession) return;

  const greetingEl = document.getElementById("adminGreeting");
  if (greetingEl) {
    greetingEl.innerText = `${currentSession.user.firstName}'s Operations Portal`;
  }

  loadAdminDashboard();
});

function logout() {
  clearSession();
  window.location.href = LOGIN_URL;
}

/* ==========================================================================
   DASHBOARD DATA LOADER
   ========================================================================== */

async function loadAdminDashboard() {
  showLoader(true, "Synchronizing SADV Telemetry Database...");

  try {
    const res = await callApi("getAdminDashboardData");
    showLoader(false);

    if (res.status === "success") {
      CACHED_LOGS_ARRAY = res.logs || [];
      CACHED_SUMMARIES_ARRAY = res.summaries || [];
      CACHED_WEEKLY_ARRAY = res.weeklySummaries || [];
      CACHED_MONTHLY_ARRAY = res.monthlySummaries || [];
      CACHED_LEAVE_ARRAY = res.leaveRequests || [];
      CACHED_EMPLOYEES_ARRAY = res.employees || [];

      // Set default filter values
      const todayStr = new Date().toISOString().split("T")[0];
      const curMonth = todayStr.substring(0, 7);

      const fDate = document.getElementById("filterDate");
      const fSumDate = document.getElementById("filterSummaryDate");
      const fMonth = document.getElementById("filterMonthlyMonth");
      const expStart = document.getElementById("exportStart");
      const expEnd = document.getElementById("exportEnd");

      if (fDate && !fDate.value) fDate.value = todayStr;
      if (fSumDate && !fSumDate.value) fSumDate.value = todayStr;
      if (fMonth && !fMonth.value) fMonth.value = curMonth;
      if (expStart && !expStart.value) expStart.value = todayStr;
      if (expEnd && !expEnd.value) expEnd.value = todayStr;

      // Populate employee dropdown in Export tab
      populateExportDropdown(res.employees);

      // Render tables
      renderStaffProfilesTable(res.employees);
      renderLeaveRequestsTable(CACHED_LEAVE_ARRAY);
      updateAdminLeaveBadge(CACHED_LEAVE_ARRAY);
      applyAdminLogFilters();
      applyAdminSummaryFilters();
      applyAdminWeeklyFilters();
      applyAdminMonthlyFilters();
      updateAdminAttendanceButtonStates();
      renderClockInReportPreview();
    } else {
      alert("Error loading dashboard data: " + res.message);
    }
  } catch (err) {
    showLoader(false);
    alert("Connection Error loading SADV Logger: " + err.message);
  }
}

/* ==========================================================================
   NAVIGATION TABS
   ========================================================================== */

function switchAdminTab(tabName) {
  const tabs = ['logsTab', 'summariesTab', 'weeklyTab', 'monthlyTab', 'leaveTab', 'usersTab', 'exportTab'];
  tabs.forEach(t => {
    const btn = document.getElementById(`btn-${t}`);
    const content = document.getElementById(`content-${t}`);
    if (t === tabName) {
      if (btn) btn.classList.add("active");
      if (content) content.classList.remove("hidden");
    } else {
      if (btn) btn.classList.remove("active");
      if (content) content.classList.add("hidden");
    }
  });

  if (tabName === "exportTab") {
    renderClockInReportPreview();
  }
}

/* ==========================================================================
   ADMIN SELF-ATTENDANCE CLOCK PANEL
   ========================================================================== */

function toggleAdminClockPanel() {
  const panel = document.getElementById("adminSelfClockPanel");
  const toggleBtn = document.getElementById("adminClockToggleText");
  if (!panel) return;

  if (panel.classList.contains("hidden")) {
    panel.classList.remove("hidden");
    if (toggleBtn) toggleBtn.innerText = "Hide Clocking Panel";
    updateAdminAttendanceButtonStates();
  } else {
    panel.classList.add("hidden");
    if (toggleBtn) toggleBtn.innerText = "Admin Attendance Logging";
  }
}

function updateAdminAttendanceButtonStates() {
  const btnIn = document.getElementById("btnAdminClockIn");
  const btnOut = document.getElementById("btnAdminClockOut");
  const hint = document.getElementById("adminClockStatusHint");
  const inBadge = document.getElementById("adminClockInBadge");
  if (!btnIn || !btnOut || !currentSession || !currentSession.user) return;

  const todayStr = new Date().toISOString().split("T")[0];
  const adminEmail = (currentSession.user.email || "").trim().toLowerCase();

  let hasClockedIn = false;
  let hasClockedOut = false;
  let inTime = "";
  let floorInTime = "";
  let outTime = "";

  (CACHED_SUMMARIES_ARRAY || []).forEach(s => {
    if (String(s.email).trim().toLowerCase() === adminEmail && String(s.date).trim() === todayStr) {
      if (s.clockIn && s.clockIn !== "--") {
        hasClockedIn = true;
        inTime = s.clockIn;
        floorInTime = (s.floorIn && s.floorIn !== "--") ? calculateFloorClockInTime(s.clockIn) : "";
      }
      if (s.clockOut && s.clockOut !== "--") {
        hasClockedOut = true;
        outTime = s.clockOut;
      }
    }
  });

  (CACHED_LOGS_ARRAY || []).forEach(l => {
    if (String(l.email).trim().toLowerCase() === adminEmail && String(l.date).trim() === todayStr) {
      if (l.action === "Clock In") {
        hasClockedIn = true;
        if (!inTime) inTime = l.time;
      } else if (l.action === "Clock Out") {
        hasClockedOut = true;
        if (!outTime) outTime = l.time;
      }
    }
  });

  const resolvedFloorIn = inTime ? calculateFloorClockInTime(inTime) : (floorInTime || "--");

  if (hasClockedOut) {
    btnIn.disabled = true;
    btnIn.title = `Shift completed today (Logged: ${inTime || "--"})`;
    btnOut.disabled = true;
    btnOut.title = "Shift completed today";
    if (inBadge) {
      inBadge.innerText = `✓ In: ${inTime || "--"}`;
      inBadge.classList.remove("hidden");
    }
    if (hint) hint.innerText = `Daily shift completed for today (Floor In: ${resolvedFloorIn}, Out: ${outTime || "--"}).`;
  } else if (hasClockedIn) {
    btnIn.disabled = true;
    btnIn.title = `Already clocked in at ${inTime || "--"} (Floor: ${resolvedFloorIn})`;
    btnOut.disabled = false;
    btnOut.title = "Clock out and conclude daily shift";
    if (inBadge) {
      inBadge.innerText = `✓ Logged ${inTime || resolvedFloorIn}`;
      inBadge.classList.remove("hidden");
    }
    if (hint) hint.innerText = `Active shift since ${resolvedFloorIn}. Ready to clock out.`;
  } else {
    btnIn.disabled = false;
    btnIn.title = "Clock in for morning shift";
    btnOut.disabled = true;
    btnOut.title = "You cannot clock out until you have clocked in for today";
    if (inBadge) inBadge.classList.add("hidden");
    if (hint) hint.innerText = "Clock in first to enable clock out (08:00 AM floor if early)";
  }
}

function triggerAdminClockAction(actionType) {
  hideAlert("adminLogAlert");

  // Strict Client-Side Guard: Prevent Clock Out without Clock In
  if (actionType === "Clock Out") {
    const todayStr = new Date().toISOString().split("T")[0];
    const adminEmail = (currentSession.user.email || "").trim().toLowerCase();
    let hasClockedIn = false;

    (CACHED_SUMMARIES_ARRAY || []).forEach(s => {
      if (String(s.email).trim().toLowerCase() === adminEmail && String(s.date).trim() === todayStr && s.clockIn && s.clockIn !== "--") {
        hasClockedIn = true;
      }
    });

    (CACHED_LOGS_ARRAY || []).forEach(l => {
      if (String(l.email).trim().toLowerCase() === adminEmail && String(l.date).trim() === todayStr && l.action === "Clock In") {
        hasClockedIn = true;
      }
    });

    if (!hasClockedIn) {
      showAlert("adminLogAlert", "Action Blocked: You cannot clock out because you have not clocked in for today yet. Please clock in first.", "danger");
      return;
    }
  }

  showLoader(true, `Acquiring GPS coordinates for Admin ${actionType}...`);

  if (!navigator.geolocation) {
    showLoader(false);
    showAlert("adminLogAlert", "Geolocation is unsupported on this device.", "danger");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      showLoader(true, "Registering Admin attendance event...");
      try {
        const res = await callApi("processActivityLog", {
          email: currentSession.user.email,
          firstName: currentSession.user.firstName,
          lastName: currentSession.user.lastName,
          action: actionType,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude
        });

        showLoader(false);
        if (res.status === "success") {
          showAlert("adminLogAlert", `Admin ${res.action} logged at ${res.time} (${res.location || "Coordinates verified"})`, "success");
          loadAdminDashboard();
        } else {
          showAlert("adminLogAlert", res.message || "Action blocked.", "danger");
        }
      } catch (err) {
        showLoader(false);
        showAlert("adminLogAlert", "Connection Error: " + err.message, "danger");
      }
    },
    (err) => {
      showLoader(false);
      showAlert("adminLogAlert", "GPS access denied. Please grant location permissions.", "danger");
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

/* ==========================================================================
   TAB 1: ACTIVITY LOGS
   ========================================================================== */

function applyAdminLogFilters() {
  const fDateEl = document.getElementById("filterDate");
  const fSearchEl = document.getElementById("filterSearch");
  const selectedDate = fDateEl ? fDateEl.value.trim() : "";
  const searchQuery = fSearchEl ? fSearchEl.value.trim().toLowerCase() : "";

  let loginsCount = 0;
  let logoutsCount = 0;

  const filtered = CACHED_LOGS_ARRAY.filter(log => {
    const matchesDate = (selectedDate === "") || (log.date === selectedDate);
    const fullName = `${log.firstName} ${log.lastName}`.toLowerCase();
    const matchesSearch = (searchQuery === "") || fullName.includes(searchQuery) || log.email.toLowerCase().includes(searchQuery);

    if (matchesDate && matchesSearch) {
      if (log.action === "Clock In") loginsCount++;
      if (log.action === "Clock Out") logoutsCount++;
      return true;
    }
    return false;
  });

  const statLogins = document.getElementById("statLogins");
  const statLogouts = document.getElementById("statLogouts");
  const statDate = document.getElementById("statDateDisplay");

  if (statLogins) statLogins.innerText = loginsCount;
  if (statLogouts) statLogouts.innerText = logoutsCount;
  if (statDate) statDate.innerText = selectedDate || "All Records";

  renderLogsTable(filtered);
}

function resetAdminLogFilters() {
  const todayStr = new Date().toISOString().split("T")[0];
  const fDate = document.getElementById("filterDate");
  const fSearch = document.getElementById("filterSearch");
  if (fDate) fDate.value = todayStr;
  if (fSearch) fSearch.value = "";
  applyAdminLogFilters();
}

function renderLogsTable(logs) {
  const tbody = document.getElementById("logsTableBody");
  if (!tbody) return;

  if (logs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding: 2rem;">No matching telemetry logs found.</td></tr>`;
    return;
  }

  tbody.innerHTML = logs.map(log => {
    const isClockIn = log.action === "Clock In";
    const badgeClass = isClockIn ? "badge-info" : "badge-warning";
    const coordsBadge = (log.lat && log.lon && log.lat !== "0")
      ? `<span class="badge badge-purple" style="font-size: 0.65rem; margin-top: 0.25rem;">GPS: ${log.lat}, ${log.lon}</span>`
      : `<span class="badge" style="font-size: 0.65rem; background: #e2e8f0; color: #475569;">GPS: Cached</span>`;

    const editedBadge = log.editedBy 
      ? `<div style="margin-top: 0.25rem;"><span class="badge badge-pink" style="font-size: 0.65rem;">Edited by: ${log.editedBy}</span></div>` 
      : `<span class="text-muted" style="font-size: 0.75rem;">—</span>`;

    return `
      <tr>
        <td>
          <strong style="color: var(--text-primary); display: block;">${log.firstName} ${log.lastName}</strong>
          <span class="text-muted" style="font-size: 0.75rem;">${log.email}</span>
        </td>
        <td>
          <span style="font-weight: 600;">${log.date}</span><br>
          <span class="text-muted font-mono" style="font-size: 0.75rem;">${log.time}</span>
        </td>
        <td>
          <span class="badge ${badgeClass}">${log.action}</span>
        </td>
        <td style="max-width: 320px;">
          <div style="font-weight: 500; font-size: 0.8rem; line-height: 1.3;">${log.location}</div>
          ${coordsBadge}
        </td>
        <td>
          ${editedBadge}
        </td>
      </tr>
    `;
  }).join("");
}

/* ==========================================================================
   TAB 2: DAILY SUMMARIES & SHIFT EDITING / DELETING
   ========================================================================== */

function applyAdminSummaryFilters() {
  const fDateEl = document.getElementById("filterSummaryDate");
  const fSearchEl = document.getElementById("filterSummarySearch");
  const selectedDate = fDateEl ? fDateEl.value.trim() : "";
  const searchQuery = fSearchEl ? fSearchEl.value.trim().toLowerCase() : "";

  const filtered = CACHED_SUMMARIES_ARRAY.filter(sum => {
    const matchesDate = (selectedDate === "") || (sum.date === selectedDate);
    const fullName = `${sum.firstName} ${sum.lastName}`.toLowerCase();
    const matchesSearch = (searchQuery === "") || fullName.includes(searchQuery) || sum.email.toLowerCase().includes(searchQuery);
    return matchesDate && matchesSearch;
  });

  renderSummariesTable(filtered);
}

function resetAdminSummaryFilters() {
  const fDate = document.getElementById("filterSummaryDate");
  const fSearch = document.getElementById("filterSummarySearch");
  if (fDate) fDate.value = "";
  if (fSearch) fSearch.value = "";
  applyAdminSummaryFilters();
}

function renderSummariesTable(summaries) {
  const tbody = document.getElementById("summariesTableBody");
  if (!tbody) return;

  if (summaries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted" style="padding: 2rem;">No matching daily summaries on record.</td></tr>`;
    return;
  }

  tbody.innerHTML = summaries.map(sum => {
    const statusBadge = sum.status === "Completed"
      ? `<span class="badge badge-success">Completed</span>`
      : `<span class="badge badge-warning">In Progress</span>`;

    const hasOt = sum.overtime && sum.overtime !== "0 mins" && sum.overtime !== "N/A";
    const otBadge = hasOt
      ? `<span class="overtime-pill">${sum.overtime}</span>`
      : `<span class="text-muted" style="font-size: 0.75rem;">${sum.overtime}</span>`;

    return `
      <tr>
        <td>
          <strong style="color: var(--text-primary); display: block;">${sum.firstName} ${sum.lastName}</strong>
          <span class="text-muted" style="font-size: 0.75rem;">${sum.email}</span>
        </td>
        <td style="font-weight: 600;">${sum.date}</td>
        <td>
          <div style="font-size: 0.8rem;"><span class="text-muted">In:</span> ${sum.clockIn}</div>
          <div style="font-size: 0.8rem;"><span class="text-muted">Out:</span> ${sum.clockOut}</div>
        </td>
        <td>
          <div class="floor-time-tag floor-in"><span class="text-muted" style="font-size: 0.7rem;">In:</span> ${sum.floorIn}</div>
          <div class="floor-time-tag floor-out"><span class="text-muted" style="font-size: 0.7rem;">Out:</span> ${sum.floorOut}</div>
        </td>
        <td style="font-weight: 800; color: var(--text-primary);">${sum.totalHours}</td>
        <td>${otBadge}</td>
        <td>${statusBadge}</td>
        <td class="text-right" style="white-space: nowrap;">
          <button onclick="openSummaryEditModal('${sum.summaryId}', '${sum.firstName} ${sum.lastName}', '${sum.date}', '${sum.clockIn}', '${sum.clockOut}')" class="btn btn-secondary btn-sm" style="margin-right: 0.35rem;">
            Edit
          </button>
          <button onclick="deleteDailySummary('${sum.summaryId}', '${sum.date}', '${sum.email}')" class="btn btn-outline-danger btn-sm">
            Delete
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function openSummaryEditModal(sumId, fullName, dateStr, clockIn, clockOut) {
  const modal = document.getElementById("editSummaryModal");
  if (!modal) return;

  document.getElementById("editSumId").value = sumId;
  document.getElementById("editSumName").innerText = fullName;
  document.getElementById("editSumDate").innerText = `Shift Date: ${dateStr}`;
  document.getElementById("editSumIn").value = formatTimeForInput(clockIn);
  document.getElementById("editSumOut").value = formatTimeForInput(clockOut);

  modal.classList.remove("hidden");
}

function closeSummaryEditModal() {
  const modal = document.getElementById("editSummaryModal");
  if (modal) modal.classList.add("hidden");
}

function formatTimeForInput(timeStr) {
  if (!timeStr || timeStr === "--" || timeStr === "N/A") return "";
  const parts = timeStr.split(":");
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:${parts.length > 2 ? parts[2].padStart(2, '0') : "00"}`;
  }
  return "";
}

async function handleSummaryUpdateSave(e) {
  e.preventDefault();
  showLoader(true, "Saving shift modifications and updating totals...");

  const sumId = document.getElementById("editSumId").value;
  const newIn = document.getElementById("editSumIn").value;
  const newOut = document.getElementById("editSumOut").value;

  try {
    const res = await callApi("adminUpdateDailySummary", {
      summaryId: sumId,
      clockIn: newIn,
      clockOut: newOut,
      adminEmail: currentSession.user.email
    });

    showLoader(false);
    closeSummaryEditModal();

    if (res.status === "success") {
      alert("Shift successfully updated!");
      loadAdminDashboard();
    } else {
      alert("Error updating summary: " + res.message);
    }
  } catch (err) {
    showLoader(false);
    alert("Connection Error: " + err.message);
  }
}

async function deleteDailySummary(summaryId, dateStr, email) {
  if (!confirm(`Are you sure you want to permanently delete this shift on ${dateStr}? This will also delete raw activity logs for this user on this day.`)) {
    return;
  }

  showLoader(true, "Deleting daily shift record...");

  try {
    const res = await callApi("adminDeleteDailySummary", {
      summaryId: summaryId,
      dateStr: dateStr,
      email: email,
      adminEmail: currentSession.user.email
    });

    showLoader(false);

    if (res.status === "success") {
      // Immediately reflect status change in cached state and leave badges
      CACHED_LEAVE_ARRAY = (CACHED_LEAVE_ARRAY || []).map(r =>
        String(r.reqId).trim() === String(reqId).trim() ? { ...r, status: newStatus } : r
      );
      updateAdminLeaveBadge(CACHED_LEAVE_ARRAY);
      renderLeaveRequestsTable(CACHED_LEAVE_ARRAY);

      alert(res.message);
      loadAdminDashboard();
    } else {
      alert("Failed to delete record: " + res.message);
    }
  } catch (err) {
    showLoader(false);
    alert("Connection Error: " + err.message);
  }
}

/* ==========================================================================
   TAB 3: WEEKLY SUMMARIES
   ========================================================================== */

function applyAdminWeeklyFilters() {
  const fWeekEl = document.getElementById("filterWeeklyKey");
  const fSearchEl = document.getElementById("filterWeeklySearch");
  const selectedWeek = fWeekEl ? fWeekEl.value.trim().toUpperCase() : "";
  const searchQuery = fSearchEl ? fSearchEl.value.trim().toLowerCase() : "";

  const filtered = CACHED_WEEKLY_ARRAY.filter(w => {
    const matchesWeek = (selectedWeek === "") || (w.weekKey.toUpperCase().includes(selectedWeek));
    const fullName = `${w.firstName} ${w.lastName}`.toLowerCase();
    const matchesSearch = (searchQuery === "") || fullName.includes(searchQuery) || w.email.toLowerCase().includes(searchQuery);
    return matchesWeek && matchesSearch;
  });

  renderWeeklyTable(filtered);
}

function resetAdminWeeklyFilters() {
  const fWeek = document.getElementById("filterWeeklyKey");
  const fSearch = document.getElementById("filterWeeklySearch");
  if (fWeek) fWeek.value = "";
  if (fSearch) fSearch.value = "";
  applyAdminWeeklyFilters();
}

function renderWeeklyTable(weeklyData) {
  const tbody = document.getElementById("weeklyTableBody");
  if (!tbody) return;

  if (weeklyData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">No matching weekly summaries found.</td></tr>`;
    return;
  }

  tbody.innerHTML = weeklyData.map(w => {
    let complianceBadge = `<span class="badge badge-warning">Under Target (&lt;45 hrs)</span>`;
    if (w.complianceStatus.includes("MAX CAP ALERT")) {
      complianceBadge = `<span class="badge badge-danger">🔴 MAX CAP ALERT (55+ hrs)</span>`;
    } else if (w.complianceStatus.includes("Target Met")) {
      complianceBadge = `<span class="badge badge-success">Target Met (Compliant)</span>`;
    }

    const hasOt = w.totalOvertime && w.totalOvertime !== "0 mins" && w.totalOvertime !== "N/A";
    const otBadge = hasOt 
      ? `<span class="overtime-pill">${w.totalOvertime}</span>` 
      : `<span class="text-muted" style="font-size: 0.75rem;">${w.totalOvertime}</span>`;

    return `
      <tr>
        <td>
          <strong style="color: var(--text-primary); display: block;">${w.firstName} ${w.lastName}</strong>
          <span class="text-muted" style="font-size: 0.75rem;">${w.email}</span>
        </td>
        <td><span class="badge badge-info font-mono" style="font-size: 0.8rem;">${w.weekKey}</span></td>
        <td style="font-weight: 800; color: var(--sadv-blue);">${w.totalHours}</td>
        <td>${otBadge}</td>
        <td style="font-weight: 600;">${w.daysWorked} days</td>
        <td>${complianceBadge}</td>
      </tr>
    `;
  }).join("");
}

/* ==========================================================================
   TAB 4: MONTHLY SUMMARIES
   ========================================================================== */

function applyAdminMonthlyFilters() {
  const fMonthEl = document.getElementById("filterMonthlyMonth");
  const fSearchEl = document.getElementById("filterMonthlySearch");
  const selectedMonth = fMonthEl ? fMonthEl.value.trim() : "";
  const searchQuery = fSearchEl ? fSearchEl.value.trim().toLowerCase() : "";

  const filtered = CACHED_MONTHLY_ARRAY.filter(m => {
    const matchesMonth = (selectedMonth === "") || (m.month === selectedMonth);
    const fullName = `${m.firstName} ${m.lastName}`.toLowerCase();
    const matchesSearch = (searchQuery === "") || fullName.includes(searchQuery) || m.email.toLowerCase().includes(searchQuery);
    return matchesMonth && matchesSearch;
  });

  renderMonthlyTable(filtered);
}

function resetAdminMonthlyFilters() {
  const fMonth = document.getElementById("filterMonthlyMonth");
  const fSearch = document.getElementById("filterMonthlySearch");
  if (fMonth) fMonth.value = "";
  if (fSearch) fSearch.value = "";
  applyAdminMonthlyFilters();
}

function renderMonthlyTable(monthlyData) {
  const tbody = document.getElementById("monthlyTableBody");
  if (!tbody) return;

  if (monthlyData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">No matching monthly summaries found.</td></tr>`;
    return;
  }

  tbody.innerHTML = monthlyData.map(m => {
    const hasOt = m.totalOvertime && m.totalOvertime !== "0 mins" && m.totalOvertime !== "N/A";
    const otBadge = hasOt 
      ? `<span class="overtime-pill">${m.totalOvertime}</span>` 
      : `<span class="text-muted" style="font-size: 0.75rem;">${m.totalOvertime}</span>`;

    return `
      <tr>
        <td>
          <strong style="color: var(--text-primary); display: block;">${m.firstName} ${m.lastName}</strong>
          <span class="text-muted" style="font-size: 0.75rem;">${m.email}</span>
        </td>
        <td><strong style="color: var(--sadv-blue);">${m.month}</strong></td>
        <td style="font-weight: 800; font-size: 0.95rem;">${m.totalHours}</td>
        <td>${otBadge}</td>
        <td style="font-weight: 600; color: #065f46;">${m.daysWorked} days</td>
        <td class="font-mono text-muted" style="font-size: 0.75rem;">${m.lastUpdated}</td>
      </tr>
    `;
  }).join("");
}

/* ==========================================================================
   TAB 5: LEAVE APPLICATIONS
   ========================================================================== */

function updateAdminLeaveBadge(requests) {
  const tabBadge = document.getElementById("adminLeaveBadge");
  const headerBadge = document.getElementById("adminLeaveHeaderBadge");
  const pendingCount = (requests || []).filter(r => String(r.status || "").trim() === "Pending").length;

  if (tabBadge) {
    if (pendingCount > 0) {
      tabBadge.innerText = pendingCount;
      tabBadge.classList.remove("hidden");
    } else {
      tabBadge.innerText = "0";
      tabBadge.classList.add("hidden");
    }
  }

  if (headerBadge) {
    if (pendingCount > 0) {
      headerBadge.innerText = `${pendingCount} Pending`;
      headerBadge.className = "badge badge-warning";
    } else {
      headerBadge.innerText = "All Reviewed";
      headerBadge.className = "badge badge-success";
    }
  }
}

function renderLeaveRequestsTable(requests) {
  const tbody = document.getElementById("leaveTableBody");
  if (!tbody) return;

  if (requests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding: 2rem;">No staff leave applications recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = requests.map(req => {
    let badgeClass = "badge-warning";
    if (req.status === "Approved") badgeClass = "badge-success";
    if (req.status === "Rejected") badgeClass = "badge-danger";

    const actions = `
      <div style="display: flex; justify-content: flex-end; align-items: center; gap: 0.35rem; flex-wrap: wrap;">
        ${req.status === "Pending" ? `
          <button onclick="handleLeaveAction('${req.reqId}', 'Approved')" class="btn btn-primary btn-sm" title="Approve Request">Approve</button>
          <button onclick="handleLeaveAction('${req.reqId}', 'Rejected')" class="btn btn-outline-danger btn-sm" title="Reject Request">Reject</button>
        ` : `<span class="text-muted" style="font-size: 0.8rem; font-style: italic; margin-right: 0.25rem;">${req.status}</span>`}
        <button onclick="downloadLeaveDocument('${req.reqId}', 'pdf')" class="btn btn-secondary btn-sm" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" title="Download Signed Leave Form (PDF)">
          📄 PDF
        </button>
        <button onclick="downloadLeaveDocument('${req.reqId}', 'word')" class="btn btn-secondary btn-sm" style="padding: 0.25rem 0.5rem; font-size: 0.75rem; background: #2b579a; color: #fff; border-color: #2b579a;" title="Download Editable Leave Form (Word)">
          📝 Word
        </button>
      </div>
    `;

    return `
      <tr>
        <td>
          <strong style="color: var(--text-primary); display: block;">${req.firstName} ${req.lastName}</strong>
          <span class="text-muted" style="font-size: 0.75rem;">${req.email}</span>
        </td>
        <td><strong style="color: var(--sadv-blue);">${req.type} Leave</strong></td>
        <td>
          <div style="font-size: 0.8rem; font-weight: 600;">${req.startDate} to ${req.endDate}</div>
          <span class="text-muted" style="font-size: 0.7rem;">Submitted: ${req.submittedDate}</span>
        </td>
        <td><span class="badge ${badgeClass}">${req.status}</span></td>
        <td class="text-right">${actions}</td>
      </tr>
    `;
  }).join("");
}

async function handleLeaveAction(reqId, newStatus) {
  showLoader(true, `Updating leave application ${reqId} to ${newStatus}...`);

  try {
    const res = await callApi("adminUpdateLeaveStatus", { reqId, newStatus });
    showLoader(false);

    if (res.status === "success") {
      // Immediately reflect status change in cached state and leave badges
      CACHED_LEAVE_ARRAY = (CACHED_LEAVE_ARRAY || []).map(r =>
        String(r.reqId).trim() === String(reqId).trim() ? { ...r, status: newStatus } : r
      );
      updateAdminLeaveBadge(CACHED_LEAVE_ARRAY);
      renderLeaveRequestsTable(CACHED_LEAVE_ARRAY);

      alert(res.message);
      loadAdminDashboard();
    } else {
      alert("Error: " + res.message);
    }
  } catch (err) {
    showLoader(false);
    alert("Connection Error: " + err.message);
  }
}

async function downloadLeaveDocument(reqId, format = 'pdf') {
  const isWord = (format === 'word' || format === 'doc');
  const typeLabel = isWord ? "Word Document (.DOC)" : "PDF Document";
  showLoader(true, `Generating official MolaDira leave request ${typeLabel}...`);

  try {
    const res = await callApi("exportLeaveRequestDocument", { reqId, format });
    showLoader(false);

    if (res.status === "success") {
      triggerNativeDownload(res.base64, res.mimeType, res.filename);
    } else {
      alert("Leave document export failed: " + (res.message || "Unknown error"));
    }
  } catch (err) {
    showLoader(false);
    alert("Connection Error exporting leave document: " + err.message);
  }
}

/* ==========================================================================
   TAB 6: STAFF DIRECTORY
   ========================================================================== */

function renderStaffProfilesTable(employees) {
  const tbody = document.getElementById("usersTableBody");
  if (!tbody) return;

  if (employees.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted" style="padding: 2rem;">No registered staff profiles found.</td></tr>`;
    return;
  }

  tbody.innerHTML = employees.map(emp => {
    const workBadge = emp.workStatus === "On Leave" 
      ? `<span class="badge badge-warning">On Leave</span>`
      : `<span class="badge badge-success">Active</span>`;

    const standingBadge = emp.accountStanding === "Verified"
      ? `<span class="badge badge-info">Verified</span>`
      : `<span class="badge badge-danger">Blocked</span>`;

    return `
      <tr>
        <td>
          <strong style="color: var(--text-primary); display: block;">${emp.firstName} ${emp.lastName}</strong>
          <span class="text-muted" style="font-size: 0.75rem;">${emp.email} &bull; ${emp.accountType}</span>
        </td>
        <td>${workBadge}</td>
        <td>${standingBadge}</td>
        <td class="text-right">
          <button onclick="openEditModal('${emp.email}', '${emp.firstName}', '${emp.lastName}', '${emp.accountStanding}')" class="btn btn-secondary btn-sm">
            Modify Profile
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function openEditModal(email, first, last, standing) {
  const modal = document.getElementById("editModal");
  if (!modal) return;

  document.getElementById("editEmail").value = email;
  document.getElementById("editFirst").value = first;
  document.getElementById("editLast").value = last;
  document.getElementById("editStatus").value = standing;
  document.getElementById("editPassword").value = "";

  modal.classList.remove("hidden");
}

function closeEditModal() {
  const modal = document.getElementById("editModal");
  if (modal) modal.classList.add("hidden");
}

async function handleAdminUpdateSave(e) {
  e.preventDefault();
  showLoader(true, "Updating staff directory records...");

  const email = document.getElementById("editEmail").value;
  const firstName = document.getElementById("editFirst").value;
  const lastName = document.getElementById("editLast").value;
  const status = document.getElementById("editStatus").value;
  const newPassword = document.getElementById("editPassword").value;

  try {
    const res = await callApi("adminUpdateUser", {
      targetEmail: email,
      firstName: firstName,
      lastName: lastName,
      status: status,
      newPassword: newPassword
    });

    showLoader(false);
    closeEditModal();

    if (res.status === "success") {
      alert("Staff profile successfully updated!");
      loadAdminDashboard();
    } else {
      alert("Error: " + res.message);
    }
  } catch (err) {
    showLoader(false);
    alert("Connection Error: " + err.message);
  }
}

/* ==========================================================================
   TAB 7: TIMESHEET EXPORTS (PDF / CSV / ZIP)
   ========================================================================== */

function populateExportDropdown(employees) {
  const select = document.getElementById("exportEmail");
  if (!select) return;

  const previousValue = select.value;
  select.innerHTML = "";
  const optAll = document.createElement("option");
  optAll.value = "ALL";
  optAll.text = "All Employees (Bulk ZIP & Clock-In Report)";
  select.appendChild(optAll);

  employees.forEach(emp => {
    const opt = document.createElement("option");
    opt.value = emp.email;
    opt.text = `${emp.firstName} ${emp.lastName} (${emp.email})`;
    select.appendChild(opt);
  });

  if (previousValue && Array.from(select.options).some(o => o.value === previousValue)) {
    select.value = previousValue;
  }
}

async function handleExport(format) {
  hideAlert("exportAlert");
  const email = document.getElementById("exportEmail").value;
  const startDate = document.getElementById("exportStart").value;
  const endDate = document.getElementById("exportEnd").value;

  if (email === "ALL") {
    showAlert("exportAlert", "Single PDF/Word/CSV export requires a specific employee. Select an employee or use the batch ZIP export.", "danger");
    return;
  }

  if (!startDate || !endDate) {
    showAlert("exportAlert", "Please specify both Start Date and End Date.", "danger");
    return;
  }

  if (new Date(startDate) > new Date(endDate)) {
    showAlert("exportAlert", "Start Date cannot be after End Date.", "danger");
    return;
  }

  showLoader(true, `Generating official SADV ${format.toUpperCase()} timesheet...`);

  try {
    const res = await callApi("exportTimesheetData", { email, startDate, endDate, format });
    showLoader(false);

    if (res.status === "success") {
      triggerNativeDownload(res.base64, res.mimeType, res.filename);
      showAlert("exportAlert", `${format.toUpperCase()} timesheet generated and downloaded successfully!`, "success");
    } else {
      showAlert("exportAlert", res.message || "Failed to generate timesheet.", "danger");
    }
  } catch (err) {
    showLoader(false);
    showAlert("exportAlert", "Export Error: " + err.message, "danger");
  }
}

async function requestZipExport(format = 'pdf') {
  hideAlert("exportAlert");
  const email = document.getElementById("exportEmail").value;
  const startDate = document.getElementById("exportStart").value;
  const endDate = document.getElementById("exportEnd").value;

  if (!startDate || !endDate) {
    showAlert("exportAlert", "Please specify both Start Date and End Date.", "danger");
    return;
  }

  if (new Date(startDate) > new Date(endDate)) {
    showAlert("exportAlert", "Start Date cannot be after End Date.", "danger");
    return;
  }

  const isWord = (format === 'word' || format === 'doc');
  const typeLabel = isWord ? "Word documents (.DOC)" : "PDFs";
  showLoader(true, `Compiling multi-employee SADV timesheet ${typeLabel} ZIP archive...`);

  try {
    const res = await callApi("generateTimesheetsZip", { email, startDate, endDate, format });
    showLoader(false);

    if (res.status === "success") {
      triggerNativeDownload(res.base64, res.mimeType, res.filename);
      showAlert("exportAlert", `Bulk ${isWord ? "Word" : "PDF"} ZIP Archive downloaded successfully!`, "success");
    } else {
      showAlert("exportAlert", res.message || "ZIP generation failed.", "danger");
    }
  } catch (err) {
    showLoader(false);
    showAlert("exportAlert", "ZIP Export Error: " + err.message, "danger");
  }
}

/* ==========================================================================
   EMPLOYEE CLOCK-IN TIMES REPORT (LIVE PREVIEW MATRIX & PDF/XLSX EXPORTS)
   ========================================================================== */

function parseClockInTimeClient(timeStr) {
  if (!timeStr || timeStr === "--" || timeStr === "N/A") return null;
  const cleanStr = String(timeStr).trim().toUpperCase();
  const isPM = cleanStr.includes("PM");
  const isAM = cleanStr.includes("AM");
  const matches = cleanStr.match(/\d+/g);
  if (!matches || matches.length < 2) return null;

  let hours = parseInt(matches[0], 10);
  const minutes = parseInt(matches[1], 10);
  if (isNaN(hours) || isNaN(minutes)) return null;
  if (isPM && hours < 12) hours += 12;
  if (isAM && hours === 12) hours = 0;

  const displayTime = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  const mins = hours * 60 + minutes;
  const isLate = mins > 480;
  const lateMins = isLate ? mins - 480 : 0;
  const floorTime = calculateFloorClockInTime(timeStr);

  return {
    rawTime: String(timeStr).trim(),
    displayTime,
    mins,
    floorTime,
    isLate,
    lateMins
  };
}

function formatLateDurationClient(lateMins) {
  if (lateMins <= 0) return "On Time";
  const hrs = Math.floor(lateMins / 60);
  const mins = lateMins % 60;
  if (hrs === 0) return `Late by ${mins} min${mins === 1 ? "" : "s"}`;
  if (mins === 0) return `Late by ${hrs} hr${hrs === 1 ? "" : "s"}`;
  return `Late by ${hrs} hr${hrs === 1 ? "" : "s"} ${mins} min${mins === 1 ? "" : "s"}`;
}

function escapeHtmlClient(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseIsoDateClient(isoStr) {
  const parts = String(isoStr || "").trim().split("-");
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return new Date(y, m - 1, d, 12, 0, 0);
}

function buildClientClockInMatrix(scopeEmail, startDateStr, endDateStr, sortBy) {
  const startDt = parseIsoDateClient(startDateStr);
  const endDt = parseIsoDateClient(endDateStr);
  if (!startDt || !endDt || startDt > endDt) {
    return null;
  }

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dateColumns = [];
  const dateSet = {};
  const cursor = new Date(startDt.getTime());
  let guard = 0;

  while (cursor <= endDt && guard < 366) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    const iso = `${y}-${m}-${d}`;
    const shortLabel = `${d} ${months[cursor.getMonth()]}`;
    const dayShort = days[cursor.getDay()];
    dateColumns.push({
      iso,
      label: `${shortLabel} (${dayShort})`,
      shortLabel,
      dayShort
    });
    dateSet[iso] = true;
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }

  const targetScope = String(scopeEmail || "ALL").trim();
  const isAll = targetScope.toUpperCase() === "ALL";
  const targetEmailLower = targetScope.toLowerCase();

  const employeesMap = {};
  (CACHED_EMPLOYEES_ARRAY || []).forEach(emp => {
    const uEmail = String(emp.email || "").trim().toLowerCase();
    if (!uEmail) return;
    if (!isAll && uEmail !== targetEmailLower) return;
    if (isAll && String(emp.accountStanding || "").trim() === "Blocked") return;
    employeesMap[uEmail] = {
      email: uEmail,
      firstName: emp.firstName || "",
      lastName: emp.lastName || "",
      fullName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || uEmail,
      clockIns: {}
    };
  });

  function ensureEmployee(empEmail, fName, lName) {
    if (!employeesMap[empEmail]) {
      employeesMap[empEmail] = {
        email: empEmail,
        firstName: fName || "",
        lastName: lName || "",
        fullName: `${fName || ""} ${lName || ""}`.trim() || empEmail,
        clockIns: {}
      };
    }
    return employeesMap[empEmail];
  }

  // 1. Merge Clock In records from Activity_Logs (strictly Clock In only)
  (CACHED_LOGS_ARRAY || []).forEach(log => {
    if (String(log.action || "").trim() !== "Clock In") return;
    const lDate = String(log.date || "").trim();
    if (!dateSet[lDate]) return;
    const lEmail = String(log.email || "").trim().toLowerCase();
    if (!lEmail) return;
    if (!isAll && lEmail !== targetEmailLower) return;

    const parsed = parseClockInTimeClient(log.time);
    if (!parsed) return;
    parsed.edited = !!(log.editedBy && String(log.editedBy).trim() !== "" && String(log.editedBy).trim() !== "System Automation");

    const emp = ensureEmployee(lEmail, log.firstName, log.lastName);
    const existing = emp.clockIns[lDate];
    if (!existing || (parsed.edited && !existing.edited) || (parsed.edited === existing.edited && parsed.mins < existing.mins)) {
      emp.clockIns[lDate] = parsed;
    }
  });

  // 2. Merge Clock In records from Daily_Summaries (respects admin edits; never includes Clock Out)
  (CACHED_SUMMARIES_ARRAY || []).forEach(sum => {
    const sDate = String(sum.date || "").trim();
    if (!dateSet[sDate]) return;
    const sEmail = String(sum.email || "").trim().toLowerCase();
    if (!sEmail) return;
    if (!isAll && sEmail !== targetEmailLower) return;

    const parsed = parseClockInTimeClient(sum.clockIn);
    if (!parsed) return;

    const emp = ensureEmployee(sEmail, sum.firstName, sum.lastName);
    const existing = emp.clockIns[sDate];
    parsed.edited = existing ? existing.edited : false;
    emp.clockIns[sDate] = parsed;
  });

  const activeSort = sortBy || "name_asc";
  if (activeSort === "date_desc") {
    dateColumns.reverse();
  }

  const rows = Object.values(employeesMap).map(emp => {
    let daysClockedIn = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let earliestMins = null;
    let latestMins = null;

    dateColumns.forEach(dc => {
      const rec = emp.clockIns[dc.iso];
      if (rec) {
        daysClockedIn++;
        if (rec.isLate) lateCount++;
        else onTimeCount++;
        if (earliestMins === null || rec.mins < earliestMins) earliestMins = rec.mins;
        if (latestMins === null || rec.mins > latestMins) latestMins = rec.mins;
      }
    });

    return { ...emp, daysClockedIn, onTimeCount, lateCount, earliestMins, latestMins };
  });

  rows.sort((a, b) => {
    switch (activeSort) {
      case "name_desc":
        return b.fullName.localeCompare(a.fullName);
      case "time_asc": {
        const av = a.earliestMins === null ? 99999 : a.earliestMins;
        const bv = b.earliestMins === null ? 99999 : b.earliestMins;
        return av !== bv ? av - bv : a.fullName.localeCompare(b.fullName);
      }
      case "time_desc": {
        const av = a.latestMins === null ? -1 : a.latestMins;
        const bv = b.latestMins === null ? -1 : b.latestMins;
        return av !== bv ? bv - av : a.fullName.localeCompare(b.fullName);
      }
      case "late_first": {
        if (b.lateCount !== a.lateCount) return b.lateCount - a.lateCount;
        const av = a.latestMins === null ? -1 : a.latestMins;
        const bv = b.latestMins === null ? -1 : b.latestMins;
        return av !== bv ? bv - av : a.fullName.localeCompare(b.fullName);
      }
      case "ontime_first": {
        if (b.onTimeCount !== a.onTimeCount) return b.onTimeCount - a.onTimeCount;
        if (a.lateCount !== b.lateCount) return a.lateCount - b.lateCount;
        const av = a.earliestMins === null ? 99999 : a.earliestMins;
        const bv = b.earliestMins === null ? 99999 : b.earliestMins;
        return av !== bv ? av - bv : a.fullName.localeCompare(b.fullName);
      }
      case "name_asc":
      case "date_asc":
      case "date_desc":
      default:
        return a.fullName.localeCompare(b.fullName);
    }
  });

  const dailyTotals = {};
  dateColumns.forEach(dc => { dailyTotals[dc.iso] = 0; });

  let totalClockIns = 0;
  let onTimeCount = 0;
  let lateCount = 0;

  rows.forEach(emp => {
    totalClockIns += emp.daysClockedIn;
    onTimeCount += emp.onTimeCount;
    lateCount += emp.lateCount;
    dateColumns.forEach(dc => {
      if (emp.clockIns[dc.iso]) dailyTotals[dc.iso]++;
    });
  });

  return {
    dateColumns,
    rows,
    dailyTotals,
    sortBy: activeSort,
    kpis: {
      employeesCount: rows.length,
      totalDays: dateColumns.length,
      totalClockIns,
      onTimeCount,
      lateCount
    }
  };
}

function toggleClockInHeaderSort(columnType) {
  const sortSelect = document.getElementById("clockInSortBy");
  if (!sortSelect) return;
  const current = sortSelect.value;

  if (columnType === "employee") {
    sortSelect.value = current === "name_asc" ? "name_desc" : "name_asc";
  } else if (columnType === "date") {
    sortSelect.value = current === "date_desc" ? "date_asc" : "date_desc";
  }
  renderClockInReportPreview();
}

function renderClockInReportPreview() {
  const emailEl = document.getElementById("exportEmail");
  const startEl = document.getElementById("exportStart");
  const endEl = document.getElementById("exportEnd");
  const sortEl = document.getElementById("clockInSortBy");
  const thead = document.getElementById("clockInMatrixHead");
  const tbody = document.getElementById("clockInMatrixBody");
  const tfoot = document.getElementById("clockInMatrixFoot");
  const countBadge = document.getElementById("clockInReportCountBadge");

  if (!thead || !tbody || !tfoot) return;

  const email = emailEl ? emailEl.value : "ALL";
  const startDate = startEl ? startEl.value : "";
  const endDate = endEl ? endEl.value : "";
  const sortBy = sortEl ? sortEl.value : "name_asc";

  const setKpis = (emps, tot, onT, late) => {
    const e1 = document.getElementById("ciKpiEmployees");
    const e2 = document.getElementById("ciKpiTotal");
    const e3 = document.getElementById("ciKpiOnTime");
    const e4 = document.getElementById("ciKpiLate");
    if (e1) e1.innerText = emps;
    if (e2) e2.innerText = tot;
    if (e3) e3.innerText = onT;
    if (e4) e4.innerText = late;
    if (countBadge) {
      countBadge.innerText = `${emps} Employee${emps === 1 ? "" : "s"} • ${tot} Clock-In${tot === 1 ? "" : "s"}`;
    }
  };

  if (!startDate || !endDate) {
    thead.innerHTML = "";
    tfoot.innerHTML = "";
    tbody.innerHTML = `<tr><td class="text-center text-muted" style="padding: 1.5rem;">Select both Start Date and End Date to preview clock-in times.</td></tr>`;
    setKpis(0, 0, 0, 0);
    return;
  }

  if (parseIsoDateClient(startDate) > parseIsoDateClient(endDate)) {
    thead.innerHTML = "";
    tfoot.innerHTML = "";
    tbody.innerHTML = `<tr><td class="text-center" style="padding: 1.5rem; color: var(--color-danger); font-weight: 600;">Start Date cannot be after End Date.</td></tr>`;
    setKpis(0, 0, 0, 0);
    return;
  }

  const matrix = buildClientClockInMatrix(email, startDate, endDate, sortBy);
  if (!matrix) return;

  setKpis(matrix.kpis.employeesCount, matrix.kpis.totalClockIns, matrix.kpis.onTimeCount, matrix.kpis.lateCount);

  const empSortIndicator = sortBy === "name_asc" ? " ▲" : (sortBy === "name_desc" ? " ▼" : " ⇅");
  const dateSortIndicator = sortBy === "date_desc" ? " ▼" : (sortBy === "date_asc" ? " ▲" : " ⇅");

  // Header row
  const dateHeaderCells = matrix.dateColumns.map(dc => `
    <th class="ci-sortable" onclick="toggleClockInHeaderSort('date')" title="Click to toggle Date column order (Oldest ↔ Newest)">
      <div>${escapeHtmlClient(dc.shortLabel)} <span style="opacity:0.75;font-size:0.65rem;">${dateSortIndicator}</span></div>
      <div style="font-weight: 500; opacity: 0.85; font-size: 0.66rem;">(${escapeHtmlClient(dc.dayShort)})</div>
    </th>
  `).join("");

  thead.innerHTML = `
    <tr>
      <th class="ci-sticky-num">#</th>
      <th class="ci-sticky-emp ci-sortable" onclick="toggleClockInHeaderSort('employee')" title="Click to toggle Employee Name sort (A → Z / Z → A)">
        Employee <span style="opacity:0.85;">${empSortIndicator}</span>
      </th>
      ${dateHeaderCells}
      <th style="background: #033566;">Days</th>
    </tr>
  `;

  // Body rows
  if (matrix.rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${matrix.dateColumns.length + 3}" class="text-center text-muted" style="padding: 1.75rem;">No employees found for the selected filter criteria.</td></tr>`;
  } else {
    tbody.innerHTML = matrix.rows.map((emp, idx) => {
      const cellsHtml = matrix.dateColumns.map(dc => {
        const rec = emp.clockIns[dc.iso];
        if (!rec) {
          return `<td class="ci-cell-empty" title="${escapeHtmlClient(emp.fullName)} — ${escapeHtmlClient(dc.label)}: No clock-in recorded">--</td>`;
        }
        const statusText = rec.isLate ? formatLateDurationClient(rec.lateMins) : "On Time (≤ 08:00)";
        const tooltip = `${emp.fullName} (${dc.label})\nActual Clock-In: ${rec.rawTime}\nFloor Time: ${rec.floorTime}\nStatus: ${statusText}${rec.edited ? "\n(Admin Edited)" : ""}`;
        const cellClass = rec.isLate ? "ci-cell-late" : "ci-cell-ontime";
        return `<td class="${cellClass}" title="${escapeHtmlClient(tooltip)}">${escapeHtmlClient(rec.displayTime)}</td>`;
      }).join("");

      return `
        <tr>
          <td class="ci-sticky-num">${idx + 1}</td>
          <td class="ci-sticky-emp">
            <strong style="display: block; color: var(--text-primary); font-size: 0.8rem;">${escapeHtmlClient(emp.fullName)}</strong>
            <span class="text-muted" style="font-size: 0.7rem;">${escapeHtmlClient(emp.email)}</span>
          </td>
          ${cellsHtml}
          <td class="ci-cell-days">${emp.daysClockedIn} / ${matrix.kpis.totalDays}</td>
        </tr>
      `;
    }).join("");
  }

  // Footer row: Daily Clock-In Totals
  const footerDateCells = matrix.dateColumns.map(dc => `
    <td title="Total clock-ins on ${escapeHtmlClient(dc.label)}">${matrix.dailyTotals[dc.iso] || 0}</td>
  `).join("");

  tfoot.innerHTML = `
    <tr>
      <td colspan="2" class="ci-sticky-footer">DAILY CLOCK-IN TOTALS</td>
      ${footerDateCells}
      <td title="Grand total clock-ins in selected range">${matrix.kpis.totalClockIns}</td>
    </tr>
  `;
}

async function handleClockInReportExport(format) {
  hideAlert("clockInReportAlert");
  const email = document.getElementById("exportEmail").value || "ALL";
  const startDate = document.getElementById("exportStart").value;
  const endDate = document.getElementById("exportEnd").value;
  const sortBy = document.getElementById("clockInSortBy").value || "name_asc";

  if (!startDate || !endDate) {
    showAlert("clockInReportAlert", "Please specify both Start Date and End Date.", "danger");
    return;
  }

  if (parseIsoDateClient(startDate) > parseIsoDateClient(endDate)) {
    showAlert("clockInReportAlert", "Start Date cannot be after End Date.", "danger");
    return;
  }

  const label = format === "xlsx" ? "Excel (.xlsx)" : "PDF";
  showLoader(true, `Generating SADV Employee Clock-In Times Report (${label})...`);

  try {
    const res = await callApi("exportClockInReport", { email, startDate, endDate, sortBy, format });
    showLoader(false);

    if (res.status === "success") {
      triggerNativeDownload(res.base64, res.mimeType, res.filename);
      showAlert("clockInReportAlert", `Employee Clock-In Times Report (${label}) downloaded successfully!`, "success");
    } else {
      showAlert("clockInReportAlert", res.message || `Failed to generate Clock-In ${label} report.`, "danger");
    }
  } catch (err) {
    showLoader(false);
    showAlert("clockInReportAlert", "Clock-In Export Error: " + err.message, "danger");
  }
}

/* ==========================================================================
   MAINTENANCE UTILITIES
   ========================================================================== */

async function triggerFloorTimeReset() {
  if (!confirm("Reset all historical shift Clock-Out floor times to 17:00 (13:00 Saturday) and recalculate standard hours?")) return;
  showLoader(true, "Resetting floor times across database...");

  try {
    const res = await callApi("resetClockOutFloorTimes");
    showLoader(false);
    alert(res.message);
    loadAdminDashboard();
  } catch (err) {
    showLoader(false);
    alert("Reset Error: " + err.message);
  }
}
