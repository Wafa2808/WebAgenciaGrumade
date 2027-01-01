(function () {
  const { calculateTotals, generateId, normalizeMovement } = window.WebWala.storage;
  const { formatCurrency } = window.WebWala.ui;

  const MONTH_NAMES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  function getTypeLabel(type) {
    if (type === "ingreso") return "Ingreso";
    if (type === "ahorro") return "Ahorro";
    return "Gastos";
  }

  function sanitizePdfText(text) {
    return String(text ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  }

  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function fromBase64Utf8(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  }

  function truncate(str, maxLen) {
    const s = String(str ?? "");
    return s.length > maxLen ? `${s.slice(0, maxLen - 3)}...` : s;
  }

  function buildPdfBytes(account, movements) {
    const totals = calculateTotals(movements);
    const now = new Date();
    const monthName = MONTH_NAMES[now.getMonth()];
    const year = now.getFullYear();
    const exportedAt = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;

    // Construir páginas A4 (595 x 842 pt)
    const pageW = 595;
    const pageH = 842;
    const margin = 42;
    const pages = [];
    let cmds = [];

    const newPage = () => {
      if (cmds.length > 0) pages.push(cmds.join("\n"));
      cmds = [];
    };

    const drawText = (text, x, y, size = 10, font = "F1", r = 0.06, g = 0.09, b = 0.16) => {
      cmds.push(
        `BT /${font} ${size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${sanitizePdfText(text)}) Tj ET`
      );
    };

    const drawRect = (x, y, w, h, fillRgb, strokeRgb = null) => {
      if (fillRgb) {
        cmds.push(`${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg`);
      }
      if (strokeRgb) {
        cmds.push(`${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG 0.7 w`);
      }
      const op = fillRgb && strokeRgb ? "B" : fillRgb ? "f" : "S";
      cmds.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${op}`);
    };

    // Página 1: Encabezado + Tabla Resumen + Detalle
    let y = pageH - margin;

    // Título
    drawText(account.name, margin, y - 16, 20, "F2", 0.06, 0.09, 0.16);
    drawText(`Reporte Mensual - ${monthName} ${year}`, margin, y - 34, 11, "F1", 0.35, 0.42, 0.52);
    drawText(`Exportado: ${exportedAt}`, pageW - margin - 160, y - 16, 9, "F1", 0.35, 0.42, 0.52);
    drawText(`Registros: ${movements.length}`, pageW - margin - 160, y - 30, 9, "F1", 0.35, 0.42, 0.52);

    y -= 48;
    drawRect(margin, y, pageW - margin * 2, 1.5, [0.06, 0.09, 0.16]);

    // Resumen General (4 celdas: Total, Ingreso, Gastos, Ahorro)
    y -= 26;
    drawText("RESUMEN GENERAL", margin, y, 10, "F2", 0.28, 0.33, 0.41);
    y -= 10;

    const tableW = pageW - margin * 2;
    const colW = tableW / 4;
    const headerH = 22;
    const valH = 34;

    const summaryCols = [
      { label: "TOTAL", value: formatCurrency(totals.total), color: totals.total >= 0 ? [0.02, 0.47, 0.34] : [0.73, 0.11, 0.11] },
      { label: "INGRESO", value: formatCurrency(totals.income), color: [0.02, 0.59, 0.41] },
      { label: "GASTOS", value: formatCurrency(totals.expenses), color: [0.86, 0.15, 0.15] },
      { label: "AHORRO", value: formatCurrency(totals.savings), color: [0.01, 0.52, 0.78] }
    ];

    summaryCols.forEach((col, i) => {
      const cx = margin + i * colW;
      drawRect(cx, y - headerH, colW, headerH, [0.95, 0.96, 0.98], [0.80, 0.84, 0.88]);
      drawText(col.label, cx + 10, y - 15, 8.5, "F2", 0.28, 0.33, 0.41);

      drawRect(cx, y - headerH - valH, colW, valH, [1, 1, 1], [0.80, 0.84, 0.88]);
      drawText(col.value, cx + 10, y - headerH - 22, 13, "F2", col.color[0], col.color[1], col.color[2]);
    });

    y -= headerH + valH + 28;

    // Detalle de Registros
    const drawDetailsHeader = () => {
      drawText("DETALLE DE REGISTROS", margin, y, 10, "F2", 0.28, 0.33, 0.41);
      y -= 10;
      drawRect(margin, y - 20, tableW, 20, [0.06, 0.09, 0.16]);
      drawText("FECHA", margin + 8, y - 13, 8.5, "F2", 1, 1, 1);
      drawText("TIPO", margin + 86, y - 13, 8.5, "F2", 1, 1, 1);
      drawText("DESCRIPCION", margin + 150, y - 13, 8.5, "F2", 1, 1, 1);
      drawText("MONTO", pageW - margin - 68, y - 13, 8.5, "F2", 1, 1, 1);
      y -= 20;
    };

    drawDetailsHeader();

    if (movements.length === 0) {
      drawRect(margin, y - 28, tableW, 28, [0.98, 0.98, 0.99], [0.88, 0.91, 0.94]);
      drawText("No hay movimientos registrados en este periodo.", margin + 14, y - 18, 9.5, "F1", 0.4, 0.45, 0.52);
      y -= 28;
    } else {
      movements.forEach((m, idx) => {
        if (y < margin + 45) {
          newPage();
          y = pageH - margin;
          drawDetailsHeader();
        }
        const rowH = 21;
        const bg = idx % 2 === 1 ? [0.97, 0.98, 0.99] : [1, 1, 1];
        drawRect(margin, y - rowH, tableW, rowH, bg, [0.88, 0.91, 0.94]);

        const sign = m.type === "ingreso" ? "+" : m.type === "gasto" ? "-" : "";
        const color =
          m.type === "ingreso"
            ? [0.02, 0.59, 0.41]
            : m.type === "ahorro"
              ? [0.01, 0.52, 0.78]
              : [0.86, 0.15, 0.15];

        drawText(m.date, margin + 8, y - 14, 9, "F1", 0.15, 0.2, 0.28);
        drawText(getTypeLabel(m.type), margin + 86, y - 14, 9, "F2", color[0], color[1], color[2]);
        drawText(truncate(m.description, 46), margin + 150, y - 14, 9, "F1", 0.15, 0.2, 0.28);
        drawText(`${sign}${formatCurrency(m.amount)}`, pageW - margin - 82, y - 14, 9, "F2", color[0], color[1], color[2]);
        y -= rowH;
      });
    }

    // Pie de página
    drawText(`WebWala - Control de Dinero  |  Cuenta: ${account.name}`, margin, 24, 8, "F1", 0.45, 0.5, 0.58);
    newPage();

    // Ensamblar objetos PDF 1.4
    const objects = [];
    const addObj = (body) => {
      objects.push(body);
      return objects.length;
    };

    const catalogId = addObj(""); // Placeholder 1
    const pagesId = addObj(""); // Placeholder 2
    const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

    const pageIds = [];
    for (const streamContent of pages) {
      const contentId = addObj(
        `<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`
      );
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

    // Datos embebidos como comentario PDF para restauración exacta al cargar el PDF
    const payload = JSON.stringify({
      version: 2,
      accountId: account.id,
      accountName: account.name,
      month: monthName,
      year,
      movements
    });
    const encodedPayload = toBase64Utf8(payload);

    let pdf = `%PDF-1.4\n%WEBWALA_DATA_B64:${encodedPayload}\n`;
    const offsets = [0];

    for (let i = 0; i < objects.length; i++) {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }

    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += `0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }

    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    return {
      bytes: new TextEncoder().encode(pdf),
      filename: `${monthName}-${account.name}.pdf`
    };
  }

  function exportPdfReport(account, movements) {
    const { bytes, filename } = buildPdfBytes(account, movements);
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return filename;
  }

  function unescapeMdCell(text) {
    return String(text ?? "").replace(/\\\|/g, "|").trim();
  }

  function parseBackupText(rawText) {
    if (typeof rawText !== "string" || !rawText.trim()) {
      throw new Error("El archivo está vacío.");
    }

    // 1. Formato PDF de WebWala (comentario Base64 embebido)
    const pdfMatch = rawText.match(/%WEBWALA_DATA_B64:([A-Za-z0-9+/=]+)/);
    if (pdfMatch) {
      const jsonStr = fromBase64Utf8(pdfMatch[1]);
      const payload = JSON.parse(jsonStr);
      const rawList = Array.isArray(payload) ? payload : payload.movements;
      if (Array.isArray(rawList)) {
        return {
          movements: rawList.map(normalizeMovement).filter(Boolean),
          sourceAccountName: payload.accountName || null
        };
      }
    }

    // 2. Respaldo Markdown antiguo (WEBWALA_DATA_START)
    const markerMatch = rawText.match(
      /<!--\s*WEBWALA_DATA_START\s*([\s\S]*?)\s*WEBWALA_DATA_END\s*-->/i
    );
    if (markerMatch) {
      try {
        const payload = JSON.parse(markerMatch[1].trim());
        const rawList = Array.isArray(payload) ? payload : payload.movements;
        if (Array.isArray(rawList)) {
          return {
            movements: rawList.map(normalizeMovement).filter(Boolean),
            sourceAccountName: payload.accountName || null
          };
        }
      } catch {
        // Continuar leyendo tabla
      }
    }

    // 3. Tabla Markdown manual
    const movements = [];
    const rows = rawText.split(/\r?\n/);

    for (const line of rows) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) continue;
      if (/^\|\s*---/.test(trimmed) || /\|\s*fecha\s*\|\s*tipo\s*/i.test(trimmed)) continue;

      const cells = trimmed
        .slice(1, -1)
        .split(/(?<!\\)\|/)
        .map(unescapeMdCell);

      if (cells.length < 4) continue;
      const [date, rawType, description, rawAmount] = cells;
      const typeLower = rawType.toLowerCase();
      const type = typeLower.includes("ingreso")
        ? "ingreso"
        : typeLower.includes("ahorro")
          ? "ahorro"
          : typeLower.includes("gasto") || typeLower.includes("debo")
            ? "gasto"
            : null;

      const cleanedAmount = Number(rawAmount.replace(/[^0-9.,-]/g, "").replace(",", "."));
      if (!type || !Number.isFinite(cleanedAmount) || cleanedAmount <= 0) continue;

      movements.push(
        normalizeMovement({
          id: generateId(),
          date: date || new Date().toISOString().slice(0, 10),
          type,
          description: description || "Sin descripción",
          amount: cleanedAmount
        })
      );
    }

    if (movements.length === 0) {
      throw new Error("Este archivo no contiene un registro válido de WebWala. Usa un PDF guardado desde el botón 'Guardar Registro'.");
    }

    return { movements, sourceAccountName: null };
  }

  window.WebWala.markdown = {
    exportPdfReport,
    parseMarkdownBackup: parseBackupText
  };
})();
