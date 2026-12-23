export const formatMoney = (cents: number): string => `EUR ${(cents / 100).toFixed(2)}`;
