/**
 * Explicit foreign-key relation map for LegalEase PostgreSQL tables.
 * Used by the query builder to translate embedded relation selects into
 * native PostgreSQL JOINs with JSONB aggregation.
 */

export interface RelationDef {
  targetTable: string;
  localColumn: string;
  foreignColumn: string;
}

/**
 * Keyed by either explicit FK constraint name (e.g. `appointments_citizen_id_fkey`)
 * or `<sourceTable>.<targetTable>` fallback.
 */
export const RELATION_MAP: Record<string, RelationDef> = {
  // Explicit FK hint names
  appointments_citizen_id_fkey: {
    targetTable: "profiles",
    localColumn: "citizen_id",
    foreignColumn: "id",
  },
  appointments_lawyer_id_fkey: {
    targetTable: "profiles",
    localColumn: "lawyer_id",
    foreignColumn: "id",
  },
  appointments_lawyer_profile_fkey: {
    targetTable: "lawyer_profiles",
    localColumn: "lawyer_id",
    foreignColumn: "id",
  },
  consultation_sessions_appointment_id_fkey: {
    targetTable: "appointments",
    localColumn: "appointment_id",
    foreignColumn: "id",
  },
  payments_citizen_id_fkey: {
    targetTable: "profiles",
    localColumn: "citizen_id",
    foreignColumn: "id",
  },
  payments_lawyer_id_fkey: {
    targetTable: "profiles",
    localColumn: "lawyer_id",
    foreignColumn: "id",
  },
  payments_appointment_id_fkey: {
    targetTable: "appointments",
    localColumn: "appointment_id",
    foreignColumn: "id",
  },
  reviews_citizen_id_fkey: {
    targetTable: "profiles",
    localColumn: "citizen_id",
    foreignColumn: "id",
  },
  reviews_lawyer_id_fkey: {
    targetTable: "profiles",
    localColumn: "lawyer_id",
    foreignColumn: "id",
  },
  appointment_messages_sender_id_fkey: {
    targetTable: "profiles",
    localColumn: "sender_id",
    foreignColumn: "id",
  },
  support_tickets_user_id_fkey: {
    targetTable: "profiles",
    localColumn: "user_id",
    foreignColumn: "id",
  },
  admin_audit_logs_admin_id_fkey: {
    targetTable: "profiles",
    localColumn: "admin_id",
    foreignColumn: "id",
  },
  notifications_user_id_fkey: {
    targetTable: "profiles",
    localColumn: "user_id",
    foreignColumn: "id",
  },

  // Implicit table-to-table defaults
  "lawyer_profiles.profiles": {
    targetTable: "profiles",
    localColumn: "id",
    foreignColumn: "id",
  },
  "profiles.lawyer_profiles": {
    targetTable: "lawyer_profiles",
    localColumn: "id",
    foreignColumn: "id",
  },
  "lawyer_verifications.profiles": {
    targetTable: "profiles",
    localColumn: "lawyer_id",
    foreignColumn: "id",
  },
  "consultation_sessions.appointments": {
    targetTable: "appointments",
    localColumn: "appointment_id",
    foreignColumn: "id",
  },
  "legal_chunks.legal_documents": {
    targetTable: "legal_documents",
    localColumn: "document_id",
    foreignColumn: "id",
  },
  "messages.conversations": {
    targetTable: "conversations",
    localColumn: "conversation_id",
    foreignColumn: "id",
  },
};

export function resolveRelation(
  sourceTable: string,
  targetTable: string,
  fkHint?: string
): RelationDef {
  if (fkHint && RELATION_MAP[fkHint]) {
    return RELATION_MAP[fkHint];
  }
  const key = `${sourceTable}.${targetTable}`;
  if (RELATION_MAP[key]) {
    return RELATION_MAP[key];
  }
  // Default heuristic: <singular>_id -> id
  const singular = targetTable.endsWith("s") ? targetTable.slice(0, -1) : targetTable;
  return {
    targetTable,
    localColumn: `${singular}_id`,
    foreignColumn: "id",
  };
}
