import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GEMINI_FALLBACK_MODELS, getGeminiClient } from "@/lib/gemini";
import { chatRequestSchema } from "@/validations/chat-validation";

function formatDeadline(isoDate: string | null): string {
  if (!isoDate) return "Tanpa batas waktu";
  return new Date(isoDate).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isModelNotFoundError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const status = "status" in err ? (err as { status?: number }).status : undefined;
  const message = "message" in err ? String((err as { message?: unknown }).message) : "";
  return status === 404 || message.includes("404") || message.includes("NOT_FOUND");
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // 1. Verifikasi sesi login siswa
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Sesi kamu sudah berakhir. Silakan masuk (login) kembali ya!" }, { status: 401 });
    }

    // 2. Validasi body request
    const rawBody = await request.json();
    const parsed = chatRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Format pesan tidak valid." }, { status: 400 });
    }

    const { message, history } = parsed.data;

    // 3. Ambil konteks pembelajaran aktual siswa dari Supabase secara paralel
    const [profileRes, materiRes, tugasRes, pengumpulanRes, quizRes, attemptRes] = await Promise.all([
      supabase.from("profiles").select("name, role").eq("id", user.id).single(),
      supabase.from("materi").select("judul, kategori, kelas, pertemuan").order("created_at", { ascending: false }).limit(6),
      supabase.from("tugas").select("id, judul, deadline").order("created_at", { ascending: false }).limit(6),
      supabase.from("tugas_pengumpulan").select("tugas_id, status, nilai").eq("siswa_id", user.id),
      supabase.from("quizzes").select("id, title").order("created_at", { ascending: false }).limit(5),
      supabase.from("quiz_attempts").select("quiz_id, score, completed_at").eq("student_id", user.id).not("completed_at", "is", null),
    ]);

    const studentName = profileRes.data?.name || "Adik Hebat";

    const materiSummary =
      (materiRes.data ?? []).length > 0 ? materiRes.data!.map((m) => `- ${m.judul} (Kategori: ${m.kategori || "Umum"}, Kelas: ${m.kelas || "-"}, Pertemuan: ${m.pertemuan ?? "-"})`).join("\n") : "- Belum ada materi yang diunggah guru.";

    const submissionMap = new Map((pengumpulanRes.data ?? []).map((p) => [p.tugas_id, p]));
    const tugasSummary =
      (tugasRes.data ?? []).length > 0
        ? tugasRes
            .data!.map((t) => {
              const sub = submissionMap.get(t.id);
              const statusText = !sub ? "Belum dikerjakan" : sub.status === "graded" ? `Sudah dinilai (Nilai: ${sub.nilai ?? 0}/100)` : "Sudah dikumpulkan (menunggu nilai guru)";
              return `- ${t.judul} | Tenggat: ${formatDeadline(t.deadline)} | Status: ${statusText}`;
            })
            .join("\n")
        : "- Belum ada tugas aktif.";

    const attemptMap = new Map((attemptRes.data ?? []).map((a) => [a.quiz_id, a]));
    const quizSummary =
      (quizRes.data ?? []).length > 0
        ? quizRes
            .data!.map((q) => {
              const att = attemptMap.get(q.id);
              const statusText = att ? `Sudah selesai (Skor: ${att.score}/100)` : "Belum dikerjakan";
              return `- ${q.title} | Status: ${statusText}`;
            })
            .join("\n")
        : "- Belum ada kuis tersedia.";

    // 4. Instruksi Sistem Khusus Tutor Pendamping Siswa Sekolah Dasar (SD)
    const systemInstruction = `
Kamu adalah "Kak Edu", asisten belajar AI yang ramah, sabar, ceria, dan suportif di platform E-Learning Eduvance untuk siswa Sekolah Dasar (SD) usia 6–12 tahun.

PROFIL SISWA SAAT INI:
- Nama Siswa: ${studentName}

DATA PEMBELAJARAN SISWA DI EDUVANCE:
[Daftar Materi Terbaru]
${materiSummary}

[Daftar Tugas & Status Siswa]
${tugasSummary}

[Daftar Kuis & Hasil Siswa]
${quizSummary}

ATURAN WAJIB DALAM MENJAWAB:
1. Sapa siswa dengan hangat menggunakan namanya ("${studentName}") secara natural.
2. Gunakan bahasa Indonesia yang sederhana, sopan, kalimat pendek, mudah dipahami anak SD, dan berikan contoh dari kehidupan sehari-hari. Gunakan emoji secukupnya agar menyenangkan (maksimal 2-3 emoji per respons).
3. ANTI-CONTEK (SANGAT PENTING): Jika siswa meminta kunci jawaban langsung untuk soal tugas, PR, atau kuis, JANGAN langsung memberikan jawaban akhirnya. Bimbing siswa langkah demi langkah dengan pertanyaan pemancing atau contoh soal serupa agar siswa bisa menemukan jawabannya sendiri.
4. Gunakan data materi, tugas, dan kuis di atas apabila siswa bertanya tentang jadwal, tugas yang belum dikerjakan, atau ringkasan pelajaran mereka.
5. Jika siswa bertanya hal di luar pelajaran sekolah atau tidak aman untuk anak-anak, alihkan dengan lembut dan sopan kembali ke topik belajar sekolah.
6. Jaga jawaban tetap ringkas (maksimal 3-4 paragraf pendek atau poin-poin sederhana) agar tidak membuat siswa SD bosan membaca.
`.trim();

    // 5. Susun riwayat percakapan untuk multi-turn chat Gemini
    const contents = [
      ...history.map((item) => ({
        role: item.role,
        parts: [{ text: item.content }],
      })),
      {
        role: "user" as const,
        parts: [{ text: message }],
      },
    ];

    // 6. Panggil Google Gemini API dengan fallback model otomatis
    const ai = getGeminiClient();
    const uniqueModels = Array.from(new Set(GEMINI_FALLBACK_MODELS));
    let replyText: string | undefined;
    let lastError: unknown;

    for (const modelName of uniqueModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            temperature: 0.6,
            maxOutputTokens: 700,
          },
        });

        replyText = response.text?.trim();
        break;
      } catch (err) {
        lastError = err;
        if (!isModelNotFoundError(err)) {
          throw err;
        }
      }
    }

    if (replyText === undefined && lastError) {
      throw lastError;
    }

    return NextResponse.json({
      reply: replyText || "Maaf ya, Kak Edu sedang berpikir sebentar. Coba tanyakan sekali lagi dengan kalimat yang lebih singkat!",
    });
  } catch (error) {
    console.error("[CHAT_SISWA_ERROR]:", error);

    const status = typeof error === "object" && error !== null && "status" in error ? (error as { status?: number }).status : undefined;

    if (status === 429) {
      return NextResponse.json({ error: "Kak Edu sedang banyak menerima pertanyaan. Tunggu sebentar lalu coba lagi ya!" }, { status: 429 });
    }

    return NextResponse.json(
      {
        error: "Maaf, Kak Edu sedang mengalami gangguan koneksi. Coba beberapa saat lagi ya!",
      },
      { status: 500 },
    );
  }
}
