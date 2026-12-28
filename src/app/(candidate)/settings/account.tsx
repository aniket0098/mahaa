/**
 * Account lifecycle — deactivation (`POST /users/me/deactivate`) and deletion
 * (`DELETE /users/me`).
 *
 * Both are destructive and require confirmation. Deletion additionally requires
 * the current password plus a typed `DELETE` phrase — the two confirmations the
 * server enforces.
 */
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { deactivateAccount, deleteAccount } from '@/api/users';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import { spacing } from '@/theme/tokens';

export default function AccountScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleting, setDeleting] = useState(false);

  const deactivate = useMutation({
    mutationFn: () => deactivateAccount(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      router.back();
    },
    onError: (error: unknown) => {
      setDeactivateError(
        error instanceof ApiError ? error.message : 'Deactivation did not complete.',
      );
    },
  });

  const deleteAccountRequest = useMutation({
    mutationFn: () => deleteAccount(deletePassword, deletePhrase),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      router.back();
    },
    onError: (error: unknown) => {
      setDeleting(false);
    },
  });

  const canDelete =
    deletePassword.trim().length > 0 &&
    deletePhrase.trim() === 'DELETE' &&
    !deleting;

  return (
    <Screen testID="account-screen">
      <View style={styles.stack}>
        <BackButton />
        <AppText variant="h1" accessibilityRole="header">
          Account
        </AppText>
        <AppText variant="body" tone="secondary">
          Deactivate or delete your account. Both are irreversible from this app.
        </AppText>

        {deactivateError ? (
          <StatusBanner title={deactivateError} tone="error" />
        ) : null}

        <SectionHeader title="Deactivate account" />
        <AppText variant="small" tone="tertiary">
          Pause your account. You can reactivate by signing in again. Nothing is
          deleted.
        </AppText>
        <Button
          label="Deactivate account"
          variant="danger"
          fullWidth
          loading={deactivate.isPending}
          disabled={deactivate.isPending}
          onPress={() => {
            if (
              window.confirm(
                'Deactivating will pause your account. You can reactivate by signing in again. Continue?',
              )
            ) {
              deactivate.mutate();
            }
          }}
        />

        <SectionHeader title="Delete account" />
        <AppText variant="small" tone="tertiary">
          Irreversible. Your data is permanently removed. Type `` DELETE `` and
          enter your current password to confirm.
        </AppText>
        <Card style={styles.card}>
          <TextField
            label="Current password"
            value={deletePassword}
            onChangeText={setDeletePassword}
            placeholder="••••••••"
            secureTextEntry
            required
          />
          <TextField
            label="Type DELETE to confirm"
            value={deletePhrase}
            onChangeText={setDeletePhrase}
            placeholder="DELETE"
            required
            error={deletePhrase.trim() !== 'DELETE' ? 'Type DELETE to confirm.' : null}
          />
          <Button
            label="Delete account"
            variant="danger"
            fullWidth
            loading={deleting}
            disabled={!canDelete}
            onPress={() => {
              if (
                window.confirm(
                  'Deleting your account is irreversible. All your data will be permanently removed. Continue?',
                )
              ) {
                setDeleting(true);
                deleteAccountRequest.mutate();
              }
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