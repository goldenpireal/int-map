/*
 * list.js — browse & search results page (/roadmaps/?q=...&page=...), 12 per page.
 */
(function () {
  "use strict";

  var titleEl = document.getElementById("list-title");
  var input = document.getElementById("list-search-input");
  var statusEl = document.getElementById("list-status");
  var grid = document.getElementById("list-grid");
  var pager = document.getElementById("list-pager");
  var emptyEl = document.getElementById("list-empty");
  var emptyMsg = document.getElementById("list-empty-msg");
  if (!titleEl || !grid) return;

  var api = window.RoadkeepAPI;
  var params = new URLSearchParams(window.location.search);
  var q = (params.get("q") || "").trim();
  var pageNum = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);

  if (input) input.value = q;
  if (q) {
    titleEl.textContent = "Results for “" + q + "”";
    document.title = "Results for “" + q + "” — " + api.siteName();
  } else {
    titleEl.textContent = "All roadmaps";
    document.title = "All roadmaps — " + api.siteName();
  }

  statusEl.hidden = false;
  grid.hidden = true;
  pager.hidden = true;
  emptyEl.hidden = true;

  api.listRoadmaps(q, pageNum, 12)
    .then(function (data) {
      if (!grid.isConnected) return;
      statusEl.hidden = true;

      var items = (data && data.items) || [];
      if (!items.length) {
        emptyMsg.textContent = q
          ? "No roadmap matches “" + q + "” yet."
          : "There are no roadmaps yet.";
        emptyEl.hidden = false;
        return;
      }

      grid.replaceChildren();
      items.forEach(function (r) {
        grid.appendChild(api.roadmapCard(r, 28));
      });
      grid.hidden = false;

      var numPages = Number(data.num_pages || 1);
      var currentPage = Number(data.page || 1);
      if (numPages > 1) {
        pager.replaceChildren();
        if (data.has_previous) {
          var prev = document.createElement("a");
          prev.className = "btn btn--ghost";
          prev.href = "?q=" + encodeURIComponent(q) + "&page=" + (currentPage - 1);
          prev.textContent = "Previous";
          pager.appendChild(prev);
        }
        var span = document.createElement("span");
        span.textContent = "Page " + currentPage + " of " + numPages;
        pager.appendChild(span);
        if (data.has_next) {
          var next = document.createElement("a");
          next.className = "btn btn--ghost";
          next.href = "?q=" + encodeURIComponent(q) + "&page=" + (currentPage + 1);
          next.textContent = "Next";
          pager.appendChild(next);
        }
        pager.hidden = false;
      }
    })
    .catch(function (err) {
      if (!grid.isConnected) return;
      statusEl.hidden = true;
      emptyMsg.textContent = err.message || "Could not load roadmaps right now.";
      emptyEl.hidden = false;
    });
})();
