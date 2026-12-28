/**
 * Change phone — `PATCH /users/me` (no password required for phone).
 */
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { updateMe } from '@/api/users';
import { queryKeys } from '@/api/queryKeys';
import { useQueryClient } from '@tanstack/react-query';
import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import { spacing } from '@/theme/tokens';

export default function ChangePhoneScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [phone, setPhone] = useState('');

  const change = useMutation({
    mutationFn: (body: { phone: string | null }) =>
      updateMe({ phone: body.phone }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      router.back();
    },
  });

  const canSubmit = !change.isPending;

  return (
    <Screen testID="change-phone-screen">
      <View style={styles.stack}>
        <BackButton />
        <AppText variant="h1" accessibilityRole="header">
          Phone
        </AppText>
        <AppText variant="body" tone="secondary">
          Your phone number is shown on your profile only if you allow it in
          privacy settings.
        </AppText>

        {change.isError ? (
          <StatusBanner
            title="Phone could not be changed"
            description={
              change.error instanceof ApiError ? change.error.message : 'Please try again.'
            }
          />
        ) : null}

        <Card style={styles.card}>
          <TextField
            label="Phone number"
            value={phone}
            onChangeText={setPhone}
            placeholder="+1 555 000 0000"
            keyboardType="phone-pad"
            required
          />
          <Button
            label="Save phone"
            fullWidth
            loading={change.isPending}
            disabled={!canSubmit}
            onPress={() => {
              change.mutate({
                phone: phone.trim() || null,
              });
            }}
          />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  card: { gap: spacing.md },
});