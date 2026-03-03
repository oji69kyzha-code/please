/**
 * Shared code between client and server
 * Useful to share types between client and server
 * and/or small pure JS functions that can be used on both client and server
 */

/**
 * Example response type for /api/demo
 */
export interface DemoResponse {
  message: string;
}

export interface WhatsAppStatus {
  isReady: boolean;
  qr: string | null;
}

export interface LeadMessage {
  phone: string;
  name?: string;
}

export interface SendMessageRequest {
  leads: LeadMessage[];
  text: string;
  media?: {
    buffer: string; // Base64 encoded for JSON transport, or we use Multipart/form-data for image/text
    mimetype: string;
  };
}

export interface BulkSendUpdate {
  phone: string;
  status: 'sent' | 'failed';
  error?: string;
}
