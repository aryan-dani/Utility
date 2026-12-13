// Build-time switches let each collection retire Firestore after its reconciliation.
export const legacyPlannerEnabled = process.env.NEXT_PUBLIC_UTILITY_LEGACY_PLANNER !== "0";
export const legacySrsEnabled = process.env.NEXT_PUBLIC_UTILITY_LEGACY_SRS !== "0";
