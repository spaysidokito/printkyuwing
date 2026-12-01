import { supabase } from "@/integrations/supabase/client";
import { STORAGE_BUCKET, type SupportedMimeType, type UploadTicket } from "@/lib/print-types";

export async function uploadFileWithTicket(
  ticket: UploadTicket,
  file: File,
  mimeType: SupportedMimeType,
): Promise<void> {
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .uploadToSignedUrl(ticket.path, ticket.token, file, {
      contentType: mimeType,
      cacheControl: "3600",
    });

  if (error) {
    throw new Error(error.message || `Failed to upload "${file.name}".`);
  }
}
