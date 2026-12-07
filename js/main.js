/* ============================================================
   ANDERSEN PRODUCTIONS — Comportamiento de interfaz
   (los textos y el contenido los gestiona js/render.js)
   ============================================================ */

(function () {
  "use strict";

  /* ---------- Header al hacer scroll ---------- */
  const header = document.querySelector(".site-header");
  const onScroll = () => {
    if (header) header.classList.toggle("scrolled", window.scrollY > 40);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Menú móvil ---------- */
  const toggle = document.querySelector(".menu-toggle");
  if (toggle) {
    const setNav = (open) => {
      document.body.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      /* Sin scroll de fondo mientras el menú cubre la pantalla */
      document.body.style.overflow = open ? "hidden" : "";
    };
    toggle.addEventListener("click", () => {
      setNav(!document.body.classList.contains("nav-open"));
    });
    document.querySelectorAll(".main-nav a, .header-right a").forEach((a) => {
      a.addEventListener("click", () => setNav(false));
    });
    /* Escape cierra el menú y devuelve el foco al botón (WCAG 2.1.1) */
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.body.classList.contains("nav-open")) {
        setNav(false);
        toggle.focus();
      }
    });
  }

  /* ---------- Aparición al hacer scroll ----------
     Se observa todo .reveal que exista, incluidos los que
     render.js añade al cambiar de idioma o actualizar contenido. */
  let io = null;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
  }

  function observeReveals() {
    document.querySelectorAll(".reveal:not(.visible)").forEach((el) => {
      if (io) io.observe(el);
      else el.classList.add("visible");
    });
  }

  observeReveals();
  /* render.js avisa cuando reconstruye secciones */
  document.addEventListener("ap:rendered", observeReveals);
  /* nuevos elementos de carrusel, pestañas, etc. */
  const mo = new MutationObserver(observeReveals);
  mo.observe(document.body, { childList: true, subtree: true });

  /* ---------- Formulario de contacto (Netlify Forms) ---------- */
  const form = document.querySelector(".contact-form");
  if (form) {
    const note = form.querySelector(".form-note");
    const showNote = (key, fallback, isError) => {
      if (!note) return;
      const msg = window.AP ? window.AP.t(key, window.AP.getLang()) : null;
      note.classList.add("visible");
      note.classList.toggle("error", !!isError);
      note.textContent = msg || fallback;
    };
    /* Estados de error de validación (WCAG 3.3.1): el navegador ya
       muestra su burbuja; aquí se marca además el campo con
       aria-invalid para lectores de pantalla y se limpia al corregir. */
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      el.addEventListener("invalid", () => el.setAttribute("aria-invalid", "true"));
      el.addEventListener("input", () => el.removeAttribute("aria-invalid"));
      el.addEventListener("change", () => el.removeAttribute("aria-invalid"));
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      /* Fuera de la web (vista local file://) solo se confirma, como antes */
      const isHttp = location.protocol === "http:" || location.protocol === "https:";
      if (!isHttp) {
        showNote("form.ok", "¡Gracias! Te responderemos lo antes posible.");
        form.reset();
        return;
      }
      /* En la web publicada se envía a Netlify Forms */
      const body = new URLSearchParams(new FormData(form)).toString();
      fetch(location.pathname, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body
      })
        .then((res) => {
          if (!res.ok) throw new Error("HTTP " + res.status);
          showNote("form.ok", "¡Gracias! Te responderemos lo antes posible.");
          form.reset();
        })
        .catch(() => {
          showNote(
            "form.error",
            "No se ha podido enviar el mensaje. Escríbenos a info@andersenproductions.es.",
            true
          );
        });
    });
  }

  /* ---------- TECH: chips de tipo de evento → carrusel ---------- */
  const eventCarousel = document.querySelector("[data-event-carousel]");
  const chipButtons = Array.prototype.slice.call(document.querySelectorAll(".chip[data-event]"));
  if (eventCarousel && chipButtons.length && window.APCarousel) {
    /* Las fotos de cada chip se editan en el propio tech.html
       (bloque window.AP_EVENT_IMAGES). Si un chip no está ahí,
       se recurre al proyecto asignado en content.js. */
    const EVENT_PROJECT = {
      conciertos: "conciertos",      /* Conciertos y festivales */
      corporate: "iqos",             /* Convenciones corporativas */
      fairs: "motorshow-barcelona",  /* Ferias y stands */
      sports: "adidas",              /* Eventos deportivos */
      auto: "seat"                   /* Automoción */
    };
    let activeEvent = chipButtons[0].getAttribute("data-event");

    const imagesForEvent = (key) => {
      const local = window.AP_EVENT_IMAGES;
      if (local && Array.isArray(local[key])) return local[key];
      const projects = (window.AP_CONTENT && window.AP_CONTENT.projects) || [];
      const project = projects.filter((p) => p.id === EVENT_PROJECT[key])[0];
      return (project && project.images) || null;
    };

    const renderEventCarousel = () => {
      const lang = window.AP ? window.AP.getLang() : "es";
      let active = chipButtons.filter((b) => b.getAttribute("data-event") === activeEvent)[0];
      if (!active) { active = chipButtons[0]; activeEvent = active.getAttribute("data-event"); }
      chipButtons.forEach((b) => {
        const on = b === active;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const images = imagesForEvent(activeEvent);
      if (!images || !images.length) {
        /* Chips sin proyecto asignado (galas, inauguraciones): en lugar
           de dejar el hueco en blanco se muestra un aviso con CTA de
           contacto. mount() limpia el contenedor al volver a un chip
           con proyecto, así que este estado no se acumula. */
        eventCarousel.style.display = "";
        eventCarousel.textContent = "";
        const msg = document.createElement("p");
        msg.className = "event-carousel__empty";
        msg.textContent =
          (window.AP && window.AP.t("chips.empty", lang)) ||
          "Estamos preparando ejemplos de este tipo de evento. Si te interesa, escríbenos y te contamos cómo podemos ayudarte:";
        const info = (window.AP_CONTENT && window.AP_CONTENT.contact) || {};
        const email = info.email || "info@andersenproductions.es";
        const link = document.createElement("a");
        link.href =
          "mailto:" +
          email +
          "?subject=" +
          encodeURIComponent("Consulta desde la web — Andersen Productions");
        link.textContent = email;
        msg.appendChild(document.createTextNode(" "));
        msg.appendChild(link);
        eventCarousel.appendChild(msg);
        return;
      }
      window.APCarousel.mount(eventCarousel, images, {
        lang: lang,
        alt: active.textContent.trim()
      });
    };

    chipButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeEvent = btn.getAttribute("data-event");
        renderEventCarousel();
      });
    });

    renderEventCarousel();
    /* Al cambiar de idioma se vuelve a montar con el nuevo idioma */
    document.addEventListener("ap:rendered", renderEventCarousel);
  }

  /* ---------- TECH: carruseles de equipo por sección (sonido, iluminación, vídeo y estructuras) ----------
     Las fotos y sus pies de foto viven en el HTML de cada página:
     cada contenedor trae sus .carousel__slide con el pie bilingüe
     en data-caption-es / data-caption-en. Aquí solo se inicializa
     el carrusel (nav, botones, indicadores, aria e idioma). */
  const eqContainers = Array.prototype.slice.call(document.querySelectorAll("[data-snd], [data-lgt], [data-vid], [data-str]"));
  if (eqContainers.length && window.APCarousel) {
    const renderEqCarousels = () => {
      const lang = window.AP ? window.AP.getLang() : "es";
      eqContainers.forEach((box) => {
        /* items vacío → APCarousel lee las diapositivas del HTML */
        window.APCarousel.mount(box, null, { lang: lang });
      });
    };

    renderEqCarousels();
    /* Al cambiar de idioma se vuelven a montar con el nuevo idioma
       (mount sustituye el carrusel anterior: no se acumulan listeners) */
    document.addEventListener("ap:rendered", renderEqCarousels);
  }

  /* ---------- TECH: lightbox de "Proyectos destacados" ----------
     Al clicar una imagen se muestra en grande, centrada, con
     botón de cierre (también con Escape o clic fuera de la foto). */
  const lightbox = document.getElementById("lightbox");
  const projZooms = Array.prototype.slice.call(document.querySelectorAll(".tech-proj__zoom"));
  if (lightbox && projZooms.length) {
    const lbImg = lightbox.querySelector(".lightbox__img");
    const lbCaption = lightbox.querySelector(".lightbox__caption");
    const lbClose = lightbox.querySelector("[data-lightbox-close]");
    let lastFocused = null;

    const openLightbox = (btn) => {
      const img = btn.querySelector("img");
      if (!img) return;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || "";
      lbCaption.textContent = img.alt || "";
      lastFocused = btn;
      lightbox.classList.add("is-open");
      lightbox.setAttribute("aria-hidden", "false");
      document.body.classList.add("lightbox-open");
      if (lbClose) lbClose.focus();
    };

    const closeLightbox = () => {
      if (!lightbox.classList.contains("is-open")) return;
      lightbox.classList.remove("is-open");
      lightbox.setAttribute("aria-hidden", "true");
      document.body.classList.remove("lightbox-open");
      lbImg.src = "";
      if (lastFocused && document.contains(lastFocused)) lastFocused.focus();
      lastFocused = null;
    };

    projZooms.forEach((btn) => {
      btn.addEventListener("click", () => openLightbox(btn));
    });

    if (lbClose) lbClose.addEventListener("click", closeLightbox);

    /* Clic en el fondo (fuera de la imagen) para cerrar */
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox || e.target.classList.contains("lightbox__figure")) {
        closeLightbox();
      }
    });

    /* Escape cierra y Tab queda atrapado en el diálogo */
    document.addEventListener("keydown", (e) => {
      if (!lightbox.classList.contains("is-open")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
      } else if (e.key === "Tab") {
        if (lbClose) {
          e.preventDefault();
          lbClose.focus();
        }
      }
    });
  }

  /* ---------- Vídeo del banner: pausa al salir de pantalla ----------
     WCAG 2.2.2: el <video> del banner se reproduce en bucle. Sin control
     visible, se detiene solo cuando el usuario hace scroll más allá del
     banner y reanuda al volver arriba. Solo afecta a vídeos con autoplay. */
  const bannerVideos = document.querySelectorAll(".video-banner video[autoplay]");
  if (bannerVideos.length && "IntersectionObserver" in window) {
    const bannerIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting) {
            const p = video.play();
            if (p && typeof p.catch === "function") p.catch(() => {});
          } else {
            video.pause();
          }
        });
      },
      { threshold: 0.15 }
    );
    bannerVideos.forEach((video) => bannerIO.observe(video));
  }

  /* ---------- Año del pie de página ---------- */
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
})();
