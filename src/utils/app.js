/* Main bootstrapper: mount background, parse dataset, render in chunks,
   then attach reveal and focus observers. */
(function () {
    const root = document.getElementById("quran");
    const loader = document.getElementById("loader");
    const loaderText = document.getElementById("loaderText");
    const heroRef = document.getElementById("heroRef");
    const heroVerse = document.getElementById("heroVerse");
    const heroMeta = document.getElementById("heroMeta");
    const surahList = document.getElementById("surahList");
    const backgroundMount = document.getElementById("backgroundMount");
    const drawer = document.getElementById("surahIndex");
    const drawerScrim = document.getElementById("drawerScrim");
    const openBtn = document.getElementById("openIndex");
    const closeBtn = document.getElementById("closeIndex");
    const focusBtn = document.getElementById("toggleFocus");
    const tocGrid = document.getElementById("tocGrid");
    const sidebarList = document.getElementById("sidebarList");
    const sidebarLinkByNum = new Map();
    let activeSidebarLink = null;
    const headerProgress = document.querySelector("#headerProgress > span");
    const currentSurahEl = document.getElementById("currentSurah");
    const currentNumEl = currentSurahEl?.querySelector(".current-num");
    const currentNameEl = currentSurahEl?.querySelector(".current-name");

    let revealObserver;
    let focusObserver;
    let focusedVerse = null;
    const focusRatios = new Map();

    function setLoaderStatus(message) {
        if (loaderText) loaderText.textContent = message;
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

    function buildSidebar(entries, metaById) {
        if (!sidebarList) return;
        const fragment = document.createDocumentFragment();

        for (const [surahNumber, verses] of entries) {
            const meta = metaById[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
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
        const next = sidebarLinkByNum.get(surahNumber) || null;
        if (next === activeSidebarLink) return;

        if (activeSidebarLink) activeSidebarLink.classList.remove("is-active");
        activeSidebarLink = next;
        if (!next) return;

        next.classList.add("is-active");

        const list = sidebarList;
        if (!list) return;
        const linkRect = next.getBoundingClientRect();
        const listRect = list.getBoundingClientRect();
        if (linkRect.top < listRect.top + 24 || linkRect.bottom > listRect.bottom - 24) {
            const offset = next.offsetTop - list.clientHeight / 2 + next.clientHeight / 2;
            list.scrollTo({ top: Math.max(0, offset), behavior: "smooth" });
        }
    }

    function buildTOC(entries, metaById) {
        if (!tocGrid) return;
        const fragment = document.createDocumentFragment();

        for (const [surahNumber, verses] of entries) {
            const meta = metaById[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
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

    function initScrollChrome(metaById) {
        if (!headerProgress && !currentSurahEl) return;

        const sections = Array.from(document.querySelectorAll(".surah"));
        let scheduled = false;

        function update() {
            scheduled = false;

            if (headerProgress) {
                const doc = document.documentElement;
                const max = doc.scrollHeight - window.innerHeight;
                const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
                headerProgress.style.width = `${(pct * 100).toFixed(2)}%`;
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
                    const id = active.id.replace("surah-", "");
                    const num = parseInt(id, 10);
                    const meta = metaById[num];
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

    function buildIndex(entries, metaById) {
        const fragment = document.createDocumentFragment();

        for (const [surahNumber, verses] of entries) {
            const meta = metaById[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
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
                document.getElementById(`surah-${surahNumber}`)?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
                closeDrawer();
            });

            fragment.appendChild(item);
        }

        surahList.replaceChildren(fragment);
    }

    function createSurahSection(surahNumber, verses, meta) {
        const section = document.createElement("section");
        section.className = "surah";
        section.id = `surah-${surahNumber}`;

        styleSurah(section, surahNumber, verses.length);
        section.appendChild(window.SurahHeader(meta, verses.length));

        verses.forEach((verse) => {
            section.appendChild(window.VerseBlock(verse.s, verse.a, verse.t));
        });

        section.appendChild(window.DividerSymbol("❖", "divider surah-close"));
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

    function render(entries, metaById) {
        return new Promise((resolveRender) => {
            let index = 0;

            function step() {
                const fragment = document.createDocumentFragment();
                const appended = [];
                const nextIndex = Math.min(index + 3, entries.length);

                for (; index < nextIndex; index += 1) {
                    const [surahNumber, verses] = entries[index];
                    const meta = metaById[surahNumber] || { n: surahNumber, name: `Surah ${surahNumber}`, meaning: "" };
                    const section = createSurahSection(surahNumber, verses, meta);
                    fragment.appendChild(section);
                    appended.push(section);
                }

                root.appendChild(fragment);
                appended.forEach(registerSection);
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

    function openDrawer() {
        drawer.classList.add("is-open");
        drawer.setAttribute("aria-hidden", "false");
        drawerScrim.hidden = false;
        document.body.classList.add("drawer-open");
    }

    function closeDrawer() {
        drawer.classList.remove("is-open");
        drawer.setAttribute("aria-hidden", "true");
        document.body.classList.remove("drawer-open");

        window.setTimeout(() => {
            if (!drawer.classList.contains("is-open")) {
                drawerScrim.hidden = true;
            }
        }, 260);
    }

    function toggleFocusMode() {
        const isActive = document.body.classList.toggle("focus-mode");
        focusBtn.setAttribute("aria-pressed", String(isActive));
    }

    openBtn.addEventListener("click", openDrawer);
    closeBtn.addEventListener("click", closeDrawer);
    drawerScrim.addEventListener("click", closeDrawer);
    focusBtn.addEventListener("click", toggleFocusMode);

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeDrawer();
        if (event.key === "f" || event.key === "F") toggleFocusMode();
    });

    async function boot() {
        try {
            mountBackground();
            initObservers();
            setLoaderStatus("Loading scripture");

            const response = await fetch("src/data/en.sahih.txt");
            if (!response.ok) {
                throw new Error(`Dataset request failed with status ${response.status}`);
            }

            const raw = await response.text();
            const parsed = parseDataset(raw);
            const entries = Array.from(parsed.surahs.entries()).sort((left, right) => left[0] - right[0]);
            const metaById = Object.fromEntries(window.SURAH_META.map((meta) => [meta.n, meta]));

            validateDataset(entries, parsed.totalVerses);
            setHero(parsed.firstVerse, entries.length, parsed.totalVerses);
            buildIndex(entries, metaById);
            buildTOC(entries, metaById);
            buildSidebar(entries, metaById);
            await render(entries, metaById);

            initScrollChrome(metaById);
            sweepReveal();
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
