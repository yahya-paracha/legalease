import { createClient } from "@/lib/db/server";
import type { CitizenDocument } from "@/lib/types/legal";

function normalizeCitizenDocument(row: Record<string, unknown>): CitizenDocument {
  return {
    id: String(row.id ?? ""),
    citizen_id: String(row.citizen_id ?? ""),
    template_type: String(row.template_type || row.document_type || "legal_notice"),
    title: String(row.title ?? "Legal Document"),
    form_data:
      row.form_data && typeof row.form_data === "object"
        ? (row.form_data as Record<string, string>)
        : {},
    generated_content: String(row.generated_content ?? ""),
    status:
      row.status === "draft" || row.status === "finalized"
        ? row.status
        : "generated",
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

export async function getCitizenDocuments(citizenId: string): Promise<CitizenDocument[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("citizen_documents")
    .select("*")
    .eq("citizen_id", citizenId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(normalizeCitizenDocument);
}

export async function getCitizenDocumentById(
  id: string,
  citizenId: string
): Promise<CitizenDocument | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("citizen_documents")
    .select("*")
    .eq("id", id)
    .eq("citizen_id", citizenId)
    .maybeSingle();

  if (error || !data) return null;
  return normalizeCitizenDocument(data as Record<string, unknown>);
}

export async function saveCitizenDocument(input: {
  id?: string;
  citizenId: string;
  templateType: string;
  title: string;
  formData: Record<string, string>;
  generatedContent: string;
  status: "draft" | "generated" | "finalized";
}): Promise<{ success: boolean; document?: CitizenDocument; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { success: false, error: "Database unavailable" };

  const nowIso = new Date().toISOString();
  const sizeBytes = Buffer.byteLength(input.generatedContent, "utf8");

  if (input.id) {
    const { data, error } = await supabase
      .from("citizen_documents")
      .update({
        title: input.title,
        document_type: input.templateType,
        template_type: input.templateType,
        form_data: input.formData,
        generated_content: input.generatedContent,
        file_size_bytes: sizeBytes,
        mime_type: "text/plain",
        status: input.status,
        updated_at: nowIso,
      })
      .eq("id", input.id)
      .eq("citizen_id", input.citizenId)
      .select("*")
      .single();

    if (error || !data) return { success: false, error: error?.message };
    return {
      success: true,
      document: normalizeCitizenDocument(data as Record<string, unknown>),
    };
  }

  const { data, error } = await supabase
    .from("citizen_documents")
    .insert({
      citizen_id: input.citizenId,
      document_type: input.templateType,
      template_type: input.templateType,
      title: input.title,
      form_data: input.formData,
      generated_content: input.generatedContent,
      file_url: "",
      file_size_bytes: sizeBytes,
      mime_type: "text/plain",
      status: input.status,
      updated_at: nowIso,
    })
    .select("*")
    .single();

  if (error || !data) return { success: false, error: error?.message };
  return {
    success: true,
    document: normalizeCitizenDocument(data as Record<string, unknown>),
  };
}

export async function deleteCitizenDocument(
  id: string,
  citizenId: string
): Promise<{ success: boolean }> {
  const supabase = await createClient();
  if (!supabase) return { success: false };

  const { error } = await supabase
    .from("citizen_documents")
    .delete()
    .eq("id", id)
    .eq("citizen_id", citizenId);

  return { success: !error };
}
