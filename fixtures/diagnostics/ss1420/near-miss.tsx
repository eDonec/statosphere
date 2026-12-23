export const cart = $store({ count: 0 }, { persist: "local", key: "cart" });
export const drawer = $store({ open: false });
