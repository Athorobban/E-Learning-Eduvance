import { z } from "zod";

export const chatMessageSchema = z.object({
  role: z.enum(["user", "model"]),
  content: z.string().trim().min(1, "Pesan tidak boleh kosong.").max(2000, "Pesan maksimal 2.000 karakter."),
});

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "Silakan ketik pertanyaanmu terlebih dahulu.").max(1000, "Pertanyaan maksimal 1.000 karakter."),
  history: z.array(chatMessageSchema).max(12).optional().default([]),
});

export type ChatMessageItem = z.infer<typeof chatMessageSchema>;
export type ChatRequestPayload = z.infer<typeof chatRequestSchema>;
