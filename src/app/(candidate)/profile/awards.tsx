/**
 * Awards — real CRUD against `/profile/awards`.
 *
 * An award is distinct from an achievement: it carries an issuing organisation,
 * a credential id, a verification URL, an optional supporting document, and a
 * server-owned verification status. Only client-writable fields are offered;
 * `verification_status` is never touched by the form.
 *
 * Honest verification rendering:
 *  - a `verified` status shows the badge only because the server granted it;
 *  - a `pending` or `unverified` award renders no badge at all.
 */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { createAward, deleteAward, fetchAwards, updateAward } from '@/api/award';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionEditor } from '@/features/profile/SectionEditor';
import { styles } from '@/features/profile/profileStyles';
import { colors } from '@/theme/tokens';
import type { AwardCreate, AwardRead, AwardUpdate } from '@/types/profile';

/** `YYYY-MM-DD`, the only shape `award_date` accepts. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const CATEGORIES: readonly { value: string; label: string }[] = [
  { value: 'academic', label: 'Academic' },
  { value: 'competition', label: 'Competition' },
  { value: 'scholarship', label: 'Scholarship' },
  { value: 'leadership', label: 'Leadership' },
  { value: 'research', label: 'Research' },
  { value: 'industry', label: 'Industry' },
  { value: 'community', label: 'Community' },
  { value: 'other', label: 'Other' },
];

/** The SectionEditor expects a paged list; awards are a bare array, so adapt. */
function pageAdapter(list: () => Promise<AwardRead[]>) {
  return () =>
    list().then((items) => ({
      items,
      total: items.length,
      limit: items.length,
      offset: 0,
      has_more: false,
    }));
}

export default function AwardsScreen() {
  return (
    <SectionEditor<AwardRead, AwardCreate, AwardUpdate>
      testID="awards-screen"
      title="Awards"
      description="Academic and professional honours you have received."
      emptyMessage="No awards yet. Adding one raises your profile completeness."
      api={{
        list: pageAdapter(fetchAwards),
        create: createAward,
        update: updateAward,
        remove: deleteAward,
      }}
      queryKey={queryKeys.awards}
      render={(item) => (
        <View style={styles.entry}>
          <AppText variant="body" weight="semibold">
            {item.title}
          </AppText>
          <AppText variant="small" tone="secondary">
            {item.issuing_organization}
          </AppText>
          {item.award_date ? (
            <AppText variant="caption" tone="tertiary">
              {item.award_date}
            </AppText>
          ) : null}
          {item.verification_status === 'verified' ? (
            <AppText variant="caption" style={{ color: colors.colorSuccess }}>
              Verified{item.verified_by ? ` by ${item.verified_by}` : ''}
            </AppText>
          ) : null}
        </View>
      )}
      form={({ submit, saving }) => <AwardForm submit={submit} saving={saving} />}
      editForm={({ item, submit, saving }) => (
        <AwardEditForm item={item} submit={submit} saving={saving} />
      )}
    />
  );
}

