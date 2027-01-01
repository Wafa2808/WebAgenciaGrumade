window.WebWala = window.WebWala || {};

window.WebWala.config = {
  ACCOUNTS: [
    {
      id: "wala-alhamra",
      name: "Wala Alhamra",
      subtitle: "Cuenta independiente #1"
    },
    {
      id: "agencia-egrumade",
      name: "Agencia Grumade",
      subtitle: "Cuenta independiente #2"
    }
  ],
  STORAGE_PREFIX: "webwala_account_data_",
  ACTIVE_ACCOUNT_KEY: "webwala_active_account",
  SUPABASE: {
    URL: "https://xgqdeubmgwcxfrwahimm.supabase.co",
    KEY: "sb_publishable_pK9QG31ZN87cwAaGfyyzOw_aVld3vnD",
    TABLE: "movements"
  }
};
