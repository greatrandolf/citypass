import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBreakpoint } from '@packages/responsive';
import { Banner } from '@packages/ui/Banner';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { useAuth } from '@/hooks/use-auth';
import { usePassCheck } from '@/hooks/use-pass-check';
import { useTheme } from '@/hooks/use-theme';
import { MenuButton } from '@/navigations/ModulesNavigator';
import { deletePhoto, isTextRecognitionSupported, locationService, readCardPhoto, reportPhotos, type ScanResult } from '@/services';
import { isReadingComplete, parseCardText, toPrintedCard, type CardReading } from '@/utils/card-ocr';
import { EMPTY_READING, isReadingFull, mergeCardReading, readFields } from '@/utils/card-read-progress';
import { cityPassToken, isCityPassShaped } from '@/utils/qr-payload';
import { createScanGate } from '@/utils/scan-gate';

import { CARD_OCR_FAILED_MESSAGE, CARD_RESTART_NOTICE, CARD_UNREADABLE_MESSAGE, CardCapture } from './CardCapture';
import { CardReadProgress } from './CardReadProgress';
import { PrintedIdCard } from './PrintedIdCard';
import { styles } from './styles';
import { Viewfinder, type ViewfinderHandle } from './Viewfinder';

/** How the printed card is matched to a scanned QR: read automatically (OCR), or typed. */
type PrintedStep = 'auto' | 'typed';

/** Photos taken automatically per attempt before Try again / Type instead is offered. */
export const AUTO_READ_ATTEMPTS = 3;
/** Pause between automatic photos, so the next one is not the same blurred frame. */
export const AUTO_READ_RETRY_MS = 800;

/** Shown on the panel when the card was read but the check itself failed (the banner says why). */
export const CARD_CHECK_FAILED = 'The check did not go through. Try again.';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function openResult(result: ScanResult) {
  router.push({ pathname: '/result/[scanId]', params: { scanId: result.scanId } });
}

/**
 * Scanner tab (QR-first): the camera viewfinder. A CityPass-shaped QR starts the printed-card step: on Android/iOS the card front (which carries the QR) is photographed
 * automatically, read on the device (the photo is deleted right after) and checked with no button
 * press. The photos of one run are merged (anchored on the Vendor ID, `mergeCardReading`) and a
 * green bar floating on the camera shows the details read; the check runs once all five are read, or after the last photo
 * with at least the Vendor ID and name; after `AUTO_READ_ATTEMPTS` unreadable photos the inspector can try again or type the
 * printed ID. Where OCR is unsupported (web) the inspector types the printed ID. Anything else is
 * checked at once so the server records it as tampered.
 *
 * Report photo (scan-report-photo D3): the last photo of the run is kept as the report candidate
 * (`reportPhotos`), attached to the result when its status is reportable and deleted otherwise. For a
 * non-CityPass QR on Android/iOS one photo is taken in parallel with the check (the check is not
 * delayed) and attached when it arrives. Every other photo is deleted.
 */
