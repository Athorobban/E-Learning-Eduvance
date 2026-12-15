"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, MessageCircle, RotateCcw, Send, Sparkles, User, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "model";
  content: string;
}

const WELCOME_MESSAGE: Message = {
  id: "welcome-msg",
  role: "model",
  content: "Halo! Aku Kak Edu, teman belajarmu di Eduvance. Ada materi pelajaran, tugas, atau soal yang ingin kita pelajari bersama hari ini?",
};

const QUICK_PROMPTS = ["Tugas apa yang belum aku kerjakan?", "Bantu jelaskan materi pelajaran terbaru", "Bimbing aku cara mengerjakan soal"];

export default function ChatbotSiswa() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, isOpen]);

  // Fokus otomatis ke input saat jendela chat dibuka
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInputValue("");
    setIsLoading(true);

    try {
      // Kirim riwayat percakapan (tanpa pesan sambutan awal) ke server
      const historyPayload = updatedMessages
        .filter((m) => m.id !== "welcome-msg")
        .slice(0, -1)
        .slice(-10)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const res = await fetch("/api/chat-siswa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal menghubungi Kak Edu.");
      }

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        role: "model",
        content: data.reply,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const errorText = err instanceof Error ? err.message : "Maaf, koneksi sedang terganggu. Coba kirim ulang pertanyaanmu ya!";

      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "model",
          content: errorText,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputValue);
  };

  const handleResetChat = () => {
    if (isLoading) return;
    setMessages([WELCOME_MESSAGE]);
    setInputValue("");
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* JENDELA CHATBOT */}
      {isOpen && (
        <div className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[390px] h-[520px] max-h-[80vh] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* HEADER CHAT */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center border border-white/30">
                <Bot className="size-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-base leading-none">Kak Edu AI</h3>
                  <Sparkles className="size-3.5 text-amber-300" />
                </div>
                <p className="text-xs text-blue-100 mt-1">Teman Belajar Siswa SD</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button type="button" onClick={handleResetChat} title="Mulai obrolan baru" aria-label="Mulai obrolan baru" className="p-2 rounded-xl hover:bg-white/15 transition-colors text-blue-100 hover:text-white">
                <RotateCcw className="size-4" />
              </button>
              <button type="button" onClick={() => setIsOpen(false)} title="Tutup chat" aria-label="Tutup chat" className="p-2 rounded-xl hover:bg-white/15 transition-colors text-blue-100 hover:text-white">
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* AREA PESAN */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/70">
            {messages.map((msg) => {
              const isUser = msg.role === "user";

              return (
                <div key={msg.id} className={cn("flex items-end gap-2.5", isUser ? "justify-end" : "justify-start")}>
                  {!isUser && (
                    <div className="size-7 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mb-0.5">
                      <Bot className="size-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      "max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line shadow-xs",
                      isUser ? "bg-blue-600 text-white rounded-br-sm" : "bg-white text-slate-700 border border-slate-200/80 rounded-bl-sm",
                    )}
                  >
                    {msg.content}
                  </div>

                  {isUser && (
                    <div className="size-7 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 mb-0.5">
                      <User className="size-4" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* INDIKATOR MENGETIK */}
            {isLoading && (
              <div className="flex items-end gap-2.5 justify-start">
                <div className="size-7 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Bot className="size-4" />
                </div>
                <div className="bg-white border border-slate-200 px-4 py-3 rounded-2xl rounded-bl-sm flex items-center gap-1.5">
                  <span className="size-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="size-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="size-2 bg-blue-500 rounded-full animate-bounce" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* TOMBOL PERTANYAAN CEPAT (QUICK PROMPTS) */}
          {messages.length <= 2 && !isLoading && (
            <div className="px-4 py-2.5 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/70 px-3 py-1.5 rounded-full whitespace-nowrap transition-colors shrink-0"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* FORM INPUT PESAN */}
          <form onSubmit={handleFormSubmit} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Tanya Kak Edu di sini..."
              disabled={isLoading}
              maxLength={1000}
              className="flex-1 text-sm bg-slate-100 focus:bg-white border border-transparent focus:border-blue-500 rounded-xl px-3.5 py-2.5 outline-none transition-all text-slate-800 placeholder:text-slate-400"
            />
            <Button type="submit" size="icon" disabled={isLoading || !inputValue.trim()} aria-label="Kirim pesan" className="size-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shrink-0">
              <Send className="size-4" />
            </Button>
          </form>
        </div>
      )}

      {/* TOMBOL FLOATING CHAT */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Tutup asisten belajar" : "Buka asisten belajar Kak Edu"}
        className={cn(
          "size-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95",
          isOpen ? "bg-slate-800 text-white hover:bg-slate-900" : "bg-blue-600 text-white hover:bg-blue-700",
        )}
      >
        {isOpen ? <X className="size-6" /> : <MessageCircle className="size-7" />}
      </button>
    </div>
  );
}
