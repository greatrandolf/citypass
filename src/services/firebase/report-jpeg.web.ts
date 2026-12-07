/** Web: no captured photos (no on-device OCR or card photo), so there is never a photo to prepare. */
export type PreparedReportJpeg = { base64: string; cleanup(): void };

export async function prepareReportJpeg(_uri: string): Promise<PreparedReportJpeg> {
  throw new Error('Report photos are not available on the web.');
}
