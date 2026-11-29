import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_TYPES,
  VITAL_SIGN_TYPES,
} from '@/components/screens/logbook/types';
import { DOSE_STATUS_LABELS } from '@/domain/emar';
import {
  buildWeeklyReportHtml,
  weeklyReportPdfFileName,
  type WeeklyReportPdfLabels,
} from '@/domain/weeklyReportPdf';
import { buildWeeklySummaryLines, formatRangeLabel, type Severity } from '@/domain/weeklyReport';
import { t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { buildWeeklyLabels, type StoredWeeklyReport } from '@/services/weeklyReports';
import { palette } from '@/theme';

const LOGO_MODULE = require('../../assets/images/icon.png');

const SEVERITY_STYLES: Record<Severity, { color: string; background: string }> = {
  LOW: { color: palette.coordinator.dark, background: palette.coordinator.soft },
  MEDIUM: { color: palette.neutral.ink, background: palette.accent.yellowSoft },
  HIGH: { color: palette.status.warningHighText, background: palette.status.warningHighSoft },
  CRITICAL: { color: palette.status.danger, background: palette.status.dangerSoft },
};

function pdfLabels(): WeeklyReportPdfLabels {
  return {
    severity: Object.fromEntries(
      INCIDENT_SEVERITIES.map((severity) => [
        severity.key,
        { label: severity.label, ...SEVERITY_STYLES[severity.key as Severity] },
      ]),
    ) as WeeklyReportPdfLabels['severity'],
    incidentType: Object.fromEntries(INCIDENT_TYPES.map((type) => [type.key, type.label])),
    vitalType: {
      ...Object.fromEntries(VITAL_SIGN_TYPES.map((type) => [type.key, type.label])),
      WEIGHT: t('weeklyReport:shared.weight'),
    },
    doseStatus: { ...DOSE_STATUS_LABELS },
  };
}

let logoDataUriPromise: Promise<string | null> | null = null;

/** El logo se incrusta en el HTML como data URI; si falla, el PDF sale solo con el texto. */
function loadLogoDataUri(): Promise<string | null> {
  logoDataUriPromise ??= (async () => {
    try {
      const asset = Asset.fromModule(LOGO_MODULE);
      await asset.downloadAsync();
      if (!asset.localUri) {
        return null;
      }
      const base64 = await new File(asset.localUri).base64();
      return `data:image/png;base64,${base64}`;
    } catch (error) {
      console.warn('[weekly-report-pdf] Could not load logo', error);
      return null;
    }
  })();
  return logoDataUriPromise;
}

async function addPageNumbers(pdfBytes: Uint8Array): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfBytes);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();
  const size = 9;
  pages.forEach((page, index) => {
    const text = t('weeklyReport:pdf.page', { page: index + 1, total: pages.length });
    const { width } = page.getSize();
    page.drawText(text, {
      x: width / 2 - font.widthOfTextAtSize(text, size) / 2,
      y: 22,
      size,
      font,
      color: rgb(0.49, 0.49, 0.49),
    });
  });
  return document.save();
}

/**
 * Genera el PDF del informe guardado y abre el menú de compartir del sistema.
 * Solo usa datos ya guardados en el dispositivo: funciona sin conexión.
 */
export async function exportWeeklyReportPdf(record: StoredWeeklyReport): Promise<void> {
  if (!(await isAvailableAsync())) {
    throw new Error(t('weeklyReport:pdf.shareUnavailable'));
  }

  const rangeLabel = formatRangeLabel(record.report.range, getDateBcp47Tag());
  const localizedReport = {
    ...record.report,
    summary: buildWeeklySummaryLines(record.report, buildWeeklyLabels()),
  };
  const html = buildWeeklyReportHtml({
    report: localizedReport,
    elderlyName: record.elderlyName,
    rangeLabel,
    generatedAt: record.generatedAt,
    logoDataUri: await loadLogoDataUri(),
    labels: pdfLabels(),
  });

  const printed = await printToFileAsync({ html, width: 595, height: 842 });
  const printedFile = new File(printed.uri);
  const numbered = await addPageNumbers(await printedFile.bytes());

  const fileName = weeklyReportPdfFileName(record.elderlyName, rangeLabel);
  const shareFile = new File(Paths.cache, fileName);
  if (shareFile.exists) {
    shareFile.delete();
  }
  shareFile.write(numbered);
  printedFile.delete();

  await shareAsync(shareFile.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: t('weeklyReport:pdf.shareTitle'),
  });
}
