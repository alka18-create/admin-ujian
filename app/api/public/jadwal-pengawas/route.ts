import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/utils/dateFormatter";
import type { TeacherDutyItem, TeacherGroup } from "@/features/invigilators/teacherSchedulePdf";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
    try {
        const examConfigIdParam = req.nextUrl.searchParams.get("examConfigId");

        // Ambil konfigurasi ujian yang diminta, atau ujian yang sedang aktif (fallback: terbaru)
        const targetConfig = examConfigIdParam
            ? await prisma.examConfig.findUnique({
                  where: { id: examConfigIdParam },
                  select: {
                      id: true,
                      name: true,
                      academicYear: true,
                      semester: true,
                      isActive: true,
                  },
              })
            : (await prisma.examConfig.findFirst({
                  where: { isActive: true },
                  select: {
                      id: true,
                      name: true,
                      academicYear: true,
                      semester: true,
                      isActive: true,
                  },
              })) ??
              (await prisma.examConfig.findFirst({
                  orderBy: { createdAt: "desc" },
                  select: {
                      id: true,
                      name: true,
                      academicYear: true,
                      semester: true,
                      isActive: true,
                  },
              }));

        if (!targetConfig) {
            return NextResponse.json({
                success: true,
                data: {
                    config: null,
                    school: null,
                    teachers: [],
                },
            });
        }

        // Jalankan maks 2 query paralel agar aman terhadap batas pool koneksi Supabase (max: 2)
        const [school, invigilators] = await Promise.all([
            prisma.schoolIdentity.findFirst({
                select: {
                    name: true,
                    headmasterName: true,
                },
            }),
            prisma.invigilator.findMany({
                where: { examSchedule: { examConfigId: targetConfig.id } },
                select: {
                    teacher: {
                        select: {
                            id: true,
                            code: true,
                            name: true,
                        },
                    },
                    room: {
                        select: {
                            id: true,
                            code: true,
                            name: true,
                        },
                    },
                    examSchedule: {
                        select: {
                            date: true,
                            session: true,
                            startTime: true,
                            endTime: true,
                        },
                    },
                },
                orderBy: [
                    { examSchedule: { date: "asc" } },
                    { examSchedule: { session: "asc" } },
                    { examSchedule: { startTime: "asc" } },
                    { room: { code: "asc" } },
                ],
            }),
        ]);

        const map = new Map<
            string,
            {
                id: string;
                code: string;
                name: string;
                dutyMap: Map<string, TeacherDutyItem>;
            }
        >();

        for (const row of invigilators) {
            if (!row.teacher) continue;
            const tId = row.teacher.id;
            if (!map.has(tId)) {
                map.set(tId, {
                    id: tId,
                    code: row.teacher.code?.trim() || "-",
                    name: row.teacher.name,
                    dutyMap: new Map(),
                });
            }
            const entry = map.get(tId)!;
            const dateIso = row.examSchedule.date.toISOString();
            const sessionKey = `${row.examSchedule.date.getTime()}-${row.examSchedule.session}`;
            if (!entry.dutyMap.has(sessionKey)) {
                const start = row.examSchedule.startTime || (row.examSchedule.session === 1 ? "07:00" : "09:30");
                const end = row.examSchedule.endTime || "";
                entry.dutyMap.set(sessionKey, {
                    sessionKey,
                    rawDate: dateIso,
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

        const teachers: TeacherGroup[] = Array.from(map.values())
            .map((t) => ({
                id: t.id,
                code: t.code,
                name: t.name,
                duties: Array.from(t.dutyMap.values()).sort((a, b) => {
                    const dDiff = new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime();
                    if (dDiff !== 0) return dDiff;
                    if (a.session !== b.session) return a.session - b.session;
                    return a.startTime.localeCompare(b.startTime);
                }),
            }))
            .sort((a, b) => {
                const numA = parseInt(a.code, 10);
                const numB = parseInt(b.code, 10);
                if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
                    return numA - numB;
                }
                return a.code.localeCompare(b.code, undefined, { numeric: true });
            });

        return NextResponse.json({
            success: true,
            data: {
                config: targetConfig,
                school: school ?? { name: "MAN 3 NGAWI", headmasterName: null },
                teachers,
            },
        });
    } catch (error) {
        console.error("[GET /api/public/jadwal-pengawas]", error);
        return NextResponse.json(
            { success: false, error: "Gagal memuat jadwal pengawas" },
            { status: 500 }
        );
    }
}

