import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBreakpoint } from '@packages/responsive';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useCiLocation } from '@/hooks/use-ci-location';
import { useLocationFix } from '@/hooks/use-location-fix';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { MenuButton } from '@/navigations/ModulesNavigator';
import { canUseCiLocation, deletePhoto, explainCiLocationOnce } from '@/services';
import { canSave, distanceMeters, moveConfirmText, saveButtonLabel } from '@/utils/ci-location';
import type { LocationFix } from '@/utils/location-fix';
import { cityPassToken, isCityPassShaped } from '@/utils/qr-payload';
import { createScanGate } from '@/utils/scan-gate';

import { Viewfinder } from '../Scanner/Viewfinder';
import { CiVendorPanel } from './CiVendorPanel';
import { PositionPanel } from './PositionPanel';
import { StoreCamera, type StoreCameraHandle } from './StoreCamera';
import { STORE_PHOTO_FAILED, StorePhotoPanel } from './StorePhotoPanel';
import { styles } from './styles';

export const CI_NO_ROLE = 'CI Location is for Credit Investigation Location accounts.';
export const CI_NOT_CITYPASS = 'This QR code is not a CityPass ID.';
export const CI_LOOKING_UP = 'Looking up vendor…';
export const CI_INTRO = "Scan the vendor's CityPass QR to set or update their verified store location.";

/** Fix age and readiness are re-checked this often. */
const TICK_MS = 1000;

/**
 * CI Location tab (ci-location-verification): a Credit Investigation Location user (`ciLocation`,
 * ci-location-role) at the vendor's store scans the vendor's
 * QR (QR only: no printed-card step), takes a GPS fix of ±50 m or better and a storefront photo,
 * then saves the pin ("Save location") or moves it after a distance confirmation ("Update
 * location"). One camera preview at a time: the QR viewfinder shows only while scanning, the
 * full-screen store camera (Addendum A) only while a vendor is shown, and either only while the tab
 * is focused. Location is watched only for `ciLocation` users, after the CI
 * rationale, while a vendor is shown and the tab is focused. Web: `CiLocationScreen.web.tsx`.
 */
export function CiLocationScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isNarrow } = useBreakpoint();
  const focused = useIsFocused();
  const { session } = useAuth();
  // The tab is hidden without the role; this gate is defence in depth.
  const allowed = canUseCiLocation(session?.user.roles);

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]} testID="ci-location-screen">
      <DocumentTitle title="CI Location" />
      <AppHeader title="CI Location" subtitle="Verify a vendor's store location" leading={<MenuButton />} />
      <ScrollView
        style={styles.root}
        contentContainerStyle={[styles.content, isNarrow && styles.contentNarrow, { paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          {allowed ? (
            <CiLocationFlow focused={focused} />
          ) : (
            <Card compact style={[styles.card, styles.center]} testID="ci-no-role">
              <Icon name="block" size={32} color={theme.onSurfaceVariant} />
              <Text style={[Typography.titleMd, styles.centerText, { color: theme.onSurface }]}>{CI_NO_ROLE}</Text>
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function CiLocationFlow({ focused }: { focused: boolean }) {
  const theme = useTheme();
  const { flow, saving, error, saved, lookup, save, clearError, reset } = useCiLocation();
  const gate = useRef(createScanGate()).current;
  const storeCamera = useRef<StoreCameraHandle>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  // The full-screen store camera is open.
  const [capturing, setCapturing] = useState(false);
  const [taking, setTaking] = useState(false);
  // Synchronous twin of `taking`: a double tap on the shutter takes one picture.
  const takingRef = useRef(false);
  // The shot under review in the full-screen camera (not kept yet), and its twin for the cleanups.
  const [pending, setPendingState] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photo, setPhotoState] = useState<string | null>(null);
  // The photo on disk right now, for the cleanup on unmount.
  const photoRef = useRef<string | null>(null);
  // Bumped by "Scan another vendor" and on unmount: a picture that resolves later is deleted, not kept.
  const captureRun = useRef(0);
  const [rationaleDone, setRationaleDone] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const now = useNow(TICK_MS);

  const showVendor = flow.kind === 'vendor';
  const locationActive = focused && showVendor && rationaleDone;
  const location = useLocationFix(locationActive);

  /** Replaces the kept photo, deleting the previous file. */
  const setPhoto = useCallback((next: string | null) => {
    const previous = photoRef.current;
    if (previous && previous !== next) deletePhoto(previous);
    photoRef.current = next;
    setPhotoState(next);
  }, []);

  /** Replaces the shot under review, deleting the previous file unless it was kept. */
  const setPending = useCallback((next: string | null) => {
    const previous = pendingRef.current;
    if (previous && previous !== next && previous !== photoRef.current) deletePhoto(previous);
    pendingRef.current = next;
    setPendingState(next);
  }, []);

  // Leaving the tab for good: delete the photo and any shot under review.
  useEffect(
    () => () => {
      captureRun.current += 1;
      if (photoRef.current) deletePhoto(photoRef.current);
      if (pendingRef.current && pendingRef.current !== photoRef.current) deletePhoto(pendingRef.current);
      photoRef.current = null;
      pendingRef.current = null;
    },
    [],
  );

  // The CI rationale comes before the system prompt (only while undetermined); asked once per mount.
  useEffect(() => {
    if (!showVendor || !focused || rationaleDone) return;
    let alive = true;
    void explainCiLocationOnce().finally(() => {
      if (alive) setRationaleDone(true);
    });
    return () => {
      alive = false;
    };
  }, [focused, rationaleDone, showVendor]);

  // The QR viewfinder's running state is not needed here (the store camera tracks its own).
  const onRunningChange = useCallback(() => undefined, []);

  const onScan = useCallback(
    (text: string) => {
      const data = cityPassToken(text) ?? text;
      if (!gate.accept(data)) return;
      if (!isCityPassShaped(data)) {
        // No server call for a code that is not a CityPass ID.
        setScanError(CI_NOT_CITYPASS);
        gate.release();
        return;
      }
      setScanError(null);
      void lookup(data).finally(() => gate.release());
    },
    [gate, lookup],
  );

  const scanAnother = useCallback(() => {
    captureRun.current += 1;
    setPhoto(null);
    setPending(null);
    setCapturing(false);
    setPhotoError(null);
    setScanError(null);
    reset();
    gate.release();
    scroll.current?.scrollTo({ y: 0, animated: true });
  }, [gate, reset, setPending, setPhoto]);

  /** The shutter: one picture at a time; the shot goes to the full-screen review. */
  const onCapture = useCallback(async () => {
    if (takingRef.current) return;
    takingRef.current = true;
    const mine = captureRun.current;
    setTaking(true);
    setPhotoError(null);
    try {
      const uri = await storeCamera.current?.takePicture();
      if (mine !== captureRun.current) {
        if (uri) deletePhoto(uri);
        return;
      }
      if (!uri) throw new Error('No photo was taken.');
      setPending(uri);
    } catch {
      setPhotoError(STORE_PHOTO_FAILED);
    } finally {
      takingRef.current = false;
      setTaking(false);
    }
  }, [setPending]);

  /** Opens the full-screen store camera (its preview waits for its own ready event). */
  const startCapture = useCallback(() => {
    setPhotoError(null);
    setCapturing(true);
  }, []);

  /** Review "Retake": back to the live camera; the unused shot is deleted. */
  const onReviewRetake = useCallback(() => {
    setPending(null);
    setPhotoError(null);
  }, [setPending]);

  /** Review "Use photo": keep the shot (replacing any kept photo) and close the camera. */
  const onUsePhoto = useCallback(() => {
    const shot = pendingRef.current;
    if (!shot) return;
    setPhoto(shot);
    pendingRef.current = null;
    setPendingState(null);
    setCapturing(false);
  }, [setPhoto]);

  /** Close (X) or Android back: no photo; an unused shot is deleted. Ignored while a picture is being taken. */
  const closeCamera = useCallback(() => {
    if (takingRef.current) return;
    setPending(null);
    setCapturing(false);
  }, [setPending]);

  const onRetake = useCallback(() => {
    setPhoto(null);
    clearError();
    startCapture();
  }, [clearError, setPhoto, startCapture]);

  const data = flow.kind === 'vendor' ? flow.data : null;
  const fix = location.state.kind === 'watching' ? location.fix : null;
  const ready = canSave({ fix, photo, busy: saving, now });
  // The latest fix, for "Move pin": the confirmation can stay open while the fix ages or moves.
  const fixRef = useRef(fix);
  useEffect(() => {
    fixRef.current = fix;
  }, [fix]);

  const doSave = useCallback(
    async (current: LocationFix | null, currentPhoto: string | null) => {
      if (!current || !currentPhoto || current.accuracyM === null) return;
      const ok = await save({ lat: current.lat, lng: current.lng, accuracyM: current.accuracyM }, currentPhoto);
      if (ok) setPhoto(null);
    },
    [save, setPhoto],
  );

  /** "Move pin": re-checks the latest fix; when it is no longer savable, nothing is sent (the reason shows under the button). */
  const moveNow = useCallback(() => {
    const latest = fixRef.current;
    if (!canSave({ fix: latest, photo: photoRef.current, busy: false, now: Date.now() }).ok) return;
    void doSave(latest, photoRef.current);
  }, [doSave]);

  const onSave = useCallback(() => {
    if (!ready.ok || !data || !fix) return;
    if (!data.location) {
      void doSave(fix, photo);
      return;
    }
    Alert.alert('Update location', moveConfirmText(distanceMeters(data.location, fix)), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move pin', onPress: moveNow },
    ]);
  }, [data, doSave, fix, moveNow, photo, ready.ok]);

  // The QR viewfinder is never mounted with a vendor shown, so the store camera is the only preview.
  const showViewfinder = flow.kind === 'scan';

  return (
    <>
      {flow.kind === 'scan' ? (
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID="ci-intro">
          {CI_INTRO}
        </Text>
      ) : null}
      {scanError && flow.kind === 'scan' ? (
        <Banner variant="error" message={scanError} onDismiss={() => setScanError(null)} testID="ci-scan-error" />
      ) : null}
      {saved ? <Banner variant="success" message={saved} testID="ci-saved" /> : null}
      {error ? <Banner variant="error" message={error} onDismiss={clearError} testID="ci-error" /> : null}

      {flow.kind === 'looking-up' ? (
        <Card compact style={[styles.card, styles.center]} testID="ci-looking-up">
          <ActivityIndicator color={theme.primary} />
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{CI_LOOKING_UP}</Text>
        </Card>
      ) : null}

      {flow.kind === 'refused' ? (
        <Banner variant="error" message={flow.message} testID="ci-refused" />
      ) : null}

      {flow.kind === 'lookup-failed' ? (
        <>
          <Banner variant="error" message={flow.message} testID="ci-lookup-failed" />
          <Button label="Try again" icon="refresh" variant="primary" onPress={() => void lookup(flow.token)} testID="ci-lookup-retry" />
        </>
      ) : null}

      {data ? <CiVendorPanel data={data} /> : null}

      {showViewfinder ? (
        <Viewfinder
          active={focused}
          torch={false}
          checking={false}
          onRunningChange={onRunningChange}
          onScan={onScan}
        />
      ) : null}

      {data ? (
        <>
          <PositionPanel state={location.state} fix={location.fix} now={now} onRetry={location.retry} onOpenSettings={location.openSettings} />
          <StorePhotoPanel photo={photo} disabled={saving} error={photoError} onStart={startCapture} onRetake={onRetake} />
          <StoreCamera
            ref={storeCamera}
            visible={capturing && focused}
            review={pending}
            taking={taking}
            error={photoError}
            onShutter={() => void onCapture()}
            onRetake={onReviewRetake}
            onUsePhoto={onUsePhoto}
            onClose={closeCamera}
          />
          <View style={styles.save}>
            <Button
              label={saveButtonLabel(data.location)}
              icon="where-to-vote"
              variant="primary"
              fullWidth
              loading={saving}
              loadingLabel="Saving location"
              disabled={!ready.ok}
              onPress={onSave}
              testID="ci-save"
            />
            {!ready.ok && !saving ? (
              <Text style={[Typography.bodyMd, styles.reason, { color: theme.onSurfaceVariant }]} testID="ci-save-reason">
                {ready.reason}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}

      {flow.kind === 'vendor' || flow.kind === 'refused' || flow.kind === 'lookup-failed' ? (
        <Button label="Scan another vendor" icon="qr-code-scanner" variant="outline" disabled={saving || taking} onPress={scanAnother} testID="ci-scan-another" />
      ) : null}
    </>
  );
}
