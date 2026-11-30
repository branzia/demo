import "server-only";

/** WhatsApp Cloud API webhook (filled in with the WhatsApp module). */
export async function handleWhatsAppWebhook(_raw: string, _signature: string | null): Promise<boolean> {
  return false;
}
