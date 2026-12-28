/**
 * Change email — `PATCH /users/me` with `current_password`.
 *
 * Email and username are identity fields; the server requires `current_password`
 * for either because this stack has no email verification.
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

export default function ChangeEmailScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [currentPassword, setCurrentPassword] = useState('');
  const [email, setEmail] = useState('');

  const change = useMutation({
    mutationFn: (body: { current_password: string; email: string }) =>
      updateMe({ current_password: body.current_password, email: body.email }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      router.back();
    },
  });

  const canSubmit =
    currentPassword.trim().length > 0 &&
    email.trim().length > 0 &&
    email.includes('@') &&
    !change.isPending;

  return (
    <Screen testID="change-email-screen">
      <View style={styles.stack}>
        <BackButton />
        <AppText variant="h1" accessibilityRole="header">
          Email
        </AppText>
        <AppText variant="body" tone="secondary">
          Your current password is required to change your email address.
        </AppText>

        {change.isError ? (
          <StatusBanner
            title="Email could not be changed"
            description={
              change.error instanceof ApiError ? change.error.message : 'Please try again.'
            }
          />
        ) : null}

        <Card style={styles.card}>
          <TextField
            label="Current password"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="••••••••"
            secureTextEntry
            required
          />
          <TextField
            label="New email address"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            required
            error={email.trim().length > 0 && !email.includes('@') ? 'Enter a valid email.' : null}
          />
          <Button
            label="Change email"
            fullWidth
            loading={change.isPending}
            disabled={!canSubmit}
            onPress={() => {
              change.mutate({
                current_password: currentPassword.trim(),
                email: email.trim(),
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