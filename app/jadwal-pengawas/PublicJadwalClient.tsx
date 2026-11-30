"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Download,
    Search,
    Loader2,
    UserCheck,
    Link2,
    Check,
    ChevronDown,
    Users,
    CalendarClock,
} from "lucide-react";
import {
    buildExamLabels,
    buildTeacherPdfFilename,
    formatHeadmasterDisplay,
    formatIndonesianShortDate,
    generateTeacherSchedulePdf,
    type ExamConfigBasic,
    type TeacherGroup,
} from "@/features/invigilators/teacherSchedulePdf";

type PublicApiData = {
    config: ExamConfigBasic | null;
    school: { name: string; headmasterName: string | null } | null;
    teachers: TeacherGroup[];
};

export default function PublicJadwalClient({
    initialKode,
    initialGuruId,
    examConfigId,
}: {
    initialKode: string;
    initialGuruId: string;
    examConfigId: string;
}) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [payload, setPayload] = useState<PublicApiData | null>(null);

    const [selectedTeacherId, setSelectedTeacherId] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [pickerOpen, setPickerOpen] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [logoVisible, setLogoVisible] = useState(true);

    const hasDirectParam = Boolean(initialKode || initialGuruId);

    useEffect(() => {
        const url = examConfigId
            ? `/api/public/jadwal-pengawas?examConfigId=${encodeURIComponent(examConfigId)}`
            : "/api/public/jadwal-pengawas";

        fetch(url)
            .then((r) => r.json())
            .then((json) => {
                if (!json?.success) {
                    setError(json?.error || "Gagal memuat jadwal pengawas");
                    return;
                }
                const apiData = json.data as PublicApiData;
                setPayload(apiData);

                const list = apiData.teachers || [];
                if (list.length > 0) {
                    const byId = initialGuruId
                        ? list.find((t) => t.id === initialGuruId)
                        : undefined;
                    const byKode =
                        !byId && initialKode
                            ? list.find(
                                  (t) =>
                                      t.code.toLowerCase() === initialKode.trim().toLowerCase() ||
                                      parseInt(t.code, 10) === parseInt(initialKode.trim(), 10)
                              )
                            : undefined;

                    if (byId) {
                        setSelectedTeacherId(byId.id);
                        setPickerOpen(false);
                    } else if (byKode) {
                        setSelectedTeacherId(byKode.id);
                        setPickerOpen(false);
                    } else {
                        // Jika dibuka dari link umum (tanpa parameter guru/kode), tampilkan pemilih guru terbuka
                        setPickerOpen(true);
                    }
                }
            })
            .catch(() => setError("Gagal terhubung ke server"))
            .finally(() => setLoading(false));
    }, [examConfigId, initialGuruId, initialKode]);

    const teachers = useMemo(() => payload?.teachers ?? [], [payload]);
    const config = payload?.config ?? null;
    const school = payload?.school ?? null;

    const filteredTeachers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return teachers;
        return teachers.filter(
            (t) =>
                t.name.toLowerCase().includes(q) ||
                t.code.toLowerCase().includes(q)
        );
    }, [teachers, searchQuery]);

    const selectedTeacher = useMemo(
        () => teachers.find((t) => t.id === selectedTeacherId) ?? null,
        [teachers, selectedTeacherId]
    );

    const examLabels = useMemo(() => buildExamLabels(config), [config]);
    const schoolNameUpper = (school?.name || "MAN 3 NGAWI").trim().toUpperCase();
    const schoolNameTitle = useMemo(() => {
        const raw = (school?.name || "MAN 3 Ngawi").trim();
        return raw.toUpperCase() === "MAN 3 NGAWI" ? "MAN 3 Ngawi" : raw;
    }, [school]);
    const headmasterDisplay = useMemo(
        () => formatHeadmasterDisplay(school?.headmasterName),
        [school]
    );

    const handleSelectTeacher = (teacher: TeacherGroup) => {
        setSelectedTeacherId(teacher.id);
        setPickerOpen(false);
        // Perbarui URL di browser agar guru bisa langsung bookmark / bagikan link jadwalnya
        if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.delete("guru");
            if (teacher.code && teacher.code !== "-") {
                url.searchParams.set("kode", teacher.code);
            } else {
                url.searchParams.set("guru", teacher.id);
            }
            window.history.replaceState({}, "", url.toString());
        }
    };

    const handleDownloadPdf = async () => {
        if (!selectedTeacher) return;
        setDownloading(true);
        try {
            const doc = await generateTeacherSchedulePdf({
                teachers: [selectedTeacher],
                config,
                schoolName: school?.name,
                headmasterName: school?.headmasterName,
            });
            doc.save(buildTeacherPdfFilename(selectedTeacher.code, selectedTeacher.name));
        } catch (err) {
            console.error(err);
            alert("Gagal mengunduh PDF jadwal pengawas");
        } finally {
            setDownloading(false);
        }
    };

    const handleCopyPersonalLink = async () => {
        if (!selectedTeacher || typeof window === "undefined") return;
        const url = new URL(window.location.origin + "/jadwal-pengawas");
        if (examConfigId) url.searchParams.set("ujian", examConfigId);
        if (selectedTeacher.code && selectedTeacher.code !== "-") {
            url.searchParams.set("kode", selectedTeacher.code);
        } else {
            url.searchParams.set("guru", selectedTeacher.id);
        }
        try {
            await navigator.clipboard.writeText(url.toString());
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2200);
        } catch {
            // abaikan jika clipboard tidak diizinkan
        }
    };

    return (
        <div className="min-h-screen bg-[#f4f7f5] text-slate-800 py-6 px-4 sm:px-6">
            <div className="max-w-3xl mx-auto space-y-5">
                {/* Banner Portal Publik */}
                <div className="bg-[#14532d] text-white rounded-2xl p-5 sm:p-6 shadow-md flex items-center gap-4">
                    {logoVisible && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src="/api/school-identity/logo"
                            alt="Logo Madrasah"
                            onError={() => setLogoVisible(false)}
                            className="w-12 h-12 sm:w-14 sm:h-14 object-contain bg-white/95 rounded-xl p-1.5 shrink-0"
                        />
                    )}
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-200">
                            {schoolNameUpper}
                            {examLabels.academicYear ? ` • TP ${examLabels.academicYear}` : ""}
                        </p>
                        <h1 className="text-lg sm:text-xl font-bold leading-snug mt-0.5">
                            Portal Jadwal Pengawas Ujian
                        </h1>
                        <p className="text-xs text-emerald-100/90 mt-0.5">
                            Pilih nama/kode guru untuk melihat jadwal mengawas dan mengunduh PDF resmi
                        </p>
                    </div>
                </div>

                {loading ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center text-slate-500 shadow-sm">
                        <Loader2 size={26} className="animate-spin text-[#14532d] mb-2.5" />
                        <p className="text-sm font-medium">Memuat jadwal pengawas...</p>
                    </div>
                ) : error ? (
                    <div className="bg-white rounded-2xl border border-red-200 p-8 text-center text-red-600 shadow-sm">
                        <p className="text-sm font-semibold">{error}</p>
                    </div>
                ) : teachers.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 shadow-sm">
                        <CalendarClock size={44} className="mx-auto mb-3 text-slate-300" />
                        <p className="text-sm font-semibold text-slate-700">
                            Jadwal pengawas belum tersedia
                        </p>
                        <p className="text-xs mt-1">
                            Silakan hubungi panitia ujian apabila jadwal belum diterbitkan.
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Panel Pilih / Cari Nama Guru */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setPickerOpen((prev) => !prev)}
                                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-[#eef4f0] text-[#14532d] flex items-center justify-center shrink-0">
                                        <Users size={18} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                            {selectedTeacher
                                                ? hasDirectParam
                                                    ? "Pengawas Terpilih (Klik untuk ganti)"
                                                    : "Pengawas Terpilih"
                                                : "Pilih Nama / Kode Pengawas"}
                                        </p>
                                        <p className="text-sm font-bold text-slate-800 truncate">
                                            {selectedTeacher
                                                ? `Kode ${selectedTeacher.code} — ${selectedTeacher.name}`
                                                : "Klik di sini untuk memilih nama Anda"}
                                        </p>
                                    </div>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532d] bg-[#eef4f0] px-3 py-1.5 rounded-lg shrink-0">
                                    {pickerOpen ? "Tutup" : selectedTeacher ? "Ganti Guru" : "Pilih Guru"}
                                    <ChevronDown
                                        size={15}
                                        className={`transition-transform ${pickerOpen ? "rotate-180" : ""}`}
                                    />
                                </span>
                            </button>

                            {pickerOpen && (
                                <div className="border-t border-slate-200 p-4 space-y-3 bg-slate-50/60">
                                    <div className="relative">
                                        <Search
                                            size={16}
                                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                        />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Ketik nama atau kode guru (contoh: 15 atau Agus)..."
                                            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#14532d]/30 focus:border-[#14532d]"
                                        />
                                    </div>

                                    <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                                        {filteredTeachers.length === 0 ? (
                                            <div className="p-6 text-center text-xs text-slate-500">
                                                Tidak ditemukan pengawas dengan kata kunci &quot;{searchQuery}&quot;
                                            </div>
                                        ) : (
                                            filteredTeachers.map((t) => {
                                                const active = selectedTeacher?.id === t.id;
                                                return (
                                                    <button
                                                        key={t.id}
                                                        type="button"
                                                        onClick={() => handleSelectTeacher(t)}
                                                        className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                                                            active
                                                                ? "bg-[#eef4f0]"
                                                                : "hover:bg-slate-50"
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <span
                                                                className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                                                                    active
                                                                        ? "bg-[#14532d] text-white"
                                                                        : "bg-[#dcefe2] text-[#14532d]"
                                                                }`}
                                                            >
                                                                {t.code}
                                                            </span>
                                                            <span className="text-sm font-semibold text-slate-800 truncate">
                                                                {t.name}
                                                            </span>
                                                        </div>
                                                        <span className="text-xs font-medium text-slate-500 shrink-0">
                                                            {t.duties.length} Sesi
                                                        </span>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Kartu Jadwal Pengawas Terpilih */}
                        {!selectedTeacher ? (
                            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
                                <UserCheck size={40} className="mx-auto mb-2.5 text-[#14532d]/40" />
                                <p className="text-sm font-medium text-slate-700">
                                    Silakan pilih nama Anda pada daftar di atas untuk menampilkan jadwal mengawas.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {/* Bar Aksi Unduh PDF & Salin Link */}
                                <div className="flex flex-wrap items-center justify-between gap-2.5">
                                    <button
                                        type="button"
                                        onClick={handleCopyPersonalLink}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm transition-colors cursor-pointer"
                                    >
                                        {copiedLink ? (
                                            <>
                                                <Check size={14} className="text-emerald-600" />
                                                Link Tersalin!
                                            </>
                                        ) : (
                                            <>
                                                <Link2 size={14} className="text-[#14532d]" />
                                                Salin Link Jadwal Saya
                                            </>
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleDownloadPdf}
                                        disabled={downloading}
                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                                    >
                                        {downloading ? (
                                            <Loader2 size={16} className="animate-spin" />
                                        ) : (
                                            <Download size={16} />
                                        )}
                                        Download PDF Jadwal Saya
                                    </button>
                                </div>

                                {/* Dokumen Jadwal Resmi */}
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-8">
                                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#14532d]">
                                        {schoolNameUpper}
                                        {examLabels.academicYear
                                            ? ` • TAHUN PELAJARAN ${examLabels.academicYear.toUpperCase()}`
                                            : ""}
                                    </p>
                                    <h2 className="text-xl sm:text-2xl font-bold text-[#14532d] mt-1 leading-tight">
                                        {examLabels.mainTitle}
                                    </h2>
                                    <p className="text-xs sm:text-sm text-slate-600 mt-1">
                                        {examLabels.semesterLabel} — Rekapitulasi Khusus Pengawas Kode{" "}
                                        {selectedTeacher.code}
                                    </p>

                                    <div className="h-[2px] bg-[#14532d] my-4" />

                                    {/* Kotak Ringkasan Guru */}
                                    <div className="rounded-xl bg-[#eef4f0] border border-[#d5e2d9] border-l-4 border-l-[#14532d] px-4 py-3.5 grid grid-cols-2 sm:grid-cols-12 gap-3 mb-5">
                                        <div className="col-span-2 sm:col-span-6">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#4e6055]">
                                                Nama Pengawas
                                            </p>
                                            <p className="text-base font-bold text-[#14532d] mt-0.5">
                                                {selectedTeacher.name}
                                            </p>
                                        </div>
                                        <div className="col-span-1 sm:col-span-3">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#4e6055]">
                                                Kode Guru
                                            </p>
                                            <p className="text-base font-bold text-[#14532d] mt-0.5">
                                                {selectedTeacher.code}
                                            </p>
                                        </div>
                                        <div className="col-span-1 sm:col-span-3">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#4e6055]">
                                                Total Sesi
                                            </p>
                                            <p className="text-base font-bold text-[#14532d] mt-0.5">
                                                {selectedTeacher.duties.length} Sesi
                                            </p>
                                        </div>
                                    </div>

                                    {/* Tabel Jadwal Mengawas */}
                                    <div className="overflow-x-auto -mx-2 sm:mx-0">
                                        <table className="w-full text-xs sm:text-sm border-collapse min-w-[420px]">
                                            <thead>
                                                <tr className="bg-[#14532d] text-white">
                                                    <th className="py-2.5 px-2.5 sm:px-3 text-center font-bold w-12">
                                                        No
                                                    </th>
                                                    <th className="py-2.5 px-2.5 sm:px-3 text-left font-bold">
                                                        Hari / Tanggal
                                                    </th>
                                                    <th className="py-2.5 px-2.5 sm:px-3 text-left font-bold">
                                                        Jam
                                                    </th>
                                                    <th className="py-2.5 px-2.5 sm:px-3 text-center font-bold w-20">
                                                        Ruang
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {selectedTeacher.duties.map((duty, idx) => (
                                                    <tr
                                                        key={duty.sessionKey}
                                                        className={`border-b border-[#c6d4cb] ${
                                                            idx % 2 === 1 ? "bg-[#f2f7f4]" : "bg-white"
                                                        }`}
                                                    >
                                                        <td className="py-2.5 px-2.5 sm:px-3 text-center text-slate-800">
                                                            {idx + 1}
                                                        </td>
                                                        <td className="py-2.5 px-2.5 sm:px-3 text-slate-800 whitespace-nowrap">
                                                            {duty.dateLabel}
                                                        </td>
                                                        <td className="py-2.5 px-2.5 sm:px-3 text-slate-800 whitespace-nowrap">
                                                            {duty.timeRange}
                                                        </td>
                                                        <td className="py-2 px-2.5 sm:px-3 text-center">
                                                            <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#dcefe2] border border-[#b9dcc5] text-[#14532d] font-bold text-xs">
                                                                {duty.roomCode}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Footer Dokumen */}
                                    <div className="mt-5 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-slate-500">
                                        <span>
                                            Sumber: Jadwal Pengawas {examLabels.shortExamLabel}{" "}
                                            {schoolNameTitle} ({formatIndonesianShortDate(new Date())})
                                        </span>
                                        <span>Kepala: {headmasterDisplay}</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

