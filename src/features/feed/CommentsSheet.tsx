/**
 * CommentsSheet — where the Comment action leads.
 *
 * Comments are real server state: GET /posts/{id}/comments returns every
 * persisted comment for any authenticated viewer, and POST /posts/{id}/comments
 * creates one attributed to the bearer token. The sheet reads from the shared
 * database, so a comment one user writes is visible to every other authorised
 * viewer who opens the same post.
 *
 * The composer clears only after the server confirms the create. A failed request
 * leaves the draft in place and shows a persistent error banner — text is never
 * silently lost.
 */

import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { colors, spacing } from '@/theme/tokens';
import { styles } from '@/features/feed/feedStyles';
import { formatFeedTime, type FeedComment, type FeedPost } from '@/features/feed/feedModel';
import { MAX_COMMENT_CHARS, usePostComments } from '@/features/feed/usePostComments';

export interface CommentsSheetProps {
  post: FeedPost | null;
  visible: boolean;
  onClose: () => void;
}

export function CommentsSheet({ post, visible, onClose }: CommentsSheetProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');

  const comments = usePostComments(post?.id ?? '');

  // Clearing on close makes the sheet a fresh session each time: a draft the
  // reader abandoned should not reappear next time they open it.
  const handleClose = useCallback(() => {
    setDraft('');
    onClose();
  }, [onClose]);

  const canSend =
    draft.trim().length > 0 &&
    draft.length <= MAX_COMMENT_CHARS &&
    comments.canSend;

  const handleSend = useCallback(async () => {
    if (!canSend) return;
    try {
      await comments.sendAsync(draft);
      setDraft('');
    } catch {
      // The mutation rejected: problem is already set by the hook's onError.
      // The draft stays in place so the reader can fix and resend.
    }
  }, [canSend, comments, draft]);

  const refreshing = comments.status === 'loading';
  const handleRefresh = useCallback(() => {
    void comments.refresh();
  }, [comments]);

  if (!post) return null;

  const headerCount = comments.comments.length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
      statusBarTranslucent
      testID="feed-comments-sheet">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close comments"
        onPress={handleClose}
        style={styles.sheetBackdrop}>
        <Pressable
          onPress={() => undefined}
          style={[styles.sheetCard, { paddingBottom: insets.bottom + spacing.cardPadding }]}>
          {/* ---------------- header ---------------- */}
          <View style={styles.sheetHeader}>
            <AppText variant="h3" weight="semibold" accessibilityRole="header">
              Comments
            </AppText>
            <AppText
              variant="caption"
              tone="tertiary"
              style={styles.headerCount}>
              {headerCount} {headerCount === 1 ? 'comment' : 'comments'}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close comments"
              onPress={handleClose}
              hitSlop={8}
              style={styles.viewerNavButton}>
              <AppIcon
                name={{ ios: 'xmark', android: 'close' }}
                size={18}
                color={colors.colorTextPrimary}
              />
            </Pressable>
          </View>
          {/* ---------------- list area ---------------- */}
          <KeyboardAvoidingView
            behavior="padding"
            keyboardVerticalOffset={0}
            style={styles.sheetKeyboard}>
            <ScrollView
              contentContainerStyle={[styles.sheetBody, { flexGrow: 1 }]}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                />
              }
              testID="feed-comments-list">
              {comments.isDemo ? (
                <View style={styles.sheetEmpty}>
                  <AppText variant="small" tone="secondary">
                    This is demo content, so there is nothing on the server to reply to.
                  </AppText>
                </View>
              ) : comments.status === 'error' ? (
                <View style={styles.sheetEmpty}>
                  <StatusBanner
                    title="Comments could not load"
                    description={comments.errorMessage}
                    onRetry={() => void comments.refresh()}
                  />
                </View>
              ) : comments.comments.length === 0 ? (
                <View style={styles.sheetEmpty}>
                  <AppIcon
                    name={{ ios: 'bubble.left', android: 'chat_bubble_outline' }}
                    size={24}
                    color={colors.colorTextTertiary}
                  />
                  <AppText variant="body" weight="semibold" style={styles.emptyTitle}>
                    No comments yet
                  </AppText>
                  <AppText variant="small" tone="secondary">
                    Be the first to reply.
                  </AppText>
                </View>
              ) : (
                comments.comments.map((comment) => (
                  <CommentRow
                    key={comment.id}
                    comment={comment}
                    isAuthor={comment.author.isSelf}
                    canEditDelete={!comments.isDemo && comments.status === 'ready'}
                    onEdit={(commentId, newBody) => comments.editComment(commentId, newBody)}
                    onDelete={(commentId) => comments.deleteComment(commentId)}
                  />
                ))
              )}
            </ScrollView>

            {/* ---------------- composer ---------------- */}
            {!comments.isDemo ? (
              <View style={styles.commentComposerWrapper}>
                <View style={styles.commentComposer}>
                  <Avatar name="You" src={null} size={32} />
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Write a comment…"
                    placeholderTextColor={colors.colorTextDisabled}
                    multiline
                    scrollEnabled
                    returnKeyType="default"
                    accessibilityLabel="Write a comment"
                    style={styles.commentInput}
                    maxLength={MAX_COMMENT_CHARS}
                    testID="feed-comment-input"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Send comment"
                    accessibilityState={{
                      disabled: !canSend,
                      busy: comments.isSending,
                    }}
                    disabled={!canSend}
                    onPress={handleSend}
                    hitSlop={8}
                    style={[
                      styles.commentSend,
                      canSend ? null : styles.commentSendDisabled,
                    ]}
                    testID="feed-comment-send">
                    {comments.isSending ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.colorTextOnPrimary}
                      />
                    ) : (
                      <AppIcon
                        name={{ ios: 'arrow.up', android: 'send' }}
                        size={18}
                        color={colors.colorTextOnPrimary}
                      />
                    )}
                  </Pressable>
                </View>
                {comments.problem ? (
                  <StatusBanner
                    tone="error"
                    title="Your comment was not sent"
                    description={comments.problem}
                    onRetry={comments.dismissProblem}
                  />
                ) : null}
              </View>
            ) : null}
          </KeyboardAvoidingView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * One comment row: avatar, author name + handle, timestamp, then the text.
 *
 * The avatar is the author's real profile picture, with an initials fallback.
 * Long comment text wraps and never breaks the layout. Only the comment author
 * sees Edit and Delete buttons; those are gated by `isAuthor` passed from the
 * sheet (which reads `author.isSelf` from the server, never from anything the
 * client sends). Edit replaces the text with an inline editor; Delete opens an
 * alert confirmation before calling the API.
 */
function CommentRow({
  comment,
  isAuthor,
  canEditDelete,
  onEdit,
  onDelete,
}: {
  comment: FeedComment;
  isAuthor: boolean;
  canEditDelete: boolean;
  onEdit: (commentId: string, currentBody: string) => void;
  onDelete: (commentId: string) => void;
}) {
  const pending = 'pending' in comment && comment.pending === true;
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(comment.body);

  const handleEditPress = useCallback(() => {
    if (!isAuthor || !canEditDelete || pending) return;
    setEditText(comment.body);
    setEditing(true);
  }, [isAuthor, canEditDelete, pending, comment.body]);

  const handleSavePress = useCallback(() => {
    if (!editText.trim()) return;
    setEditing(false);
    onEdit(comment.id, editText);
  }, [editText, comment.id, onEdit]);

  const handleCancelPress = useCallback(() => {
    setEditText(comment.body);
    setEditing(false);
  }, [comment.body]);

  const handleDeletePress = useCallback(() => {
    if (!isAuthor || !canEditDelete || pending) return;
    Alert.alert(
      'Delete comment',
      'This comment will be removed for everyone. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void onDelete(comment.id),
        },
      ],
    );
  }, [isAuthor, canEditDelete, pending, comment.id, onDelete]);

  return (
    <View
      style={[styles.commentRow, pending && styles.commentRowPending]}
      testID={`feed-comment-${comment.id}`}
      accessibilityLabel={`Comment by ${comment.author.name}`}>
      <Avatar name={comment.author.name} src={comment.author.avatarUrl} size={32} />

      <View style={styles.commentBody}>
        <View style={styles.commentMeta}>
          <AppText variant="small" weight="semibold" numberOfLines={1}>
            {comment.author.name}
          </AppText>
          {comment.author.username ? (
            <AppText variant="caption" tone="tertiary" numberOfLines={1}>
              {`@${comment.author.username}`}
            </AppText>
          ) : null}
          <AppText variant="caption" tone="tertiary">
            {pending ? 'Sending…' : formatFeedTime(comment.createdAt)}
          </AppText>
          {isAuthor && canEditDelete && !pending ? (
            <View style={styles.commentActions}>
              {editing ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel edit"
                    onPress={handleCancelPress}
                    hitSlop={8}
                    style={styles.commentActionButton}>
                    <AppText variant="small" tone="tertiary">
                      Cancel
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save edit"
                    onPress={handleSavePress}
                    hitSlop={8}
                    style={styles.commentActionButton}>
                    <AppText variant="small" weight="semibold" tone="primary">
                      Save
                    </AppText>
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit comment"
                    onPress={handleEditPress}
                    hitSlop={8}
                    style={styles.commentActionButton}>
                    <AppText variant="small" tone="primary">
                      Edit
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete comment"
                    onPress={handleDeletePress}
                    hitSlop={8}
                    style={styles.commentActionButtonDanger}>
                    <AppText variant="small" tone="danger">
                      Delete
                    </AppText>
                  </Pressable>
                </>
              )}
            </View>
          ) : null}
        </View>

        {editing ? (
          <TextInput
            value={editText}
            onChangeText={setEditText}
            placeholder="Write a comment…"
            placeholderTextColor={colors.colorTextDisabled}
            multiline
            scrollEnabled
            returnKeyType="default"
            accessibilityLabel="Edit your comment"
            style={[styles.commentInput, styles.commentEditInput]}
            maxLength={MAX_COMMENT_CHARS}
            testID={`feed-comment-edit-${comment.id}`}
            autoFocus
          />
        ) : (
          <AppText
            variant="small"
            style={[styles.commentText, pending && styles.commentPendingText]}
            numberOfLines={0}>
            {comment.body}
          </AppText>
        )}
      </View>
    </View>
  );
}