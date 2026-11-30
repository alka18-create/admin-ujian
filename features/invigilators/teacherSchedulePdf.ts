export type ExamConfigBasic = {
    id: string;
    name: string;
    academicYear: string;
    semester: string;
    isActive?: boolean;
};

export type TeacherDutyItem = {
    sessionKey: string;
    rawDate: string;
    dateLabel: string;
    session: number;
    startTime: string;
    endTime: string;
    timeRange: string;
    roomCode: string;
    roomName: string;
};

export type TeacherGroup = {
    id: string;
    code: string;
    name: string;
    nip?: string | null;
    duties: TeacherDutyItem[];
};

const LOWERCASE_WORDS = new Set(["dan", "di", "ke", "dari", "untuk", "pada", "atau"]);

export function formatIndonesianShortDate(date: Date): string {
    const months = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function toSmartTitleCase(raw: string): string {
    return raw
        .trim()
        .split(/\s+/)
        .map((word, idx) => {
            if (/^\(.*\)$/.test(word)) return word.toUpperCase();
            if (
                /^[A-Z0-9]{2,5}$/.test(word) &&
                !/^(DAN|DI|KE|PADA|DARI|SEMESTER|TAHUN|UJIAN|AKHIR|SUMATIF|PENILAIAN|TENGAH|MADRASAH|SEKOLAH|GANJIL|GENAP)$/.test(word)
            ) {
                return word;
            }
            const lower = word.toLowerCase();
            if (idx > 0 && LOWERCASE_WORDS.has(lower)) return lower;
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(" ");
}

export function formatHeadmasterDisplay(raw: string | null | undefined): string {
    if (!raw || !raw.trim()) return "Kepala Madrasah";
    const trimmed = raw.trim();
    if (trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
        const [namePart, ...titleParts] = trimmed.split(",");
        const formattedName = namePart
            .trim()
            .split(/\s+/)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(" ");
        if (titleParts.length === 0) return formattedName;
        const formattedTitles = titleParts
            .join(",")
            .replace(/\bM\.PD\b/gi, "M.Pd")
            .replace(/\bS\.PD\.I\b/gi, "S.Pd.I")
            .replace(/\bS\.PD\b/gi, "S.Pd")
            .replace(/\bS\.AG\b/gi, "S.Ag")
            .replace(/\bM\.AG\b/gi, "M.Ag")
            .replace(/\bM\.SI\b/gi, "M.Si")
            .replace(/\bM\.PSI\b/gi, "M.Psi")
            .replace(/\bS\.HUM\b/gi, "S.Hum")
            .replace(/\bS\.SOS\.I\b/gi, "S.Sos.I")
            .replace(/\bS\.SOS\b/gi, "S.Sos")
            .replace(/\bDR\.\b/gi, "Dr.")
            .replace(/\bDRS\.\b/gi, "Drs.")
            .replace(/\bDRA\.\b/gi, "Dra.");
        return `${formattedName},${formattedTitles}`;
    }
    return trimmed;
}

export function buildExamLabels(config: ExamConfigBasic | null) {
    if (!config) {
        return {
            mainTitle: "Jadwal Pengawas Ujian",
            semesterLabel: "Semester Ganjil",
            shortExamLabel: "Ujian",
            academicYear: "",
        };
    }

    const cleanedBase = config.name
        .trim()
        .replace(/\s*[-–—]?\s*semester\s+(ganjil|genap)\s*$/i, "")
        .trim();

    const baseTitle = toSmartTitleCase(cleanedBase || config.name);
    const mainTitle = /^jadwal\s+pengawas/i.test(baseTitle)
        ? baseTitle
        : `Jadwal Pengawas ${baseTitle}`;

    const semRaw = (config.semester || "").trim();
    const semFormatted = semRaw
        ? `Semester ${semRaw.charAt(0).toUpperCase()}${semRaw.slice(1).toLowerCase()}`
        : "Semester Ganjil";

    const acronymMatch = cleanedBase.match(/\(([A-Za-z0-9]{2,8})\)/);
    const shortBase = acronymMatch ? acronymMatch[1].toUpperCase() : baseTitle;
    const shortExamLabel = `${shortBase} ${semFormatted}`.trim();

    return {
        mainTitle,
        semesterLabel: semFormatted,
        shortExamLabel,
        academicYear: config.academicYear || "",
    };
}

export function buildTeacherPdfFilename(code: string, name: string): string {
    const cleanCode = (code || "00").replace(/[^A-Za-z0-9]/g, "");
    const beforeComma = name.split(",")[0].trim();
    const rawTokens = beforeComma
        .replace(/^(Dra\.|Drs\.|Dr\.|Ir\.|Prof\.|H\.|Hj\.)\s+/i, "")
        .split(/\s+/)
        .filter(Boolean);

    const filteredTokens =
        rawTokens.length > 2 && /^[A-Za-z]\.?$/.test(rawTokens[rawTokens.length - 1])
            ? rawTokens.slice(0, 2)
            : rawTokens.slice(0, 2);

    const pascalName = filteredTokens
        .map((t) => {
            const clean = t.replace(/[^A-Za-z0-9]/g, "");
            if (!clean) return "";
            return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
        })
        .join("");

    return `JadwalPengawasKode${cleanCode}${pascalName || "Pengawas"}.pdf`;
}

export async function generateTeacherSchedulePdf(params: {
    teachers: TeacherGroup[];
    config: ExamConfigBasic | null;
    schoolName: string | null | undefined;
    headmasterName: string | null | undefined;
}) {
    const { teachers, config, schoolName, headmasterName } = params;
    const { default: jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const marginX = 18;
    const contentW = 174;
    const rightX = marginX + contentW;
    const printedDateStr = formatIndonesianShortDate(new Date());

    const examLabels = buildExamLabels(config);
    const schoolNameUpper = (schoolName || "MAN 3 NGAWI").trim().toUpperCase();
    const rawSchool = (schoolName || "MAN 3 Ngawi").trim();
    const schoolNameTitle = rawSchool.toUpperCase() === "MAN 3 NGAWI" ? "MAN 3 Ngawi" : rawSchool;
    const headmasterDisplay = formatHeadmasterDisplay(headmasterName);

    teachers.forEach((teacher, pageIdx) => {
        if (pageIdx > 0) doc.addPage();

        // 1. Eyebrow: MAN 3 NGAWI • TAHUN PELAJARAN 2026/2027
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(20, 83, 45);
        doc.text(schoolNameUpper, marginX, 21);

        if (examLabels.academicYear) {
            const wLeft = doc.getTextWidth(schoolNameUpper);
            const dotX = marginX + wLeft + 2.4;
            doc.setFillColor(20, 83, 45);
            doc.circle(dotX, 19.85, 0.55, "F");
            doc.text(`TAHUN PELAJARAN ${examLabels.academicYear.toUpperCase()}`, dotX + 2.4, 21);
        }

        // 2. Main Title
        doc.setFont("helvetica", "bold");
        let titleFontSize = 19.5;
        doc.setFontSize(titleFontSize);
        while (titleFontSize > 13 && doc.getTextWidth(examLabels.mainTitle) > contentW) {
            titleFontSize -= 0.5;
            doc.setFontSize(titleFontSize);
        }
        doc.setTextColor(20, 83, 45);
        doc.text(examLabels.mainTitle, marginX, 30.5);

        // 3. Subtitle
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10.5);
        doc.setTextColor(75, 85, 99);
        const subLeft = examLabels.semesterLabel;
        doc.text(subLeft, marginX, 38.2);
        const subLeftW = doc.getTextWidth(subLeft);
        doc.setDrawColor(75, 85, 99);
        doc.setLineWidth(0.32);
        const dashStart = marginX + subLeftW + 1.8;
        doc.line(dashStart, 37.0, dashStart + 3.8, 37.0);
        doc.text(`Rekapitulasi Khusus Pengawas Kode ${teacher.code}`, dashStart + 5.6, 38.2);

        // 4. Divider line
        doc.setDrawColor(20, 83, 45);
        doc.setLineWidth(0.6);
        doc.line(marginX, 43.8, rightX, 43.8);

        // 5. Teacher summary card
        const cardY = 48.8;
        const cardH = 19.5;
        doc.setFillColor(238, 244, 240);
        doc.setDrawColor(213, 226, 217);
        doc.setLineWidth(0.28);
        doc.roundedRect(marginX, cardY, contentW, cardH, 1.8, 1.8, "FD");

        doc.setFillColor(20, 83, 45);
        doc.roundedRect(marginX, cardY, 3.0, cardH, 1.8, 1.8, "F");
        doc.setFillColor(238, 244, 240);
        doc.rect(marginX + 1.4, cardY + 0.15, 2.0, cardH - 0.3, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.3);
        doc.setTextColor(78, 96, 85);
        doc.text("NAMA PENGAWAS", marginX + 5.5, cardY + 7.4);
        doc.text("KODE GURU", 101, cardY + 7.4);
        doc.text("TOTAL SESI", 165, cardY + 7.4);

        doc.setFont("helvetica", "bold");
        doc.setTextColor(20, 83, 45);
        let nameFontSize = 13;
        doc.setFontSize(nameFontSize);
        while (nameFontSize > 9.5 && doc.getTextWidth(teacher.name) > 73) {
            nameFontSize -= 0.5;
            doc.setFontSize(nameFontSize);
        }
        doc.text(teacher.name, marginX + 5.5, cardY + 14.3);

        doc.setFontSize(13);
        doc.text(teacher.code, 101, cardY + 14.3);
        doc.text(`${teacher.duties.length} Sesi`, 165, cardY + 14.3);

        // 6. Schedule table header
        let y = 73.5;
        const headerH = 10.8;
        doc.setFillColor(20, 83, 45);
        doc.rect(marginX, y, contentW, headerH, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(255, 255, 255);
        const colNoCenterX = 26.5;
        const colDateX = 38.5;
        const colTimeX = 112;
        const colRoomCenterX = 175.5;

        doc.text("No", colNoCenterX, y + 6.8, { align: "center" });
        doc.text("Hari / Tanggal", colDateX, y + 6.8);
        doc.text("Jam", colTimeX, y + 6.8);
        doc.text("Ruang", colRoomCenterX, y + 6.8, { align: "center" });

        y += headerH;

        const dutyCount = Math.max(teacher.duties.length, 1);
        const maxTableBodyH = 182;
        const rowH = dutyCount <= 13 ? 12.2 : Math.max(8.5, Math.min(12.2, maxTableBodyH / dutyCount));
        const rowFontSize = rowH < 10 ? 9 : 10;

        teacher.duties.forEach((duty, idx) => {
            if (y + rowH > 276) {
                doc.addPage();
                y = 20;
            }

            if (idx % 2 === 1) {
                doc.setFillColor(242, 247, 244);
                doc.rect(marginX, y, contentW, rowH, "F");
            }

            doc.setDrawColor(198, 212, 203);
            doc.setLineWidth(0.28);
            doc.line(marginX, y + rowH, rightX, y + rowH);

            const textY = y + rowH * 0.62;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(rowFontSize);
            doc.setTextColor(31, 41, 55);

            doc.text(String(idx + 1), colNoCenterX, textY, { align: "center" });
            doc.text(duty.dateLabel, colDateX, textY);
            doc.text(duty.timeRange, colTimeX, textY);

            const badgeW = 13.8;
            const badgeH = Math.min(7.2, rowH - 2.2);
            const badgeX = colRoomCenterX - badgeW / 2;
            const badgeY = y + (rowH - badgeH) / 2;

            doc.setFillColor(220, 239, 226);
            doc.setDrawColor(185, 220, 197);
            doc.setLineWidth(0.25);
            doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.4, 1.4, "FD");

            doc.setFont("helvetica", "bold");
            doc.setFontSize(rowFontSize - 0.5);
            doc.setTextColor(20, 83, 45);
            doc.text(duty.roomCode, colRoomCenterX, badgeY + badgeH * 0.68, { align: "center" });

            y += rowH;
        });

        // 7. Footer
        const footerY = Math.min(284, y + 7.5);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.3);
        doc.setTextColor(82, 96, 109);

        const sourceText = `Sumber: Jadwal Pengawas ${examLabels.shortExamLabel} ${schoolNameTitle} (${printedDateStr})`;
        const headmasterText = `Kepala: ${headmasterDisplay}`;

        doc.text(sourceText, marginX, footerY);
        doc.text(headmasterText, rightX, footerY, { align: "right" });
    });

    return doc;
}

