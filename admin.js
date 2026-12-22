const defaults = window.STARHORIZON_DEFAULTS;
const api = window.StarhorizonFirebase;
let state = {
  site: defaults.site,
  home: defaults.home,
  pages: defaults.pages,
  about: defaults.about,
  articles: defaults.articles,
  works: defaults.works,
  workCategories: defaults.workCategories,
  workSettings: defaults.workSettings,
  services: defaults.services,
  extendedServices: defaults.extendedServices,
  partners: defaults.partners,
  process: defaults.process,
  inquiryForm: defaults.inquiryForm,
  media: [],
  inquiries: [],
  inquiryLoadError: false,
};
let eventsReady = false;

function qs(selector, root = document) {
  return root.querySelector(selector);
}

function qsa(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

function safe(value) {
  return String(value ?? "").replace(/[<>"']/g, "");
}

function setStatus(message) {
  qsa("[data-admin-status]").forEach((node) => {
    node.textContent = message;
    node.classList.toggle("hidden", !message);
  });
}

function errorMessage(error) {
  return error && error.message ? error.message : "操作失敗，請稍後再試";
}

function setFormBusy(form, isBusy) {
  qsa("button", form).forEach((button) => {
    button.disabled = isBusy;
  });
}

function formToObject(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  qsa('input[type="checkbox"]', form).forEach((input) => {
    if (!input.name) return;
    data[input.name] = input.checked;
  });
  qsa('input[type="number"]', form).forEach((input) => {
    if (!input.name) return;
    data[input.name] = Number(input.value || 0);
  });
  qsa('input[type="file"]', form).forEach((input) => {
    if (input.name) delete data[input.name];
  });
  return cleanFirestoreData(data);
}

function cleanFirestoreData(value) {
  if (Array.isArray(value)) {
    return value.map(cleanFirestoreData).filter((item) => item !== undefined);
  }
  if (value && typeof value === "object") {
    return Object.entries(value).reduce((cleaned, [key, item]) => {
      if (!key) return cleaned;
      const cleanValue = cleanFirestoreData(item);
      if (cleanValue !== undefined) cleaned[key] = cleanValue;
      return cleaned;
    }, {});
  }
  return value === undefined ? undefined : value;
}

function fillForm(form, data) {
  if (!form) return;
  Object.entries(data || {}).forEach(([key, value]) => {
    const input = form.elements[key];
    if (!input) return;
    if (input.type === "checkbox") {
      input.checked = Boolean(value);
    } else if (Array.isArray(value) || typeof value === "object") {
      input.value = JSON.stringify(value, null, 2);
    } else {
      input.value = value ?? "";
    }
  });
  qsa('input[type="file"]', form).forEach((input) => {
    input.value = "";
  });
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}`;
}

function collectionDefaults(collection) {
  if (collection === "works") {
    return { id: "", title: "", categoryId: state.workCategories[0]?.id || "", category: state.workCategories[0]?.title || "", client: "", year: "2026", coverClass: "g1", coverUrl: "", videoUrl: "", orientation: "landscape", summary: "", featured: false, showcase: true, sort: state.works.length + 1, status: "published" };
  }
  if (collection === "workCategories") {
    return { id: "", title: "", description: "", coverMode: "random", coverWorkId: "", showOnHome: true, showOnWorks: true, sort: state.workCategories.length + 1, status: "published" };
  }
  if (collection === "articles") {
    return { id: "", slug: "", title: "", category: "最新消息", publishedAt: new Date().toISOString().slice(0, 10), coverUrl: "", coverAlt: "", excerpt: "", seoTitle: "", seoDescription: "", blocks: [{ type: "paragraph", text: "" }], sort: state.articles.length + 1, status: "published" };
  }
  if (collection === "services") {
    return { id: "", slug: "", title: "", summary: "", target: "", deliverables: "", detailTitle: "", detailIntro: "", detailBody: "", detailBlocks: [{ type: "paragraph", text: "" }], detailVideoUrls: "", detailImageUrls: "", detailImageAlt: "", seoTitle: "", seoDescription: "", sort: state.services.length + 1, status: "published" };
  }
  if (collection === "extendedServices") {
    return { id: "", slug: "", title: "", summary: "", target: "", deliverables: "", detailTitle: "", detailIntro: "", detailBody: "", detailBlocks: [{ type: "paragraph", text: "" }], detailVideoUrls: "", detailImageUrls: "", detailImageAlt: "", seoTitle: "", seoDescription: "", sort: state.extendedServices.length + 1, status: "published" };
  }
  if (collection === "partners") {
    return { id: "", title: "", imageUrl: "", alt: "", sort: state.partners.length + 1, status: "published" };
  }
  if (collection === "process") {
    return { id: "", title: "", body: "", sort: state.process.length + 1 };
  }
  return { id: "", title: "", type: "image", url: "", alt: "" };
}

let adminSession = null;

async function loadAll() {
  const session = adminSession;
  if (!session) return;
  const [site, home, pages, about, inquiryForm, workSettings, workCategories, works, articles, services, extendedServices, partners, process, media, inquiries] = await Promise.all([
    api.getDoc("siteContent", "site", defaults.site),
    api.getDoc("siteContent", "home", defaults.home),
    api.getDoc("siteContent", "pages", defaults.pages),
    api.getDoc("siteContent", "about", defaults.about),
    api.getDoc("siteContent", "inquiryForm", defaults.inquiryForm),
    api.getDoc("siteContent", "workSettings", defaults.workSettings),
    api.getCollection("workCategories", defaults.workCategories),
    api.getCollection("works", defaults.works),
    api.getCollection("articles", defaults.articles),
    api.getCollection("services", defaults.services),
    api.getCollection("extendedServices", defaults.extendedServices),
    api.getCollection("partners", defaults.partners),
    api.getCollection("process", defaults.process),
    api.getCollection("media", []),
    api.getCollection("inquiries", []).catch((error) => {
      console.warn("Unable to read inquiries:", error);
      return null;
    }),
  ]);
  if (session !== adminSession) return;
  state.site = site;
  state.home = home;
  state.pages = pages;
  state.about = about;
  state.inquiryForm = inquiryForm;
  state.workSettings = normalizeWorkSettings(workSettings);
  state.workCategories = workCategories;
  state.works = works;
  state.articles = window.starhorizonArticleRows(articles).filter(row => !row.articleDeleted);
  state.services = services;
  state.extendedServices = extendedServices;
  state.partners = partners;
  state.process = process;
  state.media = media;
  state.inquiries = inquiries || [];
  state.inquiryLoadError = inquiries === null;
  render();
}

function renderCounts() {
  qs("[data-count-works]").textContent = state.works.length;
  const articleCount = qs("[data-count-articles]");
  if (articleCount) articleCount.textContent = state.articles.length;
  qs("[data-count-services]").textContent = state.services.length;
  qs("[data-count-inquiries]").textContent = state.inquiries.length;
}

function normalizeWorkSettings(settings = {}) {
  const showcaseWorkIds = settings.showcaseWorkIds || [settings.showcaseWorkId1, settings.showcaseWorkId2, settings.showcaseWorkId3, settings.showcaseWorkId4].filter(Boolean);
  return {
    ...defaults.workSettings,
    ...settings,
    showcaseWorkIds: showcaseWorkIds.slice(0, 6),
  };
}

function categoryTitle(id) {
  return state.workCategories.find((item) => item.id === id)?.title || "";
}

function renderWorkControls() {
  const categories = [...state.workCategories].sort((a, b) => (a.sort || 0) - (b.sort || 0));
  qsa("[data-category-select]").forEach((select) => {
    const current = select.value;
    select.innerHTML = categories.map((item) => `<option value="${safe(item.id)}">${safe(item.title)}</option>`).join("");
    if (current) select.value = current;
  });

  const works = state.works.filter((item) => item.status !== "hidden").sort((a, b) => (a.sort || 0) - (b.sort || 0));
  qsa("[data-work-select]").forEach((select) => {
    const first = select.querySelector("option")?.outerHTML || '<option value="">請選擇作品</option>';
    const current = select.value;
    select.innerHTML = first + works.map((item) => `<option value="${safe(item.id)}">${safe(item.title)}｜${safe(categoryTitle(item.categoryId) || item.category)}</option>`).join("");
    if (current) select.value = current;
  });

  const featured = qs("[data-featured-category-options]");
  if (featured) {
    const selected = new Set(state.workSettings.featuredCategoryIds || []);
    featured.innerHTML = categories
      .map((item) => `<label><input name="featuredCategoryIds" type="checkbox" value="${safe(item.id)}" ${selected.has(item.id) ? "checked" : ""} /> ${safe(item.title)}</label>`)
      .join("");
  }
  renderShowcaseEditor();
  syncCoverModeFields();
}

function renderShowcaseEditor() {
  const editor = qs("[data-showcase-editor]");
  if (!editor) return;
  const ids = (state.workSettings.showcaseWorkIds || []).slice(0, 6);
  const rows = ids.length ? ids : [""];
  editor.innerHTML = rows
    .map(
      (id, index) => `
        <div class="showcase-editor-row">
          <label>展示影片 ${index + 1}<select name="showcaseWorkIds" data-work-select>${workSelectOptions(id)}</select></label>
          <button class="btn danger" type="button" data-remove-showcase="${index}" ${rows.length <= 1 ? "disabled" : ""}>刪除</button>
        </div>
      `,
    )
    .join("");
}

function workSelectOptions(current = "") {
  const works = state.works.filter((item) => item.status !== "hidden").sort((a, b) => (a.sort || 0) - (b.sort || 0));
  return `<option value="">自動選擇</option>${works.map((item) => `<option value="${safe(item.id)}" ${item.id === current ? "selected" : ""}>${safe(item.title)}｜${safe(categoryTitle(item.categoryId) || item.category)}</option>`).join("")}`;
}

function renderForms() {
  fillForm(qs('[data-form="site"]'), {
    ...state.site,
    frontTheme: state.site.frontTheme === "light" ? "light" : "dark",
    navItems: JSON.stringify(normalizeNavItems(state.site), null, 2),
    quickLinks: JSON.stringify(normalizeQuickLinks(state.site), null, 2),
  });
  renderNavEditor(qs('[data-form="site"]'), normalizeNavItems(state.site));
  renderQuickLinkEditor(qs('[data-form="site"]'), normalizeQuickLinks(state.site));
  fillForm(qs('[data-form="home"]'), state.home);
  fillForm(qs('[data-form="pages"]'), state.pages);
  fillForm(qs('[data-form="home"]'), {
    ...state.home,
    showreelBottom: (state.home.showreelBottom || []).join("\n"),
    tickerItems: (state.home.tickerItems || []).join("\n"),
  });
  fillForm(qs('[data-form="inquiryForm"]'), state.inquiryForm);
  renderInquiryFieldEditor(qs('[data-form="inquiryForm"]'), state.inquiryForm.fields || defaults.inquiryForm.fields);
  const about = { ...defaults.about, ...state.about };
  qsa('[data-form="about"]').forEach(form => fillForm(form, about));
  const editor = qs("[data-about-editor]");
  qs("[data-poster-link]", editor).value = (about.posterUrl || "").startsWith("data:") ? "" : about.posterUrl || "";
  updatePosterPreview(editor);
  renderWorkControls();
  fillForm(qs('[data-form="workSettings"]'), {
    showreelWorkId: state.workSettings.showreelWorkId || state.home.showreelWorkId || "",
  });
  renderServiceEditor(qs('[data-collection-form="services"]'), collectionDefaults("services"));
  renderServiceEditor(qs('[data-collection-form="extendedServices"]'), collectionDefaults("extendedServices"));
}

function isRepositoryArticle(collection, id) {
  return collection === "articles" && window.STARHORIZON_REPOSITORY_ARTICLES.some((article) => article.id === id);
}

function rowActions(collection, id) {
  const removeLabel = isRepositoryArticle(collection, id) ? "隱藏" : "刪除";
  return `
    <div class="actions">
      <button class="btn ghost" type="button" data-edit="${collection}" data-id="${safe(id)}">編輯</button>
      <button class="btn danger" type="button" data-delete="${collection}" data-id="${safe(id)}">${removeLabel}</button>
    </div>
  `;
}

function rowPreview(collection, item) {
  if ((collection === "partners" || collection === "works" || collection === "articles") && (item.imageUrl || item.coverUrl)) {
    const url = item.imageUrl || item.coverUrl;
    const alt = item.alt || item.title || "圖片預覽";
    return `<img class="row-thumb" src="${safe(url)}" alt="${safe(alt)}" loading="lazy" />`;
  }
  return "";
}

function rowMeta(collection, item) {
  if (collection === "partners") {
    return item.imageUrl ? "Logo 已設定" : "尚未設定 Logo";
  }
  if (collection === "works") {
    const parts = [];
    parts.push(categoryTitle(item.categoryId) || item.category || "未分類");
    parts.push(item.orientation === "portrait" ? "直式" : "橫式");
    if (item.featured) parts.push("首頁精選");
    if (item.showcase) parts.push("可展示");
    if (item.videoUrl) parts.push("作品連結已設定");
    return parts.join("｜") || item.status || "";
  }
  if (collection === "articles") {
    return `${item.category || "最新消息"}｜${item.publishedAt || "未設定日期"}｜${({ draft: "草稿", hidden: "已隱藏" }[item.status] || "已發布")}`;
  }
  if (collection === "workCategories") {
    return `${item.showOnHome ? "首頁顯示" : "首頁隱藏"}｜${item.showOnWorks ? "作品頁顯示" : "作品頁隱藏"}｜${item.coverMode === "selected" ? "指定封面" : "隨機封面"}`;
  }
  if (collection === "services" || collection === "extendedServices") {
    return `${item.summary || ""}${item.slug ? "｜詳細頁已設定" : ""}`;
  }
  return item.summary || item.body || item.url || item.status || item.category || "";
}

function renderCollection(collection, rows) {
  const list = qs(`[data-list="${collection}"]`);
  if (!list) return;
  list.innerHTML = rows
    .sort((a, b) => (a.sort || 0) - (b.sort || 0))
    .map((item) => {
      const preview = rowPreview(collection, item);
      return `
        <article class="row-card ${preview ? "has-preview" : ""}">
          ${preview}
          <div>
            <h3>${safe(item.title || item.name || item.email || item.id)}</h3>
            <p>${safe(rowMeta(collection, item))}</p>
          </div>
          ${rowActions(collection, item.id)}
        </article>
      `;
    })
    .join("");
}

function renderInquiries() {
  const list = qs('[data-list="inquiries"]');
  if (state.inquiryLoadError) {
    list.innerHTML = '<p class="panel-note">無法載入詢價資料，請確認權限與網路後再試。</p>';
    return;
  }
  if (!state.inquiries.length) {
    list.innerHTML = `<p class="panel-note">目前尚無詢價資料。</p>`;
    return;
  }
  list.innerHTML = state.inquiries
    .map(
      (item) => `
        <article class="row-card">
          <div>
            <h3>${safe(inquiryFieldValue(item, "name") || item.name || "未填姓名")} / ${safe(inquiryFieldValue(item, "company") || item.company || "未填公司")}</h3>
            <p>${safe(inquiryFieldValue(item, "email") || item.email || "")}｜${safe(inquiryFieldValue(item, "phone") || item.phone || "")}</p>
            <dl class="inquiry-detail-list">${renderInquiryDetails(item)}</dl>
            <label>狀態
              <select data-inquiry-status="${safe(item.id)}">
                ${["未處理", "已聯絡", "已報價", "已成交", "未成交", "暫緩"].map((status) => `<option ${item.status === status ? "selected" : ""}>${status}</option>`).join("")}
              </select>
            </label>
            <label>內部備註<textarea maxlength="10000" data-inquiry-note="${safe(item.id)}">${safe(item.internalNote)}</textarea></label>
          </div>
          <div class="actions">
            <button class="btn primary" type="button" data-save-inquiry="${safe(item.id)}">更新</button>
            <button class="btn danger" type="button" data-delete="inquiries" data-id="${safe(item.id)}">刪除</button>
          </div>
        </article>
      `,
    )
    .join("");
}

function inquiryFieldValue(item, id) {
  const value = inquiryValues(item)[id];
  return Array.isArray(value) ? value.join("、") : value;
}

function inquiryFieldLabel(id) {
  return (state.inquiryForm.fields || defaults.inquiryForm.fields).find((field) => field.id === id)?.label || id;
}

function renderInquiryDetails(item) {
  const fields = inquiryValues(item);
  return Object.entries(fields)
    .filter(([, value]) => Array.isArray(value) ? value.length : value)
    .map(([key, value]) => `<div><dt>${safe(inquiryFieldLabel(key))}</dt><dd>${safe(Array.isArray(value) ? value.join("、") : value)}</dd></div>`)
    .join("");
}

function inquiryValues(item) {
  if (item.fields && typeof item.fields === "object") return item.fields;
  if (item.fieldsJson) {
    try {
      const parsed = JSON.parse(item.fieldsJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (error) {
      return {};
    }
  }
  return {
    name: item.name,
    company: item.company,
    phone: item.phone,
    email: item.email,
    lineId: item.lineId,
    videoType: item.videoType,
    videoCount: item.videoCount,
    shooting: item.shooting,
    location: item.location,
    deadline: item.deadline,
    budget: item.budget,
    message: item.message,
  };
}

function render() {
  renderCounts();
  renderForms();
  renderCollection("workCategories", state.workCategories);
  renderCollection("works", state.works);
  renderCollection("services", state.services);
  renderCollection("extendedServices", state.extendedServices);
  renderCollection("partners", state.partners);
  renderCollection("process", state.process);
  renderCollection("media", state.media);
  renderInquiries();
}

function switchTab(tabName) {
  if (tabName === "articles" && window.firebase.auth().currentUser) {
    const frame = qs("[data-news-editor]");
    if (!frame.hasAttribute("src")) frame.src = "news-editor.html?v=2";
  }
  qsa("[data-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.panel !== tabName));
  qsa("[data-tab]").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === tabName));
  const activeTab = qs(`[data-tab="${tabName}"]`);
  const group = activeTab?.closest("[data-admin-group]");
  if (group) {
    group.classList.add("is-open");
    qs("[data-admin-group-toggle]", group)?.setAttribute("aria-expanded", "true");
  }
}

function parseOptionsPayload(data) {
  return {
    turnstileEnabled: Boolean(data.turnstileEnabled),
    turnstileSiteKey: data.turnstileSiteKey || "",
    turnstileErrorMessage: data.turnstileErrorMessage || defaults.inquiryForm.turnstileErrorMessage,
    fields: readInquiryFields(qs('[data-form="inquiryForm"]')),
  };
}

function parseHomePayload(data) {
  return {
    ...data,
    showreelBottom: splitLines(data.showreelBottom),
    tickerItems: splitLines(data.tickerItems),
    partnerMarqueeDuration: clampNumber(data.partnerMarqueeDuration, 34, 8, 180),
  };
}

function parseSitePayload(form, data) {
  const navItems = readNavItems(form);
  const quickLinks = readQuickLinks(form, data);
  const legacy = {};
  navItems.forEach((item) => {
    if (item.id === "home") legacy.navHome = item.label;
    if (item.id === "works") legacy.navWorks = item.label;
    if (item.id === "services") legacy.navServices = item.label;
    if (item.id === "process") legacy.navProcess = item.label;
    if (item.id === "about") legacy.navAbout = item.label;
    if (item.id === "news") legacy.navNews = item.label;
    if (item.id === "quote") legacy.navQuote = item.label;
  });
  return {
    ...data,
    ...legacy,
    frontTheme: data.frontTheme === "light" ? "light" : "dark",
    navItems,
    quickLinks,
  };
}

function parseWorkSettingsPayload(form, data) {
  return {
    showreelWorkId: data.showreelWorkId || "",
    featuredCategoryIds: qsa('input[name="featuredCategoryIds"]:checked', form).map((input) => input.value),
    showcaseWorkIds: qsa('select[name="showcaseWorkIds"]', form).map((select) => select.value).filter(Boolean).slice(0, 6),
  };
}

function normalizeWorkPayload(data) {
  const category = state.workCategories.find((item) => item.id === data.categoryId);
  return {
    ...data,
    category: category?.title || data.category || "",
    orientation: data.orientation || "landscape",
  };
}

function normalizeCategoryPayload(data) {
  return {
    ...data,
    coverWorkId: data.coverMode === "random" ? "" : data.coverWorkId,
  };
}

function normalizeArticlePayload(data, form) {
  const slug = slugify(data.slug || data.title || data.id || makeId("article"));
  return {
    ...data,
    slug,
    publishedAt: data.publishedAt || new Date().toISOString().slice(0, 10),
    blocks: readArticleBlocks(form),
  };
}

function normalizeServicePayload(data, form) {
  if (form._serviceEditor) {
    const detailHtml = window.ServiceArticle.read(form);
    const plain = document.createElement("div");
    plain.innerHTML = detailHtml;
    return { ...data, slug: slugify(data.slug || data.title || data.id), detailHtml,
      detailBody: plain.textContent, detailBlocks: [],
      detailTitle: data.detailTitle || data.title || "", detailIntro: data.detailIntro || data.summary || "" };
  }
  const detailBlocks = form?.dataset.serviceEditorMode === "code" ? serviceBlocksFromCode(form) : readServiceBlocks(form);
  if (detailBlocks === null) throw new Error("詳細頁文章程式碼 JSON 格式不正確");
  return {
    ...data,
    slug: slugify(data.slug || data.title || data.id),
    detailTitle: data.detailTitle || data.title || "",
    detailIntro: data.detailIntro || data.summary || "",
    detailBody: detailBlocks.map((block) => String(block.text || "")).filter(Boolean).join("\n\n"),
    detailBlocks: detailBlocks || [],
  };
}

function slugify(value) {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || `article-${Date.now().toString(36)}`;
}

function parseArticleBlocks(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function newArticleBlock(type) {
  if (type === "heading") return { type, text: "新的小標題" };
  if (type === "image") return { type, url: "", alt: "", caption: "" };
  if (type === "video") return { type, url: "", caption: "", orientation: "landscape" };
  if (type === "quote") return { type, text: "" };
  if (type === "list") return { type, text: "" };
  return { type: "paragraph", text: "" };
}

function renderArticleEditor(form, blocks = []) {
  if (!form) return;
  const editor = qs("[data-article-editor]", form);
  if (!editor) return;
  const rows = blocks.length ? blocks : [newArticleBlock("paragraph")];
  editor.innerHTML = rows
    .map((block, index) => articleBlockTemplate(block, index))
    .join("");
  syncArticleStore(form);
}

function articleBlockTemplate(block, index) {
  const type = block.type || "paragraph";
  const common = `
    <div class="article-block-head">
      <strong>${index + 1}. ${safe(articleBlockLabel(type))}</strong>
      <div class="actions">
        <button class="btn ghost" type="button" data-article-move="${index}" data-dir="-1">上移</button>
        <button class="btn ghost" type="button" data-article-move="${index}" data-dir="1">下移</button>
        <button class="btn danger" type="button" data-article-remove="${index}">刪除</button>
      </div>
    </div>`;
  if (type === "image") {
    return `<div class="article-block-editor" data-article-block="${index}" data-type="image">${common}<label>圖片網址<input data-block-field="url" value="${safe(block.url)}" /></label><label>或上傳圖片<input type="file" accept="image/*" data-article-image-upload data-target="${index}" /></label><div class="grid-2"><label>圖片 ALT<input data-block-field="alt" value="${safe(block.alt)}" /></label><label>圖片說明<input data-block-field="caption" value="${safe(block.caption)}" /></label></div></div>`;
  }
  if (type === "video") {
    return `<div class="article-block-editor" data-article-block="${index}" data-type="video">${common}<label>YouTube／IG／FB 連結<input data-block-field="url" value="${safe(block.url)}" /></label><div class="grid-2"><label>影片說明<input data-block-field="caption" value="${safe(block.caption)}" /></label><label>影片方向<select data-block-field="orientation"><option value="landscape" ${block.orientation !== "portrait" ? "selected" : ""}>橫式</option><option value="portrait" ${block.orientation === "portrait" ? "selected" : ""}>直式</option></select></label></div></div>`;
  }
  const multiline = type === "paragraph" || type === "quote" || type === "list";
  return `<div class="article-block-editor" data-article-block="${index}" data-type="${safe(type)}">${common}<label>${type === "list" ? "清單內容（每行一項）" : "內容"}${multiline ? `<textarea data-block-field="text">${safe(block.text)}</textarea>` : `<input data-block-field="text" value="${safe(block.text)}" />`}</label></div>`;
}

function articleBlockLabel(type) {
  return { paragraph: "段落", heading: "小標題", image: "圖片", video: "影片嵌入", quote: "引用", list: "清單" }[type] || "段落";
}

function readArticleBlocks(form) {
  return qsa("[data-article-block]", form)
    .map((row) => {
      const block = { type: row.dataset.type || "paragraph" };
      qsa("[data-block-field]", row).forEach((field) => {
        block[field.dataset.blockField] = field.value;
      });
      return block;
    })
    .filter((block) => block.type === "image" || block.type === "video" ? block.url : block.text || block.url);
}

function syncArticleStore(form) {
  if (!form) return;
  const store = qs('textarea[name="blocks"]', form);
  if (store) store.value = JSON.stringify(readArticleBlocks(form), null, 2);
}

function serviceBlocksFromItem(item = {}) {
  if (Array.isArray(item.detailBlocks) && item.detailBlocks.length) return item.detailBlocks;
  if (typeof item.detailBlocks === "string") {
    const parsed = parseArticleBlocks(item.detailBlocks);
    if (parsed.length) return parsed;
  }
  if (item.detailBody) return splitLines(item.detailBody).map((text) => ({ type: "paragraph", text }));
  return [{ type: "paragraph", text: "" }];
}

function renderServiceEditor(form, item = {}) {
  if (!form) return;
  window.ServiceArticle.edit(form, item);
}

function renderServiceBlockEditor(form, blocks = []) {
  const editor = qs("[data-service-textarea]", form);
  if (!editor) return;
  editor.value = blocks.map((block) => String(block.text || "")).filter(Boolean).join("\n\n");
  syncServiceStores(form);
}

function serviceBlockTemplate(block, index) {
  const type = block.type || "paragraph";
  const common = `
    <div class="article-block-head">
      <strong>${index + 1}. ${safe(articleBlockLabel(type))}</strong>
      <div class="actions">
        <button class="btn ghost" type="button" data-service-move="${index}" data-dir="-1">上移</button>
        <button class="btn ghost" type="button" data-service-move="${index}" data-dir="1">下移</button>
        <button class="btn danger" type="button" data-service-remove="${index}">刪除</button>
      </div>
    </div>`;
  if (type === "image") {
    return `<div class="article-block-editor" data-service-block="${index}" data-type="image">${common}<label>圖片網址<input data-service-block-field="url" value="${safe(block.url)}" /></label><label>或上傳圖片<input type="file" accept="image/*" data-service-image-upload data-target="${index}" /></label><div class="grid-2"><label>圖片 ALT<input data-service-block-field="alt" value="${safe(block.alt)}" /></label><label>圖片說明<input data-service-block-field="caption" value="${safe(block.caption)}" /></label></div></div>`;
  }
  if (type === "video") {
    return `<div class="article-block-editor" data-service-block="${index}" data-type="video">${common}<label>YouTube／IG／FB 連結<input data-service-block-field="url" value="${safe(block.url)}" /></label><div class="grid-2"><label>影片說明<input data-service-block-field="caption" value="${safe(block.caption)}" /></label><label>影片方向<select data-service-block-field="orientation"><option value="landscape" ${block.orientation !== "portrait" ? "selected" : ""}>橫式</option><option value="portrait" ${block.orientation === "portrait" ? "selected" : ""}>直式</option></select></label></div></div>`;
  }
  const multiline = type === "paragraph" || type === "quote" || type === "list";
  return `<div class="article-block-editor" data-service-block="${index}" data-type="${safe(type)}">${common}<label>${type === "list" ? "清單內容（每行一項）" : "內容"}${multiline ? `<textarea data-service-block-field="text">${safe(block.text)}</textarea>` : `<input data-service-block-field="text" value="${safe(block.text)}" />`}</label></div>`;
}

function readServiceBlocks(form) {
  if (!form) return [];
  const textArea = qs("[data-service-textarea]", form);
  if (textArea) {
    const text = textArea.value.trim();
    return text ? [{ type: "paragraph", text }] : [];
  }
  return qsa("[data-service-block]", form)
    .map((row) => {
      const block = { type: row.dataset.type || "paragraph" };
      qsa("[data-service-block-field]", row).forEach((field) => {
        block[field.dataset.serviceBlockField] = field.value;
      });
      return block;
    })
    .filter((block) => block.type === "image" || block.type === "video" ? block.url : block.text || block.url);
}

function syncServiceStores(form) {
  if (!form) return;
  if (form._serviceEditor) return;
  const blocks = readServiceBlocks(form);
  const store = qs('textarea[name="detailBlocks"]', form);
  const code = qs("[data-service-code]", form);
  const value = JSON.stringify(blocks, null, 2);
  if (store) store.value = value;
  if (code && !code.matches(":focus")) code.value = value;
}

function serviceBlocksFromCode(form) {
  const code = qs("[data-service-code]", form);
  try {
    const parsed = JSON.parse(code?.value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    setStatus("程式碼 JSON 格式不正確，請修正後再切回編輯模式或儲存。");
    return null;
  }
}

function setServiceEditorMode(form, mode) {
  if (!form) return;
  if (form.dataset.serviceEditorMode === mode) return;
  const blocks = mode === "edit" ? serviceBlocksFromCode(form) : readServiceBlocks(form);
  if (blocks === null) return;
  if (mode === "edit") renderServiceBlockEditor(form, blocks);
  else syncServiceStores(form);
  form.dataset.serviceEditorMode = mode;
  qs("[data-service-edit-pane]", form)?.classList.toggle("hidden", mode !== "edit");
  qs("[data-service-code-pane]", form)?.classList.toggle("hidden", mode !== "code");
  qsa("[data-service-editor-mode]", form).forEach((button) => button.classList.toggle("active", button.dataset.serviceEditorMode === mode));
}

function normalizeLegacyTeam(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return Array.isArray(state.about.team) ? state.about.team : [];
  }
}

function normalizeLegacyClients(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return Array.isArray(state.about.clients) ? state.about.clients : [];
  }
}

function aboutRows(value, fallback = []) {
  return Array.isArray(value) && value.length ? value : fallback;
}

function legacyTeamArticle(about = {}) {
  if (Array.isArray(about.teamArticle) && about.teamArticle.length) return about.teamArticle;
  return (about.team || []).flatMap((member) => [
    { type: "heading", text: member.name || "" },
    { type: "paragraph", text: member.role || "" },
  ]).filter((block) => block.text);
}

function legacyShowcaseItems(about = {}) {
  if (Array.isArray(about.showcaseItems) && about.showcaseItems.length) return about.showcaseItems;
  return (about.clients || []).map((title, index) => ({
    title,
    summary: "",
    url: "",
    imageUrl: "",
    videoUrl: "",
    orientation: "landscape",
    sort: index + 1,
    status: "published",
  }));
}

function renderAboutEditors(form, about = {}) {
  if (!form) return;
  renderAboutImages(form, aboutRows(about.pointImages));
  renderAboutVideos(form, aboutRows(about.pointVideos));
  renderAboutArticleEditor(form, legacyTeamArticle(about));
  renderAboutShowcase(form, legacyShowcaseItems(about));
}

function renderAboutImages(form, rows = []) {
  const editor = qs("[data-about-images]", form);
  if (!editor) return;
  editor.innerHTML = rows.map((item, index) => `
    <div class="article-block-editor" data-about-image="${index}">
      ${aboutRowHead(index, "照片")}
      <label>圖片網址<input data-about-field="imageUrl" value="${safe(item.imageUrl || item.url)}" /></label>
      <label>或上傳圖片<input type="file" accept="image/*" data-about-image-upload="${index}" /></label>
      <div class="grid-2"><label>圖片 ALT<input data-about-field="alt" value="${safe(item.alt)}" /></label><label>排序<input data-about-field="sort" type="number" value="${Number(item.sort || index + 1)}" /></label></div>
      <label>顯示狀態<select data-about-field="status"><option value="published" ${item.status !== "hidden" ? "selected" : ""}>顯示</option><option value="hidden" ${item.status === "hidden" ? "selected" : ""}>隱藏</option></select></label>
    </div>
  `).join("");
  syncAboutStores(form);
}

function renderAboutVideos(form, rows = []) {
  const editor = qs("[data-about-videos]", form);
  if (!editor) return;
  editor.innerHTML = rows.map((item, index) => `
    <div class="article-block-editor" data-about-video="${index}">
      ${aboutRowHead(index, "影片")}
      <label>YouTube／IG／FB 連結<input data-about-field="url" value="${safe(item.url || item.videoUrl)}" /></label>
      <div class="grid-2"><label>影片說明<input data-about-field="caption" value="${safe(item.caption)}" /></label><label>影片方向<select data-about-field="orientation"><option value="landscape" ${item.orientation !== "portrait" ? "selected" : ""}>橫式</option><option value="portrait" ${item.orientation === "portrait" ? "selected" : ""}>直式</option></select></label></div>
    </div>
  `).join("");
  syncAboutStores(form);
}

function renderAboutArticleEditor(form, blocks = []) {
  const editor = qs("[data-about-article-editor]", form);
  if (!editor) return;
  const rows = blocks.length ? blocks : [newArticleBlock("paragraph")];
  editor.innerHTML = rows.map((block, index) => articleBlockTemplate(block, index).replaceAll("data-article-", "data-about-article-").replaceAll("data-block-field", "data-about-block-field")).join("");
  syncAboutStores(form);
}

function renderAboutShowcase(form, rows = []) {
  const editor = qs("[data-about-showcase]", form);
  if (!editor) return;
  editor.innerHTML = rows.map((item, index) => `
    <div class="article-block-editor" data-about-showcase-item="${index}">
      ${aboutRowHead(index, "展示項目")}
      <div class="grid-2"><label>標題<input data-about-field="title" value="${safe(item.title)}" /></label><label>分類 / 標籤<input data-about-field="category" value="${safe(item.category)}" /></label></div>
      <label>說明<textarea data-about-field="summary">${safe(item.summary)}</textarea></label>
      <label>作品 / 外部連結<input data-about-field="url" value="${safe(item.url || item.videoUrl)}" /></label>
      <label>封面圖片網址<input data-about-field="imageUrl" value="${safe(item.imageUrl || item.coverUrl)}" /></label>
      <label>或上傳封面圖片<input type="file" accept="image/*" data-about-showcase-upload="${index}" /></label>
      <div class="grid-2"><label>影片方向<select data-about-field="orientation"><option value="landscape" ${item.orientation !== "portrait" ? "selected" : ""}>橫式</option><option value="portrait" ${item.orientation === "portrait" ? "selected" : ""}>直式</option></select></label><label>排序<input data-about-field="sort" type="number" value="${Number(item.sort || index + 1)}" /></label></div>
      <label>顯示狀態<select data-about-field="status"><option value="published" ${item.status !== "hidden" ? "selected" : ""}>顯示</option><option value="hidden" ${item.status === "hidden" ? "selected" : ""}>隱藏</option></select></label>
    </div>
  `).join("");
  syncAboutStores(form);
}

function aboutRowHead(index, label) {
  return `<div class="article-block-head"><strong>${index + 1}. ${label}</strong><div class="actions"><button class="btn ghost" type="button" data-about-move="${index}" data-dir="-1">上移</button><button class="btn ghost" type="button" data-about-move="${index}" data-dir="1">下移</button><button class="btn danger" type="button" data-about-remove="${index}">刪除</button></div></div>`;
}

function readAboutRows(form, selector) {
  return qsa(selector, form).map((row, index) => {
    const item = { sort: index + 1, status: "published" };
    qsa("[data-about-field]", row).forEach((field) => {
      item[field.dataset.aboutField] = field.value;
    });
    return item;
  });
}

function readAboutImages(form) {
  return readAboutRows(form, "[data-about-image]").filter((item) => item.imageUrl);
}

function readAboutVideos(form) {
  return readAboutRows(form, "[data-about-video]").filter((item) => item.url);
}

function readAboutShowcase(form) {
  return readAboutRows(form, "[data-about-showcase-item]").filter((item) => item.title || item.url || item.imageUrl || item.summary);
}

function readAboutArticleBlocks(form) {
  return qsa("[data-about-article-block]", form)
    .map((row) => {
      const block = { type: row.dataset.type || "paragraph" };
      qsa("[data-about-block-field]", row).forEach((field) => {
        block[field.dataset.aboutBlockField] = field.value;
      });
      return block;
    })
    .filter((block) => block.type === "image" || block.type === "video" ? block.url : block.text || block.url);
}

function newAboutRow(type) {
  if (type === "video") return { url: "", caption: "", orientation: "landscape" };
  if (type === "showcase") return { title: "新增展示項目", category: "", summary: "", url: "", imageUrl: "", orientation: "landscape", sort: 99, status: "published" };
  return { imageUrl: "", alt: "", sort: 99, status: "published" };
}

function syncAboutStores(form) {
  if (!form) return;
  const stores = {
    pointImages: readAboutImages(form),
    pointVideos: readAboutVideos(form),
    teamArticle: readAboutArticleBlocks(form),
    showcaseItems: readAboutShowcase(form),
  };
  Object.entries(stores).forEach(([name, value]) => {
    const store = qs(`textarea[name="${name}"]`, form);
    if (store) store.value = JSON.stringify(value, null, 2);
  });
}

function aboutCollectionFromElement(element) {
  if (element.closest("[data-about-images], [data-about-image]")) return "images";
  if (element.closest("[data-about-videos], [data-about-video]")) return "videos";
  if (element.closest("[data-about-showcase], [data-about-showcase-item]")) return "showcase";
  return "";
}

function renderAboutCollection(form, collection, rows) {
  if (collection === "images") renderAboutImages(form, rows);
  if (collection === "videos") renderAboutVideos(form, rows);
  if (collection === "showcase") renderAboutShowcase(form, rows);
}

function readAboutCollection(form, collection) {
  if (collection === "images") return readAboutImages(form);
  if (collection === "videos") return readAboutVideos(form);
  if (collection === "showcase") return readAboutShowcase(form);
  return [];
}

function splitLines(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function saveSiteContent(id, data) {
  await api.setDoc("siteContent", id, cleanFirestoreData(data));
  api.clearCache?.();
  setStatus("已儲存，前台會自動同步。");
  await loadAll();
}

function parseInquiryFields(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function legacyNavItems(site = defaults.site) {
  return [
    { id: "home", label: site.navHome || "首頁", href: "index.html", sort: 1, status: "published", serviceDropdown: false },
    { id: "works", label: site.navWorks || "作品案例", href: "works.html", sort: 2, status: "published", serviceDropdown: false },
    { id: "services", label: site.navServices || "服務項目", href: "services.html", sort: 3, status: "published", serviceDropdown: true },
    { id: "process", label: site.navProcess || "製作流程", href: "process.html", sort: 4, status: "published", serviceDropdown: false },
    { id: "about", label: site.navAbout || "關於我們", href: "about.html", sort: 5, status: "published", serviceDropdown: false },
    { id: "news", label: site.navNews || "最新消息", href: "news.html", sort: 6, status: "published", serviceDropdown: false },
    { id: "quote", label: site.navQuote || "詢價", href: "quote.html", sort: 7, status: "published", serviceDropdown: false },
  ];
}

function normalizeNavItems(site = defaults.site) {
  const rows = Array.isArray(site.navItems) && site.navItems.length ? site.navItems : legacyNavItems(site);
  return rows
    .map((item, index) => ({
      id: slugify(item.id || item.label || `nav-${index + 1}`),
      label: item.label || item.title || "選單",
      href: item.href || "index.html",
      sort: Number(item.sort || index + 1),
      status: item.status === "hidden" ? "hidden" : "published",
      serviceDropdown: Boolean(item.serviceDropdown),
    }))
    .sort((a, b) => (a.sort || 0) - (b.sort || 0));
}

function newNavItem() {
  return { id: `nav-${Date.now().toString(36)}`, label: "新增選單", href: "index.html", sort: 99, status: "published", serviceDropdown: false };
}

function renderNavEditor(form, items = []) {
  if (!form) return;
  const editor = qs("[data-nav-editor]", form);
  if (!editor) return;
  const rows = Array.isArray(items) && items.length ? items : legacyNavItems(defaults.site);
  editor.innerHTML = rows
    .map(
      (item, index) => `
        <div class="inquiry-field-row" data-nav-item="${index}">
          <div class="article-block-head">
            <strong>${index + 1}. ${safe(item.label || item.id || "選單")}</strong>
            <div class="actions">
              <button class="btn ghost" type="button" data-nav-item-move="${index}" data-dir="-1">上移</button>
              <button class="btn ghost" type="button" data-nav-item-move="${index}" data-dir="1">下移</button>
              <button class="btn danger" type="button" data-nav-item-remove="${index}">刪除</button>
            </div>
          </div>
          <div class="grid-2">
            <label>顯示名稱<input data-nav-item-prop="label" value="${safe(item.label)}" /></label>
            <label>連結網址<input data-nav-item-prop="href" value="${safe(item.href)}" placeholder="例如 works.html" /></label>
          </div>
          <div class="grid-2">
            <label>代號<input data-nav-item-prop="id" value="${safe(item.id)}" placeholder="例如 works" /></label>
            <label>排序<input data-nav-item-prop="sort" type="number" value="${Number(item.sort || index + 1)}" /></label>
          </div>
          <div class="grid-2">
            <label><input data-nav-item-prop="serviceDropdown" type="checkbox" ${item.serviceDropdown ? "checked" : ""} /> 服務下拉</label>
            <label>顯示狀態<select data-nav-item-prop="status"><option value="published" ${item.status !== "hidden" ? "selected" : ""}>顯示</option><option value="hidden" ${item.status === "hidden" ? "selected" : ""}>隱藏</option></select></label>
          </div>
        </div>
      `,
    )
    .join("");
  syncNavStore(form);
}

function readNavItems(form) {
  if (!form) return legacyNavItems(defaults.site);
  return qsa("[data-nav-item]", form)
    .map((row, index) => {
      const item = {};
      qsa("[data-nav-item-prop]", row).forEach((input) => {
        const key = input.dataset.navItemProp;
        if (input.type === "checkbox") item[key] = input.checked;
        else if (key === "sort") item[key] = Number(input.value || index + 1);
        else item[key] = input.value;
      });
      return {
        id: slugify(item.id || item.label || `nav-${index + 1}`),
        label: item.label || `選單 ${index + 1}`,
        href: item.href || "index.html",
        sort: item.sort || index + 1,
        status: item.status || "published",
        serviceDropdown: Boolean(item.serviceDropdown),
      };
    })
    .sort((a, b) => (a.sort || 0) - (b.sort || 0));
}

function syncNavStore(form) {
  const store = qs('textarea[name="navItems"]', form);
  if (store) store.value = JSON.stringify(readNavItems(form), null, 2);
}

function normalizeQuickLinks(site = defaults.site) {
  const rows = Array.isArray(site.quickLinks) && site.quickLinks.length
    ? site.quickLinks
    : [
        { id: "line", label: "LINE", type: "line", value: site.line || "", href: "", iconUrl: "", backgroundColor: "", sort: 1, status: site.line ? "published" : "hidden" },
        { id: "phone", label: "TEL", type: "phone", value: site.phone || "", href: "", iconUrl: "", backgroundColor: "", sort: 2, status: site.phone ? "published" : "hidden" },
        { id: "facebook", label: "FB", type: "facebook", value: site.facebook || "", href: "", iconUrl: "", backgroundColor: "", sort: 3, status: site.facebook ? "published" : "hidden" },
        { id: "email", label: "MAIL", type: "email", value: site.email || "", href: "", iconUrl: "", backgroundColor: "", sort: 4, status: site.email ? "published" : "hidden" },
      ];
  return rows
    .map((item, index) => ({
      id: slugify(item.id || item.type || item.label || `quick-${index + 1}`),
      label: item.label || quickTypeLabel(item.type) || "LINK",
      type: item.type || "custom",
      value: item.value || "",
      href: item.href || "",
      iconUrl: item.iconUrl || "",
      backgroundColor: item.backgroundColor || "",
      sort: Number(item.sort || index + 1),
      status: item.status === "hidden" ? "hidden" : "published",
    }))
    .sort((a, b) => (a.sort || 0) - (b.sort || 0));
}

function quickTypeLabel(type) {
  return { line: "LINE", phone: "TEL", facebook: "FB", email: "MAIL", custom: "LINK" }[type] || "LINK";
}

function newQuickLink() {
  return { id: `quick-${Date.now().toString(36)}`, label: "LINK", type: "custom", value: "", href: "https://", iconUrl: "", backgroundColor: "", sort: 99, status: "published" };
}

function renderQuickLinkEditor(form, items = []) {
  if (!form) return;
  const editor = qs("[data-quick-link-editor]", form);
  if (!editor) return;
  const rows = Array.isArray(items) && items.length ? items : normalizeQuickLinks(defaults.site);
  editor.innerHTML = rows
    .map(
      (item, index) => `
        <div class="inquiry-field-row" data-quick-link="${index}">
          <div class="article-block-head">
            <strong>${index + 1}. ${safe(item.label || item.type || "快捷按鈕")}</strong>
            <div class="actions">
              <button class="btn ghost" type="button" data-quick-link-move="${index}" data-dir="-1">上移</button>
              <button class="btn ghost" type="button" data-quick-link-move="${index}" data-dir="1">下移</button>
              <button class="btn danger" type="button" data-quick-link-remove="${index}">刪除</button>
            </div>
          </div>
          <div class="grid-2">
            <label>按鈕文字<input data-quick-link-prop="label" value="${safe(item.label)}" placeholder="例如 LINE" /></label>
            <label>類型
              <select data-quick-link-prop="type">
                ${["line", "phone", "facebook", "email", "custom"].map((type) => `<option value="${type}" ${item.type === type ? "selected" : ""}>${quickTypeLabel(type)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="grid-2">
            <label>內容 / 帳號<input data-quick-link-prop="value" value="${safe(item.value)}" placeholder="可留空自動使用網站基本資料" /></label>
            <label>自訂連結<input data-quick-link-prop="href" value="${safe(item.href)}" placeholder="可留空自動產生" /></label>
          </div>
          <div class="grid-2">
            <label>背景顏色色碼<input data-quick-link-prop="backgroundColor" value="${safe(item.backgroundColor)}" pattern="#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})" title="請輸入 # 加上 3 或 6 位色碼，或留白使用預設色" placeholder="例如 #06C755，不填則使用預設色" /></label>
            <label>背景顏色選擇<input data-quick-link-color type="color" value="${window.quickContactColor(item.type, item.backgroundColor)}" /></label>
          </div>
          <label>ICON 圖片網址<input data-quick-link-prop="iconUrl" value="${safe(item.iconUrl)}" placeholder="可貼圖片網址，或使用下方上傳" /></label>
          <label>或上傳 ICON 圖片<input type="file" accept="image/png,image/svg+xml,image/webp,image/jpeg" data-quick-link-icon-upload="${index}" /></label>
          <p class="field-hint">建議尺寸 96 x 96 px；PNG / SVG / WebP；正方形透明背景最佳，檔案建議小於 200KB。前台會自動縮放顯示。要出現在前台，顯示狀態需選「顯示」，且「內容 / 帳號」或「自訂連結」至少填一個。</p>
          ${item.iconUrl ? `<div class="quick-icon-preview"><img src="${safe(item.iconUrl)}" alt="${safe(item.label || "快捷按鈕")} ICON 預覽" /></div>` : ""}
          <div class="grid-2">
            <label>排序<input data-quick-link-prop="sort" type="number" value="${Number(item.sort || index + 1)}" /></label>
            <label>顯示狀態<select data-quick-link-prop="status"><option value="published" ${item.status !== "hidden" ? "selected" : ""}>顯示</option><option value="hidden" ${item.status === "hidden" ? "selected" : ""}>隱藏</option></select></label>
          </div>
        </div>
      `,
    )
    .join("");
  syncQuickLinkStore(form);
}

function readQuickLinks(form, siteData = {}) {
  if (!form) return normalizeQuickLinks(defaults.site);
  return qsa("[data-quick-link]", form)
    .map((row, index) => {
      const item = {};
      qsa("[data-quick-link-prop]", row).forEach((input) => {
        const key = input.dataset.quickLinkProp;
        if (key === "sort") item[key] = Number(input.value || index + 1);
        else item[key] = input.value;
      });
      const type = item.type || "custom";
      return {
        id: slugify(item.id || type || item.label || `quick-${index + 1}`),
        label: item.label || quickTypeLabel(type),
        type,
        value: item.value || siteData[type] || "",
        href: item.href || "",
        iconUrl: item.iconUrl || "",
        backgroundColor: item.backgroundColor || "",
        sort: item.sort || index + 1,
        status: item.status || "published",
      };
    })
    .sort((a, b) => (a.sort || 0) - (b.sort || 0));
}

function syncQuickLinkChange(input) {
  const row = input.closest("[data-quick-link]");
  const picker = qs("[data-quick-link-color]", row);
  const code = qs('[data-quick-link-prop="backgroundColor"]', row);
  if (input === picker) code.value = picker.value;
  else if (input === code || input.dataset.quickLinkProp === "type") {
    const type = qs('[data-quick-link-prop="type"]', row).value;
    picker.value = window.quickContactColor(type, code.value);
  }
  syncQuickLinkStore(row.closest("form"));
}

function syncQuickLinkStore(form) {
  const store = qs('textarea[name="quickLinks"]', form);
  const siteData = {
    line: form.elements.line?.value || "",
    phone: form.elements.phone?.value || "",
    facebook: form.elements.facebook?.value || "",
    email: form.elements.email?.value || "",
  };
  if (store) store.value = JSON.stringify(readQuickLinks(form, siteData), null, 2);
}

function newInquiryField() {
  return { id: `field-${Date.now().toString(36)}`, label: "新增欄位", type: "text", required: false, placeholder: "", options: [], sort: 99, status: "published" };
}

function renderInquiryFieldEditor(form, fields = []) {
  if (!form) return;
  const editor = qs("[data-inquiry-field-editor]", form);
  if (!editor) return;
  const rows = parseInquiryFields(fields).length ? parseInquiryFields(fields) : defaults.inquiryForm.fields;
  editor.innerHTML = rows
    .map(
      (field, index) => `
        <div class="inquiry-field-row" data-inquiry-field="${index}">
          <div class="article-block-head">
            <strong>${index + 1}. ${safe(field.label || field.id || "欄位")}</strong>
            <div class="actions">
              <button class="btn ghost" type="button" data-inquiry-field-move="${index}" data-dir="-1">上移</button>
              <button class="btn ghost" type="button" data-inquiry-field-move="${index}" data-dir="1">下移</button>
              <button class="btn danger" type="button" data-inquiry-field-remove="${index}">刪除</button>
            </div>
          </div>
          <div class="grid-2">
            <label>欄位名稱<input data-inquiry-field-prop="label" value="${safe(field.label)}" /></label>
            <label>欄位代號<input data-inquiry-field-prop="id" value="${safe(field.id)}" /></label>
          </div>
          <div class="grid-2">
            <label>欄位類型
              <select data-inquiry-field-prop="type">
                ${["text", "tel", "email", "number", "select", "radio", "checkbox", "textarea"].map((type) => `<option value="${type}" ${field.type === type ? "selected" : ""}>${inquiryFieldTypeLabel(type)}</option>`).join("")}
              </select>
            </label>
            <label>排序<input data-inquiry-field-prop="sort" type="number" value="${Number(field.sort || index + 1)}" /></label>
          </div>
          <div class="grid-2">
            <label><input data-inquiry-field-prop="required" type="checkbox" ${field.required ? "checked" : ""} /> 必填欄位</label>
            <label>顯示狀態<select data-inquiry-field-prop="status"><option value="published" ${field.status !== "hidden" ? "selected" : ""}>顯示</option><option value="hidden" ${field.status === "hidden" ? "selected" : ""}>隱藏</option></select></label>
          </div>
          <label>提示文字<input data-inquiry-field-prop="placeholder" value="${safe(field.placeholder)}" /></label>
          <label>選項內容（下拉、單選、多選使用；每行一個）<textarea data-inquiry-field-prop="options">${safe((field.options || []).join("\n"))}</textarea></label>
        </div>
      `,
    )
    .join("");
  syncInquiryFieldStore(form);
}

function inquiryFieldTypeLabel(type) {
  return { text: "文字", tel: "電話", email: "Email", number: "數字", select: "下拉選單", radio: "單選", checkbox: "多選", textarea: "多行文字" }[type] || "文字";
}

function readInquiryFields(form) {
  if (!form) return defaults.inquiryForm.fields;
  return qsa("[data-inquiry-field]", form)
    .map((row, index) => {
      const field = { options: [] };
      qsa("[data-inquiry-field-prop]", row).forEach((input) => {
        const key = input.dataset.inquiryFieldProp;
        if (input.type === "checkbox") field[key] = input.checked;
        else if (key === "options") field[key] = splitLines(input.value);
        else if (key === "sort") field[key] = Number(input.value || index + 1);
        else field[key] = input.value;
      });
      return {
        id: slugify(field.id || field.label || `field-${index + 1}`),
        label: field.label || `欄位 ${index + 1}`,
        type: field.type || "text",
        required: Boolean(field.required),
        placeholder: field.placeholder || "",
        options: field.options || [],
        sort: field.sort || index + 1,
        status: field.status || "published",
      };
    })
    .sort((a, b) => (a.sort || 0) - (b.sort || 0));
}

function syncInquiryFieldStore(form) {
  const store = qs('textarea[name="fields"]', form);
  if (store) store.value = JSON.stringify(readInquiryFields(form), null, 2);
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

async function saveCollection(collection, data, form) {
  const id = data.id || makeId(collection);
  delete data.id;
  if (collection === "works") data = normalizeWorkPayload(data);
  if (collection === "workCategories") data = normalizeCategoryPayload(data);
  if (collection === "articles") data = normalizeArticlePayload(data, form);
  if (collection === "services" || collection === "extendedServices") data = normalizeServicePayload(data, form);
  await api.setDoc(collection, id, data);
  api.clearCache?.();
  setStatus("已儲存，前台會自動同步。");
  await loadAll();
}

async function uploadFormFiles(form, data) {
  const inputs = qsa('input[type="file"][data-upload-field]', form);
  for (const input of inputs) {
    const file = input.files && input.files[0];
    if (!file) continue;
    setStatus(`正在處理 ${file.name}...`);
    data[input.dataset.uploadField] = await api.uploadFile(file, form.dataset.collectionForm || "media");
    const target = form.elements[input.dataset.uploadField];
    if (target) target.value = data[input.dataset.uploadField];
    setStatus("圖片已處理完成，正在儲存資料...");
  }
  return data;
}

function syncCoverModeFields() {
  qsa("[data-cover-mode]").forEach((select) => {
    const form = select.closest("form");
    const coverSelect = form?.elements.coverWorkId;
    if (!coverSelect) return;
    const isRandom = select.value !== "selected";
    coverSelect.disabled = isRandom;
    if (isRandom) coverSelect.value = "";
  });
}

function updatePosterPreview(form) {
  const preview = qs("[data-poster-preview]", form);
  if (preview.src.startsWith("blob:")) URL.revokeObjectURL(preview.src);
  const file = qs('[data-upload-field="posterUrl"]', form).files[0];
  const src = file ? URL.createObjectURL(file) : form.elements.posterUrl.value;
  if (src) preview.src = src;
  else preview.removeAttribute("src");
  preview.hidden = !src;
  qs("[data-clear-poster]", form).hidden = !src;
  qs("[data-pick-poster]", form).textContent = src ? "更換海報" : "選擇海報";
}

function setupPosterEditor() {
  const form = qs("[data-about-editor]");
  const file = qs('[data-upload-field="posterUrl"]', form);
  const link = qs("[data-poster-link]", form);
  qs("[data-pick-poster]", form).addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    if (file.files.length) link.value = "";
    updatePosterPreview(form);
  });
  link.addEventListener("input", () => {
    file.value = "";
    form.elements.posterUrl.value = link.value.trim();
  });
  link.addEventListener("change", () => updatePosterPreview(form));
  qs("[data-clear-poster]", form).addEventListener("click", () => {
    file.value = "";
    link.value = "";
    form.elements.posterUrl.value = "";
    updatePosterPreview(form);
  });
}

function setupEvents() {
  if (eventsReady) return;
  eventsReady = true;
  setupPosterEditor();
  qsa("[data-admin-group-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const group = button.closest("[data-admin-group]");
      const isOpen = group.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(isOpen));
    });
  });
  qsa("[data-tab]").forEach((tab) => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));
  qs("[data-refresh]").addEventListener("click", loadAll);
  qs("[data-seed]").addEventListener("click", async () => {
    setStatus("正在初始化預設內容...");
    await api.seedDefaults();
    setStatus("預設內容已寫入 Firestore。");
    await loadAll();
  });
  qs("[data-export]").addEventListener("click", exportInquiries);

  qsa("[data-form]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      setFormBusy(form, true);
      try {
        const id = form.dataset.form;
        const data = await uploadFormFiles(form, formToObject(form));
        const payload = id === "site" ? parseSitePayload(form, data) : id === "inquiryForm" ? parseOptionsPayload(data) : id === "workSettings" ? parseWorkSettingsPayload(form, data) : id === "home" ? parseHomePayload(data) : data;
        await saveSiteContent(id, payload);
      } catch (error) {
        setStatus(`儲存失敗：${errorMessage(error)}`);
      } finally {
        setFormBusy(form, false);
      }
    });
  });

  qsa("[data-collection-form]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      setFormBusy(form, true);
      const isServiceForm = form.dataset.collectionForm === "services" || form.dataset.collectionForm === "extendedServices";
      try {
        if (isServiceForm) syncServiceStores(form);
        setStatus("正在儲存服務內容...");
        const data = await uploadFormFiles(form, formToObject(form));
        await saveCollection(form.dataset.collectionForm, data, form);
        fillForm(form, collectionDefaults(form.dataset.collectionForm));
        if (form.dataset.collectionForm === "articles") renderArticleEditor(form, collectionDefaults("articles").blocks);
        if (form.dataset.collectionForm === "services" || form.dataset.collectionForm === "extendedServices") renderServiceEditor(form, collectionDefaults(form.dataset.collectionForm));
      } catch (error) {
        setStatus(`儲存失敗：${errorMessage(error)}`);
      } finally {
        setFormBusy(form, false);
      }
    });
  });

  qsa("[data-new]").forEach((button) => {
    button.addEventListener("click", () => {
      fillForm(qs(`[data-collection-form="${button.dataset.new}"]`), collectionDefaults(button.dataset.new));
      if (button.dataset.new === "articles") renderArticleEditor(qs('[data-collection-form="articles"]'), collectionDefaults("articles").blocks);
      if (button.dataset.new === "services" || button.dataset.new === "extendedServices") renderServiceEditor(qs(`[data-collection-form="${button.dataset.new}"]`), collectionDefaults(button.dataset.new));
      syncCoverModeFields();
    });
  });

  qsa("[data-cover-mode]").forEach((select) => {
    select.addEventListener("change", syncCoverModeFields);
  });

  document.addEventListener("click", async (event) => {
    const addShowcase = event.target.closest("[data-add-showcase]");
    const removeShowcase = event.target.closest("[data-remove-showcase]");
    const edit = event.target.closest("[data-edit]");
    const remove = event.target.closest("[data-delete]");
    const saveInquiry = event.target.closest("[data-save-inquiry]");
    const addArticleBlock = event.target.closest("[data-add-article-block]");
    const removeArticleBlock = event.target.closest("[data-article-remove]");
    const moveArticleBlock = event.target.closest("[data-article-move]");
    const addServiceBlock = event.target.closest("[data-add-service-block]");
    const removeServiceBlock = event.target.closest("[data-service-remove]");
    const moveServiceBlock = event.target.closest("[data-service-move]");
    const serviceMode = event.target.closest("button[data-service-editor-mode]");
    const serviceCommand = event.target.closest("[data-service-command]");
    const addInquiryField = event.target.closest("[data-add-inquiry-field]");
    const removeInquiryField = event.target.closest("[data-inquiry-field-remove]");
    const moveInquiryField = event.target.closest("[data-inquiry-field-move]");
    const addNavItem = event.target.closest("[data-add-nav-item]");
    const removeNavItem = event.target.closest("[data-nav-item-remove]");
    const moveNavItem = event.target.closest("[data-nav-item-move]");
    const addQuickLink = event.target.closest("[data-add-quick-link]");
    const removeQuickLink = event.target.closest("[data-quick-link-remove]");
    const moveQuickLink = event.target.closest("[data-quick-link-move]");
    const addAboutRow = event.target.closest("[data-about-add]");
    const removeAboutRow = event.target.closest("[data-about-remove]");
    const moveAboutRow = event.target.closest("[data-about-move]");
    const addAboutBlock = event.target.closest("[data-about-add-block]");
    const removeAboutBlock = event.target.closest("[data-about-article-remove]");
    const moveAboutBlock = event.target.closest("[data-about-article-move]");
    try {
      if (serviceCommand) {
        event.preventDefault();
        document.execCommand(serviceCommand.dataset.serviceCommand, false);
        serviceCommand.closest("form")?.querySelector("[data-service-rich-text]")?.focus();
        return;
      }
      if (serviceMode) {
        event.preventDefault();
        setServiceEditorMode(serviceMode.closest("form"), serviceMode.dataset.serviceEditorMode);
        return;
      }
      if (addServiceBlock) {
        event.preventDefault();
        const form = addServiceBlock.closest("form");
        const blocks = readServiceBlocks(form);
        blocks.push(newArticleBlock(addServiceBlock.dataset.addServiceBlock));
        renderServiceBlockEditor(form, blocks);
        return;
      }
      if (removeServiceBlock) {
        event.preventDefault();
        const form = removeServiceBlock.closest("form");
        const index = Number(removeServiceBlock.dataset.serviceRemove);
        const blocks = readServiceBlocks(form).filter((_, itemIndex) => itemIndex !== index);
        renderServiceBlockEditor(form, blocks);
        return;
      }
      if (moveServiceBlock) {
        event.preventDefault();
        const form = moveServiceBlock.closest("form");
        const index = Number(moveServiceBlock.dataset.serviceMove);
        const nextIndex = index + Number(moveServiceBlock.dataset.dir);
        const blocks = readServiceBlocks(form);
        if (nextIndex < 0 || nextIndex >= blocks.length) return;
        [blocks[index], blocks[nextIndex]] = [blocks[nextIndex], blocks[index]];
        renderServiceBlockEditor(form, blocks);
        return;
      }
      if (addAboutRow) {
        const form = addAboutRow.closest("form");
        const collection = addAboutRow.dataset.aboutAdd === "showcase" ? "showcase" : `${addAboutRow.dataset.aboutAdd}s`;
        const rows = readAboutCollection(form, collection);
        rows.push(newAboutRow(addAboutRow.dataset.aboutAdd));
        renderAboutCollection(form, collection, rows);
        return;
      }
      if (removeAboutRow) {
        const form = removeAboutRow.closest("form");
        const collection = aboutCollectionFromElement(removeAboutRow);
        const index = Number(removeAboutRow.dataset.aboutRemove);
        const rows = readAboutCollection(form, collection).filter((_, itemIndex) => itemIndex !== index);
        renderAboutCollection(form, collection, rows);
        return;
      }
      if (moveAboutRow) {
        const form = moveAboutRow.closest("form");
        const collection = aboutCollectionFromElement(moveAboutRow);
        const index = Number(moveAboutRow.dataset.aboutMove);
        const nextIndex = index + Number(moveAboutRow.dataset.dir);
        const rows = readAboutCollection(form, collection);
        if (nextIndex < 0 || nextIndex >= rows.length) return;
        [rows[index], rows[nextIndex]] = [rows[nextIndex], rows[index]];
        rows.forEach((item, itemIndex) => item.sort = itemIndex + 1);
        renderAboutCollection(form, collection, rows);
        return;
      }
      if (addAboutBlock) {
        const form = addAboutBlock.closest("form");
        const blocks = readAboutArticleBlocks(form);
        blocks.push(newArticleBlock(addAboutBlock.dataset.aboutAddBlock));
        renderAboutArticleEditor(form, blocks);
        return;
      }
      if (removeAboutBlock) {
        const form = removeAboutBlock.closest("form");
        const index = Number(removeAboutBlock.dataset.aboutArticleRemove);
        const blocks = readAboutArticleBlocks(form).filter((_, itemIndex) => itemIndex !== index);
        renderAboutArticleEditor(form, blocks);
        return;
      }
      if (moveAboutBlock) {
        const form = moveAboutBlock.closest("form");
        const index = Number(moveAboutBlock.dataset.aboutArticleMove);
        const nextIndex = index + Number(moveAboutBlock.dataset.dir);
        const blocks = readAboutArticleBlocks(form);
        if (nextIndex < 0 || nextIndex >= blocks.length) return;
        [blocks[index], blocks[nextIndex]] = [blocks[nextIndex], blocks[index]];
        renderAboutArticleEditor(form, blocks);
        return;
      }
      if (addQuickLink) {
        const form = addQuickLink.closest("form");
        const items = readQuickLinks(form, formToObject(form));
        items.push(newQuickLink());
        renderQuickLinkEditor(form, items);
        return;
      }
      if (removeQuickLink) {
        const form = removeQuickLink.closest("form");
        const index = Number(removeQuickLink.dataset.quickLinkRemove);
        const items = readQuickLinks(form, formToObject(form)).filter((_, itemIndex) => itemIndex !== index);
        renderQuickLinkEditor(form, items);
        return;
      }
      if (moveQuickLink) {
        const form = moveQuickLink.closest("form");
        const index = Number(moveQuickLink.dataset.quickLinkMove);
        const nextIndex = index + Number(moveQuickLink.dataset.dir);
        const items = readQuickLinks(form, formToObject(form));
        if (nextIndex < 0 || nextIndex >= items.length) return;
        [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
        items.forEach((item, itemIndex) => item.sort = itemIndex + 1);
        renderQuickLinkEditor(form, items);
        return;
      }
      if (addNavItem) {
        const form = addNavItem.closest("form");
        const items = readNavItems(form);
        items.push(newNavItem());
        renderNavEditor(form, items);
        return;
      }
      if (removeNavItem) {
        const form = removeNavItem.closest("form");
        const index = Number(removeNavItem.dataset.navItemRemove);
        const items = readNavItems(form).filter((_, itemIndex) => itemIndex !== index);
        renderNavEditor(form, items);
        return;
      }
      if (moveNavItem) {
        const form = moveNavItem.closest("form");
        const index = Number(moveNavItem.dataset.navItemMove);
        const nextIndex = index + Number(moveNavItem.dataset.dir);
        const items = readNavItems(form);
        if (nextIndex < 0 || nextIndex >= items.length) return;
        [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
        items.forEach((item, itemIndex) => item.sort = itemIndex + 1);
        renderNavEditor(form, items);
        return;
      }
      if (addInquiryField) {
        const form = addInquiryField.closest("form");
        const fields = readInquiryFields(form);
        fields.push(newInquiryField());
        renderInquiryFieldEditor(form, fields);
        return;
      }
      if (removeInquiryField) {
        const form = removeInquiryField.closest("form");
        const index = Number(removeInquiryField.dataset.inquiryFieldRemove);
        const fields = readInquiryFields(form).filter((_, itemIndex) => itemIndex !== index);
        renderInquiryFieldEditor(form, fields);
        return;
      }
      if (moveInquiryField) {
        const form = moveInquiryField.closest("form");
        const index = Number(moveInquiryField.dataset.inquiryFieldMove);
        const nextIndex = index + Number(moveInquiryField.dataset.dir);
        const fields = readInquiryFields(form);
        if (nextIndex < 0 || nextIndex >= fields.length) return;
        [fields[index], fields[nextIndex]] = [fields[nextIndex], fields[index]];
        fields.forEach((field, itemIndex) => field.sort = itemIndex + 1);
        renderInquiryFieldEditor(form, fields);
        return;
      }
      if (addArticleBlock) {
        const form = addArticleBlock.closest("form");
        const blocks = readArticleBlocks(form);
        blocks.push(newArticleBlock(addArticleBlock.dataset.addArticleBlock));
        renderArticleEditor(form, blocks);
        return;
      }
      if (removeArticleBlock) {
        const form = removeArticleBlock.closest("form");
        const index = Number(removeArticleBlock.dataset.articleRemove);
        const blocks = readArticleBlocks(form).filter((_, itemIndex) => itemIndex !== index);
        renderArticleEditor(form, blocks);
        return;
      }
      if (moveArticleBlock) {
        const form = moveArticleBlock.closest("form");
        const index = Number(moveArticleBlock.dataset.articleMove);
        const nextIndex = index + Number(moveArticleBlock.dataset.dir);
        const blocks = readArticleBlocks(form);
        if (nextIndex < 0 || nextIndex >= blocks.length) return;
        [blocks[index], blocks[nextIndex]] = [blocks[nextIndex], blocks[index]];
        renderArticleEditor(form, blocks);
        return;
      }
      if (addShowcase) {
        const values = qsa('select[name="showcaseWorkIds"]').map((select) => select.value);
        if (values.length >= 6) {
          setStatus("展示影片最多只能設定 6 支。");
          return;
        }
        state.workSettings.showcaseWorkIds = [...values, ""];
        renderShowcaseEditor();
        return;
      }
      if (removeShowcase) {
        const index = Number(removeShowcase.dataset.removeShowcase);
        state.workSettings.showcaseWorkIds = qsa('select[name="showcaseWorkIds"]').map((select) => select.value).filter((_, itemIndex) => itemIndex !== index);
        renderShowcaseEditor();
        return;
      }
      if (edit) {
        const row = state[edit.dataset.edit].find((item) => item.id === edit.dataset.id);
        const form = qs(`[data-collection-form="${edit.dataset.edit}"]`);
        fillForm(form, row);
        if (edit.dataset.edit === "articles") renderArticleEditor(form, parseArticleBlocks(row.blocks));
        if (edit.dataset.edit === "services" || edit.dataset.edit === "extendedServices") renderServiceEditor(form, row);
        syncCoverModeFields();
        setStatus("已載入資料，可以編輯後儲存。");
      }
      if (remove) {
        if (isRepositoryArticle(remove.dataset.delete, remove.dataset.id)) {
          if (!confirm("要從前台隱藏這篇文章？之後可在後台重新發布。")) return;
          await api.setDoc("articles", remove.dataset.id, { status: "hidden" });
          setStatus("已隱藏文章。");
          await loadAll();
          return;
        }
        if (!confirm("確定要刪除這筆資料？")) return;
        const removingCategory = state.workCategories.find((item) => item.id === remove.dataset.id);
        if (remove.dataset.delete === "workCategories" && state.works.some((item) => item.categoryId === remove.dataset.id || item.category === removingCategory?.title)) {
          setStatus("這個分類底下還有作品，請先移動作品或隱藏分類。");
          return;
        }
        await api.deleteDoc(remove.dataset.delete, remove.dataset.id);
        setStatus("已刪除。");
        await loadAll();
      }
      if (saveInquiry) {
        const id = saveInquiry.dataset.saveInquiry;
        await api.setDoc("inquiries", id, {
          status: qs(`[data-inquiry-status="${id}"]`).value,
          internalNote: qs(`[data-inquiry-note="${id}"]`).value,
        });
        setStatus("詢價狀態已更新。");
        await loadAll();
      }
    } catch (error) {
      setStatus(`操作失敗：${errorMessage(error)}`);
    }
  });

  document.addEventListener("input", (event) => {
    const field = event.target.closest("[data-block-field]");
    if (field) syncArticleStore(field.closest("form"));
    const serviceField = event.target.closest("[data-service-block-field]");
    if (serviceField) syncServiceStores(serviceField.closest("form"));
    const serviceTextArea = event.target.closest("[data-service-textarea]");
    if (serviceTextArea) syncServiceStores(serviceTextArea.closest("form"));
    const serviceCode = event.target.closest("[data-service-code]");
    if (serviceCode) {
      const form = serviceCode.closest("form");
      const store = qs('textarea[name="detailBlocks"]', form);
      if (store) store.value = serviceCode.value;
    }
    const aboutField = event.target.closest("[data-about-field], [data-about-block-field]");
    if (aboutField) syncAboutStores(aboutField.closest("form"));
    const inquiryField = event.target.closest("[data-inquiry-field-prop]");
    if (inquiryField) syncInquiryFieldStore(inquiryField.closest("form"));
    const navItem = event.target.closest("[data-nav-item-prop]");
    if (navItem) syncNavStore(navItem.closest("form"));
    const quickLink = event.target.closest("[data-quick-link-prop], [data-quick-link-color]");
    if (quickLink) syncQuickLinkChange(quickLink);
  });

  document.addEventListener("change", async (event) => {
    const upload = event.target.closest("[data-article-image-upload]");
    const serviceUpload = event.target.closest("[data-service-image-upload]");
    const aboutImageUpload = event.target.closest("[data-about-image-upload]");
    const aboutShowcaseUpload = event.target.closest("[data-about-showcase-upload]");
    const aboutArticleUpload = event.target.closest("[data-about-article-image-upload]");
    const quickIconUpload = event.target.closest("[data-quick-link-icon-upload]");
    const field = event.target.closest("[data-block-field]");
    if (field) syncArticleStore(field.closest("form"));
    const serviceField = event.target.closest("[data-service-block-field]");
    if (serviceField) syncServiceStores(serviceField.closest("form"));
    const aboutField = event.target.closest("[data-about-field], [data-about-block-field]");
    if (aboutField) syncAboutStores(aboutField.closest("form"));
    const navItem = event.target.closest("[data-nav-item-prop]");
    if (navItem) syncNavStore(navItem.closest("form"));
    const quickLink = event.target.closest("[data-quick-link-prop], [data-quick-link-color]");
    if (quickLink) syncQuickLinkChange(quickLink);
    const inquiryField = event.target.closest("[data-inquiry-field-prop]");
    if (inquiryField) syncInquiryFieldStore(inquiryField.closest("form"));
    if (quickIconUpload && quickIconUpload.files && quickIconUpload.files[0]) {
      const form = quickIconUpload.closest("form");
      const row = quickIconUpload.closest("[data-quick-link]");
      try {
        setStatus(`正在上傳 ICON ${quickIconUpload.files[0].name}...`);
        const url = await api.uploadFile(quickIconUpload.files[0], "quick-icons");
        const input = qs('[data-quick-link-prop="iconUrl"]', row);
        if (input) input.value = url;
        syncQuickLinkStore(form);
        setStatus("ICON 已上傳完成，記得按儲存網站設定。");
      } catch (error) {
        setStatus(`ICON 上傳失敗：${errorMessage(error)}`);
      }
      return;
    }
    if (serviceUpload && serviceUpload.files && serviceUpload.files[0]) {
      const form = serviceUpload.closest("form");
      const row = serviceUpload.closest("[data-service-block]");
      try {
        setStatus(`正在上傳服務文章圖片 ${serviceUpload.files[0].name}...`);
        const url = await api.uploadFile(serviceUpload.files[0], "service-articles");
        const input = qs('[data-service-block-field="url"]', row);
        if (input) input.value = url;
        syncServiceStores(form);
        setStatus("服務文章圖片已處理完成，記得按儲存服務。");
      } catch (error) {
        setStatus(`服務文章圖片上傳失敗：${errorMessage(error)}`);
      }
      return;
    }
    if (aboutImageUpload && aboutImageUpload.files && aboutImageUpload.files[0]) {
      const form = aboutImageUpload.closest("form");
      const row = aboutImageUpload.closest("[data-about-image]");
      try {
        setStatus(`正在上傳照片 ${aboutImageUpload.files[0].name}...`);
        const url = await api.uploadFile(aboutImageUpload.files[0], "about");
        const input = qs('[data-about-field="imageUrl"]', row);
        if (input) input.value = url;
        syncAboutStores(form);
        setStatus("照片已上傳完成，記得按儲存關於我們。");
      } catch (error) {
        setStatus(`照片上傳失敗：${errorMessage(error)}`);
      }
      return;
    }
    if (aboutShowcaseUpload && aboutShowcaseUpload.files && aboutShowcaseUpload.files[0]) {
      const form = aboutShowcaseUpload.closest("form");
      const row = aboutShowcaseUpload.closest("[data-about-showcase-item]");
      try {
        setStatus(`正在上傳封面 ${aboutShowcaseUpload.files[0].name}...`);
        const url = await api.uploadFile(aboutShowcaseUpload.files[0], "about-showcase");
        const input = qs('[data-about-field="imageUrl"]', row);
        if (input) input.value = url;
        syncAboutStores(form);
        setStatus("展示封面已上傳完成，記得按儲存關於我們。");
      } catch (error) {
        setStatus(`封面上傳失敗：${errorMessage(error)}`);
      }
      return;
    }
    if (aboutArticleUpload && aboutArticleUpload.files && aboutArticleUpload.files[0]) {
      const form = aboutArticleUpload.closest("form");
      const row = aboutArticleUpload.closest("[data-about-article-block]");
      try {
        setStatus(`正在上傳文章圖片 ${aboutArticleUpload.files[0].name}...`);
        const url = await api.uploadFile(aboutArticleUpload.files[0], "about-article");
        const input = qs('[data-about-block-field="url"]', row);
        if (input) input.value = url;
        syncAboutStores(form);
        setStatus("文章圖片已處理完成，記得按儲存關於我們。");
      } catch (error) {
        setStatus(`文章圖片上傳失敗：${errorMessage(error)}`);
      }
      return;
    }
    if (!upload || !upload.files || !upload.files[0]) return;
    const form = upload.closest("form");
    const row = upload.closest("[data-article-block]");
    try {
      setStatus(`正在處理 ${upload.files[0].name}...`);
      const url = await api.uploadFile(upload.files[0], "articles");
      const input = qs('[data-block-field="url"]', row);
      if (input) input.value = url;
      syncArticleStore(form);
      setStatus("文章圖片已處理完成，記得按儲存文章。");
    } catch (error) {
      setStatus(`上傳失敗：${errorMessage(error)}`);
    }
  });
}

function exportInquiries() {
  if (!adminSession || state.inquiryLoadError) {
    setStatus("請先載入詢價資料再匯出。");
    return;
  }
  const dynamicFields = state.inquiryForm.fields || defaults.inquiryForm.fields;
  const headers = dynamicFields.map((field) => field.id).concat(["status", "internalNote"]);
  const rows = [headers.join(",")].concat(
    state.inquiries.map((item) => headers.map((key) => {
      const value = inquiryValues(item)[key] ?? item[key] ?? "";
      return `"${String(Array.isArray(value) ? value.join("、") : value).replaceAll('"', '""')}"`;
    }).join(",")),
  );
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "starhorizon-inquiries.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function setupAuth() {
  const loginPanel = qs("[data-login-panel]");
  const adminLayout = qs("[data-admin-layout]");
  const tabs = qs("[data-admin-tabs]");
  const logout = qs("[data-logout]");
  const loginForm = qs("[data-login-form]");
  const loginStatus = qs("[data-login-status]");

  if (!window.firebase || !window.firebase.auth) {
    loginStatus.textContent = "Firebase 尚未載入，請從 Firebase Hosting 網址開啟後台。";
    return;
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = formToObject(loginForm);
    loginStatus.textContent = "登入中...";
    try {
      await window.firebase.auth().signInWithEmailAndPassword(data.email, data.password);
    } catch (error) {
      loginStatus.textContent = `登入失敗：${error.message}`;
    }
  });

  logout.addEventListener("click", () => window.firebase.auth().signOut());

  let authChange = 0;
  window.firebase.auth().onAuthStateChanged(async (user) => {
    const revision = ++authChange;
    adminSession = null;
    state.inquiries = [];
    state.inquiryLoadError = false;
    qs('[data-list="inquiries"]').replaceChildren();
    qs("[data-count-inquiries]").textContent = "0";
    qs("[data-news-editor]").removeAttribute("src");

    document.body.classList.remove("is-authenticated");
    adminLayout.classList.add("is-login");
    loginPanel.classList.remove("hidden");
    tabs.classList.add("hidden");
    logout.classList.toggle("hidden", !user);
    qsa("[data-panel]").forEach((panel) => panel.classList.add("hidden"));
    if (!user) return;

    loginStatus.textContent = "正在確認管理員權限…";
    try {
      const token = await user.getIdTokenResult();
      if (revision !== authChange) return;
      if (token.claims.admin !== true) {
        loginStatus.textContent = "此帳號未獲授權使用後台。請聯絡管理員，或登出後換帳號登入。";
        return;
      }

      adminSession = {};
      setupEvents();
      document.body.classList.add("is-authenticated");
      adminLayout.classList.remove("is-login");
      loginPanel.classList.add("hidden");
      tabs.classList.remove("hidden");
      qs('[data-panel="dashboard"]').classList.remove("hidden");
      loginStatus.textContent = "";
      await loadAll();
    } catch (error) {
      if (revision !== authChange) return;
      const message = `後台載入失敗：${errorMessage(error)}`;
      if (adminSession) setStatus(message);
      else loginStatus.textContent = message;
    }
  });
}

document.addEventListener("DOMContentLoaded", setupAuth);
