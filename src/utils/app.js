/* Main bootstrapper: mount background, parse dataset, render in chunks,
   then attach navigation, search, persistence, and reading controls. */
(function () {
    const STORAGE = {
        bookmarks: "quran-reader-bookmarks",
        collapsed: "quran-reader-collapsed-surahs",
        lastRead: "quran-reader-last-read",
        notes: "quran-reader-notes",
        readingMode: "quran-reader-reading-mode",
        theme: "quran-reader-theme"
    };

    const root = document.getElementById("quran");
    const loader = document.getElementById("loader");
    const loaderText = document.getElementById("loaderText");
    const heroRef = document.getElementById("heroRef");
    const heroVerse = document.getElementById("heroVerse");
    const heroMeta = document.getElementById("heroMeta");
    const surahList = document.getElementById("surahList");
    const bookmarkList = document.getElementById("bookmarkList");
    const backgroundMount = document.getElementById("backgroundMount");
    const drawer = document.getElementById("surahIndex");
    const searchPanel = document.getElementById("searchPanel");
    const drawerScrim = document.getElementById("drawerScrim");
    const openBtn = document.getElementById("openIndex");
    const closeBtn = document.getElementById("closeIndex");
    const openSearchBtn = document.getElementById("openSearch");
    const closeSearchBtn = document.getElementById("closeSearch");
    const toggleThemeBtn = document.getElementById("toggleTheme");
    const toggleReadingBtn = document.getElementById("toggleReading");
    const focusBtn = document.getElementById("toggleFocus");
    const tocGrid = document.getElementById("tocGrid");
    const sidebarList = document.getElementById("sidebarList");
    const searchInput = document.getElementById("searchInput");
    const searchResults = document.getElementById("searchResults");
    const searchStatus = document.getElementById("searchStatus");
    const continueBanner = document.getElementById("continueBanner");
    const continueLabel = document.getElementById("continueLabel");
    const continueBtn = document.getElementById("continueBtn");
    const dismissContinueBtn = document.getElementById("dismissContinue");
    const backToTopBtn = document.getElementById("backToTop");
    const sidebarBackTopBtn = document.getElementById("sidebarBackTop");
    const headerProgress = document.querySelector("#headerProgress > span");
    const scrollRailProgress = document.querySelector("#scrollRail > span");
    const currentSurahEl = document.getElementById("currentSurah");
    const currentNumEl = currentSurahEl?.querySelector(".current-num");
    const currentNameEl = currentSurahEl?.querySelector(".current-name");
    const themeColorMeta = document.getElementById("themeColor");

    const sidebarLinkByNum = new Map();
    const verseById = new Map();
    const verseMetaById = new Map();
    const focusRatios = new Map();
    const searchMatches = new Set();

    const bookmarkStore = loadJSON(STORAGE.bookmarks, {});
    const noteStore = loadJSON(STORAGE.notes, {});
    const collapsedSurahs = new Set(loadJSON(STORAGE.collapsed, []));

    let metaLookup = {};
    let parsedEntries = [];
    let revealObserver;
    let focusObserver;
    let focusedVerse = null;
    let activeSidebarLink = null;
    let lastReadSaveTimer = 0;
    let currentSpeech = null;
    let searchDebounce = 0;
    let toastTimer = 0;
    let toastEl = null;

    function loadJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (error) {
            console.warn(`Unable to read storage key ${key}`, error);
            return fallback;
        }
    }

    function saveJSON(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function setLoaderStatus(message) {
        if (loaderText) loaderText.textContent = message;
    }

    function announce(message) {
        if (!message) return;
        if (!toastEl) {
            toastEl = document.createElement("div");
            toastEl.className = "toast";
            document.body.appendChild(toastEl);
        }

        toastEl.textContent = message;
        toastEl.classList.add("is-visible");

        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
            toastEl?.classList.remove("is-visible");
        }, 1800);
    }

    function preferredTheme() {
        const stored = localStorage.getItem(STORAGE.theme);
        if (stored === "day" || stored === "night") return stored;
        const hour = new Date().getHours();
        return hour >= 6 && hour < 18 ? "day" : "night";
    }

    function applyTheme(theme, persist) {
        document.body.dataset.theme = theme;
        toggleThemeBtn?.setAttribute("aria-pressed", String(theme === "day"));
        toggleThemeBtn?.setAttribute("title", theme === "day" ? "Switch to night manuscript theme" : "Switch to daylight parchment theme");
        if (themeColorMeta) {
            themeColorMeta.content = theme === "day" ? "#efe3bf" : "#0A0618";
        }
        if (persist) {
            localStorage.setItem(STORAGE.theme, theme);
        }
    }

    function toggleTheme() {
        applyTheme(document.body.dataset.theme === "day" ? "night" : "day", true);
    }

    function applyReadingMode(enabled, persist) {
        document.body.classList.toggle("reading-mode", enabled);
        toggleReadingBtn?.setAttribute("aria-pressed", String(enabled));
        toggleReadingBtn?.setAttribute("title", enabled ? "Switch to manuscript mode" : "Switch to reading mode");
        if (persist) {
            localStorage.setItem(STORAGE.readingMode, JSON.stringify(enabled));
        }
    }

    function toggleReadingMode() {
        applyReadingMode(!document.body.classList.contains("reading-mode"), true);
    }

    function parseDataset(raw) {
        const surahs = new Map();
        const lines = raw.split(/\r?\n/);
        let totalVerses = 0;
        let firstVerse = null;

        for (const line of lines) {
            const match = line.match(/^\s*(\d+)\s*\|\s*(\d+)\s*\|(.*)$/);
            if (!match) continue;

            const surah = Number(match[1]);
            const ayah = Number(match[2]);
            let text = match[3];
            if (text.startsWith(" ")) text = text.slice(1);

            const verse = { s: surah, a: ayah, t: text };
            if (!surahs.has(surah)) surahs.set(surah, []);
            surahs.get(surah).push(verse);

            totalVerses += 1;
            if (!firstVerse) firstVerse = verse;
        }

        return { surahs, totalVerses, firstVerse };
    }

    function validateDataset(entries, totalVerses) {
        if (!entries.length) {
            throw new Error("No verse records were found in the dataset.");
        }

        if (entries.length !== 114) {
            throw new Error(`Expected 114 surahs, found ${entries.length}.`);
        }

        if (totalVerses !== 6236) {
            console.warn(`Expected 6236 verses; found ${totalVerses}.`);
        }

        entries.forEach(([surah, verses]) => {
            verses.forEach((verse, index) => {
                if (verse.a !== index + 1) {
                    throw new Error(`Ayah ordering is broken in surah ${surah}.`);
                }
            });
        });
    }

    function mountBackground() {
        if (backgroundMount && !backgroundMount.childElementCount && typeof window.BackgroundLayer === "function") {
            backgroundMount.appendChild(window.BackgroundLayer());
        }
    }

    function setHero(firstVerse, totalSurahs, totalVerses) {
        if (!firstVerse) return;
        heroRef.textContent = `${firstVerse.s}:${firstVerse.a}`;
        heroVerse.replaceChildren(window.renderVerseText(firstVerse.t));
        heroMeta.textContent = `Sahih International · ${totalSurahs} Surahs · ${totalVerses} Verses`;
    }

    function styleSurah(section, surahNumber, verseCount) {
        const shift = ((surahNumber % 9) - 4) * 4;
        const orbitX = 14 + ((surahNumber * 9) % 68);
        const orbitY = 10 + ((surahNumber * 11) % 54);
        const halo = Math.min(0.18, 0.08 + (verseCount % 11) * 0.008);

        section.style.setProperty("--surah-shift", `${shift}deg`);
        section.style.setProperty("--surah-orbit-x", `${orbitX}%`);
        section.style.setProperty("--surah-orbit-y", `${orbitY}%`);
        section.style.setProperty("--surah-halo-alpha", halo.toFixed(3));
    }

    function buildSidebar(entries) {
        if (!sidebarList) return;
        const fragment = document.createDocumentFragment();

        for (const [surahNumber, verses] of entries) {
            const meta = metaLookup[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
            const li = document.createElement("li");
            const a = document.createElement("a");
            a.className = "sidebar-link";
            a.href = `#surah-${surahNumber}`;
            a.dataset.surah = String(surahNumber);

            const num = document.createElement("span");
            num.className = "num";
            num.textContent = String(surahNumber).padStart(3, "0");

            const name = document.createElement("span");
            name.className = "name";
            name.textContent = meta.name;

            const count = document.createElement("span");
            count.className = "count";
            count.textContent = String(verses.length);

            a.append(num, name, count);
            li.appendChild(a);
            fragment.appendChild(li);
            sidebarLinkByNum.set(surahNumber, a);
        }

        sidebarList.replaceChildren(fragment);
    }

    function setActiveSidebar(surahNumber) {
        const next = surahNumber ? sidebarLinkByNum.get(surahNumber) || null : null;
        if (next === activeSidebarLink) return;

        if (activeSidebarLink) activeSidebarLink.classList.remove("is-active");
        activeSidebarLink = next;
        if (!next) return;

        next.classList.add("is-active");

        if (!sidebarList) return;
        const linkRect = next.getBoundingClientRect();
        const listRect = sidebarList.getBoundingClientRect();
        if (linkRect.top < listRect.top + 24 || linkRect.bottom > listRect.bottom - 24) {
            const offset = next.offsetTop - sidebarList.clientHeight / 2 + next.clientHeight / 2;
            sidebarList.scrollTo({ top: Math.max(0, offset), behavior: "smooth" });
        }
    }

    function buildTOC(entries) {
        if (!tocGrid) return;
        const fragment = document.createDocumentFragment();

        for (const [surahNumber, verses] of entries) {
            const meta = metaLookup[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
            const li = document.createElement("li");
            const a = document.createElement("a");
            a.className = "toc-link";
            a.href = `#surah-${surahNumber}`;

            const num = document.createElement("span");
            num.className = "num";
            num.textContent = String(surahNumber).padStart(3, "0");

            const name = document.createElement("span");
            name.className = "name";
            name.textContent = meta.name;

            const metaSpan = document.createElement("span");
            metaSpan.className = "meta";
            metaSpan.textContent = `${verses.length}`;

            a.append(num, name, metaSpan);
            li.appendChild(a);
            fragment.appendChild(li);
        }

        tocGrid.replaceChildren(fragment);
    }

    function buildIndex(entries) {
        if (!surahList) return;
        const fragment = document.createDocumentFragment();

        for (const [surahNumber, verses] of entries) {
            const meta = metaLookup[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
            const item = document.createElement("li");
            item.dataset.target = `surah-${surahNumber}`;

            const number = document.createElement("span");
            number.className = "num";
            number.textContent = String(surahNumber).padStart(3, "0");

            const name = document.createElement("span");
            name.className = "name";
            name.textContent = meta.name;

            const meaning = document.createElement("span");
            meaning.className = "meaning";
            meaning.textContent = meta.meaning || "";

            const count = document.createElement("span");
            count.className = "count";
            count.textContent = String(verses.length);

            item.append(number, name, meaning, count);
            item.addEventListener("click", () => {
                scrollToTarget(`surah-${surahNumber}`);
                closePanels();
            });

            fragment.appendChild(item);
        }

        surahList.replaceChildren(fragment);
    }

    function renderBookmarks() {
        if (!bookmarkList) return;
        bookmarkList.innerHTML = "";

        const items = Object.values(bookmarkStore).sort((left, right) => right.ts - left.ts);
        if (!items.length) {
            const empty = document.createElement("li");
            empty.className = "bookmark-empty";
            empty.textContent = "No bookmarks yet.";
            bookmarkList.appendChild(empty);
            return;
        }

        items.forEach((item) => {
            const li = document.createElement("li");
            li.className = "bookmark-item";
            const button = document.createElement("button");
            button.type = "button";
            button.className = "bookmark-jump";
            button.dataset.target = item.id;

            const label = document.createElement("span");
            label.className = "bookmark-label";
            label.textContent = item.label;

            const meta = document.createElement("span");
            meta.className = "bookmark-meta";
            meta.textContent = item.meta;

            button.append(label, meta);
            button.addEventListener("click", () => {
                scrollToTarget(item.id);
                closePanels();
            });

            li.appendChild(button);
            bookmarkList.appendChild(li);
        });
    }

    function createSurahSection(surahNumber, verses, meta) {
        const section = document.createElement("section");
        section.className = "surah";
        section.id = `surah-${surahNumber}`;
        section.dataset.surah = String(surahNumber);
        section.setAttribute("aria-labelledby", `surah-title-${surahNumber}`);

        styleSurah(section, surahNumber, verses.length);
        section.appendChild(window.SurahHeader(meta, verses.length));

        const body = document.createElement("div");
        body.className = "surah-body";
        body.id = `surah-body-${surahNumber}`;

        verses.forEach((verse) => {
            const node = window.VerseBlock(verse.s, verse.a, verse.t);
            verseById.set(node.id, node);
            verseMetaById.set(node.id, {
                id: node.id,
                ref: `${verse.s}:${verse.a}`,
                surah: verse.s,
                ayah: verse.a,
                text: verse.t,
                search: `${verse.s}:${verse.a} ${meta.name} ${meta.meaning} ${verse.t}`.toLowerCase()
            });
            body.appendChild(node);
        });

        body.appendChild(window.DividerSymbol("❖", "divider surah-close"));
        section.appendChild(body);

        if (collapsedSurahs.has(String(surahNumber))) {
            section.classList.add("is-collapsed");
        }

        return section;
    }

    function syncFocusedVerse() {
        let nextFocused = null;
        let bestRatio = 0;

        focusRatios.forEach((ratio, verse) => {
            if (ratio > bestRatio) {
                bestRatio = ratio;
                nextFocused = verse;
            }
        });

        if (focusedVerse && focusedVerse !== nextFocused) {
            focusedVerse.classList.remove("is-focused");
        }

        focusedVerse = nextFocused;

        if (focusedVerse) {
            focusedVerse.classList.add("is-focused");
            scheduleLastReadSave(focusedVerse);
        }
    }

    function initObservers() {
        if (!("IntersectionObserver" in window)) {
            revealObserver = {
                observe(node) { node.classList.add("is-visible"); },
                unobserve() {}
            };
            focusObserver = { observe() {}, unobserve() {} };
            return;
        }

        revealObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-visible");
                revealObserver.unobserve(entry.target);
            });
        }, {
            rootMargin: "200px 0px 200px 0px",
            threshold: 0
        });

        focusObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    focusRatios.set(entry.target, entry.intersectionRatio);
                } else {
                    focusRatios.delete(entry.target);
                }
            });
            syncFocusedVerse();
        }, {
            rootMargin: "-18% 0px -18% 0px",
            threshold: [0.15, 0.4, 0.65, 0.85]
        });
    }

    function registerSection(section) {
        revealObserver.observe(section);
        section.querySelectorAll(".verse").forEach((verse) => {
            revealObserver.observe(verse);
            focusObserver.observe(verse);
        });
    }

    function sweepReveal() {
        const viewportH = window.innerHeight;
        document.querySelectorAll(".surah:not(.is-visible), .verse:not(.is-visible)").forEach((node) => {
            const rect = node.getBoundingClientRect();
            if (rect.bottom >= -viewportH && rect.top <= viewportH * 2) {
                node.classList.add("is-visible");
            }
        });
    }

    function render(entries) {
        return new Promise((resolveRender) => {
            let index = 0;

            function step() {
                const fragment = document.createDocumentFragment();
                const appended = [];
                const nextIndex = Math.min(index + 3, entries.length);

                for (; index < nextIndex; index += 1) {
                    const [surahNumber, verses] = entries[index];
                    const meta = metaLookup[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
                    const section = createSurahSection(surahNumber, verses, meta);
                    fragment.appendChild(section);
                    appended.push(section);
                }

                root.appendChild(fragment);
                appended.forEach(registerSection);
                hydrateRenderedState();
                setLoaderStatus(`Rendering ${index} of ${entries.length} surahs`);

                if (index < entries.length) {
                    requestAnimationFrame(step);
                } else {
                    resolveRender();
                }
            }

            requestAnimationFrame(step);
        });
    }

    function hydrateRenderedState() {
        document.querySelectorAll(".verse").forEach((verse) => {
            const note = noteStore[verse.id];
            const noteInput = verse.querySelector(".verse-note-input");
            if (noteInput && typeof note === "string") {
                noteInput.value = note;
            }
        });

        updateBookmarkButtons();
        updateNoteButtons();
        updateCollapsedButtons();
    }

    function openPanel(panel) {
        if (!panel) return;
        closePanels(panel);
        panel.classList.add("is-open");
        panel.setAttribute("aria-hidden", "false");
        drawerScrim.hidden = false;
        document.body.classList.add("drawer-open");
    }

    function closePanels(except) {
        [drawer, searchPanel].forEach((panel) => {
            if (!panel || panel === except) return;
            panel.classList.remove("is-open");
            panel.setAttribute("aria-hidden", "true");
        });

        if (!except) {
            document.body.classList.remove("drawer-open");
            window.setTimeout(() => {
                if (![drawer, searchPanel].some((panel) => panel?.classList.contains("is-open"))) {
                    drawerScrim.hidden = true;
                }
            }, 260);
        }
    }

    function openDrawer() {
        openPanel(drawer);
    }

    function openSearch() {
        openPanel(searchPanel);
        window.setTimeout(() => searchInput?.focus(), 50);
    }

    function closeAllPanels() {
        closePanels();
    }

    function toggleFocusMode() {
        const isActive = document.body.classList.toggle("focus-mode");
        focusBtn.setAttribute("aria-pressed", String(isActive));
    }

    function setScrollChrome() {
        const sections = Array.from(document.querySelectorAll(".surah"));
        let scheduled = false;

        function update() {
            scheduled = false;

            const doc = document.documentElement;
            const max = doc.scrollHeight - window.innerHeight;
            const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
            const width = `${(pct * 100).toFixed(2)}%`;

            if (headerProgress) headerProgress.style.width = width;
            if (scrollRailProgress) scrollRailProgress.style.height = width;

            if (backToTopBtn) {
                backToTopBtn.classList.toggle("is-visible", window.scrollY > 640);
            }

            if (currentSurahEl && sections.length) {
                const probe = window.innerHeight * 0.3;
                let active = null;
                for (const section of sections) {
                    const rect = section.getBoundingClientRect();
                    if (rect.top <= probe) active = section;
                    else break;
                }
                if (active) {
                    const num = Number(active.id.replace("surah-", ""));
                    const meta = metaLookup[num];
                    if (meta) {
                        currentNumEl.textContent = String(num).padStart(3, "0");
                        currentNameEl.textContent = meta.name;
                        currentSurahEl.classList.add("is-active");
                        setActiveSidebar(num);
                        return;
                    }
                }
                currentSurahEl.classList.remove("is-active");
                setActiveSidebar(null);
            }
        }

        function onScroll() {
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(update);
        }

        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll, { passive: true });
        update();
    }

    function scheduleLastReadSave(verse) {
        const meta = verseMetaById.get(verse.id);
        if (!meta) return;

        window.clearTimeout(lastReadSaveTimer);
        lastReadSaveTimer = window.setTimeout(() => {
            const payload = {
                id: meta.id,
                label: `${metaLookup[meta.surah]?.name || `Surah ${meta.surah}`} · ${meta.ref}`,
                ts: Date.now()
            };
            saveJSON(STORAGE.lastRead, payload);
        }, 500);
    }

    function maybeShowContinueBanner() {
        const lastRead = loadJSON(STORAGE.lastRead, null);
        if (!lastRead || !continueBanner || location.hash) return;
        continueLabel.textContent = `Continue from ${lastRead.label}`;
        continueBanner.hidden = false;
        continueBtn.onclick = () => {
            scrollToTarget(lastRead.id);
            continueBanner.hidden = true;
        };
        dismissContinueBtn.onclick = () => {
            continueBanner.hidden = true;
        };
    }

    function normalizeQuery(value) {
        return String(value || "").trim().toLowerCase();
    }

    function escapeHtml(value) {
        return value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;");
    }

    function escapeRegExp(value) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function clearSearchMatches() {
        searchMatches.forEach((id) => {
            verseById.get(id)?.classList.remove("is-search-match");
        });
        searchMatches.clear();
    }

    function markSearchMatches(results) {
        clearSearchMatches();
        results.slice(0, 120).forEach((result) => {
            const verse = verseById.get(result.id);
            if (!verse) return;
            verse.classList.add("is-search-match");
            searchMatches.add(result.id);
        });
    }

    function highlightSnippet(text, query) {
        const safe = escapeHtml(text);
        if (!query) return safe;
        return safe.replace(new RegExp(escapeRegExp(query), "ig"), (match) => `<mark>${match}</mark>`);
    }

    function executeSearch(query) {
        const normalized = normalizeQuery(query);

        if (!normalized) {
            searchStatus.textContent = "Type to search across all verses.";
            searchResults.innerHTML = "";
            clearSearchMatches();
            return;
        }

        const results = [];
        const isRef = /^\d{1,3}:\d{1,3}$/.test(normalized);

        verseMetaById.forEach((meta) => {
            const match = isRef ? meta.ref === normalized : meta.search.includes(normalized);
            if (match) results.push(meta);
        });

        results.sort((left, right) => {
            if (left.ref === normalized) return -1;
            if (right.ref === normalized) return 1;
            return left.surah - right.surah || left.ayah - right.ayah;
        });

        searchStatus.textContent = `${results.length} result${results.length === 1 ? "" : "s"}`;
        markSearchMatches(results);

        const fragment = document.createDocumentFragment();
        results.slice(0, 200).forEach((result) => {
            const li = document.createElement("li");
            li.className = "result-item";

            const button = document.createElement("button");
            button.type = "button";
            button.className = "result-jump";
            button.dataset.target = result.id;

            const title = document.createElement("span");
            title.className = "result-ref";
            title.textContent = `${metaLookup[result.surah]?.name || `Surah ${result.surah}`} · ${result.ref}`;

            const snippet = document.createElement("span");
            snippet.className = "result-snippet";
            snippet.innerHTML = highlightSnippet(result.text, normalized);

            button.append(title, snippet);
            button.addEventListener("click", () => {
                scrollToTarget(result.id);
                closePanels();
            });

            li.appendChild(button);
            fragment.appendChild(li);
        });

        searchResults.replaceChildren(fragment);
    }

    function scheduleSearch() {
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(() => executeSearch(searchInput.value), 80);
    }

    function scrollToTarget(targetId) {
        if (!targetId) return;

        const node = document.getElementById(targetId);
        if (!node) return;

        const surah = node.closest(".surah");
        if (surah) {
            expandSurah(surah.dataset.surah);
        }

        node.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        history.replaceState(null, "", `#${targetId}`);
        node.classList.add("is-targeted");
        window.setTimeout(() => node.classList.remove("is-targeted"), 1800);
    }

    async function copyText(value) {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(value);
            return true;
        }
        return false;
    }

    async function copyVerse(button) {
        const verse = button.closest(".verse");
        const meta = verseMetaById.get(verse?.id);
        if (!meta) return;
        const url = `${location.origin}${location.pathname}#${meta.id}`;
        const text = `${meta.text}\n\n${metaLookup[meta.surah]?.name || `Surah ${meta.surah}`} ${meta.ref}\n${url}`;
        await copyText(text);
        announce(`Copied ${meta.ref}`);
    }

    async function copyLink(button) {
        const verse = button.closest(".verse");
        const meta = verseMetaById.get(verse?.id);
        if (!meta) return;
        await copyText(`${location.origin}${location.pathname}#${meta.id}`);
        announce(`Linked ${meta.ref}`);
    }

    function bookmarkPayloadForVerse(meta) {
        return {
            id: meta.id,
            label: `${metaLookup[meta.surah]?.name || `Surah ${meta.surah}`} · ${meta.ref}`,
            meta: "Verse bookmark",
            ts: Date.now()
        };
    }

    function bookmarkPayloadForSurah(surah) {
        const meta = metaLookup[surah];
        return {
            id: `surah-${surah}`,
            label: meta?.name || `Surah ${surah}`,
            meta: `Surah ${surah}`,
            ts: Date.now()
        };
    }

    function updateBookmarkButtons() {
        document.querySelectorAll('[data-action="toggle-bookmark"]').forEach((button) => {
            const verse = button.closest(".verse");
            const active = Boolean(verse && bookmarkStore[verse.id]);
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
            const glyph = button.querySelector(".icon-btn-glyph");
            if (glyph) glyph.textContent = active ? "★" : "☆";
        });

        document.querySelectorAll('[data-action="toggle-surah-bookmark"]').forEach((button) => {
            const surahId = button.dataset.surah;
            const active = Boolean(surahId && bookmarkStore[`surah-${surahId}`]);
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
            const glyph = button.querySelector(".icon-btn-glyph");
            if (glyph) glyph.textContent = active ? "★" : "☆";
        });
    }

    function updateNoteButtons() {
        document.querySelectorAll('[data-action="toggle-note"]').forEach((button) => {
            const verse = button.closest(".verse");
            const hasNote = Boolean(verse && noteStore[verse.id]);
            button.classList.toggle("is-active", hasNote);
            button.setAttribute("aria-pressed", String(hasNote));
        });
    }

    function toggleVerseBookmark(button) {
        const verse = button.closest(".verse");
        const meta = verseMetaById.get(verse?.id);
        if (!meta) return;

        if (bookmarkStore[meta.id]) {
            delete bookmarkStore[meta.id];
            announce(`Removed ${meta.ref}`);
        } else {
            bookmarkStore[meta.id] = bookmarkPayloadForVerse(meta);
            announce(`Bookmarked ${meta.ref}`);
        }

        saveJSON(STORAGE.bookmarks, bookmarkStore);
        renderBookmarks();
        updateBookmarkButtons();
    }

    function toggleSurahBookmark(button) {
        const surah = Number(button.dataset.surah);
        const id = `surah-${surah}`;

        if (bookmarkStore[id]) {
            delete bookmarkStore[id];
            announce(`Removed Surah ${surah}`);
        } else {
            bookmarkStore[id] = bookmarkPayloadForSurah(surah);
            announce(`Bookmarked Surah ${surah}`);
        }

        saveJSON(STORAGE.bookmarks, bookmarkStore);
        renderBookmarks();
        updateBookmarkButtons();
    }

    function updateCollapsedButtons() {
        document.querySelectorAll('[data-action="toggle-surah-collapse"]').forEach((button) => {
            const surah = button.dataset.surah;
            const collapsed = document.getElementById(`surah-${surah}`)?.classList.contains("is-collapsed");
            button.setAttribute("aria-pressed", String(Boolean(collapsed)));
            button.setAttribute("title", collapsed ? `Expand Surah ${surah}` : `Collapse Surah ${surah}`);
            const glyph = button.querySelector(".icon-btn-glyph");
            if (glyph) glyph.textContent = collapsed ? "+" : "−";
        });
    }

    function expandSurah(surahId) {
        const section = document.getElementById(`surah-${surahId}`);
        if (!section || !section.classList.contains("is-collapsed")) return;
        section.classList.remove("is-collapsed");
        collapsedSurahs.delete(String(surahId));
        saveJSON(STORAGE.collapsed, Array.from(collapsedSurahs));
        updateCollapsedButtons();
    }

    function toggleSurahCollapse(button) {
        const surahId = button.dataset.surah;
        const section = document.getElementById(`surah-${surahId}`);
        if (!section) return;
        const collapsed = section.classList.toggle("is-collapsed");
        if (collapsed) collapsedSurahs.add(String(surahId));
        else collapsedSurahs.delete(String(surahId));
        saveJSON(STORAGE.collapsed, Array.from(collapsedSurahs));
        updateCollapsedButtons();
    }

    function toggleNote(button) {
        const verse = button.closest(".verse");
        const panel = verse?.querySelector(".verse-note-panel");
        if (!panel) return;
        panel.hidden = !panel.hidden;
        if (!panel.hidden) {
            panel.querySelector(".verse-note-input")?.focus();
        }
    }

    function saveNote(button) {
        const verse = button.closest(".verse");
        const input = verse?.querySelector(".verse-note-input");
        if (!verse || !input) return;
        const value = input.value.trim();
        if (value) noteStore[verse.id] = value;
        else delete noteStore[verse.id];
        saveJSON(STORAGE.notes, noteStore);
        updateNoteButtons();
        announce(value ? "Note saved" : "Note cleared");
    }

    function clearNote(button) {
        const verse = button.closest(".verse");
        const input = verse?.querySelector(".verse-note-input");
        if (!verse || !input) return;
        input.value = "";
        delete noteStore[verse.id];
        saveJSON(STORAGE.notes, noteStore);
        updateNoteButtons();
        announce("Note cleared");
    }

    function speakVerse(button) {
        const verse = button.closest(".verse");
        const meta = verseMetaById.get(verse?.id);
        if (!meta || !("speechSynthesis" in window)) {
            announce("Audio reading is unavailable");
            return;
        }

        if (currentSpeech) {
            speechSynthesis.cancel();
            currentSpeech = null;
            if (button.dataset.speaking === "true") {
                button.dataset.speaking = "false";
                announce("Audio stopped");
                return;
            }
        }

        const utterance = new SpeechSynthesisUtterance(meta.text);
        utterance.rate = 0.92;
        utterance.onend = () => {
            currentSpeech = null;
            button.dataset.speaking = "false";
        };
        currentSpeech = utterance;
        button.dataset.speaking = "true";
        speechSynthesis.speak(utterance);
        announce(`Reading ${meta.ref}`);
    }

    function handleRootClick(event) {
        const actionEl = event.target.closest("[data-action]");
        if (!actionEl) return;

        switch (actionEl.dataset.action) {
            case "copy-verse":
                copyVerse(actionEl);
                break;
            case "copy-link":
                copyLink(actionEl);
                break;
            case "toggle-bookmark":
                toggleVerseBookmark(actionEl);
                break;
            case "toggle-surah-bookmark":
                toggleSurahBookmark(actionEl);
                break;
            case "toggle-surah-collapse":
                toggleSurahCollapse(actionEl);
                break;
            case "toggle-note":
                toggleNote(actionEl);
                break;
            case "save-note":
                saveNote(actionEl);
                break;
            case "clear-note":
                clearNote(actionEl);
                break;
            case "speak-verse":
                speakVerse(actionEl);
                break;
            default:
                break;
        }
    }

    function jumpSurah(direction) {
        const current = focusedVerse?.closest(".surah") || document.querySelector(".surah");
        if (!current) return;
        const currentNum = Number(current.dataset.surah);
        const next = currentNum + direction;
        if (next < 1 || next > 114) return;
        scrollToTarget(`surah-${next}`);
    }

    function registerKeyboardShortcuts() {
        document.addEventListener("keydown", (event) => {
            const isTyping = event.target instanceof HTMLElement && (
                event.target.tagName === "INPUT" ||
                event.target.tagName === "TEXTAREA" ||
                event.target.isContentEditable
            );

            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                openSearch();
                return;
            }

            if ((event.ctrlKey || event.metaKey) && event.key === "/") {
                event.preventDefault();
                toggleTheme();
                return;
            }

            if (event.key === "Escape") {
                closeAllPanels();
                return;
            }

            if (isTyping) return;

            if (event.key === "f" || event.key === "F") {
                toggleFocusMode();
            } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                jumpSurah(1);
            } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                jumpSurah(-1);
            }
        });
    }

    function registerServiceWorker() {
        if (!("serviceWorker" in navigator)) return;
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("sw.js").catch((error) => {
                console.warn("Service worker registration failed", error);
            });
        });
    }

    function restoreHash() {
        const targetId = location.hash.replace(/^#/, "");
        if (!targetId) return;
        window.setTimeout(() => scrollToTarget(targetId), 120);
    }

    openBtn?.addEventListener("click", openDrawer);
    closeBtn?.addEventListener("click", closeAllPanels);
    openSearchBtn?.addEventListener("click", openSearch);
    closeSearchBtn?.addEventListener("click", closeAllPanels);
    drawerScrim?.addEventListener("click", closeAllPanels);
    toggleThemeBtn?.addEventListener("click", toggleTheme);
    toggleReadingBtn?.addEventListener("click", toggleReadingMode);
    focusBtn?.addEventListener("click", toggleFocusMode);
    searchInput?.addEventListener("input", scheduleSearch);
    root?.addEventListener("click", handleRootClick);
    backToTopBtn?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    sidebarBackTopBtn?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

    async function boot() {
        try {
            mountBackground();
            applyTheme(preferredTheme(), false);
            applyReadingMode(loadJSON(STORAGE.readingMode, false), false);
            initObservers();
            registerKeyboardShortcuts();
            registerServiceWorker();
            setLoaderStatus("Loading scripture");

            const response = await fetch("src/data/en.sahih.txt");
            if (!response.ok) {
                throw new Error(`Dataset request failed with status ${response.status}`);
            }

            const raw = await response.text();
            const parsed = parseDataset(raw);
            parsedEntries = Array.from(parsed.surahs.entries()).sort((left, right) => left[0] - right[0]);
            metaLookup = Object.fromEntries(window.SURAH_META.map((meta) => [meta.n, meta]));

            validateDataset(parsedEntries, parsed.totalVerses);
            setHero(parsed.firstVerse, parsedEntries.length, parsed.totalVerses);
            buildIndex(parsedEntries);
            buildTOC(parsedEntries);
            buildSidebar(parsedEntries);
            renderBookmarks();
            await render(parsedEntries);

            setScrollChrome();
            sweepReveal();
            maybeShowContinueBanner();
            restoreHash();

            let sweepScheduled = false;
            window.addEventListener("scroll", () => {
                if (sweepScheduled) return;
                sweepScheduled = true;
                requestAnimationFrame(() => {
                    sweepReveal();
                    sweepScheduled = false;
                });
            }, { passive: true });
            window.addEventListener("resize", sweepReveal, { passive: true });
            window.addEventListener("hashchange", restoreHash);
        } catch (error) {
            console.error(error);
            root.innerHTML = "<p class=\"load-error\">Unable to load the scripture. Please refresh.</p>";
        } finally {
            window.setTimeout(() => {
                loader.classList.add("is-hidden");
            }, 240);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})();
