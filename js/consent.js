/* ============================================================
   ANDERSEN PRODUCTIONS — Consentimiento de terceros (RGPD)
   ------------------------------------------------------------
   Adobe Fonts (Typekit) y el mapa de Google Maps NO se piden a
   sus servidores hasta que el visitante lo autoriza. La elección
   se guarda en localStorage ("ap-consent": "yes" | "no") y puede
   revocarse con el enlace «Gestionar consentimiento» del pie
   (solo se muestra en index.html).

   - El <head> de cada página inyecta Typekit solo si hay "yes"
     (así los visitantes que ya aceptaron no ven FOUC).
   - Este archivo añade el aviso, la fachada del mapa y el pie.
   - Textos por i18n (AP.t) con reserva en español: el panel de
     administración no carga render.js.
   ============================================================ */

(function () {
  "use strict";

  var KEY = "ap-consent";
  var TYPEKIT = "https://use.typekit.net/xah5tos.css";

  /* ---------- Persistencia ---------- */
  function get() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }
  function set(v) {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {
      /* almacenamiento no disponible */
    }
  }

  /* ---------- Textos ---------- */
  function t(key, fallback) {
    if (window.AP && typeof window.AP.t === "function") {
      var v = window.AP.t(key, window.AP.getLang());
      if (v) return v;
    }
    return fallback;
  }

  function privacidadHref() {
    var href = location.pathname.indexOf("/admin/") !== -1 ? "../privacidad.html" : "privacidad.html";
    /* En inglés la URL arrastra ?lang=en (coherente con el resto de enlaces) */
    if (window.AP && typeof window.AP.getLang === "function" && window.AP.getLang() === "en") {
      href += "?lang=en";
    }
    return href;
  }

  /* ---------- Estilos autocontenidos (funcionan en / y en /admin) ---------- */
  var CSS =
    ".consent-bar{position:fixed;left:0;right:0;bottom:0;z-index:300;background:var(--black,#0d0d0d);color:var(--white,#fff);padding:15px 22px;display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:center;box-shadow:0 -8px 24px rgba(0,0,0,.28);font-size:13.5px;line-height:1.55}" +
    ".consent-bar__text{margin:0;max-width:720px}" +
    ".consent-bar__actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}" +
    ".consent-bar a{color:inherit;text-decoration:underline;text-underline-offset:3px}" +
    ".consent-bar button{font:inherit;font-size:13px;letter-spacing:.3px;padding:9px 20px;border-radius:999px;cursor:pointer;border:1px solid rgba(255,255,255,.65);background:transparent;color:#fff;transition:background .2s,color .2s}" +
    ".consent-bar button:hover{background:#fff;color:#0d0d0d}" +
    ".consent-bar .consent-accept{background:#fff;color:#0d0d0d;border-color:#fff}" +
    ".consent-bar .consent-accept:hover{background:transparent;color:#fff}" +
    ".consent-bar button:focus-visible{outline:2px solid #fff;outline-offset:3px}" +
    ".map-facade{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;width:100%;height:clamp(260px,42vw,380px);border:1px solid var(--line,#e6e6e4);border-radius:var(--radius,10px);background:#fafaf9;color:var(--grey,#737373);font-size:14px;padding:20px;box-sizing:border-box}" +
    ".map-facade p{margin:0;max-width:440px}" +
    ".map-facade button{font:inherit;font-size:13.5px;padding:10px 22px;border-radius:999px;cursor:pointer;border:1px solid var(--black,#0d0d0d);background:var(--black,#0d0d0d);color:#fff;transition:background .2s,color .2s}" +
    ".map-facade button:hover{background:transparent;color:var(--black,#0d0d0d)}" +
    ".map-facade button:focus-visible{outline:2px solid var(--black,#0d0d0d);outline-offset:3px}" +
    "@media (max-width:600px){.consent-bar{justify-content:flex-start}}";

  function ensureStyle() {
    if (document.querySelector("style[data-consent-style]")) return;
    var s = document.createElement("style");
    s.setAttribute("data-consent-style", "");
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- Referencias vivas (para refrescar al cambiar idioma) ---------- */
  var els = { bar: null, text: null, accept: null, reject: null, info: null, manage: null, mapMsg: null, mapBtn: null };

  function refresh() {
    if (els.text) els.text.textContent = t("consent.text", "Esta web carga tipografías de Adobe Fonts y un mapa de Google Maps, que se conectan con sus servidores. Elige si quieres autorizarlo.");
    if (els.accept) els.accept.textContent = t("consent.accept", "Aceptar");
    if (els.reject) els.reject.textContent = t("consent.reject", "Rechazar");
    if (els.info) {
      els.info.textContent = t("consent.info", "Más información");
      els.info.href = privacidadHref();
    }
    if (els.manage) els.manage.textContent = t("consent.manage", "Gestionar consentimiento");
    if (els.mapMsg) els.mapMsg.textContent = t("consent.map", "El mapa de Google Maps se carga desde los servidores de Google.");
    if (els.mapBtn) els.mapBtn.textContent = t("consent.mapbtn", "Cargar mapa");
  }

  /* ---------- Typekit ---------- */
  function loadTypekit() {
    if (document.querySelector("link[data-consent-typekit]")) return;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = TYPEKIT;
    l.setAttribute("data-consent-typekit", "");
    document.head.appendChild(l);
  }

  /* ---------- Mapa de contacto (iframe con data-src) ---------- */
  function loadMap() {
    var iframe = document.querySelector(".contact-map iframe[data-src]");
    if (!iframe) return;

    if (get() === "yes") {
      var old = iframe.parentNode.querySelector(".map-facade");
      if (old) {
        old.parentNode.removeChild(old);
        els.mapMsg = els.mapBtn = null;
      }
      iframe.style.display = "";
      if (!iframe.getAttribute("src")) iframe.setAttribute("src", iframe.getAttribute("data-src"));
      return;
    }

    /* Sin autorización: el iframe nunca recibe src; fachada con botón */
    if (iframe.parentNode.querySelector(".map-facade")) return;
    iframe.style.display = "none";
    var box = document.createElement("div");
    box.className = "map-facade";
    var msg = document.createElement("p");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.addEventListener("click", accept);
    box.appendChild(msg);
    box.appendChild(btn);
    iframe.parentNode.appendChild(box);
    els.mapMsg = msg;
    els.mapBtn = btn;
  }

  /* ---------- Aviso inferior ---------- */
  function hideBanner() {
    if (els.bar && els.bar.parentNode) els.bar.parentNode.removeChild(els.bar);
    els.bar = els.text = els.accept = els.reject = els.info = null;
  }

  function showBanner() {
    if (document.querySelector(".consent-bar")) return;
    var bar = document.createElement("div");
    bar.className = "consent-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-labelledby", "consent-bar-text");

    var p = document.createElement("p");
    p.className = "consent-bar__text";
    p.id = "consent-bar-text";

    var actions = document.createElement("div");
    actions.className = "consent-bar__actions";

    var info = document.createElement("a");
    info.href = privacidadHref();

    var acceptBtn = document.createElement("button");
    acceptBtn.type = "button";
    acceptBtn.className = "consent-accept";
    acceptBtn.addEventListener("click", accept);

    var rejectBtn = document.createElement("button");
    rejectBtn.type = "button";
    rejectBtn.addEventListener("click", reject);

    actions.appendChild(info);
    actions.appendChild(acceptBtn);
    actions.appendChild(rejectBtn);
    bar.appendChild(p);
    bar.appendChild(actions);
    document.body.appendChild(bar);

    els.bar = bar;
    els.text = p;
    els.accept = acceptBtn;
    els.reject = rejectBtn;
    els.info = info;
    refresh();
  }

  /* ---------- Enlace de gestión en el pie ----------
     Solo se muestra en index.html (en el resto de páginas no se
     inserta; si por algo existiera, se retira). */
  function isIndexPage() {
    var path = location.pathname.replace(/\\/g, "/");
    var file = path.split("/").pop().toLowerCase();
    return file === "" || file === "index.html" || file === "index.htm";
  }

  function ensureManage() {
    var legal = document.querySelector(".footer-legal");
    if (!isIndexPage()) {
      if (legal) {
        var extra = legal.querySelector(".footer-consent");
        if (extra) extra.parentNode.removeChild(extra);
      }
      els.manage = null;
      return;
    }
    if (get() === null) return;
    if (!legal) return;
    if (legal.querySelector(".footer-consent")) return;

    var a = document.createElement("a");
    a.className = "footer-consent";
    a.href = "#";
    a.addEventListener("click", function (e) {
      e.preventDefault();
      try {
        localStorage.removeItem(KEY);
      } catch (err) {
        /* almacenamiento no disponible */
      }
      location.reload();
    });
    legal.appendChild(a);
    els.manage = a;
    refresh();
  }

  /* ---------- Acciones ---------- */
  function accept() {
    set("yes");
    hideBanner();
    loadTypekit();
    loadMap();
    ensureManage();
  }

  function reject() {
    set("no");
    hideBanner();
    ensureManage();
  }

  /* ---------- Arranque ---------- */
  function init() {
    ensureStyle();
    var c = get();
    if (c === null) showBanner();
    loadMap();
    if (c !== null) ensureManage();
    refresh();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* Cambio de idioma (render.js despacha ap:rendered en cada apply) */
  document.addEventListener("ap:rendered", refresh);
})();
