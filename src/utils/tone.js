/* Tone detection and divine-reference highlighting.
   These functions never rewrite verse text. */
(function () {
    const WARN = /\b(punishment|Hellfire|Hell|torment|painful|wrath|anger|fire|burn|burning|blaze|humiliating|severe|grievous|chastisement|curse|cursed|destroyed|doom|grave|evil|wicked|suffering)\b/i;
    const MERCY = /\b(Paradise|Gardens|Merciful|Mercy|forgive|forgiveness|forgiving|reward|blessed|blessing|bounty|bounties|guidance|guided|light|grace|peace|tranquil|abundance|heaven|righteous|compassion|good tidings)\b/i;

    window.detectTone = function (text) {
        const hasWarn = WARN.test(text);
        const hasMercy = MERCY.test(text);

        if (hasMercy && !hasWarn) return "mercy";
        if (hasWarn && !hasMercy) return "warn";
        return "";
    };

    window.renderVerseText = function (text) {
        const fragment = document.createDocumentFragment();
        const regex = /\bAllah\b/g;
        let lastIndex = 0;

        for (const match of text.matchAll(regex)) {
            if (match.index > lastIndex) {
                fragment.append(text.slice(lastIndex, match.index));
            }

            if (typeof window.GlowText === "function") {
                fragment.appendChild(window.GlowText(match[0]));
            } else {
                fragment.append(match[0]);
            }

            lastIndex = match.index + match[0].length;
        }

        if (lastIndex < text.length) {
            fragment.append(text.slice(lastIndex));
        }

        if (!fragment.childNodes.length) {
            fragment.append(text);
        }

        return fragment;
    };
})();
