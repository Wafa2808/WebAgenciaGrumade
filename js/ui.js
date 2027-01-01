(function () {
  function formatCurrency(value) {
    const num = Number(value) || 0;
    const formatted = Math.abs(num).toLocaleString("es-ES", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return num < 0 ? `-$${formatted}` : `$${formatted}`;
  }

  function applyTotalStyle(element, total) {
    element.classList.remove("positive", "negative", "neutral");
    if (total > 0) {
      element.classList.add("positive");
    } else if (total < 0) {
      element.classList.add("negative");
    } else {
      element.classList.add("neutral");
    }
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text ?? "");
    return div.innerHTML;
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    window.setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(16px)";
      toast.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      window.setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  window.WebWala.ui = {
    formatCurrency,
    applyTotalStyle,
    escapeHtml,
    showToast
  };
})();
