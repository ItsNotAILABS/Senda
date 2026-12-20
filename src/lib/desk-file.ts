/** A picture and a one-page PDF the agent can hand back in the chat. No outside model. */

export function briefPdf(lines: string[]): string {
  const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").slice(0, 92);
  const paint = ["BT", "/F1 11 Tf", "54 740 Td", "16 TL"];
  for (const line of lines.slice(0, 36)) paint.push(`(${esc(line)}) Tj`, "T*");
  paint.push("ET");
  const stream = paint.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const xref = [0];
  objects.forEach((obj, i) => {
    xref.push(out.length);
    out += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const start = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < xref.length; i += 1) out += `${String(xref[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return out;
}

export function pdfUrl(lines: string[]): string {
  const bytes = new TextEncoder().encode(briefPdf(lines));
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return `data:application/pdf;base64,${btoa(bin)}`;
}

function star(g: CanvasRenderingContext2D, x: number, y: number, n: number, outer: number, inner: number) {
  g.beginPath();
  for (let i = 0; i < n * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
}

/** Stars for the names on the book. The browser paints it. There is no image server. */
export function starCard(rows: { symbol: string; last: number }[]): string | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 400;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#07080b";
  g.fillRect(0, 0, 720, 400);
  const list = rows.slice(0, 12);
  list.forEach((row, i) => {
    const x = 48 + (i % 4) * 170;
    const y = 78 + Math.floor(i / 4) * 110;
    g.fillStyle = "#d6ff4a";
    star(g, x, y, 5, 16, 7);
    g.fillStyle = "#ffffff";
    g.font = "600 15px sans-serif";
    g.fillText(row.symbol.slice(0, 10), x + 28, y + 4);
    g.fillStyle = "rgba(255,255,255,0.55)";
    g.font = "13px sans-serif";
    g.fillText(row.last > 0 ? `$${row.last >= 1 ? row.last.toFixed(2) : row.last.toPrecision(3)}` : "no print", x + 28, y + 24);
  });
  if (!list.length) {
    g.fillStyle = "#d6ff4a";
    star(g, 80, 200, 5, 22, 9);
    g.fillStyle = "#ffffff";
    g.font = "16px sans-serif";
    g.fillText("No names on this book yet.", 120, 206);
  }
  return c.toDataURL("image/png");
}
