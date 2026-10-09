import { MAJOR_SLOTS, WORLDS_QUOTA, EXTRA_SLOT_REGION } from "./config.js";

// Répartit les 16 slots de Major. Les slots d'une région absente et le 16e slot vont à EXTRA_SLOT_REGION.
export function resolveSlots(activeRegions) {
  const slots = {};
  let spare = 1; // le 16e slot
  for (const [region, n] of Object.entries(MAJOR_SLOTS)) {
    if (activeRegions.includes(region)) slots[region] = n;
    else spare += n;
  }
  slots[EXTRA_SLOT_REGION] = (slots[EXTRA_SLOT_REGION] ?? 0) + spare;
  return slots;
}

// Même principe pour les quotas Worlds. Le slot bonus est ajouté plus tard.
export function resolveWorldsQuota(activeRegions) {
  const quota = {};
  let spare = 0;
  for (const [region, n] of Object.entries(WORLDS_QUOTA)) {
    if (activeRegions.includes(region)) quota[region] = n;
    else spare += n;
  }
  quota[EXTRA_SLOT_REGION] = (quota[EXTRA_SLOT_REGION] ?? 0) + spare;
  return quota;
}