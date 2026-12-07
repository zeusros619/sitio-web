/* ============================================================
   ANDERSEN PRODUCTIONS — Página de detalle de proyecto
   Lee ?id= del enlace y monta el proyecto con su carrusel.
   ============================================================ */

(function () {
  "use strict";

  function getParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) {
      return null;
    }
  }

  function localized(obj, lang) {
    if (!obj) return "";
    var v = obj[lang] || obj.es || obj.en || "";
    return typeof v === "string" ? v : "";
  }

  function render() {
    var view = document.getElementById("project-view");
    var notfound = document.getElementById("project-notfound");
    var others = document.getElementById("others-section");
    if (!view || !window.AP) return;

    var c = window.AP.content();
    var lang = window.AP.getLang();
    var id = getParam("id");
    var projects = (c && c.projects) || [];
    var project = null;
    for (var i = 0; i < projects.length; i++) {
      if (projects[i].id === id) { project = projects[i]; break; }
    }

    if (!project) {
      view.textContent = "";
      if (notfound) notfound.style.display = "block";
      if (others) others.style.display = "none";
      /* Un solo <h1> por página: en este estado el h1 es el del aviso */
      promoteNotFoundHeading(true);
      /* Estado "no encontrado": título y descripción propios, y noindex
         para que Google no indexe los ?id= inválidos (soft-404) */
      setNotFoundSeo(lang);
      return;
    }

    if (notfound) notfound.style.display = "none";
    promoteNotFoundHeading(false);
    /* Se retira el noindex estático de la cabecera: con proyecto real la
       página es indexable (sin ?id= válida la cabecera la mantiene) */
    var robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.setAttribute("content", "all");

    /* Título */
    var title = document.createElement("h1");
    title.className = "h1 project-title";
    title.textContent = localized(project.title, lang);

    /* Metadatos */
    var meta = document.createElement("p");
    meta.className = "project-meta";
    var cats = { art: "Art", tech: "Tech", events: "Events" };
    meta.textContent = cats[project.category] || "";

    /* Descripción */
    var desc = document.createElement("p");
    desc.className = "lead";
    desc.textContent = localized(project.description, lang);

    /* Carrusel con todas las imágenes */
    var carouselBox = document.createElement("div");
    carouselBox.className = "project-carousel";
    var galLabel = window.AP.t("project.images", lang);
    if (galLabel) {
      var galTitle = document.createElement("h2");
      galTitle.className = "h2";
      galTitle.style.marginTop = "46px";
      galTitle.textContent = galLabel;
    }

    view.textContent = "";
    view.appendChild(title);
    view.appendChild(meta);
    if (localized(project.description, lang)) view.appendChild(desc);
    if (galTitle) view.appendChild(galTitle);
    view.appendChild(carouselBox);

    if (window.APCarousel) {
      window.APCarousel.mount(carouselBox, project.images || [], {
        lang: lang,
        alt: localized(project.title, lang),
      });
    }

    /* Otros proyectos (excluye el actual) */
    if (others) {
      var rest = projects.filter(function (p) { return p.id !== project.id; });
      others.style.display = rest.length ? "" : "none";
    }

    document.title = localized(project.title, lang) + " — Andersen Productions";
    updateSeo(project, lang);
  }

  /* ---------- SEO dinámico por proyecto ---------- */

  var SITE = "https://andersenproductions.es/";

  function setMeta(selector, attr, value) {
    var el = document.querySelector(selector);
    if (el && value) el.setAttribute(attr, value);
  }

  function truncate(text, max) {
    if (text.length <= max) return text;
    return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  function updateSeo(project, lang) {
    var title = localized(project.title, lang) + " — Andersen Productions";
    var desc = truncate(localized(project.description, lang) || "", 155);

    /* URL canónica del proyecto (?id=…, más ?lang=en si procede) */
    var id = getParam("id");
    var url = SITE + "project.html" + (id ? "?id=" + encodeURIComponent(id) : "");
    if (document.documentElement.lang === "en") url += (id ? "&" : "?") + "lang=en";

    /* Primera imagen del proyecto como imagen social */
    var first = project.images && project.images[0];
    var src = "";
    if (first && typeof first === "object" && typeof first.src === "string") src = first.src;
    else if (typeof first === "string") src = first;
    /* Las fotos del sitio van en WebP, pero las vistas previas sociales se
       sirven en JPG: la documentacion de Meta solo acepta image/jpeg,
       image/gif o image/png para og:image:type. El original JPG sigue
       publicado en /img con el mismo nombre. */
    var social = /^https?:\/\//.test(src) ? src : String(src || "img/og-cover.jpg").replace(/^\.?\//, "");
    if (!/^https?:\/\//.test(social) && /\.webp$/i.test(social)) {
      social = social.replace(/\.webp$/i, ".jpg");
    }
    var image = /^https?:\/\//.test(social) ? social : SITE + social;
    if (!src) image = SITE + "img/og-cover.jpg";

    setMeta('meta[name="description"]', "content", desc);
    setMeta('link[rel="canonical"]', "href", url);
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[property="og:description"]', "content", desc);
    setMeta('meta[property="og:url"]', "content", url);
    setMeta('meta[property="og:image"]', "content", image);
    setMeta('meta[name="twitter:title"]', "content", title);
    setMeta('meta[name="twitter:description"]', "content", desc);
    setMeta('meta[name="twitter:image"]', "content", image);

    /* hreflang dinámico: cada proyecto tiene su propia URL por idioma */
    var esUrl = SITE + "project.html" + (id ? "?id=" + encodeURIComponent(id) : "");
    var enUrl = esUrl + (id ? "&" : "?") + "lang=en";
    setHreflang("es", esUrl);
    setHreflang("en", enUrl);
    setHreflang("x-default", esUrl);

    /* JSON-LD del proyecto (nombre, descripción e imagen reales) */
    setJsonLd({
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: localized(project.title, lang),
      description: desc,
      image: image,
      url: url,
      inLanguage: document.documentElement.lang || "es",
      creator: {
        "@type": "Organization",
        name: "Andersen Productions",
        url: SITE
      }
    });
  }

  function setJsonLd(data) {
    var el = document.getElementById("ap-project-ld");
    if (!el) {
      el = document.createElement("script");
      el.type = "application/ld+json";
      el.id = "ap-project-ld";
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = JSON.stringify(data);
  }

  /* Un solo <h1> por página: el aviso "proyecto no encontrado" se
     promueve a <h1> solo cuando es el estado visible, y vuelve a <p>
     cuando hay proyecto real (así nunca conviven dos h1). */
  function promoteNotFoundHeading(active) {
    var box = document.getElementById("project-notfound");
    if (!box) return;
    var p = box.querySelector('[data-i18n="project.notfound"]');
    if (!p) return;

    if (active) {
      if (p.tagName === "H1") return;
      var h1 = document.createElement("h1");
      h1.className = "h1";
      h1.setAttribute("data-i18n", p.getAttribute("data-i18n"));
      h1.textContent = p.textContent;
      p.parentNode.replaceChild(h1, p);
    } else {
      if (p.tagName !== "H1") return;
      var para = document.createElement("p");
      para.className = "lead";
      para.setAttribute("data-i18n", p.getAttribute("data-i18n"));
      para.textContent = p.textContent;
      p.parentNode.replaceChild(para, p);
    }
  }

  /* Proyecto inexistente (?id= inválido): SEO propio y noindex */
  function setNotFoundSeo(lang) {
    var nf = lang === "en" ? "Page not found" : "Proyecto no encontrado";
    var title = nf + " — Andersen Productions";
    var desc = lang === "en"
      ? "The project you are looking for does not exist or is no longer published."
      : "El proyecto que buscas no existe o ya no está publicado.";

    document.title = title;
    setMeta('meta[name="description"]', "content", desc);
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[property="og:description"]', "content", desc);
    setMeta('meta[name="twitter:title"]', "content", title);
    setMeta('meta[name="twitter:description"]', "content", desc);

    var url = SITE + "project.html" + (getParam("id") ? "?id=" + encodeURIComponent(getParam("id")) : "");
    setMeta('link[rel="canonical"]', "href", url);
    setMeta('meta[property="og:url"]', "content", url);

    var robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      (document.head || document.documentElement).appendChild(robots);
    }
    robots.setAttribute("content", "noindex, follow");

    /* Sin JSON-LD de proyecto: se retira el de una visita anterior */
    var ld = document.getElementById("ap-project-ld");
    if (ld && ld.parentNode) ld.parentNode.removeChild(ld);
  }

  function setHreflang(code, href) {
    var el = document.querySelector('link[rel="alternate"][hreflang="' + code + '"]');
    if (el) el.setAttribute("href", href);
  }

  /* render.js avisa al cargar contenido y al cambiar idioma */
  document.addEventListener("ap:rendered", render);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", render);
  } else {
    render();
  }
})();
