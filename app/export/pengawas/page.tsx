"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
    FileSpreadsheet,
    FileText,
    Loader2,
    UserCheck,
    Eye,
    X,
    Download,
    Users,
    CalendarDays,
    Search,
    Link2,
    Check,
    ExternalLink,
} from "lucide-react";
import { formatDate } from "@/utils/dateFormatter";
import {
    buildExamLabels,
    buildTeacherPdfFilename,
    formatHeadmasterDisplay,
    formatIndonesianShortDate,
    generateTeacherSchedulePdf,
    type TeacherDutyItem,
    type TeacherGroup,
} from "@/features/invigilators/teacherSchedulePdf";

type ExamConfig = {
    id: string;
    name: string;
    academicYear: string;
    semester: string;
    isActive: boolean;
};

type SchoolIdentity = {
    name: string;
    headmasterName: string | null;
    headmasterNip: string | null;
    logo: string | null;
};

type InvigilatorRow = {
    id: string;
    teacher: { id: string; name: string; nip: string | null; code: string | null };
    room: { id: string; code: string; name: string };
    examSchedule: {
        id?: string;
        date: string;
        subject: string;
        session: number;
        startTime: string;
        endTime: string;
    };
};

export default function ExportPengawasPage() {
    const [configs, setConfigs] = useState<ExamConfig[]>([]);
    const [selectedConfig, setSelectedConfig] = useState("");
    const [activeConfig, setActiveConfig] = useState<ExamConfig | null>(null);
    const [school, setSchool] = useState<SchoolIdentity | null>(null);
    const [data, setData] = useState<InvigilatorRow[]>([]);
    const [loading, setLoading] = useState(false);

    const [viewMode, setViewMode] = useState<"teacher" | "session">("teacher");
    const [selectedTeacherId, setSelectedTeacherId] = useState<string>("");
    const [searchQuery, setSearchQuery] = useState("");

    const [exporting, setExporting] = useState<string | null>(null);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [originUrl, setOriginUrl] = useState("");

    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [previewTitle, setPreviewTitle] = useState("Preview Jadwal Pengawas");
    const [previewFilename, setPreviewFilename] = useState("Jadwal_Pengawas.pdf");

    useEffect(() => {
        if (typeof window !== "undefined") {
            setOriginUrl(window.location.origin);
        }
        Promise.all([
            fetch("/api/schedule").then((r) => r.json()).catch(() => null),
            fetch("/api/school-identity").then((r) => r.json()).catch(() => null),
        ]).then(([schJson, idJson]) => {
            if (schJson?.success) {
                setConfigs(schJson.data);
                const active = schJson.data.find((c: ExamConfig) => c.isActive) ?? schJson.data[0];
                if (active) {
                    setSelectedConfig(active.id);
                    setActiveConfig(active);
                }
            }
            if (idJson?.success && idJson.data) {
                setSchool(idJson.data as SchoolIdentity);
            }
        });
    }, []);

    const fetchData = useCallback(async () => {
        if (!selectedConfig) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/generate/invigilators?examConfigId=${selectedConfig}`);
            const json = await res.json();
            if (json.success) setData(json.data);
        } finally {
            setLoading(false);
        }
    }, [selectedConfig]);

    useEffect(() => {
        const cfg = configs.find((c) => c.id === selectedConfig);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- sync derived active config and refresh data
        setActiveConfig(cfg || null);
        fetchData();
    }, [selectedConfig, configs, fetchData]);

    const buildPublicPortalUrl = useCallback(
        (teacher?: TeacherGroup) => {
            const base = originUrl ? `${originUrl}/jadwal-pengawas` : "/jadwal-pengawas";
            const params = new URLSearchParams();
            if (activeConfig && !activeConfig.isActive) {
                params.set("ujian", activeConfig.id);
            }
            if (teacher) {
                if (teacher.code && teacher.code !== "-") {
                    params.set("kode", teacher.code);
                } else {
                    params.set("guru", teacher.id);
                }
            }
            const qs = params.toString();
            return qs ? `${base}?${qs}` : base;
        },
        [originUrl, activeConfig]
    );

    const handleCopyLink = async (key: string, url: string) => {
        try {
            const fullUrl = url.startsWith("http")
                ? url
                : `${window.location.origin}${url}`;
            await navigator.clipboard.writeText(fullUrl);
            setCopiedKey(key);
            setTimeout(() => {
                setCopiedKey((prev) => (prev === key ? null : prev));
            }, 2200);
        } catch {
            alert("Gagal menyalin link ke clipboard");
        }
    };

    // Group data by date -> session (untuk tab Semua Sesi)
    const grouped = useMemo(() => {
        return data.reduce<Record<string, Record<number, InvigilatorRow[]>>>((acc, row) => {
            const date = row.examSchedule.date;
            const session = row.examSchedule.session;
            if (!acc[date]) acc[date] = {};
            if (!acc[date][session]) acc[date][session] = [];
            acc[date][session].push(row);
            return acc;
        }, {});
    }, [data]);

    // Group data per guru (deduplikasi sesi paralel pada tanggal + sesi yang sama)
    const teacherGroups = useMemo<TeacherGroup[]>(() => {
        const map = new Map<
            string,
            {
                id: string;
                code: string;
                name: string;
                nip: string | null;
                dutyMap: Map<string, TeacherDutyItem>;
            }
        >();

        for (const row of data) {
            if (!row.teacher) continue;
            const tId = row.teacher.id || row.teacher.name;
            if (!map.has(tId)) {
                map.set(tId, {
                    id: tId,
                    code: row.teacher.code?.trim() || "-",
                    name: row.teacher.name,
                    nip: row.teacher.nip || null,
                    dutyMap: new Map(),
                });
            }
            const entry = map.get(tId)!;
            const dateMs = new Date(row.examSchedule.date).getTime();
            const sessionKey = `${dateMs}-${row.examSchedule.session}`;
            if (!entry.dutyMap.has(sessionKey)) {
                const start =
                    row.examSchedule.startTime ||
                    (row.examSchedule.session === 1 ? "07:00" : "09:30");
                const end = row.examSchedule.endTime || "";
                entry.dutyMap.set(sessionKey, {
                    sessionKey,
                    rawDate: row.examSchedule.date,
                    dateLabel: formatDate(row.examSchedule.date),
                    session: row.examSchedule.session,
                    startTime: start,
                    endTime: end,
                    timeRange: end ? `${start} - ${end}` : start,
                    roomCode: row.room.code,
                    roomName: row.room.name,
                });
            }
        }

        const list: TeacherGroup[] = Array.from(map.values()).map((t) => ({
            id: t.id,
            code: t.code,
            name: t.name,
            nip: t.nip,
            duties: Array.from(t.dutyMap.values()).sort((a, b) => {
                const dDiff = new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime();
                if (dDiff !== 0) return dDiff;
                if (a.session !== b.session) return a.session - b.session;
                return a.startTime.localeCompare(b.startTime);
            }),
        }));

        list.sort((a, b) => {
            const numA = parseInt(a.code, 10);
            const numB = parseInt(b.code, 10);
            if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
                return numA - numB;
            }
            return a.code.localeCompare(b.code, undefined, { numeric: true });
        });

        return list;
    }, [data]);

    useEffect(() => {
        if (teacherGroups.length === 0) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- reset selected teacher when list becomes empty
            setSelectedTeacherId("");
            return;
        }
        if (!selectedTeacherId || !teacherGroups.some((t) => t.id === selectedTeacherId)) {
            setSelectedTeacherId(teacherGroups[0].id);
        }
    }, [teacherGroups, selectedTeacherId]);

    const filteredTeachers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return teacherGroups;
        return teacherGroups.filter(
            (t) =>
                t.name.toLowerCase().includes(q) ||
                t.code.toLowerCase().includes(q) ||
                (t.nip && t.nip.toLowerCase().includes(q))
        );
    }, [teacherGroups, searchQuery]);

    const selectedTeacher = useMemo(
        () => teacherGroups.find((t) => t.id === selectedTeacherId) ?? teacherGroups[0] ?? null,
        [teacherGroups, selectedTeacherId]
    );

    const examLabels = useMemo(() => buildExamLabels(activeConfig), [activeConfig]);
    const schoolNameUpper = (school?.name || "MAN 3 NGAWI").trim().toUpperCase();
    const schoolNameTitle = useMemo(() => {
        const raw = (school?.name || "MAN 3 Ngawi").trim();
        if (raw.toUpperCase() === "MAN 3 NGAWI") return "MAN 3 Ngawi";
        return raw;
    }, [school]);
    const headmasterDisplay = useMemo(
        () => formatHeadmasterDisplay(school?.headmasterName),
        [school]
    );

    const handleExportSingleTeacherPDF = async (
        teacher: TeacherGroup,
        action: "download" | "preview" = "download"
    ) => {
        const key = `${action}-${teacher.id}`;
        setExporting(key);
        try {
            const doc = await generateTeacherSchedulePdf({
                teachers: [teacher],
                config: activeConfig,
                schoolName: school?.name,
                headmasterName: school?.headmasterName,
            });
            const filename = buildTeacherPdfFilename(teacher.code, teacher.name);

            if (action === "download") {
                doc.save(filename);
            } else {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                const blob = doc.output("blob");
                setPreviewTitle(`Preview — Kode ${teacher.code} (${teacher.name})`);
                setPreviewFilename(filename);
                setPreviewUrl(URL.createObjectURL(blob));
            }
        } catch (err) {
            console.error(err);
            alert("Gagal membuat PDF jadwal pengawas per guru");
        } finally {
            setExporting(null);
        }
    };

    const handleExportAllTeachersPDF = async (action: "download" | "preview" = "download") => {
        if (teacherGroups.length === 0) return;
        const key = `all-teachers-${action}`;
        setExporting(key);
        try {
            const doc = await generateTeacherSchedulePdf({
                teachers: teacherGroups,
                config: activeConfig,
                schoolName: school?.name,
                headmasterName: school?.headmasterName,
            });
            const cleanYear = (activeConfig?.academicYear || "Semua").replace(/[^A-Za-z0-9]/g, "-");
            const filename = `JadwalPengawas_PerGuru_Semua_${cleanYear}.pdf`;

            if (action === "download") {
                doc.save(filename);
            } else {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                const blob = doc.output("blob");
                setPreviewTitle(`Preview Semua Pengawas (${teacherGroups.length} Guru)`);
                setPreviewFilename(filename);
                setPreviewUrl(URL.createObjectURL(blob));
            }
        } catch (err) {
            console.error(err);
            alert("Gagal membuat PDF seluruh guru");
        } finally {
            setExporting(null);
        }
    };

    const handleExportSessionPDF = async (action: "download" | "preview" = "download") => {
        if (data.length === 0) return;
        setExporting(action === "preview" ? "session-preview" : "session-pdf");
        try {
            const schoolLogo = school?.logo ?? null;
            const { default: jsPDF } = await import("jspdf");
            const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
            const pageW = doc.internal.pageSize.getWidth();

            const renderHeader = () => {
                if (schoolLogo) {
                    try {
                        const imgProps = doc.getImageProperties(schoolLogo);
                        const logoW = 20;
                        const logoH = (imgProps.height * logoW) / imgProps.width;
                        doc.addImage(schoolLogo, imgProps.fileType, 14, 12, logoW, logoH);
                    } catch (e) {
                        console.error("Failed to draw logo", e);
                    }
                }

                doc.setFontSize(14);
                doc.setFont("helvetica", "bold");
                doc.text("JADWAL PENGAWAS UJIAN", pageW / 2, 18, { align: "center" });
                doc.setFontSize(10);
                doc.setFont("helvetica", "normal");
                if (activeConfig) {
                    doc.text(activeConfig.name, pageW / 2, 25, { align: "center" });
                    doc.text(
                        `Tahun Ajaran ${activeConfig.academicYear} - Semester ${activeConfig.semester}`,
                        pageW / 2,
                        31,
                        { align: "center" }
                    );
                }
                doc.setLineWidth(0.5);
                doc.line(14, 35, pageW - 14, 35);
            };

            renderHeader();

            let y = 42;
            const colX = [14, 25, 115, 160];
            const colW = [11, 90, 45, 35];

            const sessionsList: { date: string; session: number; rows: InvigilatorRow[] }[] = [];
            const dates = Object.keys(grouped).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
            for (const date of dates) {
                const sessions = Object.keys(grouped[date]).map(Number).sort((a, b) => a - b);
                for (const session of sessions) {
                    sessionsList.push({ date, session, rows: grouped[date][session] });
                }
            }

            let sessionCountOnPage = 0;
            let lastDate = "";

            for (let i = 0; i < sessionsList.length; i++) {
                const { date, session, rows } = sessionsList[i];
                const isNewDay = lastDate !== "" && date !== lastDate;
                if (sessionCountOnPage >= 2 || isNewDay) {
                    doc.addPage();
                    renderHeader();
                    y = 42;
                    sessionCountOnPage = 0;
                }

                if (sessionCountOnPage === 0 || date !== lastDate) {
                    doc.setFontSize(10);
                    doc.setFont("helvetica", "bold");
                    doc.setFillColor(30, 58, 138);
                    doc.rect(14, y - 4, pageW - 28, 8, "F");
                    doc.setTextColor(255, 255, 255);
                    doc.text(`Hari: ${formatDate(date)}`, 17, y + 1.5);
                    doc.setTextColor(0, 0, 0);
                    y += 8;
                }

                const uniqueRows = Array.from(new Map(rows.map((row) => [row.room.id, row])).values());
                const subjects = Array.from(new Set(rows.map((row) => row.examSchedule.subject).filter(Boolean)));
                const subject = subjects.join(" / ");
                const time = `${rows[0]?.examSchedule.startTime} - ${rows[0]?.examSchedule.endTime}`;

                doc.setFontSize(9);
                doc.setFont("helvetica", "bold");
                doc.setFillColor(225, 232, 240);
                doc.rect(14, y - 3, pageW - 28, 6, "F");
                doc.setTextColor(30, 58, 138);
                doc.text(`Sesi ${session} | ${subject} | ${time}`, 17, y + 1);
                doc.setTextColor(0, 0, 0);
                y += 7;

                doc.setFontSize(8);
                doc.setFont("helvetica", "bold");
                doc.setFillColor(245, 245, 245);
                doc.rect(14, y - 3, pageW - 28, 6, "F");
                const headers = ["No", "Nama Pengawas / NIP", "Ruang", "Tanda Tangan"];
                headers.forEach((h, idx) => {
                    doc.text(h, colX[idx] + 1, y + 1);
                });
                y += 6;

                doc.setFont("helvetica", "normal");
                uniqueRows.forEach((row, idx) => {
                    if (y > 282) {
                        doc.addPage();
                        renderHeader();
                        y = 42;
                    }
                    doc.setDrawColor(200, 200, 200);
                    doc.rect(14, y - 3, pageW - 28, 7.5, "S");
                    doc.setFontSize(8);
                    doc.text(String(idx + 1), colX[0] + 2, y + 2);

                    const nipStr = row.teacher.nip ? ` (NIP: ${row.teacher.nip})` : "";
                    doc.text(`${row.teacher.name}${nipStr}`, colX[1] + 1, y + 2);
                    doc.text(`${row.room.code} - ${row.room.name}`, colX[2] + 1, y + 2);

                    doc.setDrawColor(180, 180, 180);
                    doc.rect(colX[3] + 2, y - 2, colW[3] - 4, 5.5, "S");

                    y += 7.5;
                });

                y += 6;
                sessionCountOnPage++;
                lastDate = date;
            }

            const totalPages = doc.getNumberOfPages();
            for (let p = 1; p <= totalPages; p++) {
                doc.setPage(p);
                doc.setFontSize(7);
                doc.setTextColor(150, 150, 150);
                doc.text(
                    `Dicetak: ${new Date().toLocaleDateString("id-ID")} | Halaman ${p}/${totalPages}`,
                    pageW / 2,
                    290,
                    { align: "center" }
                );
            }

            const filename = `Jadwal_Pengawas_${activeConfig?.academicYear || "2024"}.pdf`;
            if (action === "download") {
                doc.save(filename);
            } else {
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                const blob = doc.output("blob");
                setPreviewTitle("Preview Jadwal Pengawas (Per Sesi)");
                setPreviewFilename(filename);
                setPreviewUrl(URL.createObjectURL(blob));
            }
        } catch (err) {
            console.error(err);
            alert("Gagal export PDF");
        } finally {
            setExporting(null);
        }
    };

    const handleExportExcel = async () => {
        if (data.length === 0) return;
        setExporting("excel");
        try {
            const XLSX = await import("xlsx");
            const rows = data.map((row, idx) => ({
                No: idx + 1,
                Tanggal: formatDate(row.examSchedule.date),
                Sesi: `Sesi ${row.examSchedule.session}`,
                "Mata Pelajaran": row.examSchedule.subject,
                Waktu: `${row.examSchedule.startTime} - ${row.examSchedule.endTime}`,
                "Kode Guru": row.teacher.code || "-",
                "Nama Pengawas": row.teacher.name,
                NIP: row.teacher.nip || "-",
                "Kode Ruang": row.room.code,
                "Nama Ruang": row.room.name,
            }));

            const ws = XLSX.utils.json_to_sheet(rows);
            ws["!cols"] = [
                { wch: 5 }, { wch: 22 }, { wch: 8 }, { wch: 22 }, { wch: 16 },
                { wch: 10 }, { wch: 30 }, { wch: 22 }, { wch: 10 }, { wch: 16 },
            ];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Jadwal Pengawas");
            XLSX.writeFile(wb, `Jadwal_Pengawas_${activeConfig?.academicYear || "2024"}.xlsx`);
        } catch (err) {
            console.error(err);
            alert("Gagal export Excel");
        } finally {
            setExporting(null);
        }
    };

    const generalPortalUrl = buildPublicPortalUrl();

    return (
        <DashboardLayout title="Export Jadwal Pengawas">
            <div className="max-w-7xl mx-auto space-y-4">
                <div className="page-header">
                    <div>
                        <h1 className="page-title">Export Jadwal Pengawas</h1>
                        <p className="page-subtitle">
                            Download jadwal penugasan pengawas per guru (individu) maupun rekap per sesi dalam format PDF atau Excel
                        </p>
                    </div>

                    {viewMode === "session" ? (
                        <div className="flex flex-wrap gap-2">
                            <button
                                onClick={() => handleExportSessionPDF("preview")}
                                disabled={data.length === 0 || !!exporting}
                                className="btn-secondary"
                            >
                                {exporting === "session-preview" ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                                Preview
                            </button>
                            <button
                                onClick={() => handleExportSessionPDF("download")}
                                disabled={data.length === 0 || !!exporting}
                                className="btn-primary"
                            >
                                {exporting === "session-pdf" ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                                Simpan PDF
                            </button>
                            <button
                                onClick={handleExportExcel}
                                disabled={data.length === 0 || !!exporting}
                                className="btn-secondary"
                            >
                                {exporting === "excel" ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />}
                                Excel
                            </button>
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            <button
                                onClick={() => handleExportAllTeachersPDF("preview")}
                                disabled={teacherGroups.length === 0 || !!exporting}
                                className="btn-secondary"
                            >
                                {exporting === "all-teachers-preview" ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                                Preview Semua Guru
                            </button>
                            <button
                                onClick={() => handleExportAllTeachersPDF("download")}
                                disabled={teacherGroups.length === 0 || !!exporting}
                                className="btn-primary"
                            >
                                {exporting === "all-teachers-download" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                                Download Semua Guru ({teacherGroups.length} Hal)
                            </button>
                        </div>
                    )}
                </div>

                {/* Config Selector + Mode Tabs */}
                <div className="card-glass p-4 flex flex-wrap items-end justify-between gap-4">
                    <div className="flex-1 min-w-[240px] max-w-sm">
                        <label className="form-label">Pilih Konfigurasi Ujian</label>
                        <select
                            className="form-select"
                            value={selectedConfig}
                            onChange={(e) => setSelectedConfig(e.target.value)}
                        >
                            <option value="">-- Pilih Ujian --</option>
                            {configs.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} {c.isActive ? "(Aktif)" : ""}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex gap-1 p-1 bg-[var(--bg-surface-hover)] rounded-xl border border-[var(--border)]">
                        <button
                            type="button"
                            onClick={() => setViewMode("teacher")}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                viewMode === "teacher"
                                    ? "bg-[var(--primary)] text-white shadow-sm"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                            }`}
                        >
                            <Users size={15} />
                            Export Per Guru
                            {teacherGroups.length > 0 && (
                                <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                                        viewMode === "teacher"
                                            ? "bg-white/20 text-white"
                                            : "bg-[var(--bg-surface)] text-[var(--text-muted)]"
                                    }`}
                                >
                                    {teacherGroups.length}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("session")}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                viewMode === "session"
                                    ? "bg-[var(--primary)] text-white shadow-sm"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                            }`}
                        >
                            <CalendarDays size={15} />
                            Rekap Per Hari / Sesi
                        </button>
                    </div>
                </div>

                {/* Kartu Link Publik untuk Guru Tanpa Login */}
                {viewMode === "teacher" && teacherGroups.length > 0 && (
                    <div className="card-glass p-4 border-l-4 border-l-[#14532d] flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                                <Link2 size={15} className="text-emerald-600 shrink-0" />
                                Link Publik Guru (Tanpa Login)
                            </p>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                Bagikan link ini ke grup guru agar masing-masing pengawas bisa cek jadwal &amp; unduh PDF mandiri:
                            </p>
                            <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400 mt-1 truncate">
                                {generalPortalUrl}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => handleCopyLink("general", generalPortalUrl)}
                                className="btn-secondary text-xs py-2 px-3.5"
                            >
                                {copiedKey === "general" ? (
                                    <>
                                        <Check size={14} className="text-emerald-600" />
                                        Link Tersalin!
                                    </>
                                ) : (
                                    <>
                                        <Link2 size={14} />
                                        Salin Link Umum
                                    </>
                                )}
                            </button>
                            <a
                                href={generalPortalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3.5 py-2 rounded-[var(--radius-sm)] bg-[#14532d] hover:bg-[#166534] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            >
                                <ExternalLink size={14} />
                                Buka Portal Guru
                            </a>
                        </div>
                    </div>
                )}

                {/* Content */}
                {loading ? (
                    <div className="flex items-center justify-center h-48 text-[var(--text-muted)]">
                        <Loader2 size={20} className="animate-spin mr-2" />
                        Memuat data jadwal pengawas...
                    </div>
                ) : data.length === 0 ? (
                    <div className="card-glass p-12 text-center text-[var(--text-muted)]">
                        <UserCheck size={48} className="mx-auto mb-3 opacity-20" />
                        <p className="text-sm">Belum ada jadwal pengawas.</p>
                        <p className="text-xs mt-1 opacity-70">
                            Lakukan Generate Pengawas di menu Ujian → Pengawas terlebih dahulu.
                        </p>
                    </div>
                ) : viewMode === "teacher" ? (
                    /* ================= MODE EXPORT PER GURU ================= */
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        {/* Daftar Guru (Kiri) */}
                        <div className="lg:col-span-5 card-glass overflow-hidden">
                            <div className="p-4 border-b border-[var(--border)] space-y-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h2 className="text-sm font-bold text-[var(--text-main)]">Daftar Pengawas</h2>
                                        <p className="text-xs text-[var(--text-muted)]">
                                            Klik guru untuk pratinjau, salin link pribadi, atau unduh PDF
                                        </p>
                                    </div>
                                    <span className="badge badge-indigo">{filteredTeachers.length} Guru</span>
                                </div>

                                <div className="relative">
                                    <Search
                                        size={15}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                                    />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Cari kode atau nama pengawas..."
                                        className="form-input pl-9 text-xs py-2"
                                    />
                                </div>
                            </div>

                            <div className="max-h-[600px] overflow-y-auto divide-y divide-[var(--border)]">
                                {filteredTeachers.length === 0 ? (
                                    <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                                        Tidak ditemukan guru dengan kata kunci &quot;{searchQuery}&quot;
                                    </div>
                                ) : (
                                    filteredTeachers.map((t) => {
                                        const isSelected = selectedTeacher?.id === t.id;
                                        const isDownloading = exporting === `download-${t.id}`;
                                        const isPreviewing = exporting === `preview-${t.id}`;
                                        const isCopied = copiedKey === `teacher-${t.id}`;
                                        return (
                                            <div
                                                key={t.id}
                                                onClick={() => setSelectedTeacherId(t.id)}
                                                className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                                    isSelected
                                                        ? "bg-[var(--primary-soft)]/70"
                                                        : "hover:bg-[var(--bg-surface-hover)]"
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span
                                                        className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                                                            isSelected
                                                                ? "bg-[#14532d] text-white"
                                                                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                                                        }`}
                                                    >
                                                        {t.code}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                                                            {t.name}
                                                        </p>
                                                        <p className="text-[11px] text-[var(--text-muted)]">
                                                            {t.duties.length} Sesi Mengawas
                                                        </p>
                                                    </div>
                                                </div>

                                                <div
                                                    className="flex items-center gap-1.5 shrink-0"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <button
                                                        type="button"
                                                        title="Salin Link Langsung Guru Ini"
                                                        onClick={() =>
                                                            handleCopyLink(
                                                                `teacher-${t.id}`,
                                                                buildPublicPortalUrl(t)
                                                            )
                                                        }
                                                        className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                                                    >
                                                        {isCopied ? (
                                                            <Check size={14} className="text-emerald-600" />
                                                        ) : (
                                                            <Link2 size={14} />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title="Preview PDF"
                                                        onClick={() => handleExportSingleTeacherPDF(t, "preview")}
                                                        disabled={!!exporting}
                                                        className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                                                    >
                                                        {isPreviewing ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title={`Download ${buildTeacherPdfFilename(t.code, t.name)}`}
                                                        onClick={() => handleExportSingleTeacherPDF(t, "download")}
                                                        disabled={!!exporting}
                                                        className="px-2.5 py-1.5 rounded-lg bg-[#14532d] hover:bg-[#166534] text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                                                    >
                                                        {isDownloading ? (
                                                            <Loader2 size={13} className="animate-spin" />
                                                        ) : (
                                                            <Download size={13} />
                                                        )}
                                                        PDF
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Live Preview Dokumen Per Guru (Kanan) */}
                        <div className="lg:col-span-7 space-y-3">
                            {selectedTeacher && (
                                <>
                                    <div className="card-glass p-3.5 flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                                                File:{" "}
                                                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                                                    {buildTeacherPdfFilename(selectedTeacher.code, selectedTeacher.name)}
                                                </span>
                                            </p>
                                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                                                Link Guru:{" "}
                                                <span className="font-mono">{buildPublicPortalUrl(selectedTeacher)}</span>
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleCopyLink(
                                                        `selected-${selectedTeacher.id}`,
                                                        buildPublicPortalUrl(selectedTeacher)
                                                    )
                                                }
                                                className="btn-secondary text-xs py-1.5 px-3"
                                            >
                                                {copiedKey === `selected-${selectedTeacher.id}` ? (
                                                    <>
                                                        <Check size={14} className="text-emerald-600" />
                                                        Link Tersalin!
                                                    </>
                                                ) : (
                                                    <>
                                                        <Link2 size={14} />
                                                        Salin Link Guru
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleExportSingleTeacherPDF(selectedTeacher, "preview")}
                                                disabled={!!exporting}
                                                className="btn-secondary text-xs py-1.5 px-3"
                                            >
                                                {exporting === `preview-${selectedTeacher.id}` ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <Eye size={14} />
                                                )}
                                                Preview PDF
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleExportSingleTeacherPDF(selectedTeacher, "download")}
                                                disabled={!!exporting}
                                                className="px-3.5 py-1.5 rounded-[var(--radius-sm)] bg-[#14532d] hover:bg-[#166534] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                                            >
                                                {exporting === `download-${selectedTeacher.id}` ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <Download size={14} />
                                                )}
                                                Download PDF
                                            </button>
                                        </div>
                                    </div>

                                    {/* Kartu Pratinjau Visual menyerupai PDF */}
                                    <div className="bg-white text-slate-800 rounded-xl border border-[var(--border)] shadow-sm p-6 md:p-8">
                                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#14532d]">
                                            {schoolNameUpper}
                                            {examLabels.academicYear
                                                ? ` • TAHUN PELAJARAN ${examLabels.academicYear.toUpperCase()}`
                                                : ""}
                                        </p>
                                        <h2 className="text-xl md:text-2xl font-bold text-[#14532d] mt-1 leading-tight">
                                            {examLabels.mainTitle}
                                        </h2>
                                        <p className="text-xs md:text-sm text-slate-600 mt-1">
                                            {examLabels.semesterLabel} — Rekapitulasi Khusus Pengawas Kode{" "}
                                            {selectedTeacher.code}
                                        </p>

                                        <div className="h-[2px] bg-[#14532d] my-4" />

                                        <div className="rounded-lg bg-[#eef4f0] border border-[#d5e2d9] border-l-4 border-l-[#14532d] px-4 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 mb-5">
                                            <div className="sm:col-span-6">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4e6055]">
                                                    Nama Pengawas
                                                </p>
                                                <p className="text-base font-bold text-[#14532d] mt-0.5">
                                                    {selectedTeacher.name}
                                                </p>
                                            </div>
                                            <div className="sm:col-span-3">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4e6055]">
                                                    Kode Guru
                                                </p>
                                                <p className="text-base font-bold text-[#14532d] mt-0.5">
                                                    {selectedTeacher.code}
                                                </p>
                                            </div>
                                            <div className="sm:col-span-3">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4e6055]">
                                                    Total Sesi
                                                </p>
                                                <p className="text-base font-bold text-[#14532d] mt-0.5">
                                                    {selectedTeacher.duties.length} Sesi
                                                </p>
                                            </div>
                                        </div>

                                        <div className="overflow-x-auto">
                                            <table className="w-full text-xs md:text-sm border-collapse">
                                                <thead>
                                                    <tr className="bg-[#14532d] text-white">
                                                        <th className="py-2.5 px-3 text-center font-bold w-14">No</th>
                                                        <th className="py-2.5 px-3 text-left font-bold">Hari / Tanggal</th>
                                                        <th className="py-2.5 px-3 text-left font-bold">Jam</th>
                                                        <th className="py-2.5 px-3 text-center font-bold w-24">Ruang</th>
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
                                                            <td className="py-2.5 px-3 text-center text-slate-800">
                                                                {idx + 1}
                                                            </td>
                                                            <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                                                                {duty.dateLabel}
                                                            </td>
                                                            <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                                                                {duty.timeRange}
                                                            </td>
                                                            <td className="py-2 px-3 text-center">
                                                                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#dcefe2] border border-[#b9dcc5] text-[#14532d] font-bold text-xs">
                                                                    {duty.roomCode}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                                            <span>
                                                Sumber: Jadwal Pengawas {examLabels.shortExamLabel} {schoolNameTitle} (
                                                {formatIndonesianShortDate(new Date())})
                                            </span>
                                            <span>Kepala: {headmasterDisplay}</span>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    /* ================= MODE REKAP PER HARI / SESI ================= */
                    <div className="space-y-4">
                        <div className="card-glass p-4 flex items-center gap-6">
                            <div className="text-center">
                                <p className="text-2xl font-bold text-[var(--text-main)]">{data.length}</p>
                                <p className="text-xs text-[var(--text-muted)]">Total Penugasan</p>
                            </div>
                            <div className="w-px h-10 bg-[var(--border)]" />
                            <div className="text-center">
                                <p className="text-2xl font-bold text-[var(--text-main)]">
                                    {Object.keys(grouped).length}
                                </p>
                                <p className="text-xs text-[var(--text-muted)]">Hari Ujian</p>
                            </div>
                            <div className="w-px h-10 bg-[var(--border)]" />
                            <div className="flex-1">
                                {activeConfig && (
                                    <p className="text-sm text-[var(--text-main)] font-medium">{activeConfig.name}</p>
                                )}
                                <p className="text-xs text-[var(--text-muted)]">
                                    Klik Simpan PDF / Excel untuk mengunduh
                                </p>
                            </div>
                        </div>

                        {Object.entries(grouped)
                            .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
                            .map(([date, sessions]) => (
                                <div key={date} className="card-glass overflow-hidden">
                                    <div className="px-4 py-3 bg-blue-900/10 dark:bg-blue-900/20 border-b border-[var(--border)]">
                                        <h3 className="text-sm font-semibold text-blue-600 dark:text-blue-300">
                                            📅 {formatDate(date)}
                                        </h3>
                                    </div>
                                    {Object.entries(sessions)
                                        .sort(([a], [b]) => Number(a) - Number(b))
                                        .map(([session, rows]) => (
                                            <div key={session}>
                                                <div className="px-4 py-2 bg-[var(--bg-surface-hover)] border-b border-[var(--border)] flex items-center gap-3">
                                                    <span className="badge badge-blue">Sesi {session}</span>
                                                    <span className="text-xs text-[var(--text-muted)]">
                                                        {rows[0]?.examSchedule.subject}
                                                    </span>
                                                    <span className="text-xs text-[var(--text-muted)] opacity-80 font-mono">
                                                        {rows[0]?.examSchedule.startTime} – {rows[0]?.examSchedule.endTime}
                                                    </span>
                                                </div>
                                                <table className="data-table">
                                                    <thead>
                                                        <tr>
                                                            <th>No</th>
                                                            <th>Kode</th>
                                                            <th>Nama Pengawas</th>
                                                            <th>NIP</th>
                                                            <th>Ruang</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {rows.map((row, idx) => (
                                                            <tr key={row.id}>
                                                                <td className="text-[var(--text-muted)]">{idx + 1}</td>
                                                                <td className="font-mono font-bold text-xs text-[var(--primary-text)]">
                                                                    {row.teacher.code || "-"}
                                                                </td>
                                                                <td className="font-medium text-[var(--text-main)]">
                                                                    {row.teacher.name}
                                                                </td>
                                                                <td className="font-mono text-xs text-[var(--text-muted)]">
                                                                    {row.teacher.nip || "-"}
                                                                </td>
                                                                <td>
                                                                    <span className="badge badge-gray">{row.room.code}</span>
                                                                    <span className="ml-2 text-xs text-[var(--text-muted)]">
                                                                        {row.room.name}
                                                                    </span>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ))}
                                </div>
                            ))}
                    </div>
                )}
            </div>

            {/* Preview Modal */}
            {previewUrl && (
                <div className="modal-overlay z-[60]">
                    <div className="modal-content !max-w-4xl h-[90vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
                            <div className="flex items-center gap-2 min-w-0">
                                <Eye size={18} className="text-[var(--primary)] shrink-0" />
                                <h2 className="text-base font-semibold text-[var(--text-main)] truncate">
                                    {previewTitle}
                                </h2>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    onClick={() => {
                                        const link = document.createElement("a");
                                        link.href = previewUrl;
                                        link.download = previewFilename;
                                        link.click();
                                    }}
                                    className="btn-primary py-1.5 px-3 text-xs"
                                >
                                    <Download size={14} /> Download PDF
                                </button>
                                <button
                                    onClick={() => {
                                        URL.revokeObjectURL(previewUrl);
                                        setPreviewUrl(null);
                                    }}
                                    className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors p-1"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 bg-[var(--bg-base)] relative">
                            <iframe
                                src={previewUrl}
                                className="w-full h-full border-0"
                                title="PDF Preview"
                            />
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    );
}
