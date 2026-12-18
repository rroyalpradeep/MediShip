// Generate compact ranges shared by the two embedded document fonts.
import fs from "node:fs";
import fontkit from "@foliojs-fork/fontkit";
const source = fs.readFileSync("vendor/vfs_fonts.js", "utf8");
const fonts = ["Regular", "Medium"].map((weight) => {
  const bytes = source.split('"Roboto-' + weight + '.ttf": "')[1].split('"')[0];
  return fontkit.create(Buffer.from(bytes, "base64"));
});
const ranges = [];
for (const cp of [...new Set(fonts[0].characterSet)].sort((a, b) => a - b)) {
  if (!fonts[1].hasGlyphForCodePoint(cp)) continue;
  const last = ranges.at(-1);
  if (last && last[1] === cp - 1) last[1] = cp;
  else ranges.push([cp, cp]);
}
fs.writeFileSync(
  "vendor/coverage.js",
  "export default " + JSON.stringify(ranges) + "\n",
);
