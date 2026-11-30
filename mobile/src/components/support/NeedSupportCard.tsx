import React from 'react';
import { useRouter } from 'expo-router';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { spacing } from '../../theme/tokens';

export function NeedSupportCard() {
  const router = useRouter();

  return (
    <Card tone="accent" style={{ gap: spacing.md }}>
      <AppText variant="heading">Need support?</AppText>
      <AppText variant="bodySmall" tone="muted">
        See local helplines and other support options.
      </AppText>
      <Button
        label="See support options"
        icon="heart-outline"
        onPress={() => router.push('/support')}
        style={{ alignSelf: 'flex-start' }}
      />
    </Card>
  );
}