function categoryChips(
  value: string,
  onChange: (next: string) => void,
): ReactNode {
  return (
    <View style={styles.chipRow}>
      {CATEGORIES.map((option) => (
        <Button
          key={option.value}
          label={option.label}
          variant={value === option.value ? 'primary' : 'secondary'}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}


function AwardForm({
  submit,
  saving,
}: {
  submit: (body: AwardCreate) => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [category, setCategory] = useState('academic');
  const [date, setDate] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [verificationUrl, setVerificationUrl] = useState('');
  const [description, setDescription] = useState('');

  const dateOk = date.trim() === '' || ISO_DATE.test(date.trim());
  const urlOk =
    verificationUrl.trim() === '' || /^https?:\/\//i.test(verificationUrl.trim());
  const canSubmit =
    title.trim().length > 0 && org.trim().length > 0 && dateOk && urlOk && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Award title"
        value={title}
        onChangeText={setTitle}
        placeholder="Dean's List, 2026"
        required
      />
      <TextField
        label="Issuing organisation"
        value={org}
        onChangeText={setOrg}
        placeholder="Maharashtra State Board"
        required
      />
      <TextField
        label="Award date"
        value={date}
        onChangeText={setDate}
        placeholder="2026-05-01"
        helper="YYYY-MM-DD"
        error={dateOk ? null : 'Use the YYYY-MM-DD format.'}
      />
      <TextField
        label="Credential ID"
        value={credentialId}
        onChangeText={setCredentialId}
        placeholder="AW-2026-001"
      />
      <TextField
        label="Verification link"
        value={verificationUrl}
        onChangeText={setVerificationUrl}
        placeholder="https://verify.example.com/abc"
        autoCapitalize="none"
        keyboardType="url"
        error={urlOk ? null : 'The link must start with http:// or https://.'}
      />
      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="One or two lines."
        multiline
        numberOfLines={3}
      />
      <AppText variant="label" tone="secondary">
        Category
      </AppText>
      {categoryChips(category, setCategory)}
      <Button
        label="Add award"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            title: title.trim(),
            issuing_organization: org.trim(),
            category,
            award_date: date.trim() || null,
            credential_id: credentialId.trim() || null,
            verification_url: verificationUrl.trim() || null,
            description: description.trim() || null,
          });
          setTitle('');
          setOrg('');
          setDate('');
          setCredentialId('');
          setVerificationUrl('');
          setDescription('');
        }}
      />
    </View>
  );
}

function AwardEditForm({
  item,
  submit,
  saving,
}: {
  item: AwardRead;
  submit: (body: AwardUpdate) => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState(item.title);
  const [org, setOrg] = useState(item.issuing_organization);
  const [category, setCategory] = useState(item.category);
  const [date, setDate] = useState(item.award_date ?? '');
  const [credentialId, setCredentialId] = useState(item.credential_id ?? '');
  const [verificationUrl, setVerificationUrl] = useState(item.verification_url ?? '');
  const [description, setDescription] = useState(item.description ?? '');

  const dateOk = date.trim() === '' || ISO_DATE.test(date.trim());
  const urlOk =
    verificationUrl.trim() === '' || /^https?:\/\//i.test(verificationUrl.trim());
  const canSubmit =
    title.trim().length > 0 && org.trim().length > 0 && dateOk && urlOk && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Award title"
        value={title}
        onChangeText={setTitle}
        placeholder="Dean's List, 2026"
        required
      />
      <TextField
        label="Issuing organisation"
        value={org}
        onChangeText={setOrg}
        placeholder="Maharashtra State Board"
        required
      />
      <TextField
        label="Award date"
        value={date}
        onChangeText={setDate}
        placeholder="2026-05-01"
        helper="YYYY-MM-DD"
        error={dateOk ? null : 'Use the YYYY-MM-DD format.'}
      />
      <TextField
        label="Credential ID"
        value={credentialId}
        onChangeText={setCredentialId}
        placeholder="AW-2026-001"
      />
      <TextField
        label="Verification link"
        value={verificationUrl}
        onChangeText={setVerificationUrl}
        placeholder="https://verify.example.com/abc"
        autoCapitalize="none"
        keyboardType="url"
        error={urlOk ? null : 'The link must start with http:// or https://.'}
      />
      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="One or two lines."
        multiline
        numberOfLines={3}
      />
      <AppText variant="label" tone="secondary">
        Category
      </AppText>
      {categoryChips(category, setCategory)}
      <Button
        label="Save changes"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            title: title.trim() || null,
            issuing_organization: org.trim() || null,
            category: category || null,
            award_date: date.trim() || null,
            credential_id: credentialId.trim() || null,
            verification_url: verificationUrl.trim() || null,
            description: description.trim() || null,
          });
        }}
      />
    </View>
  );
}