export function ScannerScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isNarrow } = useBreakpoint();
  const focused = useIsFocused();
  const { session } = useAuth();
  const { checking, error, clearError, check } = usePassCheck();
  const [torch, setTorch] = useState(false);
  const [running, setRunning] = useState(false);
  const gate = useRef(createScanGate()).current;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // The scanned CityPass-shaped QR waiting for its printed card. The scan gate stays busy meanwhile.
  const [pendingQr, setPendingQr] = useState<string | null>(null);
  const [step, setStep] = useState<PrintedStep>('typed');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  // What this run's photos read so far (merged): the panel's checklist and the request body.
  const [cardProgress, setCardProgress] = useState<CardReading>(EMPTY_READING);
  // Set when another Vendor ID restarted the merge.
  const [readNotice, setReadNotice] = useState<string | null>(null);
  const viewfinder = useRef<ViewfinderHandle>(null);
  // Bumped on every new automatic run and on cancel, so a stale run stops at its next step.
  const autoRun = useRef(0);

  const resetPrinted = useCallback(() => {
    autoRun.current += 1;
    reportPhotos.discardCandidate();
    setPendingQr(null);
    setOcrBusy(false);
    setCaptureError(null);
    setCardProgress(EMPTY_READING);
    setReadNotice(null);
  }, []);

  const onRunningChange = useCallback((next: boolean) => {
    setRunning(next);
    if (!next) setTorch(false);
  }, []);

  // Leaving the scanner for good: stop a running read and delete its photo.
  // Keeps a recent position ready, so the off-site check has one at scan time (off-site-vending-report).
  useEffect(() => locationService.warmScanFix(), []);

  useEffect(
    () => () => {
      autoRun.current += 1;
      reportPhotos.discardCandidate();
    },
    [],
  );

  const finish = useCallback(
    (result: ScanResult) => {
      // Keeps the run's last photo for a reportable result; deletes it for valid / expired.
      reportPhotos.attach(result.scanId, result.offSite ? 'off-site' : result.status);
      resetPrinted();
      gate.release();
      openResult(result);
    },
    [gate, resetPrinted],
  );

  /**
   * Photographs the card and reads it on the device, merging the photos of this run. Checks at once
   * when all five details are read; after the last photo, checks with at least the Vendor ID and name.
   */
  const autoReadAndCheck = useCallback(
    async (qr: string) => {
      const run = ++autoRun.current;
      const stale = () => run !== autoRun.current;
      setOcrBusy(true);
      setCaptureError(null);
      setCardProgress(EMPTY_READING);
      setReadNotice(null);
      clearError();
      let merged: CardReading = EMPTY_READING;
      /** Sends the merged reading; a failed check keeps the step open (the banner says why). */
      const send = async (reading: CardReading) => {
        const card = toPrintedCard(reading);
        if (!card) return;
        setOcrBusy(false);
        const result = await check(qr, card);
        if (stale()) return;
        if (result) finish(result);
        else setCaptureError(CARD_CHECK_FAILED);
      };
      // Photos where on-device OCR itself threw (not a camera failure or unclear text).
      let ocrFailures = 0;
      let lastError: unknown = null;
      for (let attempt = 0; attempt < AUTO_READ_ATTEMPTS; attempt += 1) {
        // The first photo is taken at once (the camera is not zoomed); retries pause first.
        if (attempt > 0) {
          await wait(AUTO_READ_RETRY_MS);
          if (stale()) return;
        }
        try {
          const uri = await viewfinder.current?.takePicture();
          if (!uri) throw new Error('No photo was taken.');
          if (stale()) {
            deletePhoto(uri);
            return;
          }
          // Runs OCR on the device; the photo is kept as the report candidate (or deleted) below.
          const lines = await readCardPhoto(uri, { keep: true }).catch((e: unknown) => {
            ocrFailures += 1;
            if (stale()) deletePhoto(uri);
            else reportPhotos.offerCandidate(uri, { preferred: false });
            throw e;
          });
          if (stale()) {
            deletePhoto(uri);
            return;
          }
          const reading = parseCardText(lines);
          reportPhotos.offerCandidate(uri, { preferred: reading.vendorId !== null });
          const next = mergeCardReading(merged, reading);
          merged = next.reading;
          if (next.restarted) setReadNotice(CARD_RESTART_NOTICE);
          setCardProgress(merged);
          if (!isReadingFull(merged)) continue;
          await send(merged);
          return;
        } catch (e) {
          // The camera or OCR failed this time: take another photo.
          lastError = e;
        }
      }
      if (stale()) return;
      // Out of photos: a partial reading with the Vendor ID and name is still checked (the server
      // marks the rest "not read").
      if (isReadingComplete(merged)) {
        await send(merged);
        return;
      }
      if (__DEV__ && lastError) console.warn('Card read failed; last camera/OCR error:', lastError);
      setOcrBusy(false);
      setCaptureError(ocrFailures === AUTO_READ_ATTEMPTS ? CARD_OCR_FAILED_MESSAGE : CARD_UNREADABLE_MESSAGE);
    },
    [check, clearError, finish],
  );

  const onScan = useCallback(
    (text: string) => {
      // A card's QR may be a link to the vendor's public page: only its token is used from here on.
      const data = cityPassToken(text) ?? text;
      if (!gate.accept(data)) return;
      if (isCityPassShaped(data)) {
        clearError();
        resetPrinted();
        setPendingQr(data);
        scroll.current?.scrollTo({ y: 0, animated: true });
        if (isTextRecognitionSupported()) {
          setStep('auto');
          void autoReadAndCheck(data);
        } else {
          setStep('typed');
        }
        return;
      }
      // An unverified (non-CityPass) QR: one photo of the card for the report, native only, taken
      // in parallel so the check is not delayed. A camera failure means no photo and no message.
      const photo = Platform.OS === 'web' ? null : (viewfinder.current?.takePicture().catch(() => null) ?? null);
      void check(data).then((result) => {
        if (result) openResult(result);
        gate.release();
        void photo?.then((uri) => {
          if (!uri) return;
          if (result) reportPhotos.attach(result.scanId, result.offSite ? 'off-site' : result.status, uri);
          else deletePhoto(uri);
        });
      });
    },
    [autoReadAndCheck, check, clearError, gate, resetPrinted],
  );

  const onRetry = useCallback(() => {
    if (pendingQr) void autoReadAndCheck(pendingQr);
  }, [autoReadAndCheck, pendingQr]);

  const onTypeInstead = useCallback(() => {
    autoRun.current += 1;
    clearError();
    setOcrBusy(false);
    setCaptureError(null);
    setCardProgress(EMPTY_READING);
    setReadNotice(null);
    setStep('typed');
    scroll.current?.scrollTo({ y: 0, animated: true });
  }, [clearError]);

  const onPrintedId = useCallback(
    (printedId: string) => {
      if (!pendingQr) return;
      void check(pendingQr, printedId).then((result) => {
        // On failure the typed step stays open: the banner shows why and Check can be retried.
        if (result) finish(result);
      });
    },
    [check, finish, pendingQr],
  );

  const onCancelPrintedId = useCallback(() => {
    resetPrinted();
    clearError();
    gate.release();
  }, [clearError, gate, resetPrinted]);

  const cardReadFields = useMemo(() => readFields(cardProgress), [cardProgress]);
  // The floating bar shows while the card is read and checked; on failure the panel shows why instead.
  const readFailed = !ocrBusy && !checking && captureError !== null;
  const showReadProgress = pendingQr !== null && step === 'auto' && !readFailed;

  const roles = session?.user.roles ?? [];
  const subtitle = roles.includes('inspector') || roles.length === 0 ? 'Cebu City Field Inspector' : 'Cebu City Officer';

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]} testID="scanner-screen">
      <DocumentTitle title="Scanner" />
      <AppHeader
        title="CityPass Verifier"
        subtitle={subtitle}
        leading={<MenuButton />}
        trailing={
          running ? (
            <IconButton
              icon={torch ? 'flashlight-off' : 'flashlight-on'}
              label={torch ? 'Turn flashlight off' : 'Turn flashlight on'}
              variant="header"
              onPress={() => setTorch((t) => !t)}
              style={styles.torch}
              testID="torch"
            />
          ) : null
        }
      />
      <ScrollView
        ref={scroll}
        style={styles.root}
        contentContainerStyle={[styles.content, isNarrow && styles.contentNarrow, { paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          {pendingQr && step === 'typed' ? (
            <PrintedIdCard checking={checking} onSubmit={onPrintedId} onCancel={onCancelPrintedId} />
          ) : null}
          {pendingQr && error ? <Banner variant="error" message={error} onDismiss={clearError} testID="scan-error" /> : null}
          <Viewfinder
            ref={viewfinder}
            active={focused}
            torch={torch}
            checking={checking && !pendingQr}
            paused={pendingQr !== null}
            cardGuide={pendingQr !== null && step === 'auto'}
            progress={showReadProgress ? <CardReadProgress readFields={cardReadFields} frozen={checking} /> : null}
            onRunningChange={onRunningChange}
            onScan={onScan}
          />
          {pendingQr && step === 'auto' ? (
            <CardCapture
              reading={ocrBusy}
              checking={checking}
              error={captureError}
              onRetry={onRetry}
              onCancel={onCancelPrintedId}
              onTypeInstead={onTypeInstead}
              notice={readNotice}
            />
          ) : null}
          {!pendingQr && error ? <Banner variant="error" message={error} onDismiss={clearError} testID="scan-error" /> : null}
        </View>
      </ScrollView>
    </View>
  );
}
