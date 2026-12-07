import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader, HeaderSeal } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useReportPhoto } from '@/hooks/use-report-photo';
import { useScanHistory } from '@/hooks/use-scan-history';
import { useTheme } from '@/hooks/use-theme';
import { formatTime } from '@/utils/dates';
import { isReportable, statusContent } from '@/utils/scan-status';

import { CardChecks } from './CardChecks';
import { MismatchCard } from './MismatchCard';
import { ReportPhotoViewer } from './ReportPhotoViewer';
import { ResultActions } from './ResultActions';
import { StatusBanner } from './StatusBanner';
import { styles } from './styles';
import { UnverifiedCard } from './UnverifiedCard';
import { VendorCard } from './VendorCard';

/** Back to the Scanner tab, closing the result (and anything above the tabs). */
function scanNext() {
  router.dismissTo('/');
}

function goBack(from: string | undefined) {
  if (router.canGoBack()) router.back();
  else router.replace(from === 'results' ? '/results' : '/');
}

function openOwner(scanId: string) {
  router.push({ pathname: '/vendor/[scanId]', params: { scanId } });
}

/**
 * `/result/[scanId]`: the verdict for one check from this session's history. A reportable result
 * may have the captured ID-card photo kept (`useReportPhoto`): it is viewable and sent with the
 * report, and deleted when this screen is left (scan-report-photo D3/D4).
 */
export function ScanResultScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { scanId, from } = useLocalSearchParams<{ scanId: string; from?: string }>();
  const { get } = useScanHistory();
  const result = scanId ? get(scanId) : undefined;
  const keptPhoto = useReportPhoto(scanId);
  const photoUri = result && isReportable(result.status) && !result.recorded ? keptPhoto : null;
  const [viewing, setViewing] = useState(false);
  const backLabel = from === 'results' ? 'Back to Results' : 'Back to Scanner';

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      <DocumentTitle title="Verification Result" />
      <AppHeader
        title="Verification Result"
        subtitle="Cebu CityPass Registry"
        leading={
          <IconButton icon="arrow-back" label={backLabel} variant="header" onPress={() => goBack(from)} style={styles.back} testID="result-back" />
        }
        trailing={<HeaderSeal size={32} />}
      />
      <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.column}>
          {result ? (
            <>
              <StatusBanner content={statusContent(result)} />
              {result.status === 'id-mismatch' && result.vendor ? (
                <>
                  {result.fieldChecks ? (
                    <CardChecks variant="compare" checks={result.fieldChecks} values={result.cardRead} owner={result.vendor} />
                  ) : null}
                  <MismatchCard printedId={result.printedId} owner={result.vendor} onOpenOwner={() => openOwner(result.scanId)} />
                </>
              ) : result.vendor ? (
                <>
                  <VendorCard vendor={result.vendor} result={result} content={statusContent(result)} />
                  {result.fieldChecks ? <CardChecks variant="match" checks={result.fieldChecks} /> : null}
                </>
              ) : (
                <UnverifiedCard checkedId={result.checkedId} status={result.status} method={result.method} />
              )}
              <ResultActions
                result={result}
                onScanNext={scanNext}
                photoUri={photoUri}
                onViewPhoto={() => setViewing(true)}
              />
              {photoUri ? (
                <ReportPhotoViewer visible={viewing} uri={photoUri} result={result} onClose={() => setViewing(false)} />
              ) : null}
              <Text style={[Typography.labelSm, styles.checkedAt, { color: theme.onSurfaceVariant }]}>
                {`Checked at ${formatTime(result.checkedAt) ?? '—'}`}
              </Text>
            </>
          ) : (
            <Card compact style={styles.missing} testID="result-missing">
              <Icon name="fact-check" size={32} color={theme.onSurfaceVariant} />
              <Text style={[Typography.titleMd, styles.center, { color: theme.onSurface }]}>
                This result is no longer available.
              </Text>
              <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
                Results are kept only until you sign out or reload the app.
              </Text>
              <Button label="Scan Next ID" icon="qr-code-scanner" variant="outline" onPress={scanNext} fullWidth />
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
