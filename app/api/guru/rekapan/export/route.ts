import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";
import {
  getDefaultMonthStr,
  getGuruRekapanData,
  RekapanTabId,
} from "@/lib/rekapan-service";
import { tingkatToRoman } from "@/lib/jurusan-kelas-utils";

function formatShortDate(isoDate: string): string {
  try {
    const [, m, d] = isoDate.split("-");
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    return `${Number(d)} ${months[Number(m) - 1] || m}`;
  } catch {
    return isoDate;
  }
}

function getTabTitle(tab: RekapanTabId): {
  sheetName: string;
  title: string;
  filePrefix: string;
} {
  if (tab === "presensi") {
    return {
      sheetName: "Presensi Harian",
      title: "REKAPAN PRESENSI HARIAN SISWA",
      filePrefix: "Rekapan_Presensi_Harian",
    };
  }
  if (tab === "kuis") {
    return {
      sheetName: "Nilai Kuis",
      title: "REKAPAN NILAI KUIS SISWA",
      filePrefix: "Rekapan_Nilai_Kuis",
    };
  }
  if (tab === "ulangan") {
    return {
      sheetName: "Nilai Ulangan",
      title: "REKAPAN NILAI ULANGAN SISWA",
      filePrefix: "Rekapan_Nilai_Ulangan",
    };
  }
  return {
    sheetName: "Nilai Ujian",
    title: "REKAPAN NILAI UJIAN SISWA",
    filePrefix: "Rekapan_Nilai_Ujian",
  };
}

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const { searchParams } = new URL(req.url);
    const rawTab = searchParams.get("tab") || "presensi";
    const tab: RekapanTabId =
      rawTab === "kuis" || rawTab === "ulangan" || rawTab === "ujian"
        ? rawTab
        : "presensi";
    const month = searchParams.get("month") || getDefaultMonthStr();
    const tingkatParam = searchParams.get("tingkat") || "all";
    const jurusanParam = searchParams.get("jurusan") || "all";
    const kelasIdParam = searchParams.get("kelasId") || searchParams.get("classId") || "all";
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const payload = await getGuruRekapanData({
      sekolahId: auth.profil?.sekolah_id || null,
      month,
    });

    // Terapkan filter yang persis sama dengan UI tabel di RekapanClient
    let students = payload.students || [];
    if (tingkatParam === "10" || tingkatParam === "11" || tingkatParam === "12") {
      const tNum = Number(tingkatParam);
      students = students.filter((s) => s.tingkat === tNum);
    }
    if (jurusanParam !== "all") {
      students = students.filter(
        (s) => s.jurusanKode.toLowerCase() === jurusanParam.toLowerCase()
      );
    }
    if (kelasIdParam !== "all") {
      students = students.filter((s) => s.kelasId === kelasIdParam);
    }
    if (q) {
      students = students.filter(
        (s) =>
          s.nama.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q) ||
          s.rombelLabel.toLowerCase().includes(q) ||
          s.jurusanKode.toLowerCase().includes(q)
      );
    }

    const meta = getTabTitle(tab);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Thinksy LMS";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(meta.sheetName, {
      views: [{ state: "frozen", ySplit: 4 }],
    });

    // Build headers + rows matching the active tab's table 1:1
    let headers: string[] = [];
    const dataRows: (string | number)[][] = [];
    const centeredColumns = new Set<number>();

    if (tab === "presensi") {
      headers = [
        "No",
        "Nama Siswa",
        "NISN",
        "Kelas",
        "Jurusan",
        ...payload.attendanceDates.map((d) => formatShortDate(d)),
        "Hadir",
        "Terlambat",
        "Izin / Sakit",
        "Alpa",
        "% Hadir",
      ];

      centeredColumns.add(1);
      centeredColumns.add(3);
      centeredColumns.add(4);
      for (let c = 6; c <= headers.length; c++) centeredColumns.add(c);

      students.forEach((st, idx) => {
        const dailyValues = payload.attendanceDates.map((dt) => {
          const cell = st.presensi.dailyByDate[dt];
          if (!cell || cell.code === "-") return "-";
          return cell.waktuMasuk ? `${cell.code} (${cell.waktuMasuk})` : cell.code;
        });

        dataRows.push([
          idx + 1,
          st.nama,
          st.nisn,
          st.tingkat ? `Kelas ${tingkatToRoman(st.tingkat)}` : "-",
          st.rombelLabel || "-",
          ...dailyValues,
          st.presensi.hadir,
          st.presensi.terlambat,
          st.presensi.izin + st.presensi.sakit,
          st.presensi.alpa,
          st.presensi.totalTercatat > 0
            ? `${st.presensi.persenKehadiran}%`
            : "-",
        ]);
      });
    } else if (tab === "kuis") {
      headers = [
        "No",
        "Nama Siswa",
        "NISN",
        "Kelas",
        "Jurusan",
        ...payload.quizColumns.map((col) => col.shortLabel || col.label),
        "Selesai",
        "Rata-rata Kuis",
      ];

      centeredColumns.add(1);
      centeredColumns.add(3);
      centeredColumns.add(4);
      for (let c = 6; c <= headers.length; c++) centeredColumns.add(c);

      students.forEach((st, idx) => {
        const quizVals = payload.quizColumns.map((col) => {
          const v = st.kuis.scores[col.id];
          return v !== null && v !== undefined ? v : "-";
        });
        dataRows.push([
          idx + 1,
          st.nama,
          st.nisn,
          st.tingkat ? `Kelas ${tingkatToRoman(st.tingkat)}` : "-",
          st.rombelLabel || "-",
          ...quizVals,
          `${st.kuis.completedCount} / ${st.kuis.totalCount}`,
          st.kuis.average !== null ? st.kuis.average : "-",
        ]);
      });
    } else if (tab === "ulangan") {
      headers = [
        "No",
        "Nama Siswa",
        "NISN",
        "Kelas",
        "Jurusan",
        ...payload.ulanganColumns.map((col) => col.label),
        "Selesai",
        "Rata-rata",
        `Status KKM (${payload.kkmStandar})`,
      ];

      centeredColumns.add(1);
      centeredColumns.add(3);
      centeredColumns.add(4);
      for (let c = 6; c <= headers.length; c++) centeredColumns.add(c);

      students.forEach((st, idx) => {
        const vals = payload.ulanganColumns.map((col) => {
          const v = st.ulangan.scores[col.id];
          return v !== null && v !== undefined ? v : "-";
        });
        dataRows.push([
          idx + 1,
          st.nama,
          st.nisn,
          st.tingkat ? `Kelas ${tingkatToRoman(st.tingkat)}` : "-",
          st.rombelLabel || "-",
          ...vals,
          `${st.ulangan.completedCount} / ${st.ulangan.totalCount}`,
          st.ulangan.average !== null ? st.ulangan.average : "-",
          st.ulangan.statusKKM,
        ]);
      });
    } else {
      headers = [
        "No",
        "Nama Siswa",
        "NISN",
        "Kelas",
        "Jurusan",
        ...payload.ujianColumns.map((col) => col.label),
        "Selesai",
        "Rata-rata",
        `Status KKM (${payload.kkmStandar})`,
      ];

      centeredColumns.add(1);
      centeredColumns.add(3);
      centeredColumns.add(4);
      for (let c = 6; c <= headers.length; c++) centeredColumns.add(c);

      students.forEach((st, idx) => {
        const vals = payload.ujianColumns.map((col) => {
          const v = st.ujian.scores[col.id];
          return v !== null && v !== undefined ? v : "-";
        });
        dataRows.push([
          idx + 1,
          st.nama,
          st.nisn,
          st.tingkat ? `Kelas ${tingkatToRoman(st.tingkat)}` : "-",
          st.rombelLabel || "-",
          ...vals,
          `${st.ujian.completedCount} / ${st.ujian.totalCount}`,
          st.ujian.average !== null ? st.ujian.average : "-",
          st.ujian.statusKKM,
        ]);
      });
    }

    const totalCols = Math.max(headers.length, 6);
    const tingkatLabel =
      tingkatParam === "10" || tingkatParam === "11" || tingkatParam === "12"
        ? `Kelas ${tingkatToRoman(Number(tingkatParam))}`
        : "Semua Tingkat";
    const jurusanLabel =
      jurusanParam === "all" ? "Semua Jurusan" : jurusanParam.toUpperCase();
    const rombelObj =
      kelasIdParam !== "all"
        ? payload.availableKelas.find((k) => k.id === kelasIdParam)
        : null;
    const filterSummaryLabel = rombelObj
      ? `Kelas ${tingkatToRoman(rombelObj.tingkat)} ${rombelObj.rombel_label}`
      : `${tingkatLabel} • ${jurusanLabel}`;
    const downloadedAt = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    // Row 1: Title
    sheet.mergeCells(1, 1, 1, totalCols);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = meta.title;
    titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF0F172A" } };
    titleCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(1).height = 26;

    // Row 2: Subtitle metadata
    sheet.mergeCells(2, 1, 2, totalCols);
    const subCell = sheet.getCell(2, 1);
    subCell.value = `Sekolah: ${payload.sekolahNama}  |  Filter: ${filterSummaryLabel}${
      tab === "presensi" ? `  |  Periode: ${payload.month}` : ""
    }  |  Diunduh: ${downloadedAt}`;
    subCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF475569" } };
    subCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(2).height = 18;

    // Row 3: Spacer
    sheet.getRow(3).height = 8;

    // Row 4: Table Headers
    const headerRow = sheet.getRow(4);
    headerRow.values = headers;
    headerRow.height = 26;
    headerRow.eachCell((cell, colNumber) => {
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0B57D0" },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: centeredColumns.has(colNumber) ? "center" : "left",
        wrapText: true,
      };
      cell.border = {
        top: { style: "thin", color: { argb: "FFCBD5E1" } },
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        left: { style: "thin", color: { argb: "FFCBD5E1" } },
        right: { style: "thin", color: { argb: "FFCBD5E1" } },
      };
    });

    // Data Rows
    dataRows.forEach((rowVals, rIdx) => {
      const row = sheet.getRow(5 + rIdx);
      row.values = rowVals;
      row.height = 22;
      const isEven = rIdx % 2 === 1;

      row.eachCell((cell, colNumber) => {
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF1E293B" } };
        if (colNumber === 3) {
          // Format NISN sebagai teks agar nol di depan tidak hilang
          cell.numFmt = "@";
        }
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: isEven ? "FFF8FAFC" : "FFFFFFFF" },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: centeredColumns.has(colNumber) ? "center" : "left",
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };

        // Warna status ketuntasan KKM
        if (
          (tab === "ulangan" || tab === "ujian") &&
          colNumber === headers.length
        ) {
          const valStr = String(cell.value || "");
          if (valStr === "Tuntas") {
            cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF047857" } };
          } else if (valStr === "Remedial") {
            cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFBE123C" } };
          }
        }
      });
    });

    // Legend row for presensi
    if (tab === "presensi") {
      const legendRowIdx = 6 + dataRows.length;
      sheet.mergeCells(legendRowIdx, 1, legendRowIdx, totalCols);
      const legendCell = sheet.getCell(legendRowIdx, 1);
      legendCell.value =
        "Keterangan Kode: H = Hadir, T = Terlambat, S = Sakit, I = Izin, A = Alpa, - = Belum Tercatat";
      legendCell.font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF64748B" } };
    }

    // Auto-calculate clean column widths
    headers.forEach((h, idx) => {
      const colNumber = idx + 1;
      let maxLen = String(h).length;
      dataRows.forEach((r) => {
        const val = r[idx] !== undefined && r[idx] !== null ? String(r[idx]) : "";
        if (val.length > maxLen) maxLen = val.length;
      });
      const minW = colNumber === 1 ? 6 : colNumber === 2 ? 24 : colNumber === 3 ? 15 : 12;
      sheet.getColumn(colNumber).width = Math.min(38, Math.max(minW, maxLen + 4));
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const filterSlugParts: string[] = [];
    if (tingkatParam === "10" || tingkatParam === "11" || tingkatParam === "12") {
      filterSlugParts.push(`Kelas_${tingkatToRoman(Number(tingkatParam))}`);
    }
    if (jurusanParam !== "all") {
      filterSlugParts.push(jurusanParam.replace(/[^A-Za-z0-9_-]/g, ""));
    }
    const filterSlug = filterSlugParts.length > 0 ? `_${filterSlugParts.join("_")}` : "";
    const safeFilename = `${meta.filePrefix}${filterSlug}_${
      tab === "presensi" ? payload.month : new Date().toISOString().split("T")[0]
    }.xlsx`;

    return new NextResponse(buffer as ArrayBuffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    console.error("Error GET /api/guru/rekapan/export:", err);
    return NextResponse.json(
      { error: err?.message || "Gagal mengekspor file Excel." },
      { status: 500 }
    );
  }
}
