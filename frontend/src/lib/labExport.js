const MARKER = "DashRender.mount(document.getElementById('app'), ";
const IMG_SEP = ", { images: ";

// Extracts the dashboard JSON + images from an HTML exported by the Laboratorio.
export function parseLabExport(html) {
  const start = html.lastIndexOf(MARKER);
  if (start === -1) throw new Error("not a lab export");
  const end = html.indexOf(");</script>", start);
  const body = html.slice(start + MARKER.length, end);
  const sep = body.lastIndexOf(IMG_SEP);
  const data = JSON.parse(body.slice(0, sep));
  const images = JSON.parse(body.slice(sep + IMG_SEP.length).replace(/\s*\}\s*$/, ""));
  return { data, images };
}
