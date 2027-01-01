(function () {
  const { formatCurrency } = window.WebWala.ui;

  const MONTH_NAMES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  function setupHiDPICanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width || canvas.width));
    const height = Math.max(200, Math.round(rect.height || canvas.height));
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function shortCurrency(value) {
    const abs = Math.abs(value);
    const sign = value < 0 ? "-" : "";
    if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
    return `${sign}$${Math.round(abs)}`;
  }

  function getCurrentMonthInfo() {
    const now = new Date();
    const year = now.getFullYear();
    const monthIndex = now.getMonth();
    // Día 0 del siguiente mes devuelve automáticamente 28, 29 (bisiesto), 30 o 31
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const monthName = MONTH_NAMES[monthIndex];
    const mm = String(monthIndex + 1).padStart(2, "0");
    return {
      year,
      monthIndex,
      monthName,
      daysInMonth,
      mm,
      firstDayIso: `${year}-${mm}-01`,
      lastDayIso: `${year}-${mm}-${String(daysInMonth).padStart(2, "0")}`
    };
  }

  function buildMonthSeries(movements) {
    const info = getCurrentMonthInfo();
    const deltaByDay = Object.create(null);
    let baseline = 0;

    for (const m of movements) {
      if (m.type === "ahorro") continue;
      const delta = m.type === "ingreso" ? m.amount : -m.amount;
      const moveDate = String(m.date || "").slice(0, 10);

      if (moveDate && moveDate < info.firstDayIso) {
        baseline += delta;
      } else if (moveDate && moveDate >= info.firstDayIso && moveDate <= info.lastDayIso) {
        const dayNum = Number(moveDate.slice(8, 10));
        if (dayNum >= 1 && dayNum <= info.daysInMonth) {
          deltaByDay[dayNum] = (deltaByDay[dayNum] || 0) + delta;
        }
      }
    }

    let running = baseline;
    const points = [];
    for (let day = 1; day <= info.daysInMonth; day++) {
      running += deltaByDay[day] || 0;
      points.push({
        day,
        label: String(day),
        value: Math.round((running + Number.EPSILON) * 100) / 100,
        hasMovement: Boolean(deltaByDay[day])
      });
    }

    return { info, points };
  }

  // Gráfica de dona profesional: Distribución Ingreso vs Gastos
  function renderComparisonChart(canvas, totals) {
    const { ctx, width, height } = setupHiDPICanvas(canvas);
    const cx = width / 2;
    const cy = height / 2 - 8;
    const radius = Math.min(width, height) * 0.34;
    const lineWidth = Math.max(18, radius * 0.32);

    const sum = totals.income + totals.expenses;
    if (sum <= 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
      ctx.lineWidth = lineWidth;
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.font = "800 18px Inter, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$0.00", cx, cy - 6);

      ctx.fillStyle = "#64748b";
      ctx.font = "11px Inter, Segoe UI, sans-serif";
      ctx.fillText("Sin movimientos", cx, cy + 16);
      return;
    }

    const startAngle = -Math.PI / 2;
    const incomeRatio = totals.income / sum;
    const expensesRatio = totals.expenses / sum;
    const incomeAngle = incomeRatio * Math.PI * 2;

    if (totals.income > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + incomeAngle);
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "butt";
      ctx.stroke();
    }

    if (totals.expenses > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle + incomeAngle, startAngle + Math.PI * 2);
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "butt";
      ctx.stroke();
    }

    // Valor central (Total neto)
    ctx.fillStyle = totals.total >= 0 ? "#f8fafc" : "#fca5a5";
    ctx.font = "800 17px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(formatCurrency(totals.total), cx, cy - 6);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 11px Inter, Segoe UI, sans-serif";
    ctx.fillText("Total Neto", cx, cy + 15);

    // Porcentajes abajo
    const footerY = height - 16;
    ctx.font = "600 11.5px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#34d399";
    ctx.fillText(`Ingreso: ${(incomeRatio * 100).toFixed(1)}%`, cx - 68, footerY);
    ctx.fillStyle = "#f87171";
    ctx.fillText(`Gastos: ${(expensesRatio * 100).toFixed(1)}%`, cx + 68, footerY);
  }

  // Gráfica de área suave con los días reales del mes actual
  function renderFlowChart(canvas, movements) {
    const { ctx, width, height } = setupHiDPICanvas(canvas);
    const pad = { top: 26, right: 20, bottom: 38, left: 64 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const { info, points } = buildMonthSeries(movements);
    const values = points.map((p) => p.value);

    let minVal = Math.min(...values, 0);
    let maxVal = Math.max(...values, 0);
    if (minVal === maxVal) {
      maxVal = 100;
      minVal = 0;
    } else {
      const spread = maxVal - minVal;
      maxVal += spread * 0.18;
      minVal -= spread * 0.12;
    }

    const getX = (idx) => pad.left + (idx / (points.length - 1)) * plotW;
    const getY = (val) => pad.top + ((maxVal - val) / (maxVal - minVal)) * plotH;

    // Líneas guía horizontales
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    ctx.font = "11px Inter, Segoe UI, sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const y = pad.top + (plotH * i) / steps;
      const val = maxVal - ((maxVal - minVal) * i) / steps;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.fillText(shortCurrency(val), pad.left - 8, y);
    }

    // Línea cero
    const zeroY = getY(0);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(width - pad.right, zeroY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Etiquetas del eje X adaptadas a 28, 29, 30 o 31 días
    const lastDay = info.daysInMonth;
    const tickDays = [1, 5, 10, 15, 20, 25, lastDay];
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10.5px Inter, Segoe UI, sans-serif";
    ctx.textBaseline = "top";
    tickDays.forEach((day) => {
      const idx = day - 1;
      const x = getX(idx);
      ctx.textAlign = day === 1 ? "left" : day === lastDay ? "right" : "center";
      ctx.fillText(`${day}/${info.mm}`, x, pad.top + plotH + 10);
    });

    const lastVal = points[points.length - 1].value;
    const strokeColor = lastVal >= 0 ? "#818cf8" : "#f87171";
    const fillGrad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    if (lastVal >= 0) {
      fillGrad.addColorStop(0, "rgba(129, 140, 248, 0.36)");
      fillGrad.addColorStop(1, "rgba(129, 140, 248, 0.02)");
    } else {
      fillGrad.addColorStop(0, "rgba(248, 113, 113, 0.32)");
      fillGrad.addColorStop(1, "rgba(248, 113, 113, 0.02)");
    }

    const coords = points.map((pt, idx) => ({
      x: getX(idx),
      y: getY(pt.value),
      hasMovement: pt.hasMovement
    }));

    // Curva suave (Bezier) para el área
    ctx.beginPath();
    ctx.moveTo(coords[0].x, coords[0].y);
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cpX = (prev.x + curr.x) / 2;
      ctx.bezierCurveTo(cpX, prev.y, cpX, curr.y, curr.x, curr.y);
    }
    ctx.lineTo(coords[coords.length - 1].x, zeroY);
    ctx.lineTo(coords[0].x, zeroY);
    ctx.closePath();
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Curva suave principal
    ctx.beginPath();
    ctx.moveTo(coords[0].x, coords[0].y);
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cpX = (prev.x + curr.x) / 2;
      ctx.bezierCurveTo(cpX, prev.y, cpX, curr.y, curr.x, curr.y);
    }
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.stroke();

    // Puntos solo en días con movimientos y al final del mes
    coords.forEach((pt, idx) => {
      const isLast = idx === coords.length - 1;
      if (!pt.hasMovement && !isLast) return;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isLast ? 4.8 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isLast ? "#f8fafc" : strokeColor;
      ctx.fill();
      if (isLast) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  }

  window.WebWala.charts = {
    getCurrentMonthInfo,
    renderComparisonChart,
    renderFlowChart
  };
})();
