import React, { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../components/ui/Screen';
import { AppText } from '../components/ui/AppText';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';
import { getSetting, setSetting } from '../db/entries';
import {
  getSupportCountry,
  parseSupportCountry,
  SUPPORT_COUNTRIES,
  type SupportCountry,
} from '../utils/support';
import supportData from '../data/support-helplines.json';

export default function SupportScreen() {
  const { colors } = useTheme();
  const [country, setCountry] = useState<SupportCountry | null>(null);

  useEffect(() => {
    let active = true;
    getSetting('support_country')
      .then((value) => {
        if (active) setCountry(parseSupportCountry(value));
      })
      .catch((error: unknown) => {
        Alert.alert(
          'Could not load country preference',
          error instanceof Error ? error.message : 'Your saved country could not be loaded.',
        );
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCountryChange = async (value: SupportCountry) => {
    setCountry(value);
    try {
      await setSetting('support_country', value);
    } catch (error) {
      Alert.alert(
        'Could not save country preference',
        error instanceof Error ? error.message : 'Your country preference could not be saved.',
      );
    }
  };

  const callNumber = async (number: string) => {
    try {
      await Linking.openURL(`tel:${number.replace(/\s/g, '')}`);
    } catch (error) {
      Alert.alert(
        'Could not open phone',
        error instanceof Error ? error.message : 'This device could not open the phone app.',
      );
    }
  };

  const selectedCountry = country ? getSupportCountry(country) : null;

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="display" accessibilityRole="header">Need support?</AppText>
        <AppText variant="bodySmall" tone="muted">
          Choose your country or region to see local helpline details. These options are here when you want them.
        </AppText>
      </View>

      <View>
        <SectionHeader title="Your country or region" />
        <SegmentedControl
          options={SUPPORT_COUNTRIES}
          value={country}
          onChange={handleCountryChange}
        />
      </View>

      {selectedCountry ? (
        <View>
          <SectionHeader title={`${selectedCountry.label} helplines`} />
          {selectedCountry.lines.map((line) => (
            <Card key={line.number} style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons name="call-outline" size={20} color={colors.accent} />
                <AppText variant="heading">{line.name}</AppText>
              </View>
              <AppText variant="title" accessibilityRole="text">{line.number}</AppText>
              <AppText variant="bodySmall" tone="muted">{line.detail}</AppText>
              <Button
                label={`Call ${line.number}`}
                icon="call-outline"
                onPress={() => callNumber(line.number)}
                style={{ alignSelf: 'flex-start' }}
              />
            </Card>
          ))}
        </View>
      ) : (
        <Card>
          <AppText variant="bodySmall" tone="muted">
            Select a country or region above to see its helpline.
          </AppText>
        </Card>
      )}

      <Card style={{ gap: spacing.sm }}>
        <AppText variant="heading">{supportData.campus.name}</AppText>
        <AppText variant="bodySmall" tone="muted">{supportData.campus.detail}</AppText>
      </Card>

      <AppText variant="caption" tone="faint">
        Habitlog is not an emergency service. If you may be in immediate danger, contact your local emergency services.
      </AppText>
    </Screen>
  );
}
