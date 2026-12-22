(function () {
  "use strict";

  const cacheKey = "starhorizon-cache:doc:siteContent:site";
  const preferenceKey = "starhao:visitor-theme";
  const root = document.documentElement;
  let defaultTheme = "dark";
  let preference = null;
  let toggle = null;
  let hint = null;

  function normalize(value) {
    return value === "light" ? "light" : "dark";
  }

  function luminance(rgb) {
    const [r, g, b] = rgb.map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function rgba(value) {
    const channels = value.startsWith("rgb") && value.match(/[\d.]+/g)?.map(Number);
    return channels && channels.length >= 3 ? channels : null;
  }

  function readableContent(container = document) {
    const light = root.dataset.siteTheme === "light";
    const bodies = container.querySelectorAll(".article-content, .service-article-content");
    for (const body of bodies) {
      const colored = body.querySelectorAll("[style], [color], .theme-readable-ink");
      for (const element of colored) {
        element.classList.remove("theme-readable-ink");
        if (!light || (!element.style.color && !element.hasAttribute("color"))) continue;
        const ink = rgba(getComputedStyle(element).color);
        if (!ink) continue;

        // Composite translucent backgrounds over the white page surface.
        const layers = [];
        for (let node = element; node && node !== root; node = node.parentElement) {
          const layer = rgba(getComputedStyle(node).backgroundColor);
          if (layer && (layer[3] ?? 1) > 0) layers.push(layer);
          if (layer && (layer[3] ?? 1) === 1) break;
        }
        const background = layers.reverse().reduce((behind, layer) => {
          const alpha = layer[3] ?? 1;
          return behind.map((channel, index) => channel * (1 - alpha) + layer[index] * alpha);
        }, [255, 255, 255]);
        const alpha = ink[3] ?? 1;
        const visibleInk = background.map((channel, index) => channel * (1 - alpha) + ink[index] * alpha);
        const surface = luminance(background);
        const values = [luminance(visibleInk), surface].sort((a, b) => b - a);
        if ((values[0] + 0.05) / (values[1] + 0.05) < 4.5) {
          element.style.setProperty("--theme-readable-ink", surface < 0.179 ? "#fff" : "#000");
          element.classList.add("theme-readable-ink");
        }
      }
    }
  }

  function apply(value) {
    const selected = normalize(value);
    if (root.dataset.siteTheme === selected) return;
    root.dataset.siteTheme = selected;
    if (document.body) readableContent();
    updateToggle();
  }

  function applyDefault(value) {
    defaultTheme = normalize(value);
    apply(preference ?? defaultTheme);
  }

  function readPreference(value) {
    return value === "light" || value === "dark" ? value : null;
  }

  function updateToggle() {
    if (!toggle) return;
    const next = root.dataset.siteTheme === "light" ? "切換深色" : "切換白底";
    toggle.setAttribute("aria-label", next);
    if (hint) hint.textContent = next;
  }

  try {
    preference = readPreference(window.localStorage.getItem(preferenceKey));
    defaultTheme = normalize(JSON.parse(window.localStorage.getItem(cacheKey))?.frontTheme);
  } catch {
    // The switch still works in the current page if storage is unavailable.
  }
  apply(preference ?? defaultTheme);

  function mountToggle(container) {
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "theme-toggle";
    toggle.dataset.themeToggle = "";
    toggle.innerHTML = `
      <span class="theme-icon theme-icon-sun" aria-hidden="true">☀&#xFE0E;</span>
      <span class="theme-icon theme-icon-moon" aria-hidden="true">☾</span>
      <span class="theme-toggle-hint" aria-hidden="true" data-theme-hint></span>
    `;
    hint = toggle.querySelector("[data-theme-hint]");
    container.prepend(toggle);
    updateToggle();
    toggle.addEventListener("click", () => {
      preference = root.dataset.siteTheme === "light" ? "dark" : "light";
      try {
        window.localStorage.setItem(preferenceKey, preference);
      } catch {
        // Keep the switch usable without persistent browser storage.
      }
      apply(preference);
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== preferenceKey && event.key !== null) return;
    preference = readPreference(event.newValue);
    apply(preference ?? defaultTheme);
  });

  window.StarhaoSiteTheme = { apply, applyDefault, mountToggle, readableContent };
})();
