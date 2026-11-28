"use client";

import { useEffect, useState, useCallback } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Wand2, Loader2, UserCheck, BarChart3, CheckCircle, AlertTriangle, Printer } from "lucide-react";
import { formatDate } from "@/utils/dateFormatter";

type ExamConfig = { id: string; name: string; academicYear?: string; semester?: string; isActive: boolean };
type SchoolIdentity = {
    name: string;
    logo: string | null;
    headmasterName: string | null;
    headmasterNip: string | null;
    signature: string | null;
    stamp: string | null;
};
type InvigilatorData = {
    id: string;
    teacher: { id: string; name: string; code: string | null };
    room: { id: string; code: string; name: string; classes?: string[] };
    examSchedule: { id: string; date: string; subject: string; session: number; startTime?: string | null; endTime?: string | null };
};
type RecapItem = {
    teacher: { id: string; name: string; maxSessions: number | null };
    count: number;
};

function formatIndonesianDate(date: Date): string {
    const months = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function formatNip(nip: string | null | undefined): string {
    if (!nip) return "";
    const trimmed = nip.trim();
    if (!trimmed) return "";
    if (/^nip\.?/i.test(trimmed)) return trimmed;
    return `NIP. ${trimmed}`;
}

export default function InvigilatorsPage() {
    const [configs, setConfigs] = useState<ExamConfig[]>([]);
    const [selectedConfig, setSelectedConfig] = useState("");
    const [school, setSchool] = useState<SchoolIdentity | null>(null);
    const [data, setData] = useState<InvigilatorData[]>([]);
    const [recap, setRecap] = useState<RecapItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [activeTab, setActiveTab] = useState<"schedule" | "recap">("schedule");
    const [placeText, setPlaceText] = useState("Ngawi");
    const [dateText, setDateText] = useState(() => formatIndonesianDate(new Date()));
    const [showSignature, setShowSignature] = useState(true);
    const [showStamp, setShowStamp] = useState(true);

    useEffect(() => {
        Promise.all([
            fetch("/api/schedule").then(r => r.json()).catch(() => null),
            fetch("/api/school-identity").then(r => r.json()).catch(() => null),
        ]).then(([schJson, idJson]) => {
            if (schJson?.success) {
                setConfigs(schJson.data);
                const a = schJson.data.find((c: ExamConfig) => c.isActive);
                if (a) setSelectedConfig(a.id);
            }
            if (idJson?.success && idJson.data) {
                setSchool(idJson.data as SchoolIdentity);
            }
        });
    }, []);

    const fetchData = useCallback(async () => {
        if (!selectedConfig) return;
        setLoading(true);
        const [d1, d2] = await Promise.all([
            fetch(`/api/generate/invigilators?examConfigId=${selectedConfig}`).then(r => r.json()),
            fetch(`/api/generate/invigilators?examConfigId=${selectedConfig}&recap=1`).then(r => r.json()),
        ]);
        if (d1.success) setData(d1.data);
        if (d2.success) setRecap(d2.data);
        setLoading(false);
    }, [selectedConfig]);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- refresh when selected exam config changes
    useEffect(() => { fetchData(); }, [fetchData]);

    const handleGenerate = async () => {
        if (!selectedConfig) { setError("Pilih konfigurasi ujian terlebih dahulu"); return; }
        setError(""); setSuccess(""); setGenerating(true);
        const res = await fetch("/api/generate/invigilators", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ examConfigId: selectedConfig }),
        });
        const json = await res.json();
        setGenerating(false);
        if (json.success) {
            setSuccess(`Berhasil! ${json.data.total} penugasan pengawas dibuat.`);
            fetchData();
        } else {
            setError(json.error);
        }
    };

    const maxCount = recap.length > 0 ? Math.max(...recap.map(r => r.count)) : 1;
    const activeConfigObj = configs.find((c) => c.id === selectedConfig) ?? null;

    return (
        <DashboardLayout title="Penugasan Pengawas">
            <div className="max-w-7xl print:max-w-none print:w-full mx-auto space-y-4 print:space-y-0">
                <div className="page-header no-print print:hidden">
                    <div>
                        <h1 className="page-title">Penugasan Pengawas</h1>
                        <p className="page-subtitle">Jadwal pengawas ujian dan rekap penugasan guru</p>
                    </div>
                </div>

                <div className="card-glass p-4 no-print print:hidden flex flex-wrap items-end gap-3 justify-between">
                    <div className="flex-1 min-w-[220px] max-w-sm">
                        <label className="form-label">Pilih Konfigurasi Ujian</label>
                        <select className="form-select" value={selectedConfig} onChange={e => setSelectedConfig(e.target.value)}>
                            <option value="">-- Pilih Ujian --</option>
                            {configs.map(c => <option key={c.id} value={c.id}>{c.name} {c.isActive ? "(Aktif)" : ""}</option>)}
                        </select>
                    </div>
                    <button onClick={handleGenerate} disabled={generating || !selectedConfig} className="btn-success">
                        <Wand2 size={16} className={generating ? "animate-spin" : ""} />
                        {generating ? "Generating..." : "Generate Pengawas"}
                    </button>
                </div>

                {error && (
                    <div className="no-print bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex items-center gap-2 print:hidden">
                        <AlertTriangle size={18} />
                        {error}
                    </div>
                )}
                {success && (
                    <div className="no-print bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-sm px-4 py-3 rounded-xl flex items-center gap-3 shadow-sm shadow-emerald-500/5 print:hidden">
                        <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                            <CheckCircle size={18} className="text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <p className="font-medium tracking-tight">{success}</p>
                    </div>
                )}

                {loading ? (
                    <div className="no-print flex items-center justify-center h-40 text-[var(--text-muted)] print:hidden"><Loader2 size={20} className="animate-spin mr-2" />Memuat...</div>
                ) : data.length === 0 ? (
                    <div className="no-print card-glass p-12 text-center text-[var(--text-muted)] print:hidden">
                        <UserCheck size={48} className="mx-auto mb-3 opacity-20" />
                        <p>Belum ada penugasan pengawas.</p>
                        <p className="text-xs mt-1 text-[var(--text-muted)]">Klik &quot;Generate Pengawas&quot; untuk membuat jadwal otomatis.</p>
                    </div>
                ) : (
                    <>
                        {/* Tab switcher */}
                        <div className="no-print flex gap-1 p-1 bg-[var(--bg-surface)]/50 rounded-lg border border-[var(--border)] w-fit print:hidden">
                            <button
                                onClick={() => setActiveTab("schedule")}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "schedule" ? "bg-blue-600 text-white" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`}
                            >
                                <UserCheck size={14} /> Jadwal Pengawas
                            </button>
                            <button
                                onClick={() => setActiveTab("recap")}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === "recap" ? "bg-blue-600 text-white" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`}
                            >
                                <BarChart3 size={14} /> Rekap Per Guru
                                <span className="bg-blue-900/50 text-blue-300 text-xs px-1.5 py-0.5 rounded">{recap.length}</span>
                            </button>
                        </div>

                        {/* Schedule Table (Cetak Format) */}
                        {activeTab === "schedule" && (() => {
                            // 1. Get unique rooms and sort by code
                            const allRoomsMap = new Map<string, { id: string; code: string; name: string; classes?: string[] }>();
                            data.forEach(d => allRoomsMap.set(d.room.id, d.room));
                            const uniqueRooms = Array.from(allRoomsMap.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

                            // 2. Extract unique teachers and sort ascending by numeric code
                            const teacherMap = new Map<string, { id: string; name: string; code: string }>();
                            data.forEach(d => {
                                if (d.teacher && !teacherMap.has(d.teacher.id)) {
                                    teacherMap.set(d.teacher.id, { id: d.teacher.id, name: d.teacher.name, code: d.teacher.code || "-" });
                                }
                            });

                            const sortedTeachers = Array.from(teacherMap.values()).sort((a, b) => {
                                const numA = parseInt(a.code, 10);
                                const numB = parseInt(b.code, 10);
                                if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
                                    return numA - numB;
                                }
                                return a.code.localeCompare(b.code, undefined, { numeric: true });
                            });

                            const teacherCodeById = new Map<string, string>();
                            sortedTeachers.forEach(t => teacherCodeById.set(t.id, t.code));

                            // Split teachers into 3 vertical columns (flowing top-to-bottom per column)
                            const colCount = 3;
                            const colSize = Math.ceil(sortedTeachers.length / colCount);
                            const teacherColumns = Array.from({ length: colCount }, (_, colIdx) =>
                                sortedTeachers.slice(colIdx * colSize, (colIdx + 1) * colSize)
                            );

                            // 3. Group by schedule (Date + Session) -> Rows
                            const scheduleGroups = new Map<string, {
                                scheduleId: string;
                                rawDate: string;
                                date: string;
                                time: string;
                                timeRange: string;
                                subject: string;
                                session: number;
                                assignments: Record<string, string>; // roomId -> teacher code
                            }>();

                            data.forEach(d => {
                                const dateMs = new Date(d.examSchedule.date).getTime();
                                const schedKey = `${dateMs}-${d.examSchedule.session}`;
                                if (!scheduleGroups.has(schedKey)) {
                                    const startStr = d.examSchedule.startTime
                                        ? d.examSchedule.startTime
                                        : (d.examSchedule.session === 1 ? "07:30" : "10:00");
                                    const endStr = d.examSchedule.endTime || "";
                                    const rangeStr = endStr ? `${startStr} - ${endStr}` : startStr;

                                    scheduleGroups.set(schedKey, {
                                        scheduleId: schedKey,
                                        rawDate: d.examSchedule.date,
                                        date: formatDate(d.examSchedule.date),
                                        time: startStr,
                                        timeRange: rangeStr,
                                        subject: d.examSchedule.subject,
                                        session: d.examSchedule.session,
                                        assignments: {}
                                    });
                                }
                                scheduleGroups.get(schedKey)!.assignments[d.room.id] = d.teacher
                                    ? (teacherCodeById.get(d.teacher.id) || "-")
                                    : "-";
                            });

                            const rows = Array.from(scheduleGroups.values()).sort((a, b) => {
                                const dateDiff = new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime();
                                if (dateDiff !== 0) return dateDiff;
                                if (a.session !== b.session) return a.session - b.session;
                                return a.time.localeCompare(b.time);
                            });

                            // Compute rowSpan for merged "Hari / Tanggal" column
                            const dateRowSpans: number[] = new Array(rows.length).fill(0);
                            let i = 0;
                            while (i < rows.length) {
                                let j = i + 1;
                                while (j < rows.length && rows[j].date === rows[i].date) {
                                    j++;
                                }
                                dateRowSpans[i] = j - i;
                                i = j;
                            }

                            const examTitle = (() => {
                                if (!activeConfigObj) return "JADWAL PENGAWAS UJIAN";
                                const nameUpper = activeConfigObj.name.trim().toUpperCase();
                                const semUpper = (activeConfigObj.semester || "").trim().toUpperCase();
                                const hasSemester = semUpper && !nameUpper.includes("SEMESTER");
                                return `JADWAL PENGAWAS ${nameUpper}${hasSemester ? ` SEMESTER ${semUpper}` : ""}`;
                            })();
                            const schoolTitle = (school?.name || "MAN 3 NGAWI").trim().toUpperCase();
                            const yearTitle = activeConfigObj?.academicYear
                                ? `TAHUN PELAJARAN ${activeConfigObj.academicYear}`
                                : "";
                            const headmasterName = school?.headmasterName?.trim() || "Kepala Madrasah";
                            const headmasterNipText = formatNip(school?.headmasterNip);

                            return (
                                <div className="space-y-4 print:space-y-0 invigilator-print-root">
                                    {/* Pengaturan Pengesahan & Aksi Cetak */}
                                    <div className="no-print card-glass p-3.5 flex flex-wrap items-end justify-between gap-3 print:hidden">
                                        <div className="flex flex-wrap items-end gap-3">
                                            <div>
                                                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Tempat Pengesahan</label>
                                                <input
                                                    type="text"
                                                    value={placeText}
                                                    onChange={e => setPlaceText(e.target.value)}
                                                    className="form-input text-xs py-1.5 w-32"
                                                    placeholder="Ngawi"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Tanggal Pengesahan</label>
                                                <input
                                                    type="text"
                                                    value={dateText}
                                                    onChange={e => setDateText(e.target.value)}
                                                    className="form-input text-xs py-1.5 w-44"
                                                    placeholder="30 Desember 2026"
                                                />
                                            </div>
                                            <label className="flex items-center gap-1.5 text-xs text-[var(--text-main)] pb-1.5 cursor-pointer select-none">
                                                <input
                                                    type="checkbox"
                                                    checked={showSignature}
                                                    onChange={e => setShowSignature(e.target.checked)}
                                                    className="rounded"
                                                />
                                                TTD
                                            </label>
                                            <label className="flex items-center gap-1.5 text-xs text-[var(--text-main)] pb-1.5 cursor-pointer select-none">
                                                <input
                                                    type="checkbox"
                                                    checked={showStamp}
                                                    onChange={e => setShowStamp(e.target.checked)}
                                                    className="rounded"
                                                />
                                                Stempel
                                            </label>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <a
                                                href={`/api/export/invigilators?examConfigId=${selectedConfig}`}
                                                className="btn-success text-xs flex items-center gap-2 px-4 py-2"
                                                target="_blank"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                                Export Excel
                                            </a>
                                            <button onClick={() => window.print()} className="btn-primary text-xs flex items-center gap-2 px-4 py-2">
                                                <Printer size={14} /> Cetak Jadwal (A4)
                                            </button>
                                        </div>
                                    </div>

                                    {/* Lembar Jadwal Pengawas (Preview & Cetak 1 Lembar Fit A4 Landscape) */}
                                    <div className="invigilator-sheet bg-white text-black rounded-xl border border-[var(--border)] shadow-sm p-6 overflow-x-auto print:overflow-visible print:shadow-none print:border-0 print:rounded-none print:p-0">
                                        <style>{`
                                            .invigilator-inner {
                                                width: 100%;
                                                min-width: 860px;
                                            }
                                            .invigilator-doc-table {
                                                width: 100%;
                                                border-collapse: collapse;
                                                table-layout: auto;
                                                font-family: "Calibri", "Segoe UI", Arial, sans-serif;
                                            }
                                            .invigilator-doc-table th,
                                            .invigilator-doc-table td {
                                                border: 1px solid #000;
                                                color: #000;
                                                padding: 4px 4px;
                                                font-size: 12px;
                                                line-height: 1.25;
                                            }
                                            .invigilator-doc-table thead th {
                                                background-color: #92d050;
                                                font-weight: 700;
                                                text-align: center;
                                                padding: 6px 4px;
                                                font-size: 12.5px;
                                            }
                                            .invigilator-col-no {
                                                width: 30px;
                                                white-space: nowrap;
                                            }
                                            .invigilator-col-date {
                                                padding-left: 10px !important;
                                                padding-right: 10px !important;
                                                white-space: nowrap;
                                            }
                                            .invigilator-col-time {
                                                padding-left: 8px !important;
                                                padding-right: 8px !important;
                                                white-space: nowrap;
                                            }
                                            .invigilator-col-room {
                                                min-width: 32px;
                                            }
                                            @media print {
                                                @page { size: A4 landscape; margin: 6mm 7mm; }
                                                html, body {
                                                    background: #ffffff !important;
                                                    color: #000000 !important;
                                                    margin: 0 !important;
                                                    padding: 0 !important;
                                                    -webkit-print-color-adjust: exact !important;
                                                    print-color-adjust: exact !important;
                                                }
                                                nav, header, aside, .no-print, .page-header {
                                                    display: none !important;
                                                }
                                                .invigilator-print-root {
                                                    width: 100% !important;
                                                }
                                                .invigilator-sheet {
                                                    width: 100% !important;
                                                    max-height: 198mm !important;
                                                    overflow: hidden !important;
                                                    background: #ffffff !important;
                                                    color: #000000 !important;
                                                    padding: 0 !important;
                                                    margin: 0 !important;
                                                    break-inside: avoid !important;
                                                    page-break-inside: avoid !important;
                                                }
                                                .invigilator-inner {
                                                    width: 100% !important;
                                                    min-width: 0 !important;
                                                }
                                                .invigilator-header {
                                                    margin-bottom: 3mm !important;
                                                }
                                                .invigilator-logo {
                                                    width: 16mm !important;
                                                    height: 16mm !important;
                                                }
                                                .invigilator-title {
                                                    font-size: 12.5pt !important;
                                                    line-height: 1.22 !important;
                                                }
                                                .invigilator-doc-table {
                                                    width: 100% !important;
                                                    table-layout: auto !important;
                                                }
                                                .invigilator-doc-table th,
                                                .invigilator-doc-table td {
                                                    border: 1px solid #000 !important;
                                                    color: #000 !important;
                                                    padding: 2.6px 2px !important;
                                                    font-size: 9.5pt !important;
                                                    line-height: 1.2 !important;
                                                }
                                                .invigilator-doc-table thead th {
                                                    background-color: #92d050 !important;
                                                    font-size: 9.5pt !important;
                                                    padding: 4px 2px !important;
                                                }
                                                .invigilator-col-no {
                                                    width: 7.5mm !important;
                                                    white-space: nowrap !important;
                                                }
                                                .invigilator-col-date {
                                                    padding-left: 7px !important;
                                                    padding-right: 7px !important;
                                                    white-space: nowrap !important;
                                                }
                                                .invigilator-col-time {
                                                    padding-left: 6px !important;
                                                    padding-right: 6px !important;
                                                    white-space: nowrap !important;
                                                }
                                                .invigilator-col-room {
                                                    min-width: 0 !important;
                                                }
                                                .invigilator-footer {
                                                    margin-top: 4mm !important;
                                                    gap: 5mm !important;
                                                    break-inside: avoid !important;
                                                }
                                                .invigilator-legend-heading {
                                                    font-size: 9.5pt !important;
                                                    margin-bottom: 1.5mm !important;
                                                }
                                                .invigilator-legend-cols {
                                                    gap: 5mm !important;
                                                }
                                                .invigilator-legend-row {
                                                    font-size: 9pt !important;
                                                    line-height: 1.3 !important;
                                                }
                                                .invigilator-sign-block {
                                                    font-size: 9.5pt !important;
                                                    line-height: 1.28 !important;
                                                    min-width: 60mm !important;
                                                }
                                                .invigilator-sign-space {
                                                    height: 15mm !important;
                                                }
                                                .invigilator-sign-img {
                                                    max-height: 16mm !important;
                                                    max-width: 42mm !important;
                                                }
                                                .invigilator-stamp-img {
                                                    width: 26mm !important;
                                                    height: 26mm !important;
                                                    left: -14mm !important;
                                                    top: 0mm !important;
                                                }
                                            }
                                        `}</style>

                                        <div className="invigilator-inner">
                                            {/* Header Dokumen: Logo + Judul Tengah */}
                                            <div className="invigilator-header relative flex items-center justify-center mb-3.5 min-h-[60px]">
                                                {school?.logo && (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img
                                                        src={school.logo}
                                                        alt="Logo Madrasah"
                                                        className="invigilator-logo absolute left-1 top-1/2 -translate-y-1/2 w-16 h-16 object-contain"
                                                    />
                                                )}
                                                <div className="invigilator-title text-center font-bold uppercase text-black leading-snug text-base md:text-lg px-20">
                                                    <div>{examTitle}</div>
                                                    <div>{schoolTitle}</div>
                                                    {yearTitle && <div>{yearTitle}</div>}
                                                </div>
                                            </div>

                                            {/* Tabel Jadwal Pengawas (No, Hari/Tanggal merged, Jam, dan Kode Ruang) */}
                                            <table className="invigilator-doc-table">
                                                <thead>
                                                    <tr>
                                                        <th className="invigilator-col-no">No</th>
                                                        <th className="invigilator-col-date">Hari / Tanggal</th>
                                                        <th className="invigilator-col-time">Jam</th>
                                                        {uniqueRooms.map(r => (
                                                            <th key={r.id} className="invigilator-col-room">
                                                                {r.code}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {rows.map((row, idx) => (
                                                        <tr key={row.scheduleId}>
                                                            <td className="invigilator-col-no text-center">{idx + 1}</td>
                                                            {dateRowSpans[idx] > 0 && (
                                                                <td
                                                                    rowSpan={dateRowSpans[idx]}
                                                                    className="invigilator-col-date text-center align-middle whitespace-nowrap"
                                                                >
                                                                    {row.date}
                                                                </td>
                                                            )}
                                                            <td className="invigilator-col-time text-center whitespace-nowrap">
                                                                {row.timeRange}
                                                            </td>
                                                            {uniqueRooms.map(r => (
                                                                <td key={r.id} className="invigilator-col-room text-center">
                                                                    {row.assignments[r.id] || "-"}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>

                                            {/* Footer: Daftar Kode Guru (Kiri, 3 Kolom) + Pengesahan Kepala Madrasah (Kanan) */}
                                            <div className="invigilator-footer mt-4 flex flex-col lg:flex-row print:flex-row items-start justify-between gap-6">
                                                {/* Daftar Kode Guru */}
                                                <div className="flex-1 min-w-0 w-full">
                                                    <div className="invigilator-legend-heading text-xs font-bold text-black mb-1.5 pl-6">
                                                        Daftar Kode Guru
                                                    </div>
                                                    <div className="invigilator-legend-cols grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-x-6 gap-y-0.5">
                                                        {teacherColumns.map((col, colIdx) => (
                                                            <div key={colIdx} className="space-y-0.5">
                                                                {col.map(t => (
                                                                    <div key={t.id} className="invigilator-legend-row flex items-baseline gap-2 text-xs leading-snug text-black">
                                                                        <span className="font-bold w-6 shrink-0 text-left">{t.code}</span>
                                                                        <span className="truncate">{t.name}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>

                                                {/* Pengesahan Kepala Madrasah */}
                                                <div className="invigilator-sign-block relative shrink-0 min-w-[230px] text-xs text-black leading-snug pt-1 pl-4">
                                                    {showStamp && school?.stamp && (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img
                                                            src={school.stamp}
                                                            alt="Stempel Madrasah"
                                                            className="invigilator-stamp-img absolute -left-10 top-1 w-24 h-24 object-contain opacity-85 pointer-events-none"
                                                        />
                                                    )}
                                                    <div>
                                                        {placeText.trim() ? `${placeText.trim()}, ` : ""}
                                                        {dateText.trim()}
                                                    </div>
                                                    <div>Kepala</div>

                                                    <div className="invigilator-sign-space h-14 flex items-center relative">
                                                        {showSignature && school?.signature && (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                src={school.signature}
                                                                alt="Tanda Tangan Kepala Madrasah"
                                                                className="invigilator-sign-img max-h-16 max-w-[150px] object-contain"
                                                            />
                                                        )}
                                                    </div>

                                                    <div className="font-semibold">{headmasterName}</div>
                                                    {headmasterNipText && <div>{headmasterNipText}</div>}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Recap Tab */}
                        {activeTab === "recap" && (
                            <div className="card-glass overflow-hidden">
                                <div className="px-5 py-4 border-b border-[var(--border)]">
                                    <h2 className="text-sm font-semibold text-[var(--text-main)]">Rekap Jumlah Pengawasan per Guru</h2>
                                    <p className="text-xs text-[var(--text-muted)] mt-0.5">Diurutkan dari yang paling banyak mengawas</p>
                                </div>
                                <div className="divide-y divide-gray-800/60">
                                    {recap.map((item, idx) => {
                                        const pct = Math.round((item.count / maxCount) * 100);
                                        const isOverLimit = item.teacher.maxSessions !== null && item.count > item.teacher.maxSessions;
                                        const isAtLimit = item.teacher.maxSessions !== null && item.count === item.teacher.maxSessions;
                                        return (
                                            <div key={item.teacher.id} className="flex items-center gap-4 px-5 py-3">
                                                <span className="text-xs text-[var(--text-muted)] w-6 text-right flex-shrink-0">{idx + 1}</span>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <p className="text-sm font-medium text-[var(--text-main)] truncate">{item.teacher.name}</p>
                                                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                                                            {isOverLimit && <span className="text-xs text-red-400 font-medium">⚠ Melebihi batas</span>}
                                                            {isAtLimit && <span className="text-xs text-amber-400 font-medium">✓ Batas tercapai</span>}
                                                            <span className={`text-sm font-bold ${isOverLimit ? "text-red-400" : "text-[var(--text-main)]"}`}>
                                                                {item.count}× {item.teacher.maxSessions !== null ? <span className="text-xs text-[var(--text-muted)] font-normal">/ maks {item.teacher.maxSessions}</span> : ""}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    {/* Progress bar */}
                                                    <div className="h-1.5 bg-[var(--bg-surface-hover)] rounded-md overflow-hidden">
                                                        <div
                                                            className={`h-full rounded-md transition-all ${isOverLimit ? "bg-red-500" : isAtLimit ? "bg-amber-500" : "bg-blue-500"}`}
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--bg-surface)]/30 flex items-center justify-between">
                                    <p className="text-xs text-[var(--text-muted)]">Total penugasan: <span className="text-[var(--text-main)] font-medium">{data.length}</span></p>
                                    <p className="text-xs text-[var(--text-muted)]">Rata-rata per guru: <span className="text-[var(--text-main)] font-medium">{recap.length > 0 ? (data.length / recap.length).toFixed(1) : 0}×</span></p>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </DashboardLayout>
    );
}
