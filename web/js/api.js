/*
 * api.js — lightweight Supabase REST, RPC, Edge Function, and Auth client.
 * No external CDN dependencies or build step required.
 */
(function () {
  "use strict";

  var CFG = window.ROADKEEP_CONFIG || {};
  var SESSION_KEY = "roadkeep.supabase.session";

  function baseUrl() {
    return String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
  }

  function anonKey() {
    return String(CFG.SUPABASE_ANON_KEY || "");
  }

  function isConfigured() {
    var url = baseUrl();
    var key = anonKey();
    return Boolean(
      url &&
      key &&
      url.indexOf("YOUR_PROJECT_REF") === -1 &&
      key.indexOf("YOUR_SUPABASE_ANON_KEY") === -1
    );
  }

  /* ---------- Session storage ----------------------------------------------- */

  function loadSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session) {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* private mode */ }
    updateAdminNav();
  }

  function updateAdminNav() {
    var link = document.getElementById("nav-admin");
    if (!link) return;
    var s = loadSession();
    link.hidden = !(s && s.access_token && s.is_admin);
  }

  /* ---------- HTTP helpers --------------------------------------------------- */

  function parseJsonSafe(res) {
    return res.text().then(function (txt) {
      if (!txt) return null;
      try { return JSON.parse(txt); } catch (e) { return { message: txt }; }
    });
  }

  function headers(token, extra) {
    var h = {
      apikey: anonKey(),
      "Content-Type": "application/json",
    };
    if (token) h.Authorization = "Bearer " + token;
    else h.Authorization = "Bearer " + anonKey();
    if (extra) {
      for (var k in extra) h[k] = extra[k];
    }
    return h;
  }

  function ensureConfigured() {
    if (!isConfigured()) {
      return Promise.reject(new Error("Supabase is not configured yet. Update web/js/config.js with your Project URL and anon key."));
    }
    return Promise.resolve();
  }

  /* ---------- Auth ----------------------------------------------------------- */

  function refreshSessionIfNeeded() {
    var s = loadSession();
    if (!s || !s.access_token) return Promise.resolve(null);
    var now = Math.floor(Date.now() / 1000);
    // Refresh if expiring within 60 seconds.
    if (s.expires_at && s.expires_at - 60 > now) return Promise.resolve(s);
    if (!s.refresh_token) {
      saveSession(null);
      return Promise.resolve(null);
    }

    return fetch(baseUrl() + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: anonKey(), "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    })
      .then(function (res) {
        if (!res.ok) {
          saveSession(null);
          return null;
        }
        return parseJsonSafe(res).then(function (data) {
          var next = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
            user: data.user || s.user,
            is_admin: s.is_admin,
          };
          saveSession(next);
          return next;
        });
      })
      .catch(function () { return s; });
  }

  function checkIsAdmin(accessToken) {
    return fetch(baseUrl() + "/rest/v1/rpc/is_admin", {
      method: "POST",
      headers: headers(accessToken),
      body: "{}",
    })
      .then(function (res) {
        if (!res.ok) return false;
        return parseJsonSafe(res).then(function (val) { return val === true; });
      })
      .catch(function () { return false; });
  }

  function signIn(email, password) {
    return ensureConfigured().then(function () {
      return fetch(baseUrl() + "/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: { apikey: anonKey(), "Content-Type": "application/json" },
        body: JSON.stringify({ email: email, password: password }),
      }).then(function (res) {
        return parseJsonSafe(res).then(function (data) {
          if (!res.ok) {
            throw new Error((data && (data.error_description || data.msg || data.message)) || "Invalid email or password.");
          }
          return checkIsAdmin(data.access_token).then(function (isAdmin) {
            if (!isAdmin) {
              throw new Error("This account does not have steward/admin access.");
            }
            var session = {
              access_token: data.access_token,
              refresh_token: data.refresh_token,
              expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
              user: data.user,
              is_admin: true,
            };
            saveSession(session);
            return session;
          });
        });
      });
    });
  }

  function signOut() {
    var s = loadSession();
    saveSession(null);
    if (!s || !s.access_token || !isConfigured()) return Promise.resolve();
    return fetch(baseUrl() + "/auth/v1/logout", {
      method: "POST",
      headers: headers(s.access_token),
    }).catch(function () {});
  }

  function requireAdminToken() {
    return refreshSessionIfNeeded().then(function (s) {
      if (!s || !s.access_token) throw new Error("Not signed in.");
      return s.access_token;
    });
  }

  /* ---------- Public RPC calls ---------------------------------------------- */

  function rpc(name, params, signal, token) {
    return ensureConfigured().then(function () {
      return fetch(baseUrl() + "/rest/v1/rpc/" + encodeURIComponent(name), {
        method: "POST",
        headers: headers(token || null),
        body: JSON.stringify(params || {}),
        signal: signal,
      }).then(function (res) {
        return parseJsonSafe(res).then(function (data) {
          if (!res.ok) {
            var err = new Error((data && (data.message || data.hint)) || "Request failed.");
            err.status = res.status;
            throw err;
          }
          return data;
        });
      });
    });
  }

  function getHome() {
    return rpc("get_home_roadmaps", {});
  }

  function listRoadmaps(query, page, pageSize) {
    return rpc("list_roadmaps", {
      p_query: query || "",
      p_page: page || 1,
      p_page_size: pageSize || 12,
    });
  }

  function searchRoadmaps(query, signal) {
    return rpc("search_roadmaps", { p_query: query || "" }, signal);
  }

  function getRoadmapBySlug(slug) {
    return rpc("get_roadmap_by_slug", { p_slug: slug });
  }

  function getRoadmapPreview(id) {
    return requireAdminToken().then(function (token) {
      return rpc("get_roadmap_preview", { p_id: Number(id) }, null, token);
    });
  }

  /* ---------- Community submission (Edge Function) --------------------------- */

  function submitRoadmap(payload) {
    return ensureConfigured().then(function () {
      return fetch(baseUrl() + "/functions/v1/submit-roadmap", {
        method: "POST",
        headers: headers(null),
        body: JSON.stringify(payload),
      }).then(function (res) {
        return parseJsonSafe(res).then(function (body) {
          return { status: res.status, body: body || {} };
        });
      });
    });
  }

  /* ---------- Admin REST calls ----------------------------------------------- */

  function adminListRoadmaps(statusFilter, searchQuery) {
    return requireAdminToken().then(function (token) {
      var params = [];
      params.push("select=id,title,slug,description,status,admin_notes,submitter_name,submitter_email,created_at,updated_at,checkpoints(id,title,description,order,resources(id,kind,title,description,url,order))");
      params.push("order=created_at.desc");
      if (statusFilter && statusFilter !== "all") {
        params.push("status=eq." + encodeURIComponent(statusFilter));
      }
      var q = String(searchQuery || "").trim();
      if (q) {
        var esc = q.replace(/[(),*]/g, "");
        if (esc) {
          var pat = "*" + esc + "*";
          params.push(
            "or=(title.ilike." + encodeURIComponent(pat) +
            ",description.ilike." + encodeURIComponent(pat) +
            ",submitter_name.ilike." + encodeURIComponent(pat) +
            ",submitter_email.ilike." + encodeURIComponent(pat) + ")"
          );
        }
      }
      return fetch(baseUrl() + "/rest/v1/roadmaps?" + params.join("&"), {
        headers: headers(token),
      }).then(function (res) {
        return parseJsonSafe(res).then(function (data) {
          if (!res.ok) throw new Error((data && data.message) || "Failed to load roadmaps.");
          // Ensure nested arrays stay sorted by order, id
          (data || []).forEach(function (r) {
            r.checkpoints = (r.checkpoints || []).sort(function (a, b) {
              return (a.order - b.order) || (a.id - b.id);
            });
            r.checkpoints.forEach(function (cp) {
              cp.resources = (cp.resources || []).sort(function (a, b) {
                return (a.order - b.order) || (a.id - b.id);
              });
            });
          });
          return data || [];
        });
      });
    });
  }

  function adminBulkSetStatus(ids, status) {
    return requireAdminToken().then(function (token) {
      var idList = ids.map(Number).filter(Boolean).join(",");
      if (!idList) return 0;
      return fetch(baseUrl() + "/rest/v1/roadmaps?id=in.(" + idList + ")", {
        method: "PATCH",
        headers: headers(token, { Prefer: "return=representation" }),
        body: JSON.stringify({ status: status }),
      }).then(function (res) {
        return parseJsonSafe(res).then(function (data) {
          if (!res.ok) throw new Error((data && data.message) || "Update failed.");
          return Array.isArray(data) ? data.length : ids.length;
        });
      });
    });
  }

  function adminSaveRoadmap(id, payload) {
    return requireAdminToken().then(function (token) {
      return rpc("admin_save_roadmap", { p_id: Number(id), p_payload: payload }, null, token);
    });
  }

  function adminDeleteRoadmap(id) {
    return requireAdminToken().then(function (token) {
      return fetch(baseUrl() + "/rest/v1/roadmaps?id=eq." + encodeURIComponent(Number(id)), {
        method: "DELETE",
        headers: headers(token),
      }).then(function (res) {
        if (!res.ok) {
          return parseJsonSafe(res).then(function (data) {
            throw new Error((data && data.message) || "Delete failed.");
          });
        }
      });
    });
  }

  /* ---------- Background music tracks (Supabase Storage + DB) ---------------- */

  var MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB

  function musicPublicUrl(storagePath) {
    return baseUrl() + "/storage/v1/object/public/music/" + encodeURIComponent(String(storagePath || ""));
  }

  function randomHex32() {
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }

  function validateMp3File(file) {
    if (!file) return Promise.reject(new Error("Choose an .mp3 file."));
    if (!String(file.name || "").toLowerCase().endsWith(".mp3")) {
      return Promise.reject(new Error("Only .mp3 files are allowed."));
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return Promise.reject(new Error("MP3 files must be 20 MB or smaller."));
    }
    return file.slice(0, 3).arrayBuffer().then(function (buf) {
      var head = new Uint8Array(buf);
      var isId3 = head.length >= 3 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33;
      var isFrame = head.length >= 2 && head[0] === 0xFF && (head[1] & 0xE0) === 0xE0;
      if (!isId3 && !isFrame) {
        throw new Error("This does not look like a real MP3 file.");
      }
    });
  }

  function getActiveMusicTracks() {
    return rpc("get_active_music_tracks", {})
      .then(function (rows) {
        return (rows || []).map(function (t) {
          return {
            id: t.id,
            title: t.title,
            src: musicPublicUrl(t.storage_path),
            order: t.order,
          };
        });
      })
      .catch(function () { return []; });
  }

  function adminListMusicTracks() {
    return requireAdminToken().then(function (token) {
      return fetch(baseUrl() + "/rest/v1/music_tracks?select=id,title,storage_path,is_active,order,created_at&order=order.asc,id.asc", {
        headers: headers(token),
      }).then(function (res) {
        return parseJsonSafe(res).then(function (data) {
          if (!res.ok) throw new Error((data && data.message) || "Failed to load music tracks.");
          return (data || []).map(function (t) {
            t.src = musicPublicUrl(t.storage_path);
            return t;
          });
        });
      });
    });
  }

  function deleteStorageObject(token, storagePath) {
    return fetch(baseUrl() + "/storage/v1/object/music/" + encodeURIComponent(storagePath), {
      method: "DELETE",
      headers: { apikey: anonKey(), Authorization: "Bearer " + token },
    }).catch(function () {});
  }

  function adminUploadMusicTrack(opts) {
    var title = String(opts.title || "").trim();
    var file = opts.file;
    var isActive = opts.is_active !== false;
    var order = Math.max(0, parseInt(opts.order, 10) || 0);

    if (!title) return Promise.reject(new Error("Track title is required."));
    if (title.length > 150) return Promise.reject(new Error("Track title must be at most 150 characters."));

    return validateMp3File(file).then(function () {
      return requireAdminToken().then(function (token) {
        var storagePath = randomHex32() + ".mp3";
        return fetch(baseUrl() + "/storage/v1/object/music/" + encodeURIComponent(storagePath), {
          method: "POST",
          headers: {
            apikey: anonKey(),
            Authorization: "Bearer " + token,
            "Content-Type": "audio/mpeg",
            "x-upsert": "false",
          },
          body: file,
        }).then(function (upRes) {
          if (!upRes.ok) {
            return parseJsonSafe(upRes).then(function (data) {
              throw new Error((data && (data.message || data.error)) || "Audio upload failed. Make sure music_migration.sql was run.");
            });
          }
          return fetch(baseUrl() + "/rest/v1/music_tracks", {
            method: "POST",
            headers: headers(token, { Prefer: "return=representation" }),
            body: JSON.stringify({
              title: title,
              storage_path: storagePath,
              is_active: isActive,
              order: order,
            }),
          }).then(function (dbRes) {
            return parseJsonSafe(dbRes).then(function (rows) {
              if (!dbRes.ok) {
                return deleteStorageObject(token, storagePath).then(function () {
                  throw new Error((rows && rows.message) || "Could not save track record.");
                });
              }
              var saved = Array.isArray(rows) ? rows[0] : rows;
              if (saved) saved.src = musicPublicUrl(saved.storage_path);
              return saved;
            });
          });
        });
      });
    });
  }

  function adminUpdateMusicTrack(id, patch) {
    return requireAdminToken().then(function (token) {
      return fetch(baseUrl() + "/rest/v1/music_tracks?id=eq." + encodeURIComponent(Number(id)), {
        method: "PATCH",
        headers: headers(token, { Prefer: "return=representation" }),
        body: JSON.stringify(patch),
      }).then(function (res) {
        return parseJsonSafe(res).then(function (data) {
          if (!res.ok) throw new Error((data && data.message) || "Update failed.");
          return Array.isArray(data) ? data[0] : data;
        });
      });
    });
  }

  function adminDeleteMusicTrack(id, storagePath) {
    return requireAdminToken().then(function (token) {
      return fetch(baseUrl() + "/rest/v1/music_tracks?id=eq." + encodeURIComponent(Number(id)), {
        method: "DELETE",
        headers: headers(token),
      }).then(function (res) {
        if (!res.ok) {
          return parseJsonSafe(res).then(function (data) {
            throw new Error((data && data.message) || "Delete failed.");
          });
        }
        if (storagePath) return deleteStorageObject(token, storagePath);
      });
    });
  }

  /* ---------- Text helpers (matching Django template filters) ---------------- */

  function truncateWords(text, limit) {
    var words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (words.length <= limit) return words.join(" ");
    return words.slice(0, limit).join(" ") + " …";
  }

  function truncateChars(text, limit) {
    var s = String(text || "");
    if (s.length <= limit) return s;
    return s.slice(0, Math.max(0, limit - 1)).trimEnd() + "…";
  }

  function pluralize(count, singular, plural) {
    return count === 1 ? singular : (plural || singular + "s");
  }

  function roadmapCard(r, wordLimit) {
    var a = document.createElement("a");
    a.className = "card";
    a.href = "/roadmaps/" + encodeURIComponent(r.slug) + "/";

    var h3 = document.createElement("h3");
    h3.textContent = r.title;
    var p = document.createElement("p");
    p.textContent = truncateWords(r.description, wordLimit);
    var span = document.createElement("span");
    span.className = "card-meta";
    var steps = Number(r.steps || 0);
    span.textContent = steps + " " + pluralize(steps, "checkpoint");

    a.appendChild(h3);
    a.appendChild(p);
    a.appendChild(span);
    return a;
  }

  function applySiteName() {
    var name = CFG.SITE_NAME || "int map";
    document.querySelectorAll("[data-site-name]").forEach(function (el) {
      el.textContent = name;
    });
  }

  applySiteName();
  updateAdminNav();

  window.RoadkeepAPI = {
    isConfigured: isConfigured,
    loadSession: loadSession,
    refreshSessionIfNeeded: refreshSessionIfNeeded,
    checkIsAdmin: checkIsAdmin,
    signIn: signIn,
    signOut: signOut,
    updateAdminNav: updateAdminNav,
    getHome: getHome,
    listRoadmaps: listRoadmaps,
    searchRoadmaps: searchRoadmaps,
    getRoadmapBySlug: getRoadmapBySlug,
    getRoadmapPreview: getRoadmapPreview,
    submitRoadmap: submitRoadmap,
    adminListRoadmaps: adminListRoadmaps,
    adminBulkSetStatus: adminBulkSetStatus,
    adminSaveRoadmap: adminSaveRoadmap,
    adminDeleteRoadmap: adminDeleteRoadmap,
    getActiveMusicTracks: getActiveMusicTracks,
    adminListMusicTracks: adminListMusicTracks,
    adminUploadMusicTrack: adminUploadMusicTrack,
    adminUpdateMusicTrack: adminUpdateMusicTrack,
    adminDeleteMusicTrack: adminDeleteMusicTrack,
    musicPublicUrl: musicPublicUrl,
    truncateWords: truncateWords,
    truncateChars: truncateChars,
    pluralize: pluralize,
    roadmapCard: roadmapCard,
    siteName: function () { return CFG.SITE_NAME || "int map"; },
  };
})();
