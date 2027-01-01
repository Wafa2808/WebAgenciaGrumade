(function () {
  const { ACCOUNTS } = window.WebWala.config;
  const {
    calculateTotals,
    clearMovements,
    generateId,
    getActiveAccountId,
    getMovements,
    saveMovements,
    setActiveAccountId,
    fetchCloudMovements,
    upsertCloudMovement,
    deleteCloudMovement,
    clearCloudMovements,
    replaceCloudMovements
  } = window.WebWala.storage;
  const { exportPdfReport, parseMarkdownBackup } = window.WebWala.markdown;
  const { getCurrentMonthInfo, renderComparisonChart, renderFlowChart } = window.WebWala.charts;
  const { applyTotalStyle, escapeHtml, formatCurrency, showToast } = window.WebWala.ui;

  const state = {
    activeAccountId: getActiveAccountId(),
    editingId: null,
    confirmAction: null
  };

  const dom = {
    menuToggle: document.getElementById("menu-toggle"),
    drawerClose: document.getElementById("drawer-close"),
    drawerOverlay: document.getElementById("drawer-overlay"),
    sideDrawer: document.getElementById("side-drawer"),
    accountsNav: document.getElementById("accounts-nav"),
    activeAccountName: document.getElementById("active-account-name"),

    movementsBadge: document.getElementById("movements-badge"),
    monthSubtitle: document.getElementById("month-subtitle"),
    flowChartTitle: document.getElementById("flow-chart-title"),
    flowTrendPill: document.getElementById("flow-trend-pill"),
    comparisonChart: document.getElementById("comparison-chart"),
    flowChart: document.getElementById("flow-chart"),
    mainTotal: document.getElementById("main-total"),
    mainIncome: document.getElementById("main-income"),
    mainDebt: document.getElementById("main-debt"),
    mainSavings: document.getElementById("main-savings"),

    btnOpenRegistro: document.getElementById("btn-open-registro"),
    btnCloseRegistro: document.getElementById("btn-close-registro"),
    registroModal: document.getElementById("registro-modal"),
    registroTitle: document.getElementById("registro-title"),
    regTotal: document.getElementById("reg-total"),
    regIncome: document.getElementById("reg-income"),
    regDebt: document.getElementById("reg-debt"),
    regSavings: document.getElementById("reg-savings"),
    movementsTbody: document.getElementById("movements-tbody"),
    movementsEmpty: document.getElementById("movements-empty"),

    btnAddIncome: document.getElementById("btn-add-income"),
    btnAddDebt: document.getElementById("btn-add-debt"),
    btnAddSavings: document.getElementById("btn-add-savings"),
    btnSaveMd: document.getElementById("btn-save-md"),
    btnClearAll: document.getElementById("btn-clear-all"),
    btnLoadMd: document.getElementById("btn-load-md"),
    mdFileInput: document.getElementById("md-file-input"),

    entryModal: document.getElementById("entry-modal"),
    entryModalTitle: document.getElementById("entry-modal-title"),
    btnCloseEntry: document.getElementById("btn-close-entry"),
    btnCancelEntry: document.getElementById("btn-cancel-entry"),
    btnDeleteEntry: document.getElementById("btn-delete-entry"),
    entryForm: document.getElementById("entry-form"),
    entryTypeGroup: document.getElementById("entry-type-group"),
    entryType: document.getElementById("entry-type"),
    entryAmount: document.getElementById("entry-amount"),
    entryDescription: document.getElementById("entry-description"),
    entryError: document.getElementById("entry-error"),

    confirmModal: document.getElementById("confirm-modal"),
    confirmTitle: document.getElementById("confirm-title"),
    confirmMessage: document.getElementById("confirm-message"),
    btnConfirmCancel: document.getElementById("btn-confirm-cancel"),
    btnConfirmOk: document.getElementById("btn-confirm-ok")
  };

  function getActiveAccount() {
    return ACCOUNTS.find((acc) => acc.id === state.activeAccountId) || ACCOUNTS[0];
  }

  function getCurrentMovements() {
    return getMovements(state.activeAccountId);
  }

  function openDrawer() {
    dom.sideDrawer.classList.add("open");
    dom.drawerOverlay.classList.add("open");
    dom.menuToggle.setAttribute("aria-expanded", "true");
  }

  function closeDrawer() {
    dom.sideDrawer.classList.remove("open");
    dom.drawerOverlay.classList.remove("open");
    dom.menuToggle.setAttribute("aria-expanded", "false");
  }

  function renderAccountsMenu() {
    dom.accountsNav.innerHTML = ACCOUNTS.map((account) => {
      const isActive = account.id === state.activeAccountId;
      const totals = calculateTotals(getMovements(account.id));
      const balanceClass = totals.total > 0 ? "positive" : totals.total < 0 ? "negative" : "";
      return `
        <button type="button" class="account-item ${isActive ? "active" : ""}" data-account-id="${account.id}">
          <div class="account-item-meta">
            <span class="account-item-name">${escapeHtml(account.name)}</span>
            <span class="account-item-sub">${escapeHtml(account.subtitle)}</span>
          </div>
          <span class="account-item-balance ${balanceClass}">${formatCurrency(totals.total)}</span>
        </button>
      `;
    }).join("");

    dom.accountsNav.querySelectorAll("[data-account-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.getAttribute("data-account-id");
        if (nextId && nextId !== state.activeAccountId) {
          state.activeAccountId = nextId;
          setActiveAccountId(nextId);
          renderAll();
          syncAccountFromCloud(nextId);
          showToast(`Cambiaste a la ventana "${getActiveAccount().name}"`, "info");
        }
        closeDrawer();
      });
    });
  }

  function renderSummaryCells(totals) {
    const formattedTotal = formatCurrency(totals.total);
    const formattedIncome = formatCurrency(totals.income);
    const formattedExpenses = formatCurrency(totals.expenses);
    const formattedSavings = formatCurrency(totals.savings);

    dom.mainTotal.textContent = formattedTotal;
    dom.mainIncome.textContent = formattedIncome;
    dom.mainDebt.textContent = formattedExpenses;
    if (dom.mainSavings) dom.mainSavings.textContent = formattedSavings;
    applyTotalStyle(dom.mainTotal, totals.total);

    dom.regTotal.textContent = formattedTotal;
    dom.regIncome.textContent = formattedIncome;
    dom.regDebt.textContent = formattedExpenses;
    if (dom.regSavings) dom.regSavings.textContent = formattedSavings;
    applyTotalStyle(dom.regTotal, totals.total);
  }

  function renderTrendPill(totals, count) {
    dom.flowTrendPill.classList.remove("positive", "negative", "neutral");
    if (count === 0) {
      dom.flowTrendPill.classList.add("neutral");
      dom.flowTrendPill.textContent = "Sin cambios";
    } else if (totals.total > 0) {
      dom.flowTrendPill.classList.add("positive");
      dom.flowTrendPill.textContent = "Balance positivo";
    } else if (totals.total < 0) {
      dom.flowTrendPill.classList.add("negative");
      dom.flowTrendPill.textContent = "Balance negativo";
    } else {
      dom.flowTrendPill.classList.add("neutral");
      dom.flowTrendPill.textContent = "En equilibrio";
    }
  }

  function renderMovementsTable(movements) {
    dom.movementsEmpty.style.display = movements.length === 0 ? "block" : "none";
    dom.movementsTbody.innerHTML = movements
      .map((m) => {
        const isIncome = m.type === "ingreso";
        const isSavings = m.type === "ahorro";
        const label = isIncome ? "Ingreso" : isSavings ? "Ahorro" : "Gastos";
        const sign = isIncome ? "+" : isSavings ? "" : "-";
        return `
          <tr>
            <td>${escapeHtml(m.date)}</td>
            <td><span class="type-pill ${m.type}">${label}</span></td>
            <td>${escapeHtml(m.description)}</td>
            <td class="text-right amount-${m.type}">
              ${sign}${formatCurrency(m.amount)}
            </td>
            <td class="text-center">
              <button type="button" class="btn btn-outline btn-sm" data-edit-id="${escapeHtml(m.id)}">
                Editar
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    dom.movementsTbody.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openEditEntryModal(btn.getAttribute("data-edit-id"));
      });
    });
  }

  function renderAll() {
    const account = getActiveAccount();
    const movements = getCurrentMovements();
    const totals = calculateTotals(movements);
    const monthInfo = getCurrentMonthInfo();

    dom.activeAccountName.textContent = account.name;
    dom.registroTitle.textContent = `Registro — ${account.name}`;
    dom.movementsBadge.textContent = `${movements.length} ${movements.length === 1 ? "movimiento" : "movimientos"}`;
    if (dom.monthSubtitle) {
      dom.monthSubtitle.textContent = `${monthInfo.monthName} ${monthInfo.year} · ${monthInfo.daysInMonth} días`;
    }
    if (dom.flowChartTitle) {
      dom.flowChartTitle.textContent = `Flujo Neto — ${monthInfo.monthName} (${monthInfo.daysInMonth} días)`;
    }

    renderSummaryCells(totals);
    renderTrendPill(totals, movements.length);
    renderMovementsTable(movements);
    renderAccountsMenu();
    renderComparisonChart(dom.comparisonChart, totals);
    renderFlowChart(dom.flowChart, movements);
  }

  function openRegistroModal() {
    renderAll();
    dom.registroModal.hidden = false;
  }

  function closeRegistroModal() {
    dom.registroModal.hidden = true;
  }

  function openNewEntryModal(type) {
    state.editingId = null;
    dom.entryModalTitle.textContent =
      type === "ingreso" ? "Nuevo Ingreso" : type === "ahorro" ? "Nuevo Ahorro" : "Nuevo Gasto";
    dom.entryType.value = type;
    dom.entryTypeGroup.hidden = true;
    dom.entryAmount.value = "";
    dom.entryDescription.value = "";
    dom.entryError.hidden = true;
    dom.btnDeleteEntry.hidden = true;
    dom.entryModal.hidden = false;
    window.setTimeout(() => dom.entryAmount.focus(), 40);
  }

  function openEditEntryModal(movementId) {
    const movements = getCurrentMovements();
    const item = movements.find((m) => m.id === movementId);
    if (!item) return;

    state.editingId = item.id;
    dom.entryModalTitle.textContent = "Editar movimiento";
    dom.entryType.value = item.type;
    dom.entryTypeGroup.hidden = false;
    dom.entryAmount.value = item.amount.toFixed(2);
    dom.entryDescription.value = item.description;
    dom.entryError.hidden = true;
    dom.btnDeleteEntry.hidden = false;
    dom.entryModal.hidden = false;
    window.setTimeout(() => dom.entryAmount.focus(), 40);
  }

  function closeEntryModal() {
    dom.entryModal.hidden = true;
    state.editingId = null;
  }

  function validateAmountInput(rawValue) {
    const raw = String(rawValue ?? "").trim().replace(",", ".");
    if (!raw) {
      return { valid: false, message: "Ingresa un monto." };
    }
    if (raw.startsWith("-") || raw.includes("-")) {
      return { valid: false, message: "El monto no puede ser negativo." };
    }
    if (/^0\d/.test(raw)) {
      return { valid: false, message: "El monto no puede llevar ceros a la izquierda (ejemplo válido: 50)." };
    }
    if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(raw)) {
      return { valid: false, message: "Formato inválido. Usa un número positivo con máximo 2 decimales (ej. 50 o 50.25)." };
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) {
      return { valid: false, message: "El monto debe ser mayor a 0." };
    }
    return { valid: true, value: Math.round((num + Number.EPSILON) * 100) / 100 };
  }

  function handleEntrySubmit(event) {
    event.preventDefault();

    const validation = validateAmountInput(dom.entryAmount.value);
    const description = dom.entryDescription.value.trim();
    const type =
      dom.entryType.value === "ingreso"
        ? "ingreso"
        : dom.entryType.value === "ahorro"
          ? "ahorro"
          : "gasto";

    if (!validation.valid) {
      dom.entryError.textContent = validation.message;
      dom.entryError.hidden = false;
      dom.entryAmount.classList.add("input-invalid");
      dom.entryAmount.focus();
      return;
    }

    dom.entryAmount.classList.remove("input-invalid");
    const amount = validation.value;

    if (!description) {
      dom.entryError.textContent = "Escribe una descripción breve del movimiento.";
      dom.entryError.hidden = false;
      dom.entryDescription.focus();
      return;
    }

    const movements = getCurrentMovements();

    if (state.editingId) {
      const idx = movements.findIndex((m) => m.id === state.editingId);
      if (idx !== -1) {
        const updated = {
          ...movements[idx],
          type,
          amount,
          description
        };
        movements[idx] = updated;
        saveMovements(state.activeAccountId, movements);
        upsertCloudMovement(state.activeAccountId, updated).catch(() => {
          showToast("Guardado local, pero no se pudo sincronizar con la nube.", "error");
        });
        showToast("Movimiento actualizado correctamente.", "success");
      }
    } else {
      const created = {
        id: generateId(),
        date: new Date().toISOString().slice(0, 10),
        type,
        amount,
        description
      };
      movements.push(created);
      saveMovements(state.activeAccountId, movements);
      upsertCloudMovement(state.activeAccountId, created).catch(() => {
        showToast("Guardado local, pero no se pudo sincronizar con la nube.", "error");
      });
      showToast(
        type === "ingreso"
          ? "Ingreso registrado correctamente."
          : type === "ahorro"
            ? "Ahorro registrado correctamente."
            : "Gasto registrado correctamente.",
        "success"
      );
    }

    closeEntryModal();
    renderAll();
  }

  function handleDeleteSingleEntry() {
    if (!state.editingId) return;
    const deletedId = state.editingId;
    const movements = getCurrentMovements().filter((m) => m.id !== deletedId);
    saveMovements(state.activeAccountId, movements);
    deleteCloudMovement(deletedId).catch(() => {
      showToast("Eliminado local, pero falló la sincronización en la nube.", "error");
    });
    closeEntryModal();
    renderAll();
    showToast("Movimiento eliminado.", "info");
  }

  function openConfirmModal(title, message, onConfirm) {
    dom.confirmTitle.textContent = title;
    dom.confirmMessage.textContent = message;
    state.confirmAction = onConfirm;
    dom.confirmModal.hidden = false;
  }

  function closeConfirmModal() {
    dom.confirmModal.hidden = true;
    state.confirmAction = null;
  }

  function handleSaveMarkdown() {
    const account = getActiveAccount();
    const movements = getCurrentMovements();
    try {
      const filename = exportPdfReport(account, movements);
      showToast(`PDF descargado: "${filename}".`, "success");
    } catch (err) {
      showToast(err.message || "No se pudo generar el PDF.", "error");
    }
  }

  function handleLoadMarkdown(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buffer = reader.result;
        const text =
          buffer instanceof ArrayBuffer
            ? new TextDecoder("latin1").decode(new Uint8Array(buffer))
            : String(buffer || "");
        const { movements, sourceAccountName } = parseMarkdownBackup(text);
        saveMovements(state.activeAccountId, movements);
        replaceCloudMovements(state.activeAccountId, movements).catch(() => {
          showToast("Cargado local, pero no se pudo sincronizar con la nube.", "error");
        });
        renderAll();
        const origin = sourceAccountName ? ` (respaldo de ${sourceAccountName})` : "";
        showToast(`Se cargaron ${movements.length} movimientos${origin}.`, "success");
      } catch (err) {
        showToast(err.message || "Error al leer el archivo.", "error");
      }
    };
    reader.onerror = () => {
      showToast("No se pudo abrir el archivo seleccionado.", "error");
    };
    reader.readAsArrayBuffer(file);
  }

  function bindEvents() {
    dom.menuToggle.addEventListener("click", openDrawer);
    dom.drawerClose.addEventListener("click", closeDrawer);
    dom.drawerOverlay.addEventListener("click", closeDrawer);

    dom.btnOpenRegistro.addEventListener("click", openRegistroModal);
    dom.btnCloseRegistro.addEventListener("click", closeRegistroModal);
    dom.registroModal.addEventListener("click", (e) => {
      if (e.target === dom.registroModal) closeRegistroModal();
    });

    dom.btnAddIncome.addEventListener("click", () => openNewEntryModal("ingreso"));
    dom.btnAddDebt.addEventListener("click", () => openNewEntryModal("gasto"));
    if (dom.btnAddSavings) {
      dom.btnAddSavings.addEventListener("click", () => openNewEntryModal("ahorro"));
    }
    dom.btnSaveMd.addEventListener("click", handleSaveMarkdown);
    dom.btnLoadMd.addEventListener("click", () => dom.mdFileInput.click());
    dom.mdFileInput.addEventListener("change", handleLoadMarkdown);
    dom.btnClearAll.addEventListener("click", () => {
      const account = getActiveAccount();
      const movements = getCurrentMovements();
      if (movements.length === 0) {
        showToast("El registro ya está en cero.", "info");
        return;
      }
      openConfirmModal(
        "Eliminar Registro",
        `¿Seguro que deseas borrar todos los movimientos de "${account.name}"? Todo quedará en cero.`,
        () => {
          clearMovements(state.activeAccountId);
          clearCloudMovements(state.activeAccountId).catch(() => {
            showToast("Borrado local, pero no se pudo sincronizar en la nube.", "error");
          });
          renderAll();
          showToast(`Registro de "${account.name}" reiniciado a cero.`, "info");
        }
      );
    });

    dom.btnCloseEntry.addEventListener("click", closeEntryModal);
    dom.btnCancelEntry.addEventListener("click", closeEntryModal);
    dom.btnDeleteEntry.addEventListener("click", handleDeleteSingleEntry);
    dom.entryForm.addEventListener("submit", handleEntrySubmit);
    dom.entryAmount.addEventListener("input", () => {
      dom.entryAmount.classList.remove("input-invalid");
      if (!dom.entryError.hidden) {
        dom.entryError.hidden = true;
      }
    });
    dom.entryModal.addEventListener("click", (e) => {
      if (e.target === dom.entryModal) closeEntryModal();
    });

    dom.btnConfirmCancel.addEventListener("click", closeConfirmModal);
    dom.btnConfirmOk.addEventListener("click", () => {
      const action = state.confirmAction;
      closeConfirmModal();
      if (typeof action === "function") action();
    });
    dom.confirmModal.addEventListener("click", (e) => {
      if (e.target === dom.confirmModal) closeConfirmModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!dom.confirmModal.hidden) closeConfirmModal();
      else if (!dom.entryModal.hidden) closeEntryModal();
      else if (!dom.registroModal.hidden) closeRegistroModal();
      else closeDrawer();
    });

    let resizeTimer;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const movements = getCurrentMovements();
        renderComparisonChart(dom.comparisonChart, calculateTotals(movements));
        renderFlowChart(dom.flowChart, movements);
      }, 120);
    });
  }

  async function syncAccountFromCloud(accountId) {
    try {
      await fetchCloudMovements(accountId);
      if (state.activeAccountId === accountId) {
        renderAll();
      }
    } catch {
      // Mantiene datos locales en caso de no haber conexión o si la tabla aún no existe
    }
  }

  async function syncAllFromCloud() {
    await Promise.allSettled(ACCOUNTS.map((acc) => fetchCloudMovements(acc.id)));
    renderAll();
  }

  bindEvents();
  renderAll();
  syncAllFromCloud();
})();
