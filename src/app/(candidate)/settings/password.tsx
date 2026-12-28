/**
 * Change password — `POST /users/me/password`.
 *
 * Requires the current password plus a new one that meets the server policy
 * (min 8, max 128, at least one letter, at least one digit). Parity with the
 * server rules is pinned in `src/lib/passwordRules.ts`.
 */
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/errors';
import { changePassword } from '@/api/users';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PasswordChecklist } from '@/components/ui/PasswordChecklist';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import {
  evaluatePassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordStrength,
} from '@/lib/passwordRules';
import { spacing } from '@/theme/tokens';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  const change = useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      changePassword(body.current_password, body.new_password),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      router.back();
    },
  });

  const strength = passwordStrength(next);
  const canSubmit =
    current.trim().length > 0 &&
    next.trim().length >= PASSWORD_MIN_LENGTH &&
    next.trim().length <= PASSWORD_MAX_LENGTH &&
    next === confirm &&
    strength?.allMet === true &&
    !change.isPending;

  return (
    <Screen testID="change-password-screen">
      <View style={styles.stack}>
        <BackButton />
        <AppText variant="h1" accessibilityRole="header">
          Change password
        </AppText>
        <AppText variant="body" tone="secondary">
          Your new password must be at least {PASSWORD_MIN_LENGTH} characters, include a letter and
          a number.
        </AppText>

        {change.isError ? (
          <StatusBanner
            title="Password could not be changed"
            description={
              change.error instanceof ApiError ? change.error.message : 'Please try again.'
            }
          />
        ) : null}

        <Card style={styles.card}>
          <TextField
            label="Current password"
            value={current}
            onChangeText={setCurrent}
            placeholder="••••••••"
            secureTextEntry
            required
          />
          <TextField
            label="New password"
            value={next}
            onChangeText={setNext}
            placeholder="••••••••"
            secureTextEntry
            required
            error={
              next.trim().length > 0 && !strength?.allMet
                ? 'Does not meet all password rules.'
                : null
            }
          />
          {strength ? (
            <PasswordChecklist value={next} />
          ) : null}
          <TextField
            label="Confirm new password"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="••••••••"
            secureTextEntry
            required
            error={confirm.trim().length > 0 && confirm !== next ? 'Passwords do not match.' : null}
          />
          <Button
            label="Change password"
            fullWidth
            loading={change.isPending}
            disabled={!canSubmit}
            onPress={() => {
              change.mutate({
                current_password: current.trim(),
                new_password: next.trim(),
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