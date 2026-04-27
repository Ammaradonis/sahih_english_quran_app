import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

const requiredPaths = [
    "public",
    "public/favicon.svg",
    "scripts",
    "scripts/serve.mjs",
    "scripts/verify.mjs",
    "src",
    "src/components",
    "src/components/components.js",
    "src/styles",
    "src/styles/main.css",
    "src/data",
    "src/data/en.sahih.txt",
    "src/data/surahs.js",
    "src/utils",
    "src/utils/app.js",
    "src/utils/tone.js",
    "manifest.webmanifest",
    "sw.js",
    "index.html",
    "package.json",
    "README.md",
    "netlify.toml",
    "en.sahih.txt"
];

function sha256(text) {
    return createHash("sha256").update(text).digest("hex");
}

function ensurePath(target) {
    const full = resolve(root, target);
    if (!existsSync(full)) {
        throw new Error(`Missing required path: ${target}`);
    }
    return full;
}

function parseDataset(raw) {
    const lines = raw.split(/\r?\n/);
    const verses = [];

    for (const line of lines) {
        const match = line.match(/^\s*(\d+)\s*\|\s*(\d+)\s*\|(.*)$/);
        if (!match) continue;

        let text = match[3];
        if (text.startsWith(" ")) text = text.slice(1);

        verses.push({
            surah: Number(match[1]),
            ayah: Number(match[2]),
            text
        });
    }

    return verses;
}

function verifyDataset(verses) {
    if (verses.length !== 6236) {
        throw new Error(`Expected 6236 verses, received ${verses.length}`);
    }

    const surahMap = new Map();

    for (const verse of verses) {
        if (!surahMap.has(verse.surah)) surahMap.set(verse.surah, []);
        surahMap.get(verse.surah).push(verse);
    }

    if (surahMap.size !== 114) {
        throw new Error(`Expected 114 surahs, received ${surahMap.size}`);
    }

    for (let surah = 1; surah <= 114; surah += 1) {
        const versesInSurah = surahMap.get(surah);
        if (!versesInSurah) {
            throw new Error(`Missing surah ${surah}`);
        }

        for (let index = 0; index < versesInSurah.length; index += 1) {
            const expectedAyah = index + 1;
            const actualAyah = versesInSurah[index].ayah;
            if (actualAyah !== expectedAyah) {
                throw new Error(`Ayah sequence break in surah ${surah}: expected ${expectedAyah}, received ${actualAyah}`);
            }
        }
    }

    return surahMap;
}

try {
    for (const target of requiredPaths) {
        const full = ensurePath(target);
        if (target.endsWith("/") || statSync(full).isDirectory()) continue;
    }

    const sourceRaw = readFileSync(resolve(root, "en.sahih.txt"), "utf8");
    const bundledRaw = readFileSync(resolve(root, "src/data/en.sahih.txt"), "utf8");

    const sourceHash = sha256(sourceRaw);
    const bundledHash = sha256(bundledRaw);
    if (sourceHash !== bundledHash) {
        throw new Error("Root dataset and bundled dataset do not match");
    }

    const verses = parseDataset(bundledRaw);
    const surahs = verifyDataset(verses);

    const componentsSource = readFileSync(resolve(root, "src/components/components.js"), "utf8");
    const requiredComponents = [
        "window.SurahHeader",
        "window.VerseBlock",
        "window.DividerSymbol",
        "window.BackgroundLayer",
        "window.GlowText"
    ];

    for (const token of requiredComponents) {
        if (!componentsSource.includes(token)) {
            throw new Error(`Missing required component factory: ${token}`);
        }
    }

    const firstVerse = verses[0];
    const lastVerse = verses[verses.length - 1];

    console.log("Verification passed");
    console.log(`Verses: ${verses.length}`);
    console.log(`Surahs: ${surahs.size}`);
    console.log(`First verse: ${firstVerse.surah}:${firstVerse.ayah}`);
    console.log(`Last verse: ${lastVerse.surah}:${lastVerse.ayah}`);
    console.log(`Dataset SHA256: ${bundledHash}`);
} catch (error) {
    console.error(`Verification failed: ${error.message}`);
    process.exitCode = 1;
}
