import type { CallFn } from '@/services/firebase/callables';
import { createFirebaseScanService, toScanResult } from '@/services/scans.firebase';

// Synthetic summary only.
const VENDOR = {
  id: 'CEB-VND-2026-0418',
  fullName: 'Testa Vendora',
  associationName: 'TEST VENDORS ASSOCIATION',
  businessType: 'DRY GOODS',
  expiryDate: '2027-11-24',
  photoPath: 'vendor-photos/CEB-VND-2026-0418/p.jpg',
};
const CHECKED_AT = '2026-11-25T03:00:00.000Z';

function token(payload: object): string {
  const b64 = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `CP1.${b64}.c2ln`;
}

function setup(impl: (name: string, data: unknown) => unknown, prepare?: (uri: string) => Promise<{ base64: string }>) {
  const call = jest.fn(async (name: string, data: unknown) => impl(name, data)) as unknown as CallFn & jest.Mock;
  const downloadUrl = jest.fn(async (path: string) => `https://storage.test/${path}`);
  const cleanup = jest.fn();
  const prepareReportJpeg = jest.fn(async (uri: string) => ({ ...(await (prepare ?? (async () => ({ base64: '/9j/AAAA' })))(uri)), cleanup }));
  return { call, downloadUrl, cleanup, prepareReportJpeg, service: createFirebaseScanService({ call, downloadUrl, prepareReportJpeg }) };
}

describe('toScanResult', () => {
  it('maps a vendor result; checkedId is the vendor ID', () => {
    expect(toScanResult({ status: 'valid', vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's1' }, 'qr', 'X')).toEqual({
      scanId: 's1',
      status: 'valid',
      method: 'qr',
      vendor: VENDOR,
      checkedId: VENDOR.id,
      checkedAt: CHECKED_AT,
      printedId: null,
    });
  });

  it('maps locationVerified only when it is a boolean (ci-pending-status AC7)', () => {
    const dto = { status: 'valid' as const, vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's1' };
    expect(toScanResult({ ...dto, locationVerified: false }, 'qr', 'X').locationVerified).toBe(false);
    expect(toScanResult({ ...dto, locationVerified: true }, 'qr', 'X').locationVerified).toBe(true);
    expect(toScanResult(dto, 'qr', 'X')).not.toHaveProperty('locationVerified');
    // A malformed value from the wire (not a boolean) counts as unknown.
    const malformed = { ...dto, locationVerified: 'no' } as unknown as Parameters<typeof toScanResult>[0];
    expect(toScanResult(malformed, 'qr', 'X')).not.toHaveProperty('locationVerified');
  });

  it('a tampered QR never shows an ID', () => {
    expect(toScanResult({ status: 'tampered', checkedAt: CHECKED_AT, scanId: 's1' }, 'qr', 'CEB-VND-2026-0001').checkedId).toBeNull();
  });
});

