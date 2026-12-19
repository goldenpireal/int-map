/*
 * admin.js — the /admin/ review chamber backed by Supabase Auth + RLS + RPC.
 * Mirrors roadmaps/admin.py:
 *   - Opens on "Pending review" by default
 *   - Filter by status (Pending, Approved, Rejected, All) & search
 *   - Bulk Approve / Reject actions
 *   - Review detail screen with live map preview (/preview/<id>/), outline,
 *     private admin_notes, inline checkpoint/resource editor, Save & Delete
 */
(function () {
  "use strict";

  var api = window.RoadkeepAPI;
  var siteName = api.siteName();
  document.title = siteName + " admin";
  document.getElementById("admin-site-header").textContent = siteName + " — review chamber";

  var loginView = document.getElementById("login-view");
  var loginForm = document.getElementById("login-form");
  var loginError = document.getElementById("login-error");
  var loginBtn = document.getElementById("login-btn");

  var adminView = document.getElementById("admin-view");
  var breadcrumbs = document.getElementById("admin-breadcrumbs");
  var bcSep = document.getElementById("bc-sep");
  var bcCurrent = document.getElementById("bc-current");
  var bcHome = document.getElementById("bc-home");
  var userEmailEl = document.getElementById("admin-user-email");
  var logoutBtn = document.getElementById("btn-logout");
  var msgBox = document.getElementById("admin-message");

  var listView = document.getElementById("list-view");
  var musicView = document.getElementById("music-view");
  var musicAddForm = document.getElementById("music-add-form");
  var musicUploadBtn = document.getElementById("m-upload-btn");
  var musicTbody = document.getElementById("music-tbody");
  var musicEmpty = document.getElementById("music-empty");
  var tbody = document.getElementById("roadmap-tbody");
  var emptyBox = document.getElementById("admin-empty");
  var countEl = document.getElementById("admin-count");
  var checkAll = document.getElementById("check-all");
  var selCount = document.getElementById("selection-count");
  var bulkAction = document.getElementById("bulk-action");
  var searchForm = document.getElementById("admin-search-form");
  var searchInput = document.getElementById("admin-search");
  var clearSearchBtn = document.getElementById("btn-clear-search");

  var detailView = document.getElementById("detail-view");
  var detailHeading = document.getElementById("detail-heading");
  var editForm = document.getElementById("edit-form");
  var fStatus = document.getElementById("f-status");
  var fNotes = document.getElementById("f-notes");
  var fPreviewLink = document.getElementById("f-preview-link");
  var fOutline = document.getElementById("f-outline");
  var fTitle = document.getElementById("f-title");
  var fSlug = document.getElementById("f-slug");
  var fDesc = document.getElementById("f-desc");
  var fSubName = document.getElementById("f-sub-name");
  var fSubEmail = document.getElementById("f-sub-email");
  var fDates = document.getElementById("f-dates");
  var editCheckpoints = document.getElementById("edit-checkpoints");
  var saveBtn = document.getElementById("btn-save");
  var deleteBtn = document.getElementById("btn-delete");

  var currentStatus = "pending";
  var currentQuery = "";
  var loadedRows = [];
  var editingRow = null;

  function showMsg(text, kind) {
    msgBox.textContent = text;
    msgBox.className = "msg" + (kind ? " msg--" + kind : "");
    msgBox.hidden = false;
  }
  function clearMsg() { msgBox.hidden = true; msgBox.textContent = ""; }

  function statusLabel(s) {
    if (s === "approved") return "Approved (public)";
    if (s === "rejected") return "Rejected";
    return "Pending review";
  }

  function formatDate(iso) {
    if (!iso) return "-";
    try { return new Date(iso).toLocaleString(); } catch (e) { return iso; }
  }

  function safeHref(url) {
    try {
      var u = new URL(url);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch (e) { /* invalid */ }
    return null;
  }

  /* ---------- Auth state --------------------------------------------------- */

  function showLogin() {
    loginView.hidden = false;
    adminView.hidden = true;
    breadcrumbs.hidden = true;
    userEmailEl.hidden = true;
    logoutBtn.hidden = true;
  }

  function showAdmin(session) {
    loginView.hidden = true;
    adminView.hidden = false;
    breadcrumbs.hidden = false;
    userEmailEl.textContent = (session.user && session.user.email) || "";
    userEmailEl.hidden = !userEmailEl.textContent;
    logoutBtn.hidden = false;

    var params = new URLSearchParams(window.location.search);
    var editId = params.get("edit");
    loadList(editId ? Number(editId) : null);
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    loginError.hidden = true;
    loginBtn.disabled = true;
    var email = loginForm.elements.email.value.trim();
    var password = loginForm.elements.password.value;
    api.signIn(email, password)
      .then(function (session) {
        loginBtn.disabled = false;
        loginForm.reset();
        showAdmin(session);
      })
      .catch(function (err) {
        loginBtn.disabled = false;
        loginError.textContent = err.message || "Sign in failed.";
        loginError.hidden = false;
      });
  });

  logoutBtn.addEventListener("click", function () {
    api.signOut().then(showLogin);
  });

  /* ---------- List View ---------------------------------------------------- */

  function updateSelectionCount() {
    var checks = tbody.querySelectorAll('input[type="checkbox"]');
    var checked = tbody.querySelectorAll('input[type="checkbox"]:checked');
    selCount.textContent = checked.length + " selected";
    checkAll.checked = checks.length > 0 && checked.length === checks.length;
  }

  checkAll.addEventListener("change", function () {
    tbody.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.checked = checkAll.checked;
    });
    updateSelectionCount();
  });

  function renderList(rows) {
    loadedRows = rows;
    tbody.replaceChildren();
    checkAll.checked = false;

    if (!rows.length) {
      emptyBox.hidden = false;
      countEl.textContent = "0 roadmaps";
      updateSelectionCount();
      return;
    }

    emptyBox.hidden = true;
    rows.forEach(function (r) {
      var tr = document.createElement("tr");

      var tdCheck = document.createElement("td");
      tdCheck.className = "col-check";
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = String(r.id);
      cb.setAttribute("aria-label", "Select " + r.title);
      cb.addEventListener("change", updateSelectionCount);
      tdCheck.appendChild(cb);
      tr.appendChild(tdCheck);

      var tdTitle = document.createElement("td");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "row-title-btn";
      btn.textContent = r.title;
      btn.addEventListener("click", function () { openDetail(r); });
      tdTitle.appendChild(btn);
      tr.appendChild(tdTitle);

      var tdStatus = document.createElement("td");
      var badge = document.createElement("span");
      badge.className = "status-badge status-badge--" + r.status;
      badge.textContent = statusLabel(r.status);
      tdStatus.appendChild(badge);
      tr.appendChild(tdStatus);

      var tdSub = document.createElement("td");
      tdSub.textContent = r.submitter_name || "-";
      tr.appendChild(tdSub);

      var tdSteps = document.createElement("td");
      tdSteps.textContent = String((r.checkpoints || []).length);
      tr.appendChild(tdSteps);

      var tdDate = document.createElement("td");
      tdDate.textContent = formatDate(r.created_at);
      tr.appendChild(tdDate);

      tbody.appendChild(tr);
    });

    countEl.textContent = rows.length + " " + api.pluralize(rows.length, "roadmap");
    updateSelectionCount();
  }

  function loadList(openEditId) {
    return api.adminListRoadmaps(openEditId ? "all" : currentStatus, openEditId ? "" : currentQuery)
      .then(function (rows) {
        if (openEditId) {
          var target = rows.find(function (r) { return Number(r.id) === Number(openEditId); });
          if (target) {
            openDetail(target);
            return;
          }
        }
        renderList(rows);
      })
      .catch(function (err) {
        showMsg(err.message || "Could not load roadmaps.", "error");
      });
  }

  document.getElementById("status-filter-list").addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-status]");
    if (!btn) return;
    currentStatus = btn.dataset.status;
    document.querySelectorAll("#status-filter-list button").forEach(function (b) {
      b.classList.toggle("selected", b === btn);
    });
    clearMsg();
    loadList();
  });

  searchForm.addEventListener("submit", function (e) {
    e.preventDefault();
    currentQuery = searchInput.value.trim();
    clearSearchBtn.hidden = !currentQuery;
    clearMsg();
    loadList();
  });

  clearSearchBtn.addEventListener("click", function () {
    searchInput.value = "";
    currentQuery = "";
    clearSearchBtn.hidden = true;
    clearMsg();
    loadList();
  });

  document.getElementById("btn-run-bulk").addEventListener("click", function () {
    var act = bulkAction.value;
    if (!act) return;
    var ids = Array.prototype.slice.call(tbody.querySelectorAll('input[type="checkbox"]:checked'))
      .map(function (cb) { return Number(cb.value); });
    if (!ids.length) {
      showMsg("Select at least one roadmap first.", "warning");
      return;
    }
    var status = act === "approve" ? "approved" : "rejected";
    api.adminBulkSetStatus(ids, status)
      .then(function (count) {
        showMsg(count + " roadmap(s) " + (status === "approved" ? "approved." : "rejected."), status === "approved" ? "" : "warning");
        bulkAction.value = "";
        return loadList();
      })
      .catch(function (err) {
        showMsg(err.message || "Action failed.", "error");
      });
  });

  /* ---------- Detail / Edit View ------------------------------------------- */

  function renderOutline(checkpoints) {
    fOutline.replaceChildren();
    if (!checkpoints || !checkpoints.length) {
      fOutline.textContent = "No checkpoints yet.";
      return;
    }
    checkpoints.forEach(function (cp, idx) {
      var p = document.createElement("p");
      var strong = document.createElement("strong");
      strong.textContent = (idx + 1) + ". " + cp.title;
      p.appendChild(strong);
      fOutline.appendChild(p);

      var ul = document.createElement("ul");
      (cp.resources || []).forEach(function (r) {
        var li = document.createElement("li");
        li.appendChild(document.createTextNode("[Link] "));
        var href = safeHref(r.url);
        if (href) {
          var a = document.createElement("a");
          a.href = href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = r.title;
          li.appendChild(a);
        } else {
          li.appendChild(document.createTextNode(r.title));
        }
        if (r.description) {
          li.appendChild(document.createTextNode(" — " + r.description));
        }
        ul.appendChild(li);
      });
      fOutline.appendChild(ul);
    });
  }

  function createResourceEditor(resData) {
    var box = document.createElement("div");
    box.className = "edit-res";

    var top = document.createElement("div");
    top.className = "edit-res-top";

    var title = document.createElement("input");
    title.type = "text";
    title.placeholder = "Resource title";
    title.maxLength = 150;
    title.required = true;
    title.dataset.field = "title";
    title.value = (resData && resData.title) || "";

    var del = document.createElement("button");
    del.type = "button";
    del.className = "button button--ghost button--small";
    del.textContent = "×";
    del.title = "Remove resource";
    del.addEventListener("click", function () { box.remove(); });

    top.appendChild(title);
    top.appendChild(del);

    var url = document.createElement("input");
    url.type = "url";
    url.placeholder = "https://…";
    url.maxLength = 500;
    url.required = true;
    url.dataset.field = "url";
    url.value = (resData && resData.url) || "";

    var desc = document.createElement("textarea");
    desc.rows = 2;
    desc.placeholder = "Description (optional)";
    desc.maxLength = 1000;
    desc.dataset.field = "description";
    desc.value = (resData && resData.description) || "";

    box.appendChild(top);
    box.appendChild(url);
    box.appendChild(desc);
    return box;
  }

  function createCheckpointEditor(cpData) {
    var card = document.createElement("div");
    card.className = "edit-cp";

    var head = document.createElement("div");
    head.className = "edit-cp-head";

    var title = document.createElement("input");
    title.type = "text";
    title.placeholder = "Checkpoint title";
    title.maxLength = 150;
    title.required = true;
    title.dataset.field = "title";
    title.value = (cpData && cpData.title) || "";

    var up = document.createElement("button");
    up.type = "button";
    up.className = "button button--ghost button--small";
    up.textContent = "↑";
    up.addEventListener("click", function () {
      if (card.previousElementSibling) editCheckpoints.insertBefore(card, card.previousElementSibling);
    });

    var down = document.createElement("button");
    down.type = "button";
    down.className = "button button--ghost button--small";
    down.textContent = "↓";
    down.addEventListener("click", function () {
      if (card.nextElementSibling) editCheckpoints.insertBefore(card.nextElementSibling, card);
    });

    var del = document.createElement("button");
    del.type = "button";
    del.className = "button button--danger button--small";
    del.textContent = "Remove";
    del.addEventListener("click", function () { card.remove(); });

    head.appendChild(title);
    head.appendChild(up);
    head.appendChild(down);
    head.appendChild(del);

    var desc = document.createElement("textarea");
    desc.rows = 2;
    desc.placeholder = "Checkpoint description (optional)";
    desc.maxLength = 1000;
    desc.dataset.field = "description";
    desc.value = (cpData && cpData.description) || "";

    var resList = document.createElement("div");
    resList.className = "edit-res-list";
    ((cpData && cpData.resources) || []).forEach(function (r) {
      resList.appendChild(createResourceEditor(r));
    });

    var addRes = document.createElement("button");
    addRes.type = "button";
    addRes.className = "button button--ghost button--small";
    addRes.textContent = "+ Add resource";
    addRes.addEventListener("click", function () {
      resList.appendChild(createResourceEditor(null));
    });

    card.appendChild(head);
    card.appendChild(desc);
    card.appendChild(resList);
    card.appendChild(addRes);
    return card;
  }

  document.getElementById("btn-add-cp").addEventListener("click", function () {
    var cp = createCheckpointEditor({ resources: [{}] });
    editCheckpoints.appendChild(cp);
  });

  function openDetail(row) {
    editingRow = row;
    clearMsg();
    listView.hidden = true;
    detailView.hidden = false;
    bcSep.hidden = false;
    bcCurrent.hidden = false;
    bcCurrent.textContent = row.title;

    detailHeading.textContent = row.title;
    fStatus.value = row.status;
    fNotes.value = row.admin_notes || "";
    fPreviewLink.href = "/preview/" + encodeURIComponent(row.id) + "/";
    fTitle.value = row.title;
    fSlug.value = row.slug || "";
    fDesc.value = row.description || "";
    fSubName.value = row.submitter_name || "";
    fSubEmail.value = row.submitter_email || "";
    fDates.textContent = "Created: " + formatDate(row.created_at) + "  ·  Updated: " + formatDate(row.updated_at);

    renderOutline(row.checkpoints || []);

    editCheckpoints.replaceChildren();
    (row.checkpoints || []).forEach(function (cp) {
      editCheckpoints.appendChild(createCheckpointEditor(cp));
    });
  }

  function closeDetail() {
    editingRow = null;
    detailView.hidden = true;
    listView.hidden = false;
    bcSep.hidden = true;
    bcCurrent.hidden = true;
    if (window.location.search.indexOf("edit=") !== -1) {
      history.replaceState(null, "", "/admin/");
    }
    loadList();
  }

  document.getElementById("btn-back-list").addEventListener("click", closeDetail);
  bcHome.addEventListener("click", function (e) {
    e.preventDefault();
    if (activeTab === "music") switchTab("music");
    else if (!detailView.hidden) closeDetail();
  });

  editForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!editingRow) return;
    clearMsg();

    var cps = [];
    editCheckpoints.querySelectorAll(".edit-cp").forEach(function (card) {
      var cpTitle = card.querySelector('.edit-cp-head input[data-field="title"]').value.trim();
      var cpDesc = card.querySelector(':scope > textarea[data-field="description"]').value.trim();
      var resArr = [];
      card.querySelectorAll(".edit-res").forEach(function (rbox) {
        resArr.push({
          title: rbox.querySelector('input[data-field="title"]').value.trim(),
          url: rbox.querySelector('input[data-field="url"]').value.trim(),
          description: rbox.querySelector('textarea[data-field="description"]').value.trim(),
        });
      });
      cps.push({ title: cpTitle, description: cpDesc, resources: resArr });
    });

    var payload = {
      title: fTitle.value.trim(),
      slug: fSlug.value.trim(),
      description: fDesc.value.trim(),
      status: fStatus.value,
      admin_notes: fNotes.value,
      submitter_name: fSubName.value.trim(),
      submitter_email: fSubEmail.value.trim(),
      checkpoints: cps,
    };

    saveBtn.disabled = true;
    api.adminSaveRoadmap(editingRow.id, payload)
      .then(function (result) {
        saveBtn.disabled = false;
        editingRow.title = payload.title;
        editingRow.slug = (result && result.slug) || payload.slug;
        editingRow.description = payload.description;
        editingRow.status = payload.status;
        editingRow.admin_notes = payload.admin_notes;
        editingRow.submitter_name = payload.submitter_name;
        editingRow.submitter_email = payload.submitter_email;
        editingRow.checkpoints = cps;
        fSlug.value = editingRow.slug;
        detailHeading.textContent = editingRow.title;
        bcCurrent.textContent = editingRow.title;
        renderOutline(cps);
        showMsg("Saved changes to “" + editingRow.title + "”.");
        window.scrollTo(0, 0);
      })
      .catch(function (err) {
        saveBtn.disabled = false;
        showMsg(err.message || "Could not save changes.", "error");
        window.scrollTo(0, 0);
      });
  });

  deleteBtn.addEventListener("click", function () {
    if (!editingRow) return;
    if (!confirm("Permanently delete “" + editingRow.title + "”? This cannot be undone.")) return;
    api.adminDeleteRoadmap(editingRow.id)
      .then(function () {
        showMsg("Deleted “" + editingRow.title + "”.", "warning");
        closeDetail();
      })
      .catch(function (err) {
        showMsg(err.message || "Delete failed.", "error");
      });
  });

  /* ---------- Tab switching & Background Music ----------------------------- */

  var activeTab = "roadmaps";

  function switchTab(tab) {
    activeTab = tab;
    clearMsg();
    document.querySelectorAll(".admin-tab").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.tab === tab);
    });
    if (tab === "music") {
      listView.hidden = true;
      detailView.hidden = true;
      musicView.hidden = false;
      bcHome.textContent = "Background music tracks";
      bcSep.hidden = true;
      bcCurrent.hidden = true;
      loadMusicTracks();
    } else {
      musicView.hidden = true;
      detailView.hidden = true;
      listView.hidden = false;
      bcHome.textContent = "Roadmaps";
      bcSep.hidden = true;
      bcCurrent.hidden = true;
      loadList();
    }
  }

  document.querySelectorAll(".admin-tab").forEach(function (btn) {
    btn.addEventListener("click", function () { switchTab(btn.dataset.tab); });
  });

  function renderMusicTracks(tracks) {
    musicTbody.replaceChildren();
    if (!tracks.length) {
      musicEmpty.hidden = false;
      return;
    }
    musicEmpty.hidden = true;

    tracks.forEach(function (t) {
      var tr = document.createElement("tr");

      var tdTitle = document.createElement("td");
      tdTitle.textContent = t.title;
      tr.appendChild(tdTitle);

      var tdActive = document.createElement("td");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = Boolean(t.is_active);
      cb.setAttribute("aria-label", "Play " + t.title + " on the public site");
      cb.addEventListener("change", function () {
        var nextVal = cb.checked;
        cb.disabled = true;
        api.adminUpdateMusicTrack(t.id, { is_active: nextVal })
          .then(function () {
            cb.disabled = false;
            showMsg("“" + t.title + "” is now " + (nextVal ? "active." : "hidden."));
          })
          .catch(function (err) {
            cb.disabled = false;
            cb.checked = !nextVal;
            showMsg(err.message || "Could not update track.", "error");
          });
      });
      tdActive.appendChild(cb);
      tr.appendChild(tdActive);

      var tdOrder = document.createElement("td");
      var ord = document.createElement("input");
      ord.type = "number";
      ord.min = "0";
      ord.step = "1";
      ord.className = "music-order-input";
      ord.value = String(t.order || 0);
      ord.setAttribute("aria-label", "Order for " + t.title);
      ord.addEventListener("change", function () {
        var nextOrder = Math.max(0, parseInt(ord.value, 10) || 0);
        ord.value = String(nextOrder);
        ord.disabled = true;
        api.adminUpdateMusicTrack(t.id, { order: nextOrder })
          .then(function () {
            ord.disabled = false;
            showMsg("Updated play order for “" + t.title + "”.");
            return loadMusicTracks();
          })
          .catch(function (err) {
            ord.disabled = false;
            showMsg(err.message || "Could not update order.", "error");
          });
      });
      tdOrder.appendChild(ord);
      tr.appendChild(tdOrder);

      var tdPlayer = document.createElement("td");
      var audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.className = "music-player";
      audio.src = t.src;
      tdPlayer.appendChild(audio);
      tr.appendChild(tdPlayer);

      var tdAct = document.createElement("td");
      var del = document.createElement("button");
      del.type = "button";
      del.className = "button button--danger button--small";
      del.textContent = "Delete";
      del.addEventListener("click", function () {
        if (!confirm("Delete “" + t.title + "” permanently from storage?")) return;
        del.disabled = true;
        api.adminDeleteMusicTrack(t.id, t.storage_path)
          .then(function () {
            showMsg("Deleted “" + t.title + "”.", "warning");
            return loadMusicTracks();
          })
          .catch(function (err) {
            del.disabled = false;
            showMsg(err.message || "Delete failed.", "error");
          });
      });
      tdAct.appendChild(del);
      tr.appendChild(tdAct);

      musicTbody.appendChild(tr);
    });
  }

  function loadMusicTracks() {
    return api.adminListMusicTracks()
      .then(renderMusicTracks)
      .catch(function (err) {
        showMsg(err.message || "Could not load music tracks. Run supabase/music_migration.sql first.", "error");
      });
  }

  musicAddForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearMsg();
    var title = musicAddForm.elements.title.value.trim();
    var fileInput = musicAddForm.elements.file;
    var file = fileInput.files && fileInput.files[0];
    var order = musicAddForm.elements.order.value;
    var isActive = musicAddForm.elements.is_active.checked;

    musicUploadBtn.disabled = true;
    musicUploadBtn.textContent = "Uploading…";

    api.adminUploadMusicTrack({
      title: title,
      file: file,
      order: order,
      is_active: isActive,
    })
      .then(function () {
        musicUploadBtn.disabled = false;
        musicUploadBtn.textContent = "Upload track";
        musicAddForm.reset();
        musicAddForm.elements.is_active.checked = true;
        musicAddForm.elements.order.value = "0";
        showMsg("Uploaded “" + title + "”.");
        return loadMusicTracks();
      })
      .catch(function (err) {
        musicUploadBtn.disabled = false;
        musicUploadBtn.textContent = "Upload track";
        showMsg(err.message || "Upload failed.", "error");
      });
  });

  /* ---------- Boot --------------------------------------------------------- */

  if (!api.isConfigured()) {
    showLogin();
    loginError.textContent = "Supabase is not configured yet. Fill in web/js/config.js first.";
    loginError.hidden = false;
    return;
  }

  api.refreshSessionIfNeeded().then(function (session) {
    if (!session || !session.access_token) {
      showLogin();
      return;
    }
    api.checkIsAdmin(session.access_token).then(function (ok) {
      if (ok) showAdmin(session);
      else showLogin();
    });
  });
})();
