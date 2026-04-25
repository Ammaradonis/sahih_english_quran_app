/* Reusable DOM factories for the immersive Quran reader UI. */
(function () {
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    window.GlowText = function (text) {
        const span = el("span", "glow-text divine", text);
        return span;
    };

    window.DividerSymbol = function (symbol, className) {
        const divider = el("div", className || "divider");
        const mark = el("span", "divider-symbol", symbol || "❖");
        divider.appendChild(mark);
        return divider;
    };

    window.BackgroundLayer = function () {
        const layer = el("div", "background-layer");
        layer.appendChild(el("div", "bg-grid"));
        layer.appendChild(el("div", "bg-orbit"));
        layer.appendChild(el("div", "bg-gradient"));
        layer.appendChild(el("div", "bg-vignette"));
        return layer;
    };

    window.SurahHeader = function (meta, verseCount) {
        const header = el("header", "surah-header");

        header.appendChild(el("p", "surah-number", `Surah ${String(meta.n).padStart(3, "0")}`));
        header.appendChild(el("h2", "surah-title", String(meta.name || `Surah ${meta.n}`).toUpperCase()));

        const detailRow = el("div", "surah-detail-row");
        detailRow.appendChild(el("span", "surah-meaning", meta.meaning || ""));
        detailRow.appendChild(window.DividerSymbol("✦", "divider divider-inline surah-divider"));
        detailRow.appendChild(el("span", "surah-count", `${verseCount} verses`));
        header.appendChild(detailRow);

        header.appendChild(window.DividerSymbol("❖", "divider surah-opening"));
        return header;
    };

    window.VerseBlock = function (surahNum, ayahNum, text) {
        const verse = el("article", "verse");
        const tone = window.detectTone(text);

        verse.dataset.sv = `${surahNum}:${ayahNum}`;
        if (tone) verse.classList.add(`tone-${tone}`);

        const metaRow = el("div", "verse-meta");
        metaRow.appendChild(el("span", "verse-num", `${String(surahNum).padStart(3, "0")} · ${String(ayahNum).padStart(3, "0")}`));
        metaRow.appendChild(window.DividerSymbol("✦", "divider divider-inline verse-divider"));

        const body = el("p", "verse-text");
        body.appendChild(window.renderVerseText(text));

        verse.appendChild(metaRow);
        verse.appendChild(body);
        return verse;
    };
})();
