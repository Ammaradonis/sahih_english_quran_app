/* Tone detection and textual highlighting.
   These functions never rewrite verse text. */
(function () {
    const WARN = /\b(punishment|Hellfire|Hell|torment|painful|wrath|anger|fire|burn|burning|blaze|humiliating|severe|grievous|chastisement|curse|cursed|destroyed|doom|grave|evil|wicked|suffering)\b/i;
    const MERCY = /\b(Paradise|Gardens|Merciful|Mercy|forgive|forgiveness|forgiving|reward|blessed|blessing|bounty|bounties|guidance|guided|light|grace|peace|tranquil|abundance|heaven|righteous|compassion|good tidings)\b/i;
    const GLOSSARY = [
        { pattern: /\bAllah\b/g, definition: "The Arabic name of God." },
        { pattern: /\bzakah\b/gi, definition: "Obligatory almsgiving and purification of wealth." },
        { pattern: /\bhajj\b/gi, definition: "The pilgrimage to Makkah." },
        { pattern: /\bjinn\b/gi, definition: "Created beings unseen to humans, mentioned in the Quran." },
        { pattern: /\bKa'bah\b/gi, definition: "The sacred house in Makkah toward which Muslims pray." },
        { pattern: /\bSatan\b/gi, definition: "Shaytan, the tempter who invites people away from obedience." }
    ];

    window.detectTone = function (text) {
        const hasWarn = WARN.test(text);
        const hasMercy = MERCY.test(text);

        if (hasMercy && !hasWarn) return "mercy";
        if (hasWarn && !hasMercy) return "warn";
        return "";
    };

    window.renderVerseText = function (text) {
        const fragment = document.createDocumentFragment();
        const matches = [];

        GLOSSARY.forEach((entry) => {
            entry.pattern.lastIndex = 0;
            for (const match of text.matchAll(entry.pattern)) {
                matches.push({
                    index: match.index,
                    value: match[0],
                    definition: entry.definition
                });
            }
        });

        matches.sort((left, right) => left.index - right.index || right.value.length - left.value.length);

        let cursor = 0;
        for (const match of matches) {
            if (match.index < cursor) continue;
            if (match.index > cursor) {
                fragment.append(text.slice(cursor, match.index));
            }

            if (/^Allah$/i.test(match.value) && typeof window.GlowText === "function") {
                fragment.appendChild(window.GlowText(match.value));
            } else if (typeof window.GlossaryTerm === "function") {
                fragment.appendChild(window.GlossaryTerm(match.value, match.definition));
            } else {
                fragment.append(match.value);
            }

            cursor = match.index + match.value.length;
        }

        if (cursor < text.length) {
            fragment.append(text.slice(cursor));
        }

        if (!fragment.childNodes.length) {
            fragment.append(text);
        }

        return fragment;
    };
})();
