(() => {
  const buttons = [...document.querySelectorAll(".open")];
  const dlg = document.querySelector(".lb");
  const stage = document.getElementById("stage");
  const canvas = document.getElementById("hall");
  const gridBtn = document.getElementById("view-grid");
  const threeBtn = document.getElementById("view-3d");
  const status = document.getElementById("view-status");
  const menuBtn = document.querySelector(".menu-btn");
  const KEY = "vp-view";
  let gallery = null;
  let starting = null;
  let opener = null;
  let index = 0;
  let restoring = false;
  let modeIs3d = false;
  let viewToken = 0;
  let returnY = 0;
  // Phones and other small or touch screens stay on the grid. The switch is hidden,
  // and gallery3d.js (which pulls in three.js) is never imported.
  const gridOnlyQuery = matchMedia("(max-width: 760px), (hover: none) and (pointer: coarse)");
  const gridOnly = () => gridOnlyQuery.matches;

  const viewImg = document.createElement("img");
  viewImg.alt = "";
  viewImg.decoding = "async";
  dlg.querySelector(".lb-in").prepend(viewImg);
  const caption = dlg.querySelector(".lb-t");
  const fullLink = dlg.querySelector(".lb-full");

  function pieceList(btn) {
    const section = btn.dataset.section;
    return buttons.filter((item) => item.dataset.section === section);
  }

  function show(btn) {
    const token = ++viewToken;
    const list = pieceList(btn);
    index = Math.max(0, list.indexOf(btn));
    const img = btn.querySelector("img");
    viewImg.src = img.currentSrc || img.src;
    viewImg.alt = btn.dataset.alt || "";
    const full = new Image();
    full.decoding = "async";
    full.onload = () => {
      if (token === viewToken) viewImg.src = btn.dataset.full;
    };
    full.src = btn.dataset.full;
    caption.replaceChildren();
    const title = document.createElement("b");
    title.textContent = `${btn.dataset.num}  ${btn.dataset.title}`;
    const alt = document.createElement("span");
    alt.textContent = btn.dataset.alt || "";
    const count = document.createElement("span");
    count.className = "lb-count";
    count.textContent = `${index + 1} of ${list.length}`;
    caption.append(title, alt, count);
    fullLink.href = btn.dataset.full;
  }

  function step(delta) {
    const current = buttons.find((btn) => btn.dataset.id === opener?.dataset.id) || opener;
    if (!current) return;
    const list = pieceList(current);
    const next = list[(list.indexOf(current) + delta + list.length) % list.length];
    opener = next;
    show(next);
    if (modeIs3d && gallery) gallery.open(next.dataset.id);
  }

  function openPiece(btn) {
    if (!btn) return;
    opener = btn;
    show(btn);
    if (!dlg.open) {
      returnY = window.scrollY;
      dlg.showModal();
    }
    dlg.querySelector(".lb-close").focus();
    if (modeIs3d && gallery) gallery.open(btn.dataset.id);
  }

  function stayPut(y) {
    if (Math.abs(window.scrollY - y) <= 2) return;
    const root = document.documentElement;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, y);
    root.style.scrollBehavior = prev;
  }

  buttons.forEach((btn) => btn.addEventListener("click", () => openPiece(btn)));
  dlg.querySelector(".lb-prev").addEventListener("click", () => step(-1));
  dlg.querySelector(".lb-next").addEventListener("click", () => step(1));
  dlg.querySelector(".lb-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (event) => {
    if (event.target === dlg) dlg.close();
  });
  dlg.addEventListener("close", () => {
    const y = returnY;
    restoring = true;
    if (modeIs3d && gallery) gallery.back();
    opener?.focus({ preventScroll: true });
    restoring = false;
    stayPut(y);
    requestAnimationFrame(() => stayPut(y));
  });
  dlg.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (dlg.open || document.body.classList.contains("is-walking")) return;
    if (!modeIs3d) return;
    const current = document.activeElement?.closest?.(".open");
    if (!current) return;
    if (event.key === "Escape") {
      gallery.back();
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const list = pieceList(current);
    const next = list[(list.indexOf(current) + (event.key === "ArrowRight" ? 1 : -1) + list.length) % list.length];
    next.focus({ preventScroll: true });
  });

  document.addEventListener("focusin", (event) => {
    const btn = event.target.closest?.(".open");
    if (!btn || !modeIs3d || !gallery || restoring || dlg.open) return;
    gallery.highlight(btn.dataset.id);
    requestAnimationFrame(() => window.scrollTo(0, 0));
  });

  const links = [...document.querySelectorAll('.bar a[href^="#"]')];
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((link) => link.classList.toggle("on", link.getAttribute("href") === `#${entry.target.id}`));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  document.querySelectorAll("main section[id]").forEach((section) => observer.observe(section));

  function syncBar() {
    const bar = document.querySelector(".bar");
    if (bar) document.documentElement.style.setProperty("--bar", `${bar.offsetHeight}px`);
  }
  syncBar();
  window.addEventListener("resize", () => {
    syncBar();
    gallery?.resize();
  });

  function readItems() {
    return buttons.map((btn) => ({
      id: btn.dataset.id,
      section: btn.dataset.section,
      order: Number(btn.dataset.order),
      num: btn.dataset.num,
      title: btn.dataset.title,
      alt: btn.dataset.alt,
      full: btn.dataset.full,
      thumb: btn.dataset.thumb,
      w: Number(btn.dataset.w),
      h: Number(btn.dataset.h),
    }));
  }

  function webgl2() {
    try {
      const probe = document.createElement("canvas");
      return !!probe.getContext("webgl2");
    } catch {
      return false;
    }
  }

  function stored() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  }

  function remember(value) {
    try {
      localStorage.setItem(KEY, value);
    } catch {
      /* private mode */
    }
  }

  function canAuto() {
    if (gridOnly()) return false;
    const choice = stored();
    if (choice === "grid") return false;
    if (!webgl2()) return false;
    // A saved 3D choice still yields to a phone, reduced motion, or data saver.
    // The toggle remains, so someone can open the hall on purpose.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (window.innerWidth < 900) return false;
    if (choice === "3d") return true;
    if ((navigator.hardwareConcurrency || 0) < 4) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    if (navigator.connection && navigator.connection.saveData) return false;
    return true;
  }

  function setPressed(is3d) {
    modeIs3d = is3d;
    document.body.classList.toggle("is-3d", is3d);
    gridBtn.setAttribute("aria-pressed", is3d ? "false" : "true");
    threeBtn.setAttribute("aria-pressed", is3d ? "true" : "false");
    syncBar();
  }

  async function start3d(auto) {
    if (gridOnly()) return null;
    if (gallery || starting) return starting;
    if (!webgl2()) {
      status.textContent = "This browser can’t open the 3D gallery. The grid stays.";
      return null;
    }
    status.textContent = "";
    setPressed(true);
    window.scrollTo(0, 0);
    starting = (async () => {
      let created = null;
      try {
        const mod = await import("./gallery3d.js");
        if (!document.body.classList.contains("is-3d")) return null;
        created = await mod.createGallery(canvas, readItems(), {
          progress: document.getElementById("progress"),
          label: document.getElementById("stage-label"),
          back: document.getElementById("hall-back"),
          walk: document.getElementById("walk-btn"),
          layouts: [...document.querySelectorAll("[data-layout]")],
        }, {
          onOpen: (id) => openPiece(document.getElementById(id)),
        });
        created.resize();
        if (!document.body.classList.contains("is-3d")) {
          created.dispose();
          return null;
        }
        if (auto) {
          if (created.firstFrameMs > 100) throw new Error("slow-first-frame");
          const fps = await created.sampleFps(1000);
          if (fps < 40) throw new Error("low-fps");
        }
        gallery = created;
        return created;
      } catch (error) {
        if (created && created !== gallery) created.dispose();
        await stop3d(false);
        if (auto) status.textContent = "Showing the grid. This screen stays on the simpler view.";
        else status.textContent = "The 3D gallery didn’t start. The grid is still here.";
        return null;
      } finally {
        starting = null;
      }
    })();
    return starting;
  }

  async function stop3d(save) {
    if (gallery) {
      gallery.dispose();
      gallery = null;
    }
    setPressed(false);
    if (save) remember("grid");
  }

  gridBtn.addEventListener("click", () => {
    remember("grid");
    stop3d(false);
    status.textContent = "";
  });
  threeBtn.addEventListener("click", async () => {
    if (modeIs3d || gridOnly()) return;
    remember("3d");
    const ok = await start3d(false);
    if (!ok) remember("grid");
  });

  function setMenu(open) {
    if (!menuBtn) return;
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    menuBtn.textContent = open ? "Close" : "Menu";
    document.body.classList.toggle("menu-open", open);
  }
  menuBtn?.addEventListener("click", () => {
    setMenu(menuBtn.getAttribute("aria-expanded") !== "true");
  });
  document.getElementById("section-nav")?.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
  });
  document.addEventListener("click", (event) => {
    if (!document.body.classList.contains("menu-open")) return;
    if (event.target.closest(".bar")) return;
    setMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("menu-open") && !dlg.open) {
      setMenu(false);
      menuBtn?.focus();
    }
  });
  gridOnlyQuery.addEventListener("change", () => {
    if (gridOnly()) stop3d(false);
    syncBar();
  });

  window.addEventListener("load", () => {
    if (canAuto()) start3d(stored() !== "3d");
  });
})();
