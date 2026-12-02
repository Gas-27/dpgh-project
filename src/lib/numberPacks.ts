export type NumberPackNetwork = "mixed" | "mtn" | "telecel";

export const PUBLIC_NUMBER_PACKS = [
  { count: 250, price: 1.5 },
  { count: 500, price: 3 },
  { count: 1000, price: 6 },
] as const;

export const NUMBER_PACK_NETWORKS: { value: NumberPackNetwork; label: string }[] = [
  { value: "mixed", label: "MTN + Telecel" },
  { value: "mtn", label: "MTN only" },
  { value: "telecel", label: "Telecel only" },
];

export const getPublicPackPrice = (count: number) => PUBLIC_NUMBER_PACKS.find((pack) => pack.count === count)?.price ?? 0;
