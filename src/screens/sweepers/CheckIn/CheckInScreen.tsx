import { router, useIsFocused, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useCheckInOutbox, type SendResult } from '@/hooks/use-check-in-outbox';
import { LOCATION_MESSAGES, useLocationFix, type LocationState } from '@/hooks/use-location-fix';
import { useNow } from '@/hooks/use-now';
import { useSweeperRoute } from '@/hooks/use-sweeper-board';
import { useTheme } from '@/hooks/use-theme';
import { deletePhoto, newRequestId, sweeperService, type Rating } from '@/services';
import { CHECK_IN_MESSAGES, checkInMessage } from '@/utils/check-in-errors';
import type { OutboxItem, OutboxLocation } from '@/utils/check-in-outbox';
import { fixProblem, FIX_PROBLEM_MESSAGES, type LocationFix } from '@/utils/location-fix';
import { checkInWindow, formatAssignmentShift, formatMinute, liveAssignments, routeStatus, routeStatusText } from '@/utils/sweeper-schedule';

import { CheckInCamera } from './CheckInCamera';
import { CheckInResult } from './CheckInResult';
import { LeaveDialog } from './LeaveDialog';
import { LocationPanel } from './LocationPanel';
import { StarRating } from './StarRating';
import { styles } from './styles';

export const PRIVACY_NOTICE =
  "The photo and your location are sent to Cebu City to verify this check-in. Photograph the swept street; avoid people's faces and plate numbers.";
export const SAVE_FAILED = 'The check-in could not be saved on this phone. Free up some space, then try again.';
export const NEED_PHOTO = 'Take a photo of the swept street';
export const NEED_RATING = 'Choose a work rating';

/** One capture: its own `clientRequestId` from the moment the photo is taken (plan M11). */
type Capture = {
  id: string;
  capturedAt: string;
  /** The camera's cache file, until it is resized (then deleted). */
  photoUri: string | null;
  /** What the preview shows: the camera file, then the resized JPEG. */
  previewUri: string;
  /** A capture resumed from the outbox: how its last send ended (until this screen sends it again). */
  kept?: SendResult;
};

/** The result to show for an item kept on the phone (never sent counts as "Not sent yet"). */
function keptResult(item: OutboxItem): SendResult {
  const outcome = item.lastOutcome ?? 'retry';
  const reason = item.lastReason ?? 'network';
  return { outcome, reason, message: checkInMessage(reason, item.routeNumber) };
}

/** Why the fix cannot be used yet (visible text next to the disabled Send button), or null. */
function locationBlocker(state: LocationState, fix: LocationFix | null, now: number): string | null {
  switch (state.kind) {
    case 'unsupported':
      return 'Check-ins are available in the Android app.';
    case 'checking':
      return LOCATION_MESSAGES.checking;
    case 'denied':
      return LOCATION_MESSAGES.denied;
    case 'coarse':
      return LOCATION_MESSAGES.coarse;
    case 'services-off':
      return LOCATION_MESSAGES.servicesOff;
    case 'error':
      return LOCATION_MESSAGES.error;
    case 'watching': {
      if (!fix) return FIX_PROBLEM_MESSAGES.waiting;
      const problem = fixProblem(fix, now);
      return problem ? FIX_PROBLEM_MESSAGES[problem] : null;
    }
  }
}

const toOutboxLocation = (fix: LocationFix): OutboxLocation => ({ lat: fix.lat, lng: fix.lng, accuracyM: fix.accuracyM ?? 0 });

/**
 * Street-sweeping check-in (`/sweepers/check-in/[routeId]`): photo, live location, a 1–5 work
 * rating, then `submitRouteCheckIn`. The capture is saved to the on-device outbox before the first
 * send (plan M8), so a poor signal never loses it. The phone's shift and polygon checks are advice
 * only; the server decides. Location is watched and the camera is mounted only while focused.
 */
