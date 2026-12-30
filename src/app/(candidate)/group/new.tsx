/**
 * New group (`/group/new`) — Phase 38E.
 *
 * The creation half of the group ecosystem. It creates a **real** group with
 * `POST /groups`: the name and description are validated by the same rules the
 * server enforces, the participant picker is built from the caller's **accepted
 * connections** (the server refuses anyone who is not a connection, so offering a
 * stranger would be a lie), and a successful create opens the new thread.
 *
 * There is no local-only group: nothing is added to a list here — the server
 * returns the conversation and this screen navigates to it, invalidating the
 * inbox so the new group appears there too. A failure keeps the form and shows the
 * server's message in a persistent banner.
 */

import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/api/errors';
import { createGroup } from '@/api/messages';
import { listConnections } from '@/api/connections';
import { queryKeys } from '@/api/queryKeys';
import { messagingQueryKeys } from '@/realtime/queryBridge';
import { colors, spacing } from '@/theme/tokens';

const GROUP_NAME_MAX = 120;
const GROUP_DESCRIPTION_MAX = 500;

const CHECK_ICON = { ios: 'checkmark.circle.fill', android: 'check_circle' } as const;
const DOT_ICON = { ios: 'circle', android: 'radio_button_unchecked' } as const;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'The group could not be created. Please try again.';
}

export default function NewGroupScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const connections = useQuery({
    queryKey: queryKeys.connections('accepted'),
    queryFn: () => listConnections('accepted'),
  });

  const results = useMemo(() => {
    const term = filter.trim().toLowerCase();
    const people = connections.data ?? [];
    if (term.length === 0) return people;
    return people.filter((connection) =>
      `${connection.user.name} ${connection.user.username}`.toLowerCase().includes(term),
    );
  }, [connections.data, filter]);

  const create = useMutation({
    mutationFn: () =>
      createGroup({
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        member_ids: [...selected],
      }),
    onSuccess: (conversation) => {
      void queryClient.invalidateQueries({ queryKey: messagingQueryKeys.conversations });
      router.replace(`/conversation/${conversation.id}`);
    },
  });

  const toggle = (userId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const canCreate =
    title.trim().length > 0 &&
    selected.size > 0 &&
    !create.isPending &&
    (connections.data?.length ?? 0) > 0;
  // @@NEWGROUP@@

  return (
    <Screen testID="new-group-screen">
      <View style={styles.header}>
        <BackButton />
        <AppText variant="h2">New group</AppText>
      </View>

      {create.isError ? (
        <StatusBanner
          tone="error"
          title="Could not create the group"
          description={errorMessage(create.error)}
        />
      ) : null}

      <Card padded>
        <TextField
          label="Group name"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Project X"
          maxLength={GROUP_NAME_MAX}
          required
          returnKeyType="next"
        />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="What is this group about? (optional)"
          maxLength={GROUP_DESCRIPTION_MAX}
          multiline
        />
        <AppText variant="caption" tone="tertiary">
          {selected.size === 0
            ? 'Choose at least one person to add.'
            : `${selected.size} ${selected.size === 1 ? 'person' : 'people'} selected`}
        </AppText>
      </Card>

      <SectionHeader title="Add people" description="People you are connected to." />

      {connections.isPending ? (
        <SkeletonCard />
      ) : connections.isError ? (
        <StatusBanner
          tone="error"
          title="Could not load your connections"
          description={errorMessage(connections.error)}
          onRetry={() => void connections.refetch()}
        />
      ) : (connections.data?.length ?? 0) === 0 ? (
        <Card padded>
          <AppText variant="body" tone="tertiary">
            You have no connections yet. Connect with someone first, then start a
            group with them.
          </AppText>
        </Card>
      ) : (
        <>
          <TextField
            label="Search"
            value={filter}
            onChangeText={setFilter}
            placeholder="Search your connections"
          />
          {results.length === 0 ? (
            <Card padded>
              <AppText variant="body" tone="tertiary">
                No connection matches “{filter.trim()}”.
              </AppText>
            </Card>
          ) : (
            results.map((connection) => {
              const isSelected = selected.has(connection.user.user_id);
              return (
                <Card
                  key={connection.id}
                  padded
                  onPress={() => toggle(connection.user.user_id)}
                  accessibilityLabel={`${isSelected ? 'Remove' : 'Add'} ${connection.user.name}`}>
                  <View style={styles.row}>
                    <Avatar
                      name={connection.user.name}
                      src={connection.user.avatar_url}
                      size={40}
                    />
                    <View style={styles.rowText}>
                      <AppText variant="body" weight="medium">
                        {connection.user.name}
                      </AppText>
                      <AppText variant="caption" tone="tertiary">
                        @{connection.user.username}
                      </AppText>
                    </View>
                    <AppIcon
                      name={isSelected ? CHECK_ICON : DOT_ICON}
                      size={24}
                      color={
                        isSelected ? colors.colorPrimary : colors.colorTextTertiary
                      }
                    />
                  </View>
                </Card>
              );
            })
          )}
        </>
      )}

      <View style={styles.actions}>
        {create.isPending ? (
          <View style={styles.progressRow}>
            <ActivityIndicator color={colors.colorPrimary} />
            <AppText variant="small" tone="tertiary">
              Creating the group…
            </AppText>
          </View>
        ) : null}
        <Button
          label={create.isPending ? 'Creating…' : 'Create group'}
          onPress={() => create.mutate()}
          disabled={!canCreate}
          loading={create.isPending}
          fullWidth
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
  },
  rowText: { flex: 1, gap: 2 },
  actions: { gap: spacing.sm, marginTop: spacing.md },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});