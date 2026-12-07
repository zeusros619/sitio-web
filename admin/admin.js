/* ============================================================
   ANDERSEN PRODUCTIONS — Panel de administración
   ------------------------------------------------------------
   - No toca el HTML/CSS del sitio: solo edita data/content.js.
   - Guarda un borrador local y permite previsualizar en vivo.
   - "Descargar content.js" genera el archivo a publicar.
   ============================================================ */

(function () {
  "use strict";

  var DRAFT_KEY = "ap-admin-draft";
  var SESSION_KEY = "ap-admin-session";
  var BACKUP_KEY = "ap-admin-draft-backup";
  var FILE_BACKUP_KEY = "ap-admin-file-backup";

  /* ---------- Estado ---------- */
  var published = clone(window.AP_CONTENT || {});
  var draft = null;
  var currentTab = "proyectos";
  var selectedProject = null;
  var previewTimer = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function uid(prefix) {
    return (prefix || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* El panel vive en /admin/, así que las rutas de imagen del sitio
     (img/...) necesitan "../" para resolverse correctamente. */
  function assetUrl(src) {
    if (typeof src !== "string") return "";
    if (/^(data:image\/|https?:\/\/|\.\.\/)/i.test(src)) return src;
    if (/^\.\/img\//i.test(src)) return "../" + src.slice(2);
    if (/^img\//i.test(src)) return "../" + src;
    return src;
  }

  /* ---------- Carga de borrador ---------- */
  function loadDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && d.i18n && d.projects) return d;
      }
    } catch (e) { /* corrupto: ignorar */ }
    return clone(published);
  }

  /* Copia de seguridad del borrador: guarda la versión anterior como mucho
     una vez por minuto, para poder recuperarla si se descarta por error. */
  var lastBackupAt = 0;
  function autoBackup() {
    var now = Date.now();
    if (now - lastBackupAt < 60000) return;
    lastBackupAt = now;
    try {
      var prev = localStorage.getItem(DRAFT_KEY);
      if (prev) localStorage.setItem(BACKUP_KEY, prev);
    } catch (e) { /* almacenamiento lleno: se omite */ }
  }

  function saveDraft() {
    autoBackup();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {
      toast("No se pudo guardar el borrador local (almacén lleno). Reduce imágenes.", true);
    }
    updateStatus();
  }

  function isDirty() {
    return JSON.stringify(draft) !== JSON.stringify(published);
  }

  function updateStatus() {
    var dot = $("#status");
    if (!dot) return;
    if (isDirty()) {
      dot.textContent = "Cambios sin publicar (falta subir el sitio)";
      dot.classList.add("dirty");
    } else {
      dot.textContent = "Todo publicado";
      dot.classList.remove("dirty");
    }
    var size = new Blob([buildFileContent()]).size;
    var sizeEl = $("#file-size");
    if (sizeEl) sizeEl.textContent = (size / 1024).toFixed(0) + " KB";
  }

  /* ---------- Hash de contraseña ---------- */
  function hashPassword(pw) {
    /* SHA-256 si hay contexto seguro; si no, hash simple de respaldo */
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode("ap::" + pw))
        .then(function (buf) {
          return "sha256:" + Array.prototype.map.call(new Uint8Array(buf), function (b) {
            return ("0" + b.toString(16)).slice(-2);
          }).join("");
        })
        .catch(function () { return Promise.resolve(fallbackHash(pw)); });
    }
    return Promise.resolve(fallbackHash(pw));
  }

  function fallbackHash(pw) {
    /* djb2, solo como respaldo cuando no hay crypto.subtle */
    var s = "ap::" + pw, h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return "djb2:" + h.toString(16);
  }

  /* ============================================================
     ACCESO
     ============================================================ */

  /* Contraseña vigente: la del borrador local si existe, si no la publicada */
  function configuredHash() {
    if (draft && draft.site && draft.site.passwordHash) return draft.site.passwordHash;
    if (published.site && published.site.passwordHash) return published.site.passwordHash;
    return "";
  }

  function showAuth() {
    $("#app").classList.add("hidden");
    $("#auth").classList.remove("hidden");
    var configured = configuredHash();
    $("#auth-title").textContent = configured ? "Acceso de administración" : "Crear contraseña de administración";
    $("#auth-hint").textContent = configured
      ? "Introduce la contraseña del panel."
      : "Primera visita: define una contraseña para el panel. Publícala (Descargar content.js y sustituir data/content.js) para que proteja el panel en todos los ordenadores.";
    $("#auth-submit").textContent = configured ? "Entrar" : "Crear y entrar";
    setTimeout(function () { $("#auth-input").focus(); }, 50);
  }

  function enterApp() {
    try { sessionStorage.setItem(SESSION_KEY, "1"); } catch (e) { /* no disponible */ }
    $("#auth").classList.add("hidden");
    $("#app").classList.remove("hidden");
    initApp();
  }

  function tryAuth(e) {
    if (e) e.preventDefault();
    var pw = $("#auth-input").value;
    if (!pw) { $("#auth-error").textContent = "Escribe una contraseña."; return; }
    var configured = configuredHash();

    if (!configured) {
      if (pw.length < 4) { $("#auth-error").textContent = "Usa al menos 4 caracteres."; return; }
      hashPassword(pw).then(function (h) {
        /* Solo en el borrador: así el estado muestra "sin publicar"
           hasta que se descargue y sustituya data/content.js */
        draft.site = draft.site || {};
        draft.site.passwordHash = h;
        saveDraft();
        $("#auth-input").value = "";
        enterApp();
        toast("Contraseña creada. Publícala (Ajustes → Descargar content.js) para proteger el panel en otros ordenadores.");
      });
      return;
    }

    hashPassword(pw).then(function (h) {
      if (h === configured) {
        $("#auth-error").textContent = "";
        $("#auth-input").value = "";
        enterApp();
      } else {
        $("#auth-error").textContent = "Contraseña incorrecta.";
      }
    });
  }

  function logout() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* no disponible */ }
    location.reload();
  }

  /* ============================================================
     PESTAÑAS Y ESTRUCTURA
     ============================================================ */

  function setDraftPath(path, value) {
    var obj = draft;
    for (var i = 0; i < path.length - 1; i++) {
      if (typeof obj[path[i]] !== "object" || obj[path[i]] === null) obj[path[i]] = {};
      obj = obj[path[i]];
    }
    obj[path[path.length - 1]] = value;
    saveDraft();
    schedulePreview();
  }

  function getDraftPath(path) {
    var obj = draft;
    for (var i = 0; i < path.length; i++) {
      if (obj == null) return "";
      obj = obj[i];
    }
    return obj == null ? "" : obj;
  }

  /* ---------- Pestaña: proyectos ---------- */

  function categoryLabel(c) {
    return c === "art" ? "Art" : c === "events" ? "Events" : "Tech";
  }

  function renderProjects() {
    var wrap = $("#tab-proyectos");
    var projects = draft.projects || (draft.projects = []);
    if (selectedProject === null || !projects.some(function (p) { return p.id === selectedProject; })) {
      selectedProject = projects.length ? projects[0].id : null;
    }

    var html = '<div class="panel"><h2>Proyectos</h2>' +
      '<p class="hint">Los proyectos aparecen en el home, en las páginas de categoría y en su propia página con carrusel.</p>' +
      '<div class="split"><div class="item-list">';

    projects.forEach(function (p) {
      var cover = p.images && p.images[0] && p.images[0].src;
      html += '<button type="button" class="list-item' + (p.id === selectedProject ? " is-active" : "") + '" data-select-project="' + esc(p.id) + '">' +
        (cover ? '<img class="thumb-sm" src="' + esc(assetUrl(cover)) + '" alt="" onerror="this.style.visibility=\'hidden\'" />' : '<span class="thumb-sm"></span>') +
        '<span class="item-name">' + esc(p.title && (p.title.es || p.title.en) || "(sin título)") + '</span>' +
        "</button>";
    });

    html += '</div><div id="project-editor">';

    var proj = projects.filter(function (p) { return p.id === selectedProject; })[0];

    if (!proj) {
      html += '<p class="hint">No hay proyectos. Crea el primero con el botón de abajo.</p>';
    } else {
      html += '<div class="field"><label>Identificador <span class="sublabel">(usado en la URL)</span></label>' +
        '<input type="text" data-proj="id" value="' + esc(proj.id) + '" /></div>' +
        '<div class="duo"><div class="field"><label>Título <span class="sublabel">ES</span></label>' +
        '<input type="text" data-proj-lang="es" data-proj-field="title" value="' + esc(proj.title && proj.title.es || "") + '" /></div>' +
        '<div class="field"><label>Título <span class="sublabel">EN</span></label>' +
        '<input type="text" data-proj-lang="en" data-proj-field="title" value="' + esc(proj.title && proj.title.en || "") + '" /></div></div>' +
        '<div class="duo"><div class="field"><label>Descripción <span class="sublabel">ES</span></label>' +
        '<textarea data-proj-lang="es" data-proj-field="description">' + esc(proj.description && proj.description.es || "") + '</textarea></div>' +
        '<div class="field"><label>Descripción <span class="sublabel">EN</span></label>' +
        '<textarea data-proj-lang="en" data-proj-field="description">' + esc(proj.description && proj.description.en || "") + '</textarea></div></div>' +
        '<div class="field"><label>Categoría</label><select data-proj="category">' +
        ["art", "events", "tech"].map(function (c) {
          return '<option value="' + c + '"' + (proj.category === c ? " selected" : "") + ">" + categoryLabel(c) + "</option>";
        }).join("") + "</select></div>";

      /* Imágenes */
      html += '<div class="field"><label>Imágenes del carrusel <span class="sublabel">(la primera es la portada)</span></label><div class="img-grid">';
      (proj.images || []).forEach(function (img, i) {
        html += '<div class="img-card">' +
          (i === 0 ? '<span class="cover-flag">Portada</span>' : "") +
          '<img class="preview" src="' + esc(assetUrl(img.src)) + '" alt="" onerror="this.style.opacity=0.25" />' +
          '<div class="img-actions">' +
          '<button type="button" class="btn-icon" data-img-act="up" data-img-i="' + i + '" title="Mover antes" ' + (i === 0 ? "disabled" : "") + '><i class="bi bi-chevron-left" aria-hidden="true"></i></button>' +
          '<button type="button" class="btn-icon" data-img-act="down" data-img-i="' + i + '" title="Mover después" ' + (i === proj.images.length - 1 ? "disabled" : "") + '><i class="bi bi-chevron-right" aria-hidden="true"></i></button>' +
          '<button type="button" class="btn-icon" data-img-act="del" data-img-i="' + i + '" title="Eliminar"><i class="bi bi-x-lg" aria-hidden="true"></i></button>' +
          "</div>" +
          '<div class="caption-row">' +
          '<span class="mini-label">Pie ES</span><input type="text" data-cap-lang="es" data-cap-i="' + i + '" value="' + esc(img.caption && img.caption.es || "") + '" />' +
          '<span class="mini-label" style="margin-top:5px">Pie EN</span><input type="text" data-cap-lang="en" data-cap-i="' + i + '" value="' + esc(img.caption && img.caption.en || "") + '" />' +
          "</div></div>";
      });
      html += "</div>";

      html += '<div class="upload-box"><strong>Añadir imágenes</strong>' +
        "Sube archivos (se comprimen automáticamente) o indica la ruta de una imagen que ya esté en el sitio." +
        '<input type="file" id="proj-file" accept="image/*" multiple />' +
        '<div class="path-row"><input type="text" id="proj-path" placeholder="img/proyectos/mi-foto.webp o https://..." />' +
        '<button type="button" class="btn btn-sm" id="proj-path-add">Añadir</button></div></div>';

      html += '<div class="list-actions">' +
        '<button type="button" class="btn btn-sm btn-ghost" id="proj-duplicate">Duplicar</button>' +
        '<button type="button" class="btn btn-sm btn-danger" id="proj-delete">Eliminar proyecto</button></div>';
    }

    html += '</div></div><div class="list-actions"><button type="button" class="btn" id="proj-new">+ Nuevo proyecto</button></div></div>';

    wrap.innerHTML = html;
    bindProjects(proj, projects);
  }

  function bindProjects(proj, projects) {
    var wrap = $("#tab-proyectos");

    $$("[data-select-project]", wrap).forEach(function (b) {
      b.addEventListener("click", function () {
        selectedProject = b.getAttribute("data-select-project");
        renderProjects();
      });
    });

    var newBtn = $("#proj-new", wrap);
    if (newBtn) {
      newBtn.addEventListener("click", function () {
        var p = {
          id: uid("proyecto"),
          title: { es: "Nuevo proyecto", en: "New project" },
          description: { es: "", en: "" },
          category: "events",
          images: [],
        };
        draft.projects.push(p);
        selectedProject = p.id;
        saveDraft();
        renderProjects();
        schedulePreview();
      });
    }

    if (!proj) return;

    function onFieldChange(el) {
      var field = el.getAttribute("data-proj-field");
      var lang = el.getAttribute("data-proj-lang");
      var attr = el.getAttribute("data-proj");
      var value = el.type === "checkbox" ? el.checked : el.value;

      if (field) {
        proj[field] = proj[field] || { es: "", en: "" };
        proj[field][lang] = value;
      } else if (attr === "id") {
        var v = value.trim().replace(/\s+/g, "-").toLowerCase();
        var clash = projects.some(function (p) { return p !== proj && p.id === v; });
        if (v && !clash) proj.id = v;
      } else if (attr === "category") {
        proj.category = value;
        renderProjects();
      }
      saveDraft();
      schedulePreview();
    }

    $$("[data-proj], [data-proj-field]", wrap).forEach(function (el) {
      el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", function () {
        onFieldChange(el);
      });
    });

    /* Acciones de imágenes */
    $$("[data-img-act]", wrap).forEach(function (b) {
      b.addEventListener("click", function () {
        var i = parseInt(b.getAttribute("data-img-i"), 10);
        var act = b.getAttribute("data-img-act");
        var imgs = proj.images || (proj.images = []);
        if (act === "del") {
          imgs.splice(i, 1);
        } else if (act === "up" && i > 0) {
          imgs.splice(i - 1, 0, imgs.splice(i, 1)[0]);
        } else if (act === "down" && i < imgs.length - 1) {
          imgs.splice(i + 1, 0, imgs.splice(i, 1)[0]);
        }
        saveDraft();
        renderProjects();
        schedulePreview();
      });
    });

    $$("[data-cap-i]", wrap).forEach(function (input) {
      input.addEventListener("input", function () {
        var i = parseInt(input.getAttribute("data-cap-i"), 10);
        var lang = input.getAttribute("data-cap-lang");
        var img = proj.images[i];
        img.caption = img.caption || { es: "", en: "" };
        img.caption[lang] = input.value;
        saveDraft();
        schedulePreview();
      });
    });

    /* Subida de archivos */
    var fileInput = $("#proj-file", wrap);
    if (fileInput) {
      fileInput.addEventListener("change", function () {
        processFiles(fileInput.files, function (dataUrls) {
          proj.images = proj.images || [];
          dataUrls.forEach(function (u) { proj.images.push({ src: u, caption: { es: "", en: "" } }); });
          saveDraft();
          renderProjects();
          schedulePreview();
          warnSize();
        });
        fileInput.value = "";
      });
    }

    var pathAdd = $("#proj-path-add", wrap);
    if (pathAdd) {
      pathAdd.addEventListener("click", function () {
        var v = $("#proj-path", wrap).value.trim();
        if (!v) return;
        if (!/^(data:image\/|img\/|\.\/img\/|https?:\/\/)/i.test(v)) {
          toast("Ruta no válida: usa img/..., https://... o sube el archivo.", true);
          return;
        }
        proj.images = proj.images || [];
        proj.images.push({ src: v, caption: { es: "", en: "" } });
        saveDraft();
        renderProjects();
        schedulePreview();
      });
    }

    var dup = $("#proj-duplicate", wrap);
    if (dup) {
      dup.addEventListener("click", function () {
        var copy = clone(proj);
        copy.id = uid("proyecto");
        copy.title = copy.title || {};
        copy.title.es = (copy.title.es || "") + " (copia)";
        draft.projects.push(copy);
        selectedProject = copy.id;
        saveDraft();
        renderProjects();
        schedulePreview();
      });
    }

    var del = $("#proj-delete", wrap);
    if (del) {
      del.addEventListener("click", function () {
        if (!confirm("¿Eliminar este proyecto? Esta acción se puede deshacer mientras no publiques.")) return;
        draft.projects = draft.projects.filter(function (p) { return p !== proj; });
        selectedProject = null;
        saveDraft();
        renderProjects();
        schedulePreview();
      });
    }
  }

  /* ---------- Compresión de imágenes ---------- */

  function processFiles(files, done) {
    var results = [];
    var pending = files.length;
    if (!pending) { done(results); return; }

    Array.prototype.forEach.call(files, function (file) {
      if (!/^image\//.test(file.type)) { if (--pending === 0) done(results); return; }
      var reader = new FileReader();
      reader.onload = function () {
        shrink(reader.result, function (out) {
          results.push(out);
          if (--pending === 0) done(results);
        });
      };
      reader.onerror = function () {
        if (--pending === 0) done(results);
      };
      reader.readAsDataURL(file);
    });
  }

  /* Reduce a como máximo 1600px y convierte a JPEG 82% (PNG si transparencia) */
  function shrink(dataUrl, done) {
    var img = new Image();
    img.onload = function () {
      var max = 1600;
      var scale = Math.min(1, max / Math.max(img.width, img.height));
      var w = Math.round(img.width * scale);
      var h = Math.round(img.height * scale);
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);

      var isPng = /image\/png|image\/gif|image\/webp/.test(img.src.slice(5, img.src.indexOf(";")) || "image/png");
      var out;
      try {
        out = isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.82);
        /* si el PNG sigue grande, pasamos a JPEG */
        if (isPng && out.length > 900000) out = canvas.toDataURL("image/jpeg", 0.82);
      } catch (e) {
        out = dataUrl;
      }
      done(out);
    };
    img.onerror = function () { done(dataUrl); };
    img.src = dataUrl;
  }

  /* ---------- Pestaña: contacto ---------- */

  function renderContact() {
    var wrap = $("#tab-contacto");
    var c = draft.contact || (draft.contact = {});

    wrap.innerHTML = '<div class="panel"><h2>Datos de contacto</h2>' +
      '<p class="hint">Aparecen en el pie de todas las páginas y en la página de contacto.</p>' +
      '<div class="duo">' +
      '<div class="field"><label>Email</label><input type="email" data-c="email" value="' + esc(c.email || "") + '" /></div></div>' +
      '<div class="duo"><div class="field"><label>Ubicación <span class="sublabel">ES</span></label>' +
      '<input type="text" data-c-lang="es" data-c-field="location" value="' + esc(c.location && c.location.es || "") + '" /></div>' +
      '<div class="field"><label>Ubicación <span class="sublabel">EN</span></label>' +
      '<input type="text" data-c-lang="en" data-c-field="location" value="' + esc(c.location && c.location.en || "") + '" /></div></div>' +
      '<div class="duo"><div class="field"><label>Área de trabajo <span class="sublabel">ES</span></label>' +
      '<input type="text" data-c-lang="es" data-c-field="area" value="' + esc(c.area && c.area.es || "") + '" /></div>' +
      '<div class="field"><label>Área de trabajo <span class="sublabel">EN</span></label>' +
      '<input type="text" data-c-lang="en" data-c-field="area" value="' + esc(c.area && c.area.en || "") + '" /></div></div>' +
      "</div>";

    $$("[data-c], [data-c-field]", wrap).forEach(function (el) {
      var evt = "input";
      el.addEventListener(evt, function () {
        var lang = el.getAttribute("data-c-lang");
        var field = el.getAttribute("data-c-field");
        if (field) {
          c[field] = c[field] || { es: "", en: "" };
          c[field][lang] = el.value;
        } else {
          c[el.getAttribute("data-c")] = el.value;
        }
        saveDraft();
        schedulePreview();
      });
    });
  }

  /* ---------- Pestaña: ajustes ---------- */

  function renderSettings() {
    var wrap = $("#tab-ajustes");
    var dirty = isDirty();
    var size = new Blob([buildFileContent()]).size;

    var canSave = canDirectSave();
    wrap.innerHTML = '<div class="panel"><h2>Publicar cambios</h2>' +
      '<p class="hint">Este panel edita <code class="inline">data/content.js</code>, la única pieza editable del sitio. El código y la maquetación nunca se tocan. Ojo: «Guardar en la web» escribe en el archivo de <strong>tu equipo</strong>; la web en línea solo cambia cuando subes la carpeta del sitio a Netlify (arrastrándola o con «git push»).</p>' +
      (size > 2.5 * 1024 * 1024
        ? '<div class="notice warn">El archivo pesa ' + (size / 1024 / 1024).toFixed(1) + ' MB. Considera usar imágenes en <code class="inline">img/</code> por ruta en lugar de subirlas dentro del archivo.</div>'
        : "") +
      '<div class="notice ' + (dirty ? "warn" : "ok") + '">' +
      (dirty
        ? "Hay cambios sin publicar: la web pública NO los muestra todavía. Para publicarlos hay que guardar el archivo y subir la carpeta del sitio a Netlify (o hacer «git push»)."
        : "El borrador coincide con lo publicado.") + "</div>" +
      '<div class="list-actions">' +
      (canSave
        ? '<button type="button" class="btn" id="btn-save-web">Guardar en la web</button>'
        : "") +
      '<button type="button" class="btn' + (canSave ? " btn-ghost" : "") + '" id="btn-download">Descargar content.js</button>' +
      '<button type="button" class="btn btn-ghost" id="btn-help">Cómo publicar</button>' +
      "</div>" +
      '<div class="list-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-discard">Descartar borrador</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-restore"' + (hasDraftBackup() ? "" : " disabled") + '>Recuperar copia</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="btn-password">Cambiar contraseña</button>' +
      "</div></div>";

    var saveBtn = $("#btn-save-web", wrap);
    if (saveBtn) saveBtn.addEventListener("click", saveToWeb);
    $("#btn-download", wrap).addEventListener("click", downloadContent);
    $("#btn-help", wrap).addEventListener("click", showPublishHelp);
    $("#btn-discard", wrap).addEventListener("click", function () {
      if (!confirm("¿Descartar todos los cambios locales y volver a lo publicado?")) return;
      if (!backupDraft()) {
        if (!confirm("No se pudo guardar la copia de seguridad (almacén lleno). ¿Descartar de todos modos?")) return;
      }
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* no disponible */ }
      draft = clone(published);
      renderAll();
      schedulePreview();
      toast("Borrador descartado. Hay una copia por si quieres recuperarlo.");
    });
    $("#btn-restore", wrap).addEventListener("click", restoreBackup);
    $("#btn-password", wrap).addEventListener("click", function () {
      var pw = prompt("Nueva contraseña del panel (mínimo 4 caracteres):");
      if (!pw || pw.length < 4) return;
      hashPassword(pw).then(function (h) {
        setDraftPath(["site", "passwordHash"], h);
        toast("Contraseña actualizada. Pulsa «Guardar en la web» para conservarla.");
      });
    });
  }

  /* ---------- Copias de seguridad del borrador ---------- */

  function hasDraftBackup() {
    try { return !!localStorage.getItem(BACKUP_KEY); } catch (e) { return false; }
  }

  function backupDraft() {
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(draft));
      return true;
    } catch (e) { return false; }
  }

  function restoreBackup() {
    try {
      var raw = localStorage.getItem(BACKUP_KEY);
      if (!raw) { toast("No hay copia que recuperar.", true); return; }
      var parsed = JSON.parse(raw);
      var d = parsed && parsed.draft ? parsed.draft : parsed; /* formato antiguo o directo */
      if (!d || !d.i18n || !d.projects) { toast("La copia guardada no es válida.", true); return; }
      draft = d;
      saveDraft();
      renderAll();
      schedulePreview();
      toast("Copia recuperada. No olvides publicarla cuando la revises.");
    } catch (e) { toast("No se pudo recuperar la copia.", true); }
  }

  /* ---------- Guardado directo en data/content.js ---------- */

  function canDirectSave() {
    return typeof window.showSaveFilePicker === "function";
  }

  /* Guarda directamente en data/content.js, con tres barreras de seguridad:
     1) Antes de escribir, guarda el contenido actual del archivo en el navegador.
     2) Tras escribir, vuelve a leer el archivo para verificarlo.
     3) Si algo falla, restaura el contenido anterior automáticamente. */
  function saveToWeb() {
    if (!canDirectSave()) { downloadContent(); return; }
    var handleRef = null, prevText = null;
    window.showSaveFilePicker({
      suggestedName: "content.js",
      types: [{ description: "Archivo JavaScript", accept: { "text/javascript": [".js"] } }],
    })
      .then(function (h) {
        handleRef = h;
        return h.getFile();
      })
      .then(function (f) { return f.text(); })
      .then(function (prev) {
        prevText = prev;
        try {
          if (prev) localStorage.setItem(FILE_BACKUP_KEY, prev);
        } catch (e) { /* almacén lleno: se omite la copia */ }
        return handleRef.createWritable();
      })
      .then(function (w) {
        return w.write(buildFileContent()).then(function () { return w.close(); });
      })
      .then(function () { return handleRef.getFile(); })
      .then(function (f) { return f.text(); })
      .then(function (written) {
        if (written !== buildFileContent()) throw new Error("la verificación del contenido no coincide");
        published = clone(draft); /* el archivo local ya coincide */
        updateStatus();
        renderSettings();
        toast("Guardado en data/content.js (archivo de tu equipo). Para que se vea en tu dominio, sube ahora la carpeta del sitio a Netlify.");
      })
      .catch(function (e) {
        if (e && e.name === "AbortError") {
          toast("Guardado cancelado. Puedes usar «Descargar content.js».");
          return;
        }
        /* Restaurar el contenido anterior si la escritura salió mal a medias */
        if (handleRef && prevText && prevText.indexOf("AP_CONTENT") !== -1) {
          handleRef.createWritable().then(function (w) {
            return w.write(prevText).then(function () { return w.close(); });
          }).then(function () {
            toast("La escritura falló y se restauró el contenido anterior (nada se ha perdido). Error: " + (e && e.message || e), true);
          }).catch(function () {
            toast("No se pudo guardar (" + (e && e.message || e) + "). El contenido anterior sigue respaldado en el navegador: usa «Descargar content.js».", true);
          });
          return;
        }
        toast("No se pudo guardar directamente (" + (e && e.message || e) + "). Usa «Descargar content.js».", true);
      });
  }

  function buildFileContent() {
    return "/* Generado por el panel de administración de Andersen Productions. No editar a mano. */\n" +
      "window.AP_CONTENT = " + JSON.stringify(draft, null, 2) + ";\n";
  }

  function downloadContent() {
    var blob = new Blob([buildFileContent()], { type: "application/javascript;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "content.js";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
    showPublishHelp();
  }

  var modalLastFocus = null;

  function closeModal() {
    $("#modal").classList.add("hidden");
    if (modalLastFocus && document.contains(modalLastFocus)) modalLastFocus.focus();
    modalLastFocus = null;
  }

  function showPublishHelp() {
    var back = $("#modal");
    modalLastFocus = document.activeElement;
    back.classList.remove("hidden");
    $("#modal-close").focus();
  }

  /* ---------- Vista previa ---------- */

  function previewUrl() {
    var pageMap = {
      inicio: "../index.html",
      art: "../art.html",
      tech: "../tech.html",
      events: "../events.html",
      contacto: "../contacto.html",
      proyecto: "../project.html",
    };
    var page = pageMap[$("#preview-page").value] || "../index.html";
    var lang = $("#preview-lang").value;
    try { localStorage.setItem("ap-lang", lang); } catch (e) { /* no disponible */ }
    var extra = $("#preview-page").value === "proyecto"
      ? "&id=" + encodeURIComponent((draft.projects && draft.projects[0] && draft.projects[0].id) || "")
      : "";
    return page + "?preview=1&aplang=" + lang + extra + "&t=" + Date.now();
  }

  function reloadPreview() {
    var frame = $("#preview-frame");
    if (frame) frame.src = previewUrl();
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(reloadPreview, 650);
  }

  /* ---------- Utilidades ---------- */

  function toast(msg, isError) {
    var el = $("#toast");
    el.textContent = msg;
    el.style.background = isError ? "#c0392b" : "#0d0d0d";
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }

  function warnSize() {
    var size = new Blob([buildFileContent()]).size;
    if (size > 2.5 * 1024 * 1024) {
      toast("Aviso: content.js supera 2,5 MB. Usa rutas de img/ para imágenes grandes.", true);
    }
  }

  /* ---------- Arranque ---------- */

  function renderAll() {
    renderProjects();
    renderContact();
    renderSettings();
    updateStatus();
  }

  function initApp() {
    if (initApp.done) return;
    initApp.done = true;

    draft = loadDraft();
    if (isDirty()) {
      var note = document.createElement("div");
      note.className = "notice warn";
      note.style.margin = "16px 22px 0";
      note.textContent = "Hay un borrador sin publicar de una sesión anterior. Se ha cargado automáticamente.";
      $("#app").insertBefore(note, $("#app").children[1]);
      setTimeout(function () { note.remove(); }, 8000);
    }

    renderAll();

    /* Pestañas (patrón ARIA: aria-selected + tabindex móvil + flechas) */
    var tabBtns = $$(".tabs button");
    function activateTab(b, moveFocus) {
      currentTab = b.getAttribute("data-tab");
      tabBtns.forEach(function (x) {
        var on = x === b;
        x.classList.toggle("is-active", on);
        x.setAttribute("aria-selected", on ? "true" : "false");
        x.tabIndex = on ? 0 : -1;
      });
      $$(".tab-pane").forEach(function (p) { p.classList.toggle("hidden", p.id !== "tab-" + currentTab); });
      if (moveFocus) b.focus();
    }
    tabBtns.forEach(function (b, i) {
      b.addEventListener("click", function () { activateTab(b, false); });
      b.addEventListener("keydown", function (e) {
        var n = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") n = tabBtns[(i + 1) % tabBtns.length];
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = tabBtns[(i - 1 + tabBtns.length) % tabBtns.length];
        else if (e.key === "Home") n = tabBtns[0];
        else if (e.key === "End") n = tabBtns[tabBtns.length - 1];
        if (n) { e.preventDefault(); activateTab(n, true); }
      });
    });

    /* Vista previa */
    $("#preview-page").addEventListener("change", reloadPreview);
    $("#preview-lang").addEventListener("change", reloadPreview);
    $("#preview-refresh").addEventListener("click", reloadPreview);

    /* Modal: Escape cierra, clic en el fondo cierra, Tab queda atrapado
       dentro del diálogo y el foco vuelve al botón que lo abrió. */
    $("#modal-close").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) {
      if (e.target === $("#modal")) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      var m = $("#modal");
      if (m.classList.contains("hidden")) return;
      if (e.key === "Escape") { closeModal(); return; }
      if (e.key === "Tab") {
        var f = m.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      }
    });

    $("#btn-logout").addEventListener("click", logout);
    var topBtn = $("#btn-download-top");
    if (canDirectSave()) {
      topBtn.textContent = "Guardar en la web";
      topBtn.addEventListener("click", saveToWeb);
    } else {
      topBtn.addEventListener("click", downloadContent);
    }

    reloadPreview();
  }

  function boot() {
    draft = loadDraft();
    $("#auth-form").addEventListener("submit", tryAuth);

    var ok = false;
    try { ok = sessionStorage.getItem(SESSION_KEY) === "1"; } catch (e) { /* no disponible */ }

    if (ok) {
      enterApp();
    } else {
      showAuth();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  /* API para pruebas */
  window.APAdmin = { boot: boot, state: function () { return { draft: draft, published: published }; } };
})();