export function CheckInScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const { session } = useAuth();
  const outbox = useCheckInOutbox();
  const data = useSweeperRoute(routeId);
  const now = useNow(1000);

  const [capture, setCapture] = useState<Capture | null>(null);
  const [rating, setRating] = useState<Rating | null>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [leaveRepeat, setLeaveRepeat] = useState<(() => void) | null>(null);
  const [leaving, setLeaving] = useState(false);
  // The resized photo of the current capture, kept in memory until the outbox has it.
  const prepared = useRef<{ id: string; base64: string } | null>(null);
  const latestCapture = useRef<Capture | null>(null);

  const route = data.route;
  const result = capture ? (outbox.results[capture.id] ?? capture.kept ?? null) : null;
  const accepted = result?.outcome === 'accepted';
  const saved = capture ? outbox.items.some((i) => i.clientRequestId === capture.id) : false;
  const sending = busy || (capture ? outbox.sending.has(capture.id) : false);
  const location = useLocationFix(focused && !accepted && data.status !== 'not-found');
  const blocker = locationBlocker(location.state, location.fix, now);
  const fixReady = blocker === null && location.fix !== null;

  useEffect(() => {
    latestCapture.current = capture;
  }, [capture]);

  // A check-in for this route kept on the phone (e.g. rejected for its location, then kept) is
  // resumed here, so it can get a new fix and be resent, be retaken, or be discarded (plan M8).
  const resumed = useRef(false);
  const { ready: outboxReady, items: outboxItems, photo: outboxPhoto } = outbox;
  useEffect(() => {
    if (resumed.current || !outboxReady || !routeId) return;
    resumed.current = true;
    const mine = outboxItems.filter((i) => i.routeId === routeId);
    const item = mine.find((i) => i.lastOutcome === 'fixable') ?? mine.at(-1);
    if (!item) return;
    void outboxPhoto(item.clientRequestId).then((base64) => {
      if (!base64 || latestCapture.current) return;
      setCapture({
        id: item.clientRequestId,
        capturedAt: item.capturedAt,
        photoUri: null,
        previewUri: `data:image/jpeg;base64,${base64}`,
        kept: keptResult(item),
      });
      setRating(item.rating);
    });
  }, [outboxReady, outboxItems, outboxPhoto, routeId]);

  // While this screen shows a capture, its final rejection is shown here (not queued for the list).
  const { claim } = outbox;
  const captureId = capture?.id;
  useEffect(() => (captureId ? claim(captureId) : undefined), [captureId, claim]);

  // Leaving for good: a photo that was never resized is deleted.
  useEffect(
    () => () => {
      const uri = latestCapture.current?.photoUri;
      if (uri) deletePhoto(uri);
    },
    [],
  );

  const unsent = !!capture && !accepted && result?.outcome !== 'final' && (capture.photoUri !== null || saved);
  usePreventRemove(unsent && !leaving, ({ repeat }) => setLeaveRepeat(() => repeat));
  /** Continues the blocked back navigation (`repeat` also lifts the prevention). */
  const leave = () => {
    setLeaving(true);
    const repeat = leaveRepeat;
    setLeaveRepeat(null);
    repeat?.();
  };

  const onCaptured = useCallback((uri: string) => {
    setLocalError(null);
    setCapture({ id: newRequestId(), capturedAt: new Date().toISOString(), photoUri: uri, previewUri: uri });
  }, []);

  /** Resizes the photo (deleting the camera file either way) and writes the capture to the outbox. */
  const saveCapture = async (c: Capture, r: Rating, loc: OutboxLocation): Promise<boolean> => {
    let base64 = prepared.current?.id === c.id ? prepared.current.base64 : null;
    if (base64 === null) {
      const uri = c.photoUri;
      if (!uri) {
        setLocalError(CHECK_IN_MESSAGES.photoPrepare);
        return false;
      }
      try {
        base64 = await sweeperService.prepareJpeg(uri);
      } catch {
        deletePhoto(uri);
        setCapture(null);
        setLocalError(CHECK_IN_MESSAGES.photoPrepare);
        return false;
      }
      deletePhoto(uri);
      prepared.current = { id: c.id, base64 };
      const resized = `data:image/jpeg;base64,${base64}`;
      setCapture((cur) => (cur?.id === c.id ? { ...cur, photoUri: null, previewUri: resized } : cur));
    }
    if (!route || !session) return false;
    try {
      await outbox.add(
        {
          version: 1,
          clientRequestId: c.id,
          routeId: route.id,
          routeNumber: route.number,
          routeLabel: route.label,
          ownerUid: session.user.id,
          capturedAt: c.capturedAt,
          rating: r,
          location: loc,
          attempts: 0,
          lastOutcome: null,
          lastReason: null,
        },
        base64,
      );
    } catch {
      setLocalError(SAVE_FAILED);
      return false;
    }
    prepared.current = null;
    return true;
  };

  const onSend = async () => {
    if (!capture || !rating || !fixReady || !location.fix || sending) return;
    setBusy(true);
    setLocalError(null);
    try {
      if (!(await saveCapture(capture, rating, toOutboxLocation(location.fix)))) return;
      await outbox.send(capture.id);
    } catch {
      setLocalError(SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const onRetry = async () => {
    if (!capture) return;
    setBusy(true);
    try {
      await outbox.send(capture.id).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const onUpdateAndRetry = async () => {
    if (!capture || !fixReady || !location.fix) return;
    setBusy(true);
    try {
      await outbox.updateLocation(capture.id, toOutboxLocation(location.fix));
      await outbox.send(capture.id);
    } catch {
      setLocalError(SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  };

  /** A new photo means a new check-in: the old capture (and its outbox item) is deleted. */
  const onRetake = () => {
    if (capture?.photoUri) deletePhoto(capture.photoUri);
    if (capture && saved) void outbox.discard(capture.id);
    prepared.current = null;
    setCapture(null);
    setLocalError(null);
  };

  const backToRoutes = () => router.navigate('/sweepers');
  const goBack = () => (router.canGoBack() ? router.back() : backToRoutes());

  const canKeep = saved || (!!capture?.photoUri && rating !== null && fixReady);
  const onKeep = async () => {
    if (!saved) {
      if (!capture || !rating || !location.fix) return;
      setBusy(true);
      const ok = await saveCapture(capture, rating, toOutboxLocation(location.fix));
      setBusy(false);
      if (!ok) {
        setLeaveRepeat(null);
        return;
      }
    }
    leave();
  };
  const onDiscard = async () => {
    if (capture?.photoUri) deletePhoto(capture.photoUri);
    if (capture && saved) await outbox.discard(capture.id);
    prepared.current = null;
    leave();
  };

  const title = route ? `Route ${route.number}` : 'Check-in';
  const routeTitle = route ? `Route ${route.number} · ${route.label}` : '';

  const reasons = [!capture ? NEED_PHOTO : null, blocker, rating === null ? NEED_RATING : null].filter((r): r is string => r !== null);

  let body;
  if (data.status === 'loading' && !route) {
    body = (
      <View style={styles.center} accessibilityLiveRegion="polite" testID="check-in-loading">
        <ActivityIndicator color={theme.primary} />
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>Loading route…</Text>
      </View>
    );
  } else if (data.status === 'error') {
    body = (
      <Banner variant="error" message="Could not load this route. Check your connection." testID="check-in-load-error">
        <Button label="Retry" icon="refresh" variant="outline" size="sm" onPress={data.retry} style={styles.inlineAction} />
      </Banner>
    );
  } else if (data.status === 'not-found' || !route) {
    body = (
      <Banner variant="error" message="This route no longer exists. Refresh the route list." testID="check-in-not-found">
        <Button label="Back to routes" variant="outline" size="sm" onPress={backToRoutes} style={styles.inlineAction} />
      </Banner>
    );
  } else {
    const at = new Date(now);
    const live = liveAssignments(route.id, data.assignments, at);
    const names = [...new Set(live.map((a) => data.cleaners[a.cleanerId]?.fullName ?? a.cleanerId))];
    const open = live.find((a) => checkInWindow(a, at));
    const advice = open ? `Check-in open until ${formatMinute(open.endMinute)}` : 'No shift in progress';
    const statusText = routeStatusText(routeStatus(route, data.assignments, at));

    body = (
      <>
        <Card compact style={styles.card} testID="check-in-route">
          <Text style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>{routeTitle}</Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{names.length > 0 ? names.join('; ') : 'No cleaner assigned'}</Text>
          {live.length > 0 ? (
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{live.map(formatAssignmentShift).join(' / ')}</Text>
          ) : null}
          <Text style={[Typography.labelLg, { color: theme.onSurface }]}>{`${statusText} · ${advice}`}</Text>
        </Card>

        {accepted ? null : <Banner variant="info" message={PRIVACY_NOTICE} testID="privacy-notice" />}

        {result ? (
          <CheckInResult
            result={result}
            routeTitle={routeTitle}
            sending={sending}
            updateBlocked={blocker}
            onDone={backToRoutes}
            onRetry={() => void onRetry()}
            onUpdateAndRetry={() => void onUpdateAndRetry()}
            onRetake={onRetake}
          />
        ) : null}
        {localError ? <Banner variant="error" message={localError} testID="check-in-local-error" /> : null}

        {accepted ? null : (
          <>
            {capture ? (
              <View style={styles.preview} testID="photo-preview">
                <Image source={{ uri: capture.previewUri }} style={styles.previewImage} accessibilityLabel="Check-in photo" resizeMode="cover" />
                {result ? null : (
                  <Button label="Retake" icon="camera" variant="outline" disabled={sending} onPress={onRetake} testID="retake" />
                )}
              </View>
            ) : (
              <CheckInCamera active={focused} onCaptured={onCaptured} />
            )}

            <LocationPanel
              state={location.state}
              fix={location.fix}
              polygon={route.polygon}
              now={now}
              onRetry={location.retry}
              onOpenSettings={location.openSettings}
            />

            <StarRating value={rating} onChange={setRating} disabled={saved || sending} />

            {result ? null : (
              <View style={styles.send}>
                <Button
                  label="Send check-in"
                  loadingLabel="Sending…"
                  icon="check"
                  loading={sending}
                  disabled={reasons.length > 0}
                  onPress={() => void onSend()}
                  fullWidth
                  testID="send-check-in"
                />
                {reasons.length > 0 && !sending ? (
                  <View style={styles.reasons} testID="send-reasons">
                    {reasons.map((r) => (
                      <Text key={r} style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
                        {`• ${r}`}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]} testID="check-in-screen">
      <DocumentTitle title={title} />
      <AppHeader
        title={title}
        subtitle={route?.label ?? 'Street Sweepers'}
        leading={<IconButton icon="arrow-back" label="Back" variant="header" onPress={goBack} testID="check-in-back" />}
      />
      <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>{body}</View>
      </ScrollView>
      <LeaveDialog
        visible={leaveRepeat !== null && !leaving}
        canKeep={canKeep}
        busy={busy}
        onKeep={() => void onKeep()}
        onDiscard={() => void onDiscard()}
        onStay={() => setLeaveRepeat(null)}
      />
    </View>
  );
}
