export const currency = (amount?: string | number) =>
  new Intl.NumberFormat("es-BO", { style: "currency", currency: "BOB" }).format(
    Number(amount ?? 0),
  );
