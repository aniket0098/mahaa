/**
 * Group info (`/group/[id]`) — Phase 38E.
 *
 * The administration half of the group ecosystem: the group's avatar, name and
 * description; the member list with server-authoritative roles and (privacy-gated)
 * presence; and the owner/admin controls — add, remove, promote, demote, transfer
 * ownership — plus leave. Every action calls a real route and invalidates the
 * narrow keys it changed; every affordance is offered from the **caller's own
 * role**, and the server re-checks it regardless.
 *
 * Nothing here is cosmetic: the role on a badge comes from `GET .../members`, a
 * presence dot is shown only when the server sent a visibility (`online` is
 * `null` when the member hid it), and a control the role cannot use is not drawn.
 */

import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackButton } from '@/components/ui/BackButton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/api/errors';
import {
  addMembers,
  fetchConversation,
  leaveConversation,
  listConversationMembers,
  removeMember,
  setMemberRole,
  transferOwnership,
  updateConversation,
  type ConversationMember,
} from '@/api/messages';
import { listConnections } from '@/api/connections';
import { useAuth } from '@/auth/AuthContext';
import { messagingQueryKeys } from '@/realtime/queryBridge';
import {
  canEditGroupInfo,
  canManageMembers,
  myRole,
  roleLabel,
} from '@/features/conversation/groupModel';
import { queryKeys } from '@/api/queryKeys';
import { colors, radius, spacing } from '@/theme/tokens';

const GROUP_NAME_MAX = 120;
const GROUP_DESCRIPTION_MAX = 500;

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  return fallback;
}

export default function GroupInfoScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const conversationId = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const { principal } = useAuth();
  const selfUserId = principal?.id ?? null;

  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [memberFilter, setMemberFilter] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());

  const conversation = useQuery({
    queryKey: messagingQueryKeys.conversation(conversationId),
    queryFn: () => fetchConversation(conversationId),
    enabled: conversationId.length > 0,
  });

  const members = useQuery({
    queryKey: messagingQueryKeys.members(conversationId),
    queryFn: () => listConversationMembers(conversationId),
    enabled: conversationId.length > 0,
  });

  const connections = useQuery({
    queryKey: queryKeys.connections('accepted'),
    queryFn: () => listConnections('accepted'),
  });

  const myRoleHere = conversation.data ? myRole(conversation.data) : 'member';
  const isGroupConversation = (conversation.data?.kind ?? 'direct') === 'group';

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: messagingQueryKeys.members(conversationId),
    });
    void queryClient.invalidateQueries({
      queryKey: messagingQueryKeys.conversation(conversationId),
    });
    void queryClient.invalidateQueries({ queryKey: messagingQueryKeys.conversations });
    void queryClient.invalidateQueries({
      queryKey: messagingQueryKeys.history(conversationId),
    });
  };

  const remove = useMutation({
    mutationFn: (userId: string) => removeMember(conversationId, userId),
    onSuccess: () => {
      setError(null);
      setConfirmRemove(null);
      setExpanded(null);
      refresh();
    },
    onError: (err) =>
      setError(errorMessage(err, 'The member could not be removed.')),
  });

  const add = useMutation({
    mutationFn: (userIds: string[]) => addMembers(conversationId, userIds),
    onSuccess: () => {
      setError(null);
      setShowAdd(false);
      setMemberFilter('');
      setSelectedMembers(new Set());
      refresh();
    },
    onError: (err) => setError(errorMessage(err, 'The members could not be added.')),
  });

  const changeRole = useMutation({
    mutationFn: (vars: { userId: string; role: 'admin' | 'member' }) =>
      setMemberRole(conversationId, vars.userId, vars.role),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) => setError(errorMessage(err, 'The role could not be changed.')),
  });

  const transfer = useMutation({
    mutationFn: (userId: string) => transferOwnership(conversationId, userId),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) =>
      setError(errorMessage(err, 'Ownership could not be transferred.')),
  });

  const leave = useMutation({
    mutationFn: () => leaveConversation(conversationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: messagingQueryKeys.conversations });
      router.replace('/messages');
    },
    onError: (err) => setError(errorMessage(err, 'You could not leave the group.')),
  });

  const save = useMutation({
    mutationFn: () =>
      updateConversation(conversationId, {
        title: draftTitle.trim(),
        description: draftDescription.trim() ? draftDescription.trim() : null,
      }),
    onSuccess: () => {
      setError(null);
      setEditing(false);
      refresh();
    },
    onError: (err) => setError(errorMessage(err, 'The group could not be updated.')),
  });

  if (conversation.isError || members.isError) {
    const err = conversation.error ?? members.error;
    return (
      <Screen testID="group-info-screen">
        <View style={styles.header}>
          <BackButton />
          <AppText variant="h2">Group info</AppText>
        </View>
        <StatusBanner
          tone="error"
          title="Could not open this group"
          description={errorMessage(
            err,
            'This group may no longer be available to you.',
          )}
          onRetry={() => {
            void conversation.refetch();
            void members.refetch();
          }}
        />
      </Screen>
    );
  }

  if (conversation.isPending || members.isPending) {
    return (
      <Screen testID="group-info-screen">
        <View style={styles.header}>
          <BackButton />
          <AppText variant="h2">Group info</AppText>
        </View>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }

  const detail = conversation.data;
  const memberRows = members.data?.items ?? [];
  const title = detail.title?.trim() || (isGroupConversation ? 'Group' : 'Conversation');

  return (
    <Screen testID="group-info-screen">
      <View style={styles.header}>
        <BackButton />
        <AppText variant="h2">Group info</AppText>
      </View>

      {error ? (
        <StatusBanner
          tone="error"
          title="Something went wrong"
          description={error}
          onRetry={() => setError(null)}
        />
      ) : null}

      <Card padded>
        {editing ? (
          <View style={styles.editStack}>
            <TextField
              label="Group name"
              value={draftTitle}
              onChangeText={setDraftTitle}
              maxLength={GROUP_NAME_MAX}
              required
            />
            <TextField
              label="Description"
              value={draftDescription}
              onChangeText={setDraftDescription}
              maxLength={GROUP_DESCRIPTION_MAX}
              multiline
            />
            <View style={styles.editActions}>
              <Button label="Cancel" variant="ghost" onPress={() => setEditing(false)} />
              <Button
                label={save.isPending ? 'Saving…' : 'Save'}
                onPress={() => save.mutate()}
                disabled={draftTitle.trim().length === 0 || save.isPending}
                loading={save.isPending}
              />
            </View>
          </View>
        ) : (
          <View style={styles.summary}>
            <Avatar name={title} src={detail.image_url ?? null} size={56} shape="rounded" />
            <View style={styles.summaryText}>
              <AppText variant="h3">{title}</AppText>
              <AppText variant="caption" tone="tertiary">
                {memberRows.length} {memberRows.length === 1 ? 'member' : 'members'}
              </AppText>
            </View>
            {canEditGroupInfo(myRoleHere) ? (
              <Button
                label="Edit"
                variant="ghost"
                onPress={() => {
                  setDraftTitle(detail.title ?? '');
                  setDraftDescription(detail.description ?? '');
                  setEditing(true);
                }}
              />
            ) : null}
          </View>
        )}
        {detail.description && !editing ? (
          <AppText variant="body" tone="secondary">
            {detail.description}
          </AppText>
        ) : null}
        <Badge tone={myRoleHere === 'member' ? 'neutral' : 'primary'}>
          You are {roleLabel(myRoleHere).toLowerCase()}
        </Badge>
      </Card>

      <SectionHeader title="Members" description="Roles are set by the group owner." />

      {canManageMembers(myRoleHere) ? (
        <Button
          label={showAdd ? 'Cancel adding members' : 'Add members'}
          variant="secondary"
          fullWidth
          onPress={() => {
            setShowAdd((value) => !value);
            setSelectedMembers(new Set());
            setMemberFilter('');
          }}
        />
      ) : null}

      {showAdd ? (
        <Card padded>
          {connections.isPending ? (
            <SkeletonCard lines={2} />
          ) : connections.isError ? (
            <StatusBanner
              title="Could not load connections"
              description={errorMessage(connections.error, 'Please try again.')}
              onRetry={() => void connections.refetch()}
            />
          ) : (
            <>
              <TextField
                label="Search connected people"
                value={memberFilter}
                onChangeText={setMemberFilter}
                placeholder="Name or username"
              />
              {connections.data
                ?.filter((connection) => {
                  const existing = memberRows.some(
                    (member) => member.user.user_id === connection.user.user_id,
                  );
                  if (existing) return false;
                  const term = memberFilter.trim().toLowerCase();
                  if (!term) return true;
                  return `${connection.user.name} ${connection.user.username}`
                    .toLowerCase()
                    .includes(term);
                })
                .map((connection) => {
                  const selected = selectedMembers.has(connection.user.user_id);
                  return (
                    <Pressable
                      key={connection.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${selected ? 'Remove' : 'Add'} ${connection.user.name}`}
                      onPress={() =>
                        setSelectedMembers((current) => {
                          const next = new Set(current);
                          if (next.has(connection.user.user_id))
                            next.delete(connection.user.user_id);
                          else next.add(connection.user.user_id);
                          return next;
                        })
                      }
                      style={styles.addMemberRow}>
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
                      <Badge tone={selected ? 'primary' : 'neutral'}>
                        {selected ? 'Selected' : 'Add'}
                      </Badge>
                    </Pressable>
                  );
                })}
              {selectedMembers.size > 0 ? (
                <Button
                  label={`Add ${selectedMembers.size} ${selectedMembers.size === 1 ? 'member' : 'members'}`}
                  loading={add.isPending}
                  disabled={add.isPending}
                  onPress={() => add.mutate([...selectedMembers])}
                  fullWidth
                />
              ) : null}
            </>
          )}
        </Card>
      ) : null}

      {memberRows.map((member) => (
        <MemberRow
          key={member.user.user_id}
          member={member}
          isSelf={member.user.user_id === selfUserId}
          callerRole={myRoleHere}
          busy={remove.isPending || changeRole.isPending || transfer.isPending}
          expanded={expanded === member.user.user_id}
          confirmRemove={confirmRemove === member.user.user_id}
          onToggleExpand={() =>
            setExpanded((prev) =>
              prev === member.user.user_id ? null : member.user.user_id,
            )
          }
          onRequestRemove={() => setConfirmRemove(member.user.user_id)}
          onCancelRemove={() => setConfirmRemove(null)}
          onRemove={() => remove.mutate(member.user.user_id)}
          onRole={(role) => changeRole.mutate({ userId: member.user.user_id, role })}
          onTransfer={() => transfer.mutate(member.user.user_id)}
        />
      ))}

      <View style={styles.leaveBlock}>
        {confirmLeave ? (
          <Card padded>
            <AppText variant="body">Leave “{title}”?</AppText>
            <AppText variant="caption" tone="tertiary">
              You will stop receiving its messages. If you are the owner, ownership
              passes to another member.
            </AppText>
            <View style={styles.editActions}>
              <Button label="Cancel" variant="ghost" onPress={() => setConfirmLeave(false)} />
              <Button
                label={leave.isPending ? 'Leaving…' : 'Leave group'}
                variant="danger"
                onPress={() => leave.mutate()}
                loading={leave.isPending}
              />
            </View>
          </Card>
        ) : (
          <Button
            label="Leave group"
            variant="danger"
            fullWidth
            onPress={() => setConfirmLeave(true)}
          />
        )}
      </View>

      {leave.isPending ? (
        <View style={styles.progressRow}>
          <ActivityIndicator color={colors.colorPrimary} />
          <AppText variant="small" tone="tertiary">
            Leaving the group…
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}
// @@MEMBERROW@@

interface MemberRowProps {
  member: ConversationMember;
  isSelf: boolean;
  callerRole: 'owner' | 'admin' | 'member';
  busy: boolean;
  expanded: boolean;
  confirmRemove: boolean;
  onToggleExpand: () => void;
  onRequestRemove: () => void;
  onCancelRemove: () => void;
  onRemove: () => void;
  onRole: (role: 'admin' | 'member') => void;
  onTransfer: () => void;
}

/**
 * One member row, with the controls the caller's role may actually use.
 *
 * The owner is never offered "remove" or a demote, and a member who is not the
 * owner is never offered anything — the server would refuse all of it anyway, so
 * drawing a doomed button would be a lie. The owner alone may change roles and
 * transfer ownership.
 */
function MemberRow({
  member,
  isSelf,
  callerRole,
  busy,
  expanded,
  confirmRemove,
  onToggleExpand,
  onRequestRemove,
  onCancelRemove,
  onRemove,
  onRole,
  onTransfer,
}: MemberRowProps) {
  const isOwnerMember = member.role === 'owner';
  // The owner may act on anyone but themselves; an admin only on plain members.
  const canAct =
    !isSelf &&
    !isOwnerMember &&
    (callerRole === 'owner' || (callerRole === 'admin' && member.role === 'member'));
  const showsDot = member.online !== null;

  return (
    <Card
      padded
      onPress={canAct ? onToggleExpand : undefined}
      accessibilityLabel={canAct ? `Manage ${member.user.name}` : member.user.name}>
      <View style={styles.memberRow}>
        <Avatar name={member.user.name} src={member.user.avatar_url} size={40} />
        <View style={styles.rowText}>
          <View style={styles.nameRow}>
            <AppText variant="body" weight="medium">
              {member.user.name}
            </AppText>
            {showsDot ? (
              <View
                style={[styles.dot, member.online ? styles.dotOnline : styles.dotOffline]}
              />
            ) : null}
          </View>
          <AppText variant="caption" tone="tertiary">
            @{member.user.username}
            {isSelf ? ' · you' : ''}
          </AppText>
        </View>
        <Badge tone={isOwnerMember ? 'primary' : member.role === 'admin' ? 'info' : 'neutral'}>
          {roleLabel(member.role)}
        </Badge>
      </View>

      {expanded && canAct ? (
        <View style={styles.actions}>
          {member.role === 'member' ? (
            <Button
              label="Make admin"
              variant="secondary"
              disabled={busy}
              onPress={() => onRole('admin')}
            />
          ) : (
            <Button
              label="Remove admin role"
              variant="secondary"
              disabled={busy}
              onPress={() => onRole('member')}
            />
          )}
          {callerRole === 'owner' ? (
            <Button
              label="Make owner"
              variant="secondary"
              disabled={busy}
              onPress={onTransfer}
            />
          ) : null}
          {confirmRemove ? (
            <View style={styles.confirmRow}>
              <Button label="Cancel" variant="ghost" onPress={onCancelRemove} />
              <Button
                label="Remove"
                variant="danger"
                disabled={busy}
                onPress={onRemove}
              />
            </View>
          ) : (
            <Button
              label="Remove from group"
              variant="danger"
              disabled={busy}
              onPress={onRequestRemove}
            />
          )}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  summaryText: { flex: 1, gap: 2 },
  editStack: { gap: spacing.md },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
  },
  addMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowText: { flex: 1, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  dotOnline: { backgroundColor: colors.colorSuccess },
  dotOffline: { backgroundColor: colors.colorTextDisabled },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  leaveBlock: { marginTop: spacing.md },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
