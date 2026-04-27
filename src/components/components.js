/* Reusable DOM factories for the immersive Quran reader UI. */
(function () {
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function iconButton(action, icon, label) {
        const button = el("button", "icon-btn");
        button.type = "button";
        button.dataset.action = action;
        button.setAttribute("aria-label", label);
        button.title = label;
        button.appendChild(el("span", "icon-btn-glyph", icon));
        return button;
    }

    window.GlowText = function (text) {
        const span = el("span", "glow-text divine", text);
        span.setAttribute("title", "Allah");
        return span;
    };

    window.GlossaryTerm = function (text, definition) {
        const term = el("abbr", "glossary-term", text);
        term.setAttribute("title", definition);
        term.setAttribute("tabindex", "0");
        return term;
    };

    window.DividerSymbol = function (symbol, className) {
        const divider = el("div", className || "divider");
        const mark = el("span", "divider-symbol", symbol || "O");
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
        const surahId = String(meta.n);
        const titleId = `surah-title-${surahId}`;
        const header = el("header", "surah-header");
        header.id = titleId;

        const headingRow = el("div", "surah-heading-row");
        const titleBlock = el("div", "surah-title-block");
        titleBlock.appendChild(el("p", "surah-number", `Surah ${String(meta.n).padStart(3, "0")}`));
        titleBlock.appendChild(el("h2", "surah-title", String(meta.name || `Surah ${meta.n}`).toUpperCase()));
        headingRow.appendChild(titleBlock);

        const actionGroup = el("div", "surah-actions");
        const bookmark = iconButton("toggle-surah-bookmark", "☆", `Bookmark Surah ${meta.n}`);
        bookmark.dataset.surah = surahId;
        const collapse = iconButton("toggle-surah-collapse", "−", `Collapse Surah ${meta.n}`);
        collapse.dataset.surah = surahId;
        actionGroup.append(bookmark, collapse);
        headingRow.appendChild(actionGroup);
        header.appendChild(headingRow);

        const detailRow = el("div", "surah-detail-row");
        detailRow.appendChild(el("span", "surah-meaning", meta.meaning || ""));
        detailRow.appendChild(window.DividerSymbol("✦", "divider divider-inline surah-divider"));
        detailRow.appendChild(el("span", "surah-count", `${verseCount} verses`));
        header.appendChild(detailRow);

        header.appendChild(window.DividerSymbol("❖", "divider surah-opening"));
        return header;
    };

    window.VerseBlock = function (surahNum, ayahNum, text) {
        const verseId = `verse-${surahNum}-${ayahNum}`;
        const refLabel = `${surahNum}:${ayahNum}`;
        const verse = el("article", "verse");
        const tone = window.detectTone(text);

        verse.id = verseId;
        verse.dataset.sv = refLabel;
        verse.dataset.surah = String(surahNum);
        verse.dataset.ayah = String(ayahNum);
        verse.setAttribute("tabindex", "-1");
        if (tone) verse.classList.add(`tone-${tone}`);

        const metaRow = el("div", "verse-meta");
        const refLink = el("a", "verse-num", `${String(surahNum).padStart(3, "0")} · ${String(ayahNum).padStart(3, "0")}`);
        refLink.href = `#${verseId}`;
        refLink.setAttribute("aria-label", `Jump to verse ${refLabel}`);
        metaRow.appendChild(refLink);
        metaRow.appendChild(window.DividerSymbol("✦", "divider divider-inline verse-divider"));

        const cite = el("cite", "verse-cite", `Ayah ${refLabel}`);
        metaRow.appendChild(cite);

        const actionRow = el("div", "verse-actions");
        const copyButton = iconButton("copy-verse", "⧉", `Copy verse ${refLabel}`);
        const linkButton = iconButton("copy-link", "⌁", `Copy link to verse ${refLabel}`);
        const bookmarkButton = iconButton("toggle-bookmark", "☆", `Bookmark verse ${refLabel}`);
        const noteButton = iconButton("toggle-note", "✎", `Open note for verse ${refLabel}`);
        const audioButton = iconButton("speak-verse", "♪", `Listen to verse ${refLabel}`);
        actionRow.append(copyButton, linkButton, bookmarkButton, noteButton, audioButton);
        metaRow.appendChild(actionRow);

        const quote = el("blockquote", "verse-quote");
        const body = el("p", "verse-text");
        body.appendChild(window.renderVerseText(text));
        quote.appendChild(body);

        const notePanel = el("div", "verse-note-panel");
        notePanel.hidden = true;
        const noteInput = el("textarea", "verse-note-input");
        noteInput.rows = 4;
        noteInput.placeholder = "Private note";
        noteInput.setAttribute("aria-label", `Private note for verse ${refLabel}`);
        const noteActions = el("div", "note-actions");
        const saveNote = el("button", "note-btn", "Save");
        saveNote.type = "button";
        saveNote.dataset.action = "save-note";
        const clearNote = el("button", "note-btn note-btn-subtle", "Clear");
        clearNote.type = "button";
        clearNote.dataset.action = "clear-note";
        noteActions.append(saveNote, clearNote);
        notePanel.append(noteInput, noteActions);

        verse.append(metaRow, quote, notePanel);
        return verse;
    };
})();
