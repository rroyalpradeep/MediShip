import fs from "node:fs";
const icons =
  "clipboard-plus star files settings user-round stethoscope chevron-down calendar-days rotate-ccw pill search sliders-horizontal plus eye arrow-right shield-check keyboard x trash-2 arrow-up arrow-down pencil undo-2 download printer share-2 check heart-pulse circle-help notebook-pen file-text chevron-right triangle-alert cloud-off database capsules tablets flask-conical droplet syringe package".split(
    " ",
  );
const sprite = icons
  .map((id) => {
    const file = "node_modules/lucide-static/icons/" + id + ".svg";
    if (!fs.existsSync(file)) return "";
    return (
      '<symbol id="' +
      id +
      '" viewBox="0 0 24 24">' +
      fs
        .readFileSync(file, "utf8")
        .split(">\n")
        .slice(2)
        .join(">\n")
        .split("</svg>")[0] +
      "</symbol>"
    );
  })
  .join("");
fs.writeFileSync(
  "vendor/icons.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' + sprite + "</svg>",
);
