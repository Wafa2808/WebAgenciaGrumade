(function () {
  const { ACCOUNTS, ACTIVE_ACCOUNT_KEY, STORAGE_PREFIX } = window.WebWala.config;

  function getStorageKey(accountId) {
    return `${STORAGE_PREFIX}${accountId}`;
  }

  function getActiveAccountId() {
    const saved = localStorage.getItem(ACTIVE_ACCOUNT_KEY);
    const exists = ACCOUNTS.some((acc) => acc.id === saved);
    return exists ? saved : ACCOUNTS[0].id;
  }

  function setActiveAccountId(accountId) {
    localStorage.setItem(ACTIVE_ACCOUNT_KEY, accountId);
  }

  function roundMoney(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `mov-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeType(rawType) {
    if (rawType === "ingreso") return "ingreso";
    if (rawType === "gasto" || rawType === "gastos" || rawType === "debo") return "gasto";
    if (rawType === "ahorro") return "ahorro";
    return null;
  }

  function normalizeMovement(item) {
    if (!item || typeof item !== "object") return null;
    const type = normalizeType(String(item.type || "").toLowerCase());
    const amount = Number(item.amount);
    if (!type || !Number.isFinite(amount) || amount <= 0) return null;

    return {
      id: String(item.id || generateId()),
      date: item.date ? String(item.date) : new Date().toISOString().slice(0, 10),
      type,
      amount: roundMoney(amount),
      description: String(item.description || "").trim() || "Sin descripción"
    };
  }

  function getMovements(accountId) {
    try {
      const raw = localStorage.getItem(getStorageKey(accountId));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeMovement).filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveMovements(accountId, movements) {
    const clean = movements.map(normalizeMovement).filter(Boolean);
    localStorage.setItem(getStorageKey(accountId), JSON.stringify(clean));
    return clean;
  }

  function clearMovements(accountId) {
    localStorage.setItem(getStorageKey(accountId), JSON.stringify([]));
  }

  function calculateTotals(movements) {
    let income = 0;
    let expenses = 0;
    let savings = 0;

    for (const item of movements) {
      if (item.type === "ingreso") {
        income += item.amount;
      } else if (item.type === "gasto") {
        expenses += item.amount;
      } else if (item.type === "ahorro") {
        savings += item.amount;
      }
    }

    return {
      income: roundMoney(income),
      expenses: roundMoney(expenses),
      savings: roundMoney(savings),
      // Ahorro NO se junta con Total, Ingreso ni Gastos
      total: roundMoney(income - expenses)
    };
  }

  window.WebWala.storage = {
    getActiveAccountId,
    setActiveAccountId,
    getMovements,
    saveMovements,
    clearMovements,
    calculateTotals,
    generateId,
    normalizeMovement
  };
})();
