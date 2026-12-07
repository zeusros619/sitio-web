/* ============================================================
   ANDERSEN PRODUCTIONS — Carrusel de imágenes
   ------------------------------------------------------------
   Uso: APCarousel.mount(contenedor, imagenes, { lang })

   - "imagenes" con datos → las diapositivas se construyen a
     partir de ellos (carruseles dinámicos: proyectos, chips de
     tipo de evento…).
   - "imagenes" null o vacío → las diapositivas se leen del
     propio HTML: .carousel__slide presentes dentro del
     contenedor, con el pie de foto bilingüe declarado en
     data-caption-es / data-caption-en.

   - Flechas, indicadores, teclado (← →) y gesto táctil.
   - No depende de librerías externas.
   - Cada llamada sustituye el carrusel anterior: los escuchadores
     (listeners) se enganchan siempre a controles recién creados
     y desaparecen con ellos, así que nunca se acumulan aunque
     mount() se vuelva a llamar (p. ej. al dispararse ap:rendered).
   ============================================================ */

(function () {
  "use strict";

  function safeSrc(src) {
    if (typeof src !== "string") return "";
    src = src.trim();
    if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(src)) return src.length < 6000000 ? src : "";
    if (/^(img\/|\.\/img\/|https?:\/\/)/i.test(src)) return src;
    return "";
  }

  function localized(obj, lang) {
    if (!obj) return "";
    var v = obj[lang] || obj.es || obj.en || "";
    return typeof v === "string" ? v : "";
  }

  /* Traducción de los textos de accesibilidad del carrusel.
     window.AP existe desde que carga render.js; si aún no está
     (o falla), se usa el texto en español por defecto. */
  function tr(key, lang, fallback) {
    if (window.AP && typeof window.AP.t === "function") {
      var v = window.AP.t(key, lang);
      if (v) return v;
    }
    return fallback;
  }

  /* ---------- Diapositivas escritas en el HTML ---------- */

  function readStaticSlides(container) {
    var found = container.querySelectorAll(".carousel__slide");
    var slides = [];
    Array.prototype.forEach.call(found, function (slide) {
      /* Solo se montan las diapositivas con foto */
      if (slide.querySelector("img")) slides.push(slide);
    });
    return slides;
  }

  /* Pie de foto bilingüe: data-caption-es / data-caption-en.
     Si el elemento no trae esos atributos, se respeta el texto
     ya escrito en el HTML. */
  function staticCaptionText(slide, lang) {
    var cap = slide.querySelector(".carousel__caption");
    if (!cap) return "";
    var text = cap.getAttribute("data-caption-" + lang);
    if (text === null) text = cap.getAttribute("data-caption-es");
    if (text === null) text = cap.getAttribute("data-caption-en");
    if (text === null) return (cap.textContent || "").replace(/^\s+|\s+$/g, "");
    cap.textContent = text;
    return text;
  }

  function localizeStaticSlides(slides, lang, alt) {
    slides.forEach(function (slide, i) {
      var img = slide.querySelector("img");
      if (!img) return;
      var cap = staticCaptionText(slide, lang);
      img.loading = i === 0 ? "eager" : "lazy";
      img.alt = cap || img.getAttribute("alt") || alt || tr("carousel.image", lang, "Imagen {n}").replace("{n}", i + 1);
    });
  }

  /* Vacía el contenedor: retira el carrusel anterior (y los nodos
     previos a montar) sin perder las referencias que ya se tengan
     a las diapositivas. */
  function clearContainer(container) {
    while (container.firstChild) container.removeChild(container.firstChild);
  }

  function mount(container, images, options) {
    options = options || {};
    var lang = options.lang || "es";
    var alt = options.alt || "";

    var dynamic = !!(images && images.length);
    var slides = [];

    if (dynamic) {
      /* Carrusel dinámico: diapositivas construidas con los datos */
      images.forEach(function (item, i) {
        var src = safeSrc(item.src);
        if (!src) return;
        var slide = document.createElement("div");
        slide.className = "carousel__slide";
        var img = document.createElement("img");
        img.src = src;
        img.alt = localized(item.caption, lang) || alt || tr("carousel.image", lang, "Imagen {n}").replace("{n}", i + 1);
        img.loading = i === 0 ? "eager" : "lazy";
        slide.appendChild(img);
        var cap = localized(item.caption, lang);
        if (cap) {
          var fig = document.createElement("div");
          fig.className = "carousel__caption";
          fig.textContent = cap;
          slide.appendChild(fig);
        }
        slides.push(slide);
      });
    } else {
      /* Carrusel estático: las fotos y los pies ya están en el HTML */
      slides = readStaticSlides(container);
      localizeStaticSlides(slides, lang, alt);
    }

    if (!slides.length) {
      /* Sin imágenes: se oculta el contenedor. En modo estático su
         HTML no se toca, por si hubiera algo que conservar. */
      if (dynamic) clearContainer(container);
      container.style.display = "none";
      return null;
    }

    clearContainer(container);
    container.style.display = "";

    var root = document.createElement("div");
    root.className = "carousel";
    root.setAttribute("tabindex", "0");
    root.setAttribute("role", "region");
    root.setAttribute("aria-roledescription", tr("carousel.role", lang, "carrusel"));
    /* role="region" exige nombre accesible (WCAG 4.1.2): sin él el
       lector de pantalla solo anuncia "región" sin contexto. */
    root.setAttribute("aria-label", tr("carousel.name", lang, "Carrusel de imágenes"));

    var track = document.createElement("div");
    track.className = "carousel__track";
    slides.forEach(function (slide) {
      track.appendChild(slide);
    });
    root.appendChild(track);

    var index = 0;
    var multi = slides.length > 1;

    /* Botones anterior/siguiente */
    function mkBtn(cls, label, onClick) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.setAttribute("aria-label", label);
      b.innerHTML =
        cls === "carousel__btn carousel__btn--prev"
          ? '<i class="bi bi-chevron-left" aria-hidden="true"></i>'
          : '<i class="bi bi-chevron-right" aria-hidden="true"></i>';
      b.addEventListener("click", onClick);
      return b;
    }

    function go(n) {
      index = (n + slides.length) % slides.length;
      track.style.transform = "translateX(" + -index * 100 + "%)";
      dots.forEach(function (d, i) {
        d.classList.toggle("is-active", i === index);
        d.setAttribute("aria-current", i === index ? "true" : "false");
      });
    }

    root.appendChild(mkBtn("carousel__btn carousel__btn--prev", tr("carousel.prev", lang, "Anterior"), function () { go(index - 1); }));
    root.appendChild(mkBtn("carousel__btn carousel__btn--next", tr("carousel.next", lang, "Siguiente"), function () { go(index + 1); }));

    /* Indicadores + contador (solo si hay más de una imagen) */
    var dots = [];
    if (multi) {
      var bar = document.createElement("div");
      bar.className = "carousel__bar";
      var dotsWrap = document.createElement("div");
      dotsWrap.className = "carousel__dots";
      slides.forEach(function (_, i) {
        var d = document.createElement("button");
        d.type = "button";
        d.className = "carousel__dot";
        d.setAttribute("aria-label", tr("carousel.goTo", lang, "Ir a la imagen {n}").replace("{n}", i + 1));
        d.addEventListener("click", function () { go(i); });
        dotsWrap.appendChild(d);
        dots.push(d);
      });
      bar.appendChild(dotsWrap);
      root.appendChild(bar);
    } else {
      var barEls = root.querySelectorAll(".carousel__btn");
      Array.prototype.forEach.call(barEls, function (b) { b.style.display = "none"; });
    }

    /* Teclado */
    root.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { go(index - 1); e.preventDefault(); }
      if (e.key === "ArrowRight") { go(index + 1); e.preventDefault(); }
    });

    /* Gesto táctil */
    var startX = null;
    root.addEventListener("touchstart", function (e) {
      startX = e.touches[0].clientX;
    }, { passive: true });
    root.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 45) go(index + (dx < 0 ? 1 : -1));
      startX = null;
    }, { passive: true });

    container.appendChild(root);
    go(0);
    return { go: go, root: root };
  }

  window.APCarousel = { mount: mount };
})();
