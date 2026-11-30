import type { Metadata } from "next";
import PublicJadwalClient from "./PublicJadwalClient";

export const metadata: Metadata = {
    title: "Jadwal Pengawas Ujian",
    description: "Portal cek dan unduh jadwal mengawas ujian per guru tanpa login",
};

export default async function PublicJadwalPengawasPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const sp = await searchParams;
    const initialKode = typeof sp.kode === "string" ? sp.kode : "";
    const initialGuruId = typeof sp.guru === "string" ? sp.guru : "";
    const examConfigId = typeof sp.ujian === "string" ? sp.ujian : "";

    return (
        <PublicJadwalClient
            initialKode={initialKode}
            initialGuruId={initialGuruId}
            examConfigId={examConfigId}
        />
    );
}

