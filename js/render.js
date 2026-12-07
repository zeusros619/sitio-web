/* ============================================================
   ANDERSEN PRODUCTIONS — Render de contenido
   ------------------------------------------------------------
   Aplica data/content.js a la página: textos, rejillas de
   proyectos y datos de contacto.
   Nunca genera HTML con contenido no validado (se usan APIs de
   DOM y textContent, no innerHTML con datos del usuario).
   ============================================================ */

(function () {
  "use strict";

  var DRAFT_KEY = "ap-admin-draft";
  var LANG_KEY = "ap-lang";

  /* ---------- Utilidades ---------- */

  function qs(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) {
      return null;
    }
  }

  function isPreview() {
    return qs("preview") === "1";
  }

  function getDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      return d && d.i18n && d.projects ? d : null;
    } catch (e) {
      return null;
    }
  }

  /* ---------- Canal de persistencia del idioma ----------
     localStorage (normal) → sessionStorage (Firefox lo permite en file://
     entre archivos del mismo directorio) → cookie (último recurso).
     Cada intento va en try/catch: en file:// de Firefox el localStorage
     lanza SecurityError. */
  function readChannel() {
    try {
      var l = localStorage.getItem(LANG_KEY);
      if (l === "en" || l === "es") return l;
    } catch (e) {
      /* almacenamiento no disponible */
    }
    try {
      var s = sessionStorage.getItem(LANG_KEY);
      if (s === "en" || s === "es") return s;
    } catch (e) {
      /* almacenamiento no disponible */
    }
    try {
      var m = document.cookie.match(new RegExp("(?:^|;\\s*)" + LANG_KEY + "=(en|es)(?:;|$)"));
      if (m) return m[1];
    } catch (e) {
      /* cookies no disponibles */
    }
    return null;
  }

  function writeChannel(lang) {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch (e) {
      /* almacenamiento no disponible */
    }
    try {
      sessionStorage.setItem(LANG_KEY, lang);
    } catch (e) {
      /* almacenamiento no disponible */
    }
    try {
      document.cookie = LANG_KEY + "=" + lang + "; path=/; max-age=31536000";
    } catch (e) {
      /* cookies no disponibles */
    }
  }

  /* ¿La carga actual procede del historial (atrás/adelante)? En ese caso
     el ?lang= de la URL puede ser una reliquia de una visita anterior en
     otro idioma: manda la elección guardada, no la URL. */
  function isTraversal() {
    try {
      var entries = performance.getEntriesByType("navigation");
      if (entries && entries.length && entries[0].type === "back_forward") return true;
    } catch (e) {
      /* sin Navigation Timing */
    }
    try {
      if (performance.navigation && performance.navigation.type === 2) return true;
    } catch (e) {
      /* sin Navigation Timing antiguo */
    }
    return false;
  }

  function getLang(preferChannel) {
    var ch = readChannel();
    /* Restauración de bfcache: la entrada de la historial puede haber
       quedado obsoleta; manda la última elección explícita. */
    if (preferChannel && ch) return ch;

    /* La URL manda en cargas normales: /page.html?lang=en muestra inglés
       (coherente con hreflang y con los enlaces compartidos). */
    var q = qs("lang");
    if (q === "en" || q === "es") {
      /* Salvo al recorrer el historial: allí una elección explícita
         prevalece sobre un ?lang= obsoleto de una entrada antigua. */
      if (isTraversal() && ch) return ch;
      return q;
    }
    if (ch) return ch;
    return "es";
  }

  /* URL canónica de la página actual: conserva id (proyectos) y lang, el resto no */
  function canonicalUrl() {
    try {
      var url = new URL(window.location.href);
      var params = new URLSearchParams();
      var id = url.searchParams.get("id");
      if (id) params.set("id", id);
      if (document.documentElement.lang === "en") params.set("lang", "en");
      /* /index.html se canoniza como / (igual que la etiqueta estática y el sitemap) */
      var path = url.pathname.replace(/index\.html$/, "");
      var str = params.toString();
      return "https://andersenproductions.es" + path + (str ? "?" + str : "");
    } catch (e) {
      return window.location.href;
    }
  }

  /* La URL visible refleja el idioma mostrado (?lang=en solo en inglés) */
  function syncUrl(lang) {
    try {
      var url = new URL(window.location.href);
      if (lang === "en") url.searchParams.set("lang", "en");
      else url.searchParams.delete("lang");
      window.history.replaceState(null, "", url.toString());
    } catch (e) {
      /* sin history API */
    }
  }

  /* Los enlaces internos arrastran ?lang=en cuando el sitio está en inglés:
     así la preferencia viaja en la propia URL y sobrevive aunque el
     almacenamiento esté bloqueado (Firefox en file:// lo bloquea). */
  function syncLangLinks(lang) {
    var anchors = document.querySelectorAll("a[href]");
    Array.prototype.forEach.call(anchors, function (a) {
      var raw = a.getAttribute("href");
      if (!raw) return;
      /* Solo rutas relativas: excluye mailto:, tel:, http(s):, // y #… */
      if (/^(?:[a-z][a-z0-9+.\-]*:|\/\/|#)/i.test(raw)) return;
      var hash = "";
      var hi = raw.indexOf("#");
      if (hi !== -1) {
        hash = raw.slice(hi);
        raw = raw.slice(0, hi);
      }
      var q = raw.indexOf("?");
      var path = q === -1 ? raw : raw.slice(0, q);
      /* Solo páginas .html del propio sitio (comprobado sin la query) */
      if (!/\.html$/i.test(path)) return;
      var params = new URLSearchParams(q === -1 ? "" : raw.slice(q + 1));
      if (lang === "en") params.set("lang", "en");
      else params.delete("lang");
      var str = params.toString();
      a.setAttribute("href", path + (str ? "?" + str : "") + hash);
    });
  }

  /* canonical y og:url apuntan a la URL canónica del idioma actual */
  function syncMeta() {
    var href = canonicalUrl();
    var link = document.querySelector('link[rel="canonical"]');
    if (link) link.setAttribute("href", href);
    var og = document.querySelector('meta[property="og:url"]');
    if (og) og.setAttribute("content", href);
  }

  function setLang(lang) {
    if (lang !== "en" && lang !== "es") return;
    writeChannel(lang);
    syncUrl(lang);
    apply(lang);
    document.dispatchEvent(new CustomEvent("ap:render", { detail: { lang: lang } }));
  }

  /* Contenido activo: borrador del panel en vista previa, si no, publicado */
  function content() {
    if (isPreview()) {
      var d = getDraft();
      if (d) return d;
    }
    return window.AP_CONTENT || null;
  }

  function t(key, lang) {
    var c = content();
    if (!c || !c.i18n) return null;
    var v = c.i18n[lang] && c.i18n[lang][key];
    return typeof v === "string" ? v : null;
  }

  /* Solo se aceptan rutas locales de img/, data:image/ o http(s) */
  function safeSrc(src) {
    if (typeof src !== "string") return "";
    src = src.trim();
    if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(src)) return src.length < 6000000 ? src : "";
    if (/^(img\/|\.\/img\/|https?:\/\/)/i.test(src)) return src;
    return "";
  }

  /* Sanitiza el HTML de data-i18n-html: la traducción puede venir de
     content.js o del borrador del panel, así que no se confía en ella.
     Se parsea y solo se conservan marcas de texto (strong, em, b, i,
     br) sin atributos; los documentos (script, style, iframe…) se
     descartan enteros y el resto de etiquetas se deshace conservando
     su texto. Así no se puede inyectar HTML activo (XSS). */
  var HTML_OK = { STRONG: 1, EM: 1, B: 1, I: 1, BR: 1 };
  var HTML_BAN = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, NOSCRIPT: 1, TEMPLATE: 1, LINK: 1, META: 1, BASE: 1 };

  function safeHtml(html) {
    var doc = new DOMParser().parseFromString(String(html), "text/html");
    (function limpiar(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 1) {
          if (HTML_OK[n.tagName]) {
            while (n.attributes.length) n.removeAttribute(n.attributes[0].name);
            limpiar(n);
          } else if (HTML_BAN[n.tagName]) {
            node.removeChild(n);
          } else {
            limpiar(n);
            while (n.firstChild) node.insertBefore(n.firstChild, n);
            node.removeChild(n);
          }
        } else if (n.nodeType !== 3) {
          node.removeChild(n);
        }
      });
    })(doc.body);
    return doc.body.innerHTML;
  }

  function titleOf(p, lang) {
    if (!p || !p.title) return "";
    var v = p.title[lang] || p.title.es || p.title.en || "";
    return typeof v === "string" ? v : "";
  }

  function localized(obj, lang) {
    if (!obj) return "";
    var v = obj[lang] || obj.es || obj.en || "";
    return typeof v === "string" ? v : "";
  }

  /* ---------- Rejillas de proyectos ---------- */

  function projectsFor(scope, c) {
    var list = c.projects || [];
    if (scope === "art" || scope === "events" || scope === "tech") {
      return list.filter(function (p) { return p.category === scope; });
    }
    if (scope === "others") {
      /* Todos los proyectos menos el de la página actual (?id=) */
      var currentId = qs("id");
      return list.filter(function (p) { return p.id !== currentId; });
    }
    return list.slice();
  }

  function buildCard(p, lang) {
    var a = document.createElement("a");
    a.className = "project-card reveal";
    a.href = "project.html?id=" + encodeURIComponent(p.id || "");

    var src = p.images && p.images[0] ? safeSrc(p.images[0].src) : "";
    if (src) {
      var img = document.createElement("img");
      img.alt = titleOf(p, lang);
      img.loading = "lazy";
      /* Si la foto del proyecto no existe, se muestra la imagen de marca */
      img.onerror = function () {
        img.onerror = null;
        img.src = "img/og-cover.webp";
      };
      img.src = src;
      a.appendChild(img);
    } else {
      a.classList.add("project-card--empty");
    }

    var cap = document.createElement("figcaption");
    cap.textContent = titleOf(p, lang);
    a.appendChild(cap);
    return a;
  }

  function renderGrids(c, lang) {
    var nodes = document.querySelectorAll("[data-project-grid]");
    Array.prototype.forEach.call(nodes, function (node) {
      var scope = node.getAttribute("data-project-grid");
      var list = projectsFor(scope, c);
      node.textContent = "";
      list.forEach(function (p) {
        node.appendChild(buildCard(p, lang));
      });
      /* Si la sección queda vacía, se oculta entera para no dejar huecos */
      var section = node.closest("section");
      if (section && node.getAttribute("data-hide-empty") !== "false") {
        section.style.display = list.length ? "" : "none";
      }
    });
    syncProjectsJsonLd(c);
  }

  /* ---------- JSON-LD: lista de proyectos visibles en la página ----------
     Refleja las tarjetas realmente pintadas, para que Google descubra
     las URLs de detalle (project.html?id=…) sin que dependa del clic. */
  function syncProjectsJsonLd(c) {
    var grids = document.querySelectorAll("[data-project-grid]");
    if (!grids.length) return;

    var seen = {};
    var items = [];
    Array.prototype.forEach.call(grids, function (node) {
      Array.prototype.forEach.call(node.querySelectorAll("a[href*='project.html']"), function (a) {
        var href = a.getAttribute("href");
        if (seen[href]) return;
        seen[href] = true;
        var cap = a.querySelector("figcaption");
        items.push({
          "@type": "ListItem",
          position: items.length + 1,
          url: "https://andersenproductions.es/" + href,
          name: cap ? cap.textContent : ""
        });
      });
    });
    if (!items.length) return;

    var data = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: items
    };
    var el = document.getElementById("ap-projects-ld");
    if (!el) {
      el = document.createElement("script");
      el.type = "application/ld+json";
      el.id = "ap-projects-ld";
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = JSON.stringify(data);
  }

  /* ---------- Datos de contacto ---------- */

  function renderContact(c, lang) {
    var info = c.contact || {};
    var MAIL_SUBJECT = "Consulta desde la web — Andersen Productions";

    Array.prototype.forEach.call(document.querySelectorAll('[data-contact="email"]'), function (el) {
      var v = String(info.email || "");
      el.textContent = v;
      if (el.tagName === "A") el.href = "mailto:" + v + "?subject=" + encodeURIComponent(MAIL_SUBJECT);
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-contact="location"]'), function (el) {
      el.textContent = localized(info.location, lang);
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-contact="area"]'), function (el) {
      el.textContent = localized(info.area, lang);
    });
  }

  /* ---------- Título y descripción por idioma ----------
     El HTML trae title/description en español; en la variante EN
     (?lang=en) se sustituyen por los textos traducidos del i18n. */
  var ORIGINAL_META = null;

  function metaValue(sel) {
    var el = document.querySelector(sel);
    return el ? el.getAttribute("content") : null;
  }

  function setMetaValue(sel, value) {
    if (!value) return;
    var el = document.querySelector(sel);
    if (el) el.setAttribute("content", value);
  }

  function truncate(text, max) {
    /* Quita marcas HTML (<strong>, <em>…) para que no acaben en las meta */
    text = String(text).replace(/<[^>]*>/g, "");
    if (text.length <= max) return text;
    return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  /* Primer elemento de texto traducible DENTRO del contenido principal,
     descartando marcadores de contenido pendiente (.svc-pending:
     "Aquí falta información…") y el pie de página (su tagline no es
     una descripción de la página). */
  function firstTranslatable(selector) {
    var scope = document.querySelector("main") || document;
    var nodes = scope.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.classList.contains("svc-pending")) continue;
      if (el.closest("footer")) continue;
      var key = el.getAttribute("data-i18n");
      if (key && t(key, "en")) return el;
    }
    return null;
  }

  function syncPageMeta(lang) {
    if (!ORIGINAL_META) {
      ORIGINAL_META = {
        title: document.title,
        desc: metaValue('meta[name="description"]'),
        ogTitle: metaValue('meta[property="og:title"]'),
        ogDesc: metaValue('meta[property="og:description"]'),
        twTitle: metaValue('meta[name="twitter:title"]'),
        twDesc: metaValue('meta[name="twitter:description"]'),
      };
    }
    var m = ORIGINAL_META;
    if (lang !== "en") {
      document.title = m.title;
      setMetaValue('meta[name="description"]', m.desc);
      setMetaValue('meta[property="og:title"]', m.ogTitle);
      setMetaValue('meta[property="og:description"]', m.ogDesc);
      setMetaValue('meta[name="twitter:title"]', m.twTitle);
      setMetaValue('meta[name="twitter:description"]', m.twDesc);
      return;
    }

    var h1 = document.querySelector("h1[data-i18n]");
    /* Título EN explícito por página (meta title-en): corto y optimizado
       para los resultados de búsqueda. Si la página no lo trae, se deriva
       del h1 traducido como hasta ahora. */
    var explicitTitle = document.querySelector('meta[name="title-en"]');
    var title = explicitTitle ? explicitTitle.getAttribute("content") : null;
    if (!title && h1) title = t(h1.getAttribute("data-i18n"), "en");
    if (title && !explicitTitle) title = title + " — Andersen Productions";
    if (!title) {
      /* Sin h1 traducible (p. ej. la portada): se usa el primer texto traducido */
      var alt = firstTranslatable("p[data-i18n]");
      var altV = alt ? t(alt.getAttribute("data-i18n"), "en") : null;
      if (altV) altV = altV.replace(/<[^>]*>/g, "");
      if (altV && m.title.indexOf(" — ") > -1) {
        title = m.title.split(" — ")[0] + " — " + altV;
      }
    }
    var lead = document.querySelector(".lead[data-i18n]") || firstTranslatable("p[data-i18n]");
    var desc = lead ? t(lead.getAttribute("data-i18n"), "en") : null;
    if (!desc) {
      /* Página sin texto introductorio propio (solo marcadores de
         contenido pendiente): se arma una descripción única con su h1
         + la línea de marca, para no duplicar la del pie en varias URLs */
      var brand = t("footer.tagline", "en") || t("home.tagline", "en") || "";
      var h1only = h1 ? t(h1.getAttribute("data-i18n"), "en") : null;
      if (h1only || brand) desc = [h1only, brand].filter(Boolean).join(". ");
    }
    if (desc) desc = truncate(desc, 155);

    if (title) document.title = title;
    if (desc) setMetaValue('meta[name="description"]', desc);
    if (title) {
      setMetaValue('meta[property="og:title"]', title);
      setMetaValue('meta[name="twitter:title"]', title);
    }
    if (desc) {
      setMetaValue('meta[property="og:description"]', desc);
      setMetaValue('meta[name="twitter:description"]', desc);
    }
  }

  /* ---------- Aplicación general ---------- */

  function apply(lang) {
    lang = lang || getLang();
    var c = content();
    document.documentElement.lang = lang;

    /* Botones ESP/ENG */
    Array.prototype.forEach.call(document.querySelectorAll(".lang-switch button"), function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-lang") === lang);
    });

    /* Textos con data-i18n (solo se sustituye si existe traducción).
       data-i18n-html: permite marcas HTML (<strong>, <em>…), pero el
       valor pasa antes por safeHtml (lista blanca) porque puede
       provenir del borrador del panel o de content.js. */
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n]"), function (el) {
      var v = t(el.getAttribute("data-i18n"), lang);
      if (v === null) return;
      if (el.hasAttribute("data-i18n-html")) el.innerHTML = safeHtml(v);
      else el.textContent = v;
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-placeholder]"), function (el) {
      var v = t(el.getAttribute("data-i18n-placeholder"), lang);
      if (v !== null) el.setAttribute("placeholder", v);
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-alt]"), function (el) {
      var v = t(el.getAttribute("data-i18n-alt"), lang);
      if (v !== null) el.setAttribute("alt", v);
    });

    if (c) {
      renderGrids(c, lang);
      renderContact(c, lang);
    }

    syncPageMeta(lang);
    syncMeta();
    syncLangLinks(lang);

    document.dispatchEvent(new CustomEvent("ap:rendered", { detail: { lang: lang } }));
  }

  /* API pública (también la usa el panel de administración) */
  window.AP = {
    content: content,
    getDraft: getDraft,
    getLang: getLang,
    setLang: setLang,
    apply: apply,
    t: t,
    isPreview: isPreview,
  };

  /* ---------- Arranque ---------- */
  function boot() {
    var initial = getLang();
    /* Si la URL traía ?lang= en una carga normal (enlace compartido o
       barra de direcciones) y aún no hay ninguna elección guardada, se
       enseña para el resto de páginas. Nunca desde el historial y nunca
       pisando una elección ya existente: un enlace obsoleto ?lang=en
       no debe voltear el idioma elegido por el usuario. */
    var q = qs("lang");
    if ((q === "en" || q === "es") && !isTraversal() && !readChannel()) {
      writeChannel(initial);
    }
    /* La URL queda coherente con el idioma mostrado (?lang=en solo en inglés) */
    syncUrl(initial);
    apply(initial);
    Array.prototype.forEach.call(document.querySelectorAll(".lang-switch button"), function (b) {
      b.addEventListener("click", function () {
        setLang(b.getAttribute("data-lang"));
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  /* Firefox restaura páginas desde la caché de ida/vuelta (bfcache) sin
     re-ejecutar boot(): al volver atrás se reaplica el idioma vigente
     (la elección guardada manda sobre la URL potencialmente obsoleta). */
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    var lang = getLang(true);
    if (lang !== document.documentElement.lang) {
      syncUrl(lang);
      apply(lang);
    }
  });
})();
