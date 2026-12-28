import { MAJOR_SLOTS, WORLDS_QUOTA, EXTRA_SLOT_REGION } from "./config.js";

// Répartit les 16 slots de Major. Les slots d'une région absente et le 16e slot vont à EXTRA_SLOT_REGION.
// base : répartition issue d'un bilan des régions (16 slots déjà répartis), à la place de MAJOR_SLOTS.
export function resolveSlots(activeRegions, base = null) {
  const slots = {};
  let spare = base ? 0 : 1; // le 16e slot
  for (const [region, n] of Object.entries(base ?? MAJOR_SLOTS)) {
    if (activeRegions.includes(region)) slots[region] = n;
    else spare += n;
  }
  slots[EXTRA_SLOT_REGION] = (slots[EXTRA_SLOT_REGION] ?? 0) + spare;
  return slots;
}

/** Slots avant le Kick-Off : le slot en jeu est retiré à la région qui l'avait (ou à la plus servie). */
export function withoutKickoffSlot(slots) {
  const from = slots[EXTRA_SLOT_REGION] > 1 ? EXTRA_SLOT_REGION : Object.keys(slots).sort((a, b) => slots[b] - slots[a])[0];
  return { ...slots, [from]: slots[from] - 1 };
}

// Même principe pour les quotas Worlds. Le slot bonus est ajouté plus tard.
export function resolveWorldsQuota(activeRegions, base = null) {
  const quota = {};
  let spare = 0;
  for (const [region, n] of Object.entries(base ?? WORLDS_QUOTA)) {
    if (activeRegions.includes(region)) quota[region] = n;
    else spare += n;
  }
  quota[EXTRA_SLOT_REGION] = (quota[EXTRA_SLOT_REGION] ?? 0) + spare;
  return quota;
}