describe('createFirebaseScanService', () => {
  it('verifyQr calls verifyPass; a not-registered QR shows the ID from the unverified payload', async () => {
    const t = token({ v: 1, id: 'CEB-VND-2026-9999', exp: '2027-01-01' });
    const { call, service } = setup(() => ({ status: 'not-registered', checkedAt: CHECKED_AT, scanId: 's2' }));
    const result = await service.verifyQr(t);
    expect(call).toHaveBeenCalledWith('verifyPass', { token: t });
    expect(result).toMatchObject({ status: 'not-registered', method: 'qr', vendor: null, checkedId: 'CEB-VND-2026-9999' });
  });

  it('verifyQr sends the printed ID and maps id-mismatch with the owner and ownerStatus', async () => {
    const t = token({ v: 1, id: VENDOR.id, exp: '2027-11-24' });
    const { call, service } = setup(() => ({
      status: 'id-mismatch',
      vendor: VENDOR,
      checkedAt: CHECKED_AT,
      scanId: 's4',
      printedId: 'CEB-VND-2026-0135',
      ownerStatus: 'expired',
    }));
    const result = await service.verifyQr(t, 'CEB-VND-2026-0135');
    expect(call).toHaveBeenCalledWith('verifyPass', { token: t, printedId: 'CEB-VND-2026-0135' });
    expect(result).toEqual({
      scanId: 's4',
      status: 'id-mismatch',
      method: 'qr',
      vendor: VENDOR,
      checkedId: VENDOR.id,
      checkedAt: CHECKED_AT,
      printedId: 'CEB-VND-2026-0135',
      ownerStatus: 'expired',
    });
  });

  it('verifyQr without a printed ID sends only the token; printedId maps to null', async () => {
    const { call, service } = setup(() => ({ status: 'tampered', checkedAt: CHECKED_AT, scanId: 's5' }));
    const result = await service.verifyQr('garbage');
    expect(call).toHaveBeenCalledWith('verifyPass', { token: 'garbage' });
    expect(result).toMatchObject({ status: 'tampered', checkedId: null, printedId: null });
    expect(result).not.toHaveProperty('ownerStatus');
  });

  it('not-registered with a printed ID shows the printed ID as the checked ID', async () => {
    const t = token({ v: 1, id: 'CEB-VND-2026-9999', exp: '2027-01-01' });
    const { service } = setup(() => ({
      status: 'not-registered',
      checkedAt: CHECKED_AT,
      scanId: 's6',
      printedId: 'CEB-VND-2026-0135',
    }));
    expect(await service.verifyQr(t, 'CEB-VND-2026-0135')).toMatchObject({
      checkedId: 'CEB-VND-2026-0135',
      printedId: 'CEB-VND-2026-0135',
      vendor: null,
    });
  });

  it('verifyQr sends card details as printed and maps fieldChecks; the read values stay on the result only', async () => {
    const t = token({ v: 1, id: VENDOR.id, exp: '2027-11-24' });
    const card = { vendorId: VENDOR.id, fullName: 'SAMPLE OTHERNAME', businessType: 'DRY GOODS' };
    const fieldChecks = [
      { field: 'vendorId', status: 'match' },
      { field: 'fullName', status: 'mismatch' },
      { field: 'associationName', status: 'unread' },
      { field: 'businessType', status: 'match' },
      { field: 'expiryDate', status: 'unread' },
    ] as const;
    const { call, service } = setup(() => ({
      status: 'id-mismatch',
      vendor: VENDOR,
      checkedAt: CHECKED_AT,
      scanId: 's9',
      printedId: VENDOR.id,
      ownerStatus: 'valid',
      fieldChecks: fieldChecks.map((c) => ({ ...c })),
    }));
    const result = await service.verifyQr(t, card);
    expect(call).toHaveBeenCalledWith('verifyPass', { token: t, printed: card });
    expect(result).toMatchObject({ status: 'id-mismatch', printedId: VENDOR.id, ownerStatus: 'valid', cardRead: card });
    expect(result.fieldChecks).toEqual(fieldChecks);
  });

  it('a typed printed ID still sends printedId (no printed, no fieldChecks)', async () => {
    const t = token({ v: 1, id: VENDOR.id, exp: '2027-11-24' });
    const { call, service } = setup(() => ({ status: 'valid', vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's10', printedId: VENDOR.id }));
    const result = await service.verifyQr(t, VENDOR.id);
    expect(call).toHaveBeenCalledWith('verifyPass', { token: t, printedId: VENDOR.id });
    expect(result.fieldChecks).toBeUndefined();
    expect(result.cardRead).toBeUndefined();
  });

  it('ownerStatus is ignored on any status other than id-mismatch', () => {
    const result = toScanResult({ status: 'valid', vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's7', ownerStatus: 'revoked' }, 'qr', null);
    expect(result).not.toHaveProperty('ownerStatus');
  });

  it('recordAction calls recordScanAction and returns the server time', async () => {
    const { call, service } = setup(() => ({ scanId: 's1', action: 'inspected', actionAt: CHECKED_AT }));
    expect(await service.recordAction('s1', 'inspected')).toEqual({ action: 'inspected', actionAt: CHECKED_AT });
    expect(call).toHaveBeenCalledWith('recordScanAction', { scanId: 's1', action: 'inspected' });
  });

  it('maps callable errors: a check refused → not-authorized; an action on someone else\'s scan → not-owner', async () => {
    const denied = () => {
      throw Object.assign(new Error('x'), { code: 'functions/permission-denied' });
    };
    const { service } = setup(denied);
    await expect(service.verifyQr('t')).rejects.toMatchObject({ code: 'not-authorized' });
    await expect(service.recordAction('s1', 'reported')).rejects.toMatchObject({ code: 'not-owner' });
  });

  it('recordAction without a photo never prepares one (as before)', async () => {
    const { call, prepareReportJpeg, service } = setup(() => ({ scanId: 's1', action: 'reported', actionAt: CHECKED_AT }));
    expect(await service.recordAction('s1', 'reported')).toStrictEqual({ action: 'reported', actionAt: CHECKED_AT });
    expect(call).toHaveBeenCalledWith('recordScanAction', { scanId: 's1', action: 'reported' });
    expect(prepareReportJpeg).not.toHaveBeenCalled();
  });

  it('recordAction with a photo sends it as base64 JPEG in the same call and cleans up (scan-report-photo AC9, A1)', async () => {
    const { call, cleanup, prepareReportJpeg, service } = setup(() => ({
      scanId: 's1',
      action: 'reported',
      actionAt: CHECKED_AT,
      reportPhoto: true,
    }));
    const recorded = await service.recordAction('s1', 'reported', { photoUri: 'file:///cache/report-photos/s1.jpg' });
    expect(prepareReportJpeg).toHaveBeenCalledWith('file:///cache/report-photos/s1.jpg');
    expect(call).toHaveBeenCalledWith('recordScanAction', {
      scanId: 's1',
      action: 'reported',
      reportPhoto: { contentType: 'image/jpeg', data: '/9j/AAAA' },
    });
    expect(recorded).toStrictEqual({ action: 'reported', actionAt: CHECKED_AT, withPhoto: true });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('a server that did not link the photo gives withPhoto absent', async () => {
    const { service } = setup(() => ({ scanId: 's1', action: 'reported', actionAt: CHECKED_AT }));
    expect(await service.recordAction('s1', 'reported', { photoUri: 'file:///p.jpg' })).toStrictEqual({
      action: 'reported',
      actionAt: CHECKED_AT,
    });
  });

  it('photo errors: unpreparable → photo-rejected (no call); refused → photo-rejected; connection → upload; cleanup always', async () => {
    const unpreparable = setup(
      () => null,
      async () => {
        throw new Error('no native module');
      },
    );
    await expect(unpreparable.service.recordAction('s1', 'reported', { photoUri: 'file:///p.jpg' })).rejects.toMatchObject({
      code: 'photo-rejected',
    });
    expect(unpreparable.call).not.toHaveBeenCalled();

    const fail = (error: object) => () => {
      throw Object.assign(new Error('raw'), error);
    };
    const cases: [object, string][] = [
      [{ code: 'functions/failed-precondition', details: { reason: 'report-photo-invalid' } }, 'photo-rejected'],
      [{ code: 'functions/invalid-argument' }, 'photo-rejected'],
      [{ code: 'functions/unavailable' }, 'upload'],
      [{ code: 'functions/internal' }, 'upload'],
      [{ code: 'functions/deadline-exceeded' }, 'upload'],
      [{ code: 'functions/failed-precondition' }, 'already-recorded'],
      [{ code: 'functions/permission-denied' }, 'not-owner'],
      [{ code: 'functions/unauthenticated' }, 'not-authorized'],
    ];
    for (const [error, code] of cases) {
      const { cleanup, service } = setup(fail(error));
      await expect(service.recordAction('s1', 'reported', { photoUri: 'file:///p.jpg' })).rejects.toMatchObject({ code });
      expect(cleanup).toHaveBeenCalledTimes(1);
    }
  });

  describe('report note and location (inspector-reports-log AC19, AC20, AC22)', () => {
    const ok = () => ({ scanId: 's1', action: 'reported', actionAt: CHECKED_AT, note: true, location: true });

    it('sends the trimmed note as reportNote and the location as reportLocation', async () => {
      const { call, service } = setup(ok);
      await service.recordAction('s1', 'reported', { note: '  Seen at stall 4  ', location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 } });
      expect(call).toHaveBeenCalledWith('recordScanAction', {
        scanId: 's1',
        action: 'reported',
        reportNote: 'Seen at stall 4',
        reportLocation: { lat: 10.29361, lng: 123.90245, accuracyM: 12 },
      });
    });

    it('a blank note and a location without accuracy: no reportNote, no accuracyM', async () => {
      const { call, service } = setup(ok);
      await service.recordAction('s1', 'reported', { note: '   ', location: { lat: 1.5, lng: 2.5 } });
      expect(call).toHaveBeenCalledWith('recordScanAction', { scanId: 's1', action: 'reported', reportLocation: { lat: 1.5, lng: 2.5 } });
    });

    it('with a photo URI, the note and location travel in the same call', async () => {
      const { call, service } = setup(ok);
      await service.recordAction('s1', 'reported', { photoUri: 'file:///p.jpg', note: 'n' });
      expect(call).toHaveBeenCalledWith('recordScanAction', {
        scanId: 's1',
        action: 'reported',
        reportPhoto: { contentType: 'image/jpeg', data: '/9j/AAAA' },
        reportNote: 'n',
      });
    });

    it('a prepared photo (photoBase64) is sent as is, never prepared again; photo errors map as with a URI', async () => {
      const { call, prepareReportJpeg, service } = setup(() => ({ ...ok(), reportPhoto: true }));
      const recorded = await service.recordAction('s1', 'reported', { photoBase64: '/9j/KEPT' });
      expect(prepareReportJpeg).not.toHaveBeenCalled();
      expect(call).toHaveBeenCalledWith('recordScanAction', {
        scanId: 's1',
        action: 'reported',
        reportPhoto: { contentType: 'image/jpeg', data: '/9j/KEPT' },
      });
      expect(recorded.withPhoto).toBe(true);
      const unavailable = setup(() => {
        throw Object.assign(new Error('raw'), { code: 'functions/unavailable' });
      });
      await expect(unavailable.service.recordAction('s1', 'reported', { photoBase64: '/9j/KEPT' })).rejects.toMatchObject({ code: 'upload' });
      const refused = setup(() => {
        throw Object.assign(new Error('raw'), { code: 'functions/invalid-argument' });
      });
      await expect(refused.service.recordAction('s1', 'reported', { photoBase64: '/9j/KEPT' })).rejects.toMatchObject({ code: 'photo-rejected' });
    });

    it('prepareReportPhoto returns the base64 and cleans up; failures are photo-rejected', async () => {
      const { cleanup, service } = setup(() => null);
      expect(await service.prepareReportPhoto('file:///p.jpg')).toBe('/9j/AAAA');
      expect(cleanup).toHaveBeenCalledTimes(1);
      const broken = setup(
        () => null,
        async () => {
          throw new Error('no native module');
        },
      );
      await expect(broken.service.prepareReportPhoto('file:///p.jpg')).rejects.toMatchObject({ code: 'photo-rejected' });
    });

    it('empty options still send { scanId, action } only', async () => {
      const { call, service } = setup(ok);
      await service.recordAction('s1', 'reported', {});
      expect(call).toHaveBeenCalledWith('recordScanAction', { scanId: 's1', action: 'reported' });
    });
  });

  it('photoUrl resolves the Storage path', async () => {
    const { service } = setup(() => null);
    expect(await service.photoUrl(VENDOR.photoPath)).toBe(`https://storage.test/${VENDOR.photoPath}`);
  });
});

describe('off-site check (off-site-vending-report AC4)', () => {
  it('verifyQr sends the scan location when there is one, and nothing extra when there is none', async () => {
    const t = token({ v: 1, id: VENDOR.id, exp: '2027-11-24' });
    const { call, service } = setup(() => ({ status: 'valid', vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's9' }));
    await service.verifyQr(t, VENDOR.id, { lat: 10.2979, lng: 123.9012, accuracyM: 8 });
    expect(call).toHaveBeenLastCalledWith('verifyPass', { token: t, printedId: VENDOR.id, scanLocation: { lat: 10.2979, lng: 123.9012, accuracyM: 8 } });
    await service.verifyQr(t, VENDOR.id, null);
    expect(call).toHaveBeenLastCalledWith('verifyPass', { token: t, printedId: VENDOR.id });
  });

  it('an off-site result carries the distance and counts as already reported', () => {
    const result = toScanResult(
      { status: 'valid', vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's1', offSite: { distanceM: 506, limitM: 300 } },
      'qr',
      'X',
    );
    expect(result.offSite).toEqual({ distanceM: 506, limitM: 300 });
    expect(result.recorded).toEqual({ action: 'reported', actionAt: CHECKED_AT });
    expect(toScanResult({ status: 'valid', vendor: VENDOR, checkedAt: CHECKED_AT, scanId: 's1' }, 'qr', 'X').offSite).toBeUndefined();
  });
});
