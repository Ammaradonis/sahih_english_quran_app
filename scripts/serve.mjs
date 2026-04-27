import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.env.PORT || 3000);

const mimeTypes = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8"
};

function resolvePath(urlPath) {
    const clean = decodeURIComponent((urlPath || "/").split("?")[0]);
    const requested = clean === "/" ? "/index.html" : clean;
    const target = resolve(root, `.${requested}`);
    if (relative(root, target).startsWith("..")) return null;
    if (!existsSync(target)) return null;

    if (statSync(target).isDirectory()) {
        const fallback = resolve(target, "index.html");
        if (!existsSync(fallback)) return null;
        return fallback;
    }

    return target;
}

createServer((req, res) => {
    const filePath = resolvePath(req.url);

    if (!filePath) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
    }

    const type = mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    createReadStream(filePath).pipe(res);
}).listen(port, () => {
    console.log(`Serving ${root} at http://localhost:${port}`);
});
