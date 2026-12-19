/*
 * contribute.js — community roadmap submission form (links only, JSON POST to
 * the submit-roadmap Supabase Edge Function).
 */
(function () {
  "use strict";

  var form = document.getElementById("contribute-form");
  if (!form) return;

  var api = window.RoadkeepAPI;
  document.title = "Contribute a roadmap — " + api.siteName();

  var root = document.getElementById("checkpoints");
  var tplCp = document.getElementById("tpl-checkpoint");
  var tplRes = document.getElementById("tpl-resource");
  var formError = document.getElementById("form-error");
  var submitBtn = document.getElementById("submit-btn");
  var status = document.getElementById("submit-status");

  var MAX_CP = parseInt(form.dataset.maxCheckpoints, 10) || 30;
  var MAX_RES = parseInt(form.dataset.maxResources, 10) || 8;

  function clone(tpl) { return document.importNode(tpl.content, true).firstElementChild; }
  function checkpoints() { return Array.prototype.slice.call(root.querySelectorAll("[data-cp]")); }
  function resourcesOf(cp) { return Array.prototype.slice.call(cp.querySelectorAll("[data-res]")); }

  /* ---------- Adding and removing ----------------------------------------- */

  function addCheckpoint() {
    if (checkpoints().length >= MAX_CP) { showFormError("A roadmap can have at most " + MAX_CP + " checkpoints."); return; }
    var cp = clone(tplCp);
    root.appendChild(cp);
    addResource(cp);
    refresh();
    return cp;
  }

  function addResource(cp) {
    if (resourcesOf(cp).length >= MAX_RES) { showFormError("At most " + MAX_RES + " resources per checkpoint."); return; }
    var res = clone(tplRes);
    cp.querySelector("[data-resources]").appendChild(res);
    refresh();
  }

  function refresh() {
    var cps = checkpoints();
    cps.forEach(function (cp, i) {
      cp.querySelector("[data-badge]").textContent = String(i + 1);
      var n = resourcesOf(cp).length;
      cp.querySelector("[data-fork]").textContent = n === 1
        ? "One resource: a single straight path."
        : n + " resources: the road forks into " + n + " branches and rejoins at the next checkpoint.";
      cp.querySelector('[data-act="up"]').disabled = i === 0;
      cp.querySelector('[data-act="down"]').disabled = i === cps.length - 1;
      cp.querySelector('[data-act="remove-cp"]').hidden = cps.length === 1;
      resourcesOf(cp).forEach(function (res) {
        res.querySelector('[data-act="remove-res"]').hidden = n === 1;
      });
    });
  }

  root.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var cp = btn.closest("[data-cp]");
    var act = btn.dataset.act;
    clearFormError();
    if (act === "add-resource") addResource(cp);
    else if (act === "remove-res") { btn.closest("[data-res]").remove(); refresh(); }
    else if (act === "remove-cp") { cp.remove(); refresh(); }
    else if (act === "up" && cp.previousElementSibling) { root.insertBefore(cp, cp.previousElementSibling); refresh(); }
    else if (act === "down" && cp.nextElementSibling) { root.insertBefore(cp.nextElementSibling, cp); refresh(); }
  });

  document.getElementById("add-checkpoint").addEventListener("click", function () {
    clearFormError();
    var cp = addCheckpoint();
    if (cp) cp.querySelector('[data-cp-field="title"]').focus();
  });

  /* ---------- Sending ------------------------------------------------------ */

  function renumberAndBuildPayload() {
    var payload = {
      title: form.querySelector('[name="title"]').value,
      description: form.querySelector('[name="description"]').value,
      submitter_name: form.querySelector('[name="submitter_name"]').value,
      submitter_email: form.querySelector('[name="submitter_email"]').value,
      website: form.querySelector('[name="website"]').value,
      checkpoints: [],
    };

    checkpoints().forEach(function (cp, i) {
      cp.querySelectorAll("[data-cp-field]").forEach(function (el) { el.name = "cp-" + i + "-" + el.dataset.cpField; });
      var cpObj = {
        title: cp.querySelector('[data-cp-field="title"]').value,
        description: cp.querySelector('[data-cp-field="description"]').value,
        resources: [],
      };
      resourcesOf(cp).forEach(function (res, j) {
        res.querySelectorAll("[data-r-field]").forEach(function (el) {
          el.name = "cp-" + i + "-r-" + j + "-" + el.dataset.rField;
        });
        cpObj.resources.push({
          title: res.querySelector('[data-r-field="title"]').value,
          url: res.querySelector('[data-r-field="url"]').value,
          description: res.querySelector('[data-r-field="description"]').value,
        });
      });
      payload.checkpoints.push(cpObj);
    });

    return payload;
  }

  function clearFormError() { formError.hidden = true; formError.textContent = ""; }
  function showFormError(msg) { formError.textContent = msg; formError.hidden = false; formError.scrollIntoView({ block: "center" }); }

  function clearErrors() {
    clearFormError();
    form.querySelectorAll(".has-error").forEach(function (el) { el.classList.remove("has-error"); });
    form.querySelectorAll(".error-msg").forEach(function (el) { el.remove(); });
  }

  function showErrors(errors) {
    var first = null;
    Object.keys(errors).forEach(function (key) {
      if (key === "__all__") { showFormError(errors[key]); return; }
      var target = form.querySelector('[name="' + CSS.escape(key) + '"]');
      var msg = document.createElement("p");
      msg.className = "error-msg";
      msg.textContent = errors[key];
      if (target) {
        target.classList.add("has-error");
        target.insertAdjacentElement("afterend", msg);
        if (!first) first = target;
      } else {
        var m = /^cp-(\d+)$/.exec(key);
        var card = m ? checkpoints()[parseInt(m[1], 10)] : null;
        if (card) { card.insertBefore(msg, card.firstChild); if (!first) first = card; }
      }
    });
    if (first) first.scrollIntoView({ block: "center" });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();
    var payload = renumberAndBuildPayload();

    submitBtn.disabled = true;
    status.textContent = "Sending…";

    api.submitRoadmap(payload)
      .then(function (res) {
        if (res.body && res.body.ok) {
          var next = res.body.redirect || "/contribute/thanks/";
          if (window.AppNav) window.AppNav.go(next); else window.location.href = next;
          return;
        }
        showErrors((res.body && res.body.errors) || { __all__: "Something went wrong. Please try again." });
        submitBtn.disabled = false;
        status.textContent = "";
      })
      .catch(function (err) {
        showFormError(err.message || "Could not reach the server. Check your connection and try again.");
        submitBtn.disabled = false;
        status.textContent = "";
      });
  });

  addCheckpoint();
})();
