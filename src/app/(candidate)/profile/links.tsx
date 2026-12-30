/**
 * Portfolio & external links — real CRUD against `/profile/links`.
 *
 * One link per (user, kind) pair: a personal website, GitHub, LinkedIn, ORCID,
 * ResearchGate, research publications, or any other professional link. A
 * duplicate kind is a 409, never a silent overwrite.
 *
 * Every URL is validated here AND by the server (http/https only), so a link
 * that passes this form is safe to open. Links open in the system browser, never
 * in-app WebView, so a third-party URL cannot execute inside the app.
 */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { createLink, deleteLink, fetchLinks, updateLink } from '@/api/link';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionEditor } from '@/features/profile/SectionEditor';
import { styles } from '@/features/profile/profileStyles';
import type { LinkCreate, LinkRead, LinkUpdate } from '@/types/profile';

const KINDS: readonly { value: string; label: string }[] = [
  { value: 'website', label: 'Website' },
  { value: 'github', label: 'GitHub' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'orcid', label: 'ORCID' },
  { value: 'researchgate', label: 'ResearchGate' },
  { value: 'publications', label: 'Publications' },
  { value: 'portfolio', label: 'Portfolio' },
  { value: 'other', label: 'Other' },
];

function isValidHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function pageAdapter(list: () => Promise<LinkRead[]>) {
  return () =>
    list().then((items) => ({
      items,
      total: items.length,
      limit: items.length,
      offset: 0,
      has_more: false,
    }));
}

export default function LinksScreen() {
  return (
    <SectionEditor<LinkRead, LinkCreate, LinkUpdate>
      testID="links-screen"
      title="Portfolio & links"
      description="Your website, GitHub, LinkedIn, ORCID, ResearchGate, publications, or any other professional link."
      emptyMessage="No links yet. Adding one raises your profile completeness."
      api={{
        list: pageAdapter(fetchLinks),
        create: createLink,
        update: updateLink,
        remove: deleteLink,
      }}
      queryKey={queryKeys.links}
      render={(item) => (
        <View style={styles.entry}>
          <AppText variant="body" weight="semibold">
            {item.label}
          </AppText>
          <AppText variant="small" tone="secondary" numberOfLines={1}>
            {item.url}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            {KINDS.find((k) => k.value === item.kind)?.label ?? item.kind}
          </AppText>
        </View>
      )}
      form={({ submit, saving }) => <LinkForm submit={submit} saving={saving} />}
      editForm={({ item, submit, saving }) => (
        <LinkEditForm item={item} submit={submit} saving={saving} />
      )}
    />
  );
}

function kindChips(value: string, onChange: (next: string) => void): ReactNode {
  return (
    <View style={styles.chipRow}>
      {KINDS.map((option) => (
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

function LinkForm({
  submit,
  saving,
}: {
  submit: (body: LinkCreate) => void;
  saving: boolean;
}) {
  const [kind, setKind] = useState('website');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');

  const urlOk = isValidHttpUrl(url);
  const canSubmit = label.trim().length > 0 && urlOk && !saving;

  return (
    <View style={styles.form}>
      <AppText variant="label" tone="secondary">
        Kind
      </AppText>
      {kindChips(kind, setKind)}
      <TextField
        label="Label"
        value={label}
        onChangeText={setLabel}
        placeholder="My GitHub"
        required
      />
      <TextField
        label="URL"
        value={url}
        onChangeText={setUrl}
        placeholder="https://github.com/you"
        autoCapitalize="none"
        keyboardType="url"
        required
        error={
          url.trim().length > 0 && !urlOk ? 'Use an http:// or https:// link.' : null
        }
      />
      <Button
        label="Add link"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            kind,
            label: label.trim(),
            url: url.trim(),
          });
          setLabel('');
          setUrl('');
        }}
      />
    </View>
  );
}

function LinkEditForm({
  item,
  submit,
  saving,
}: {
  item: LinkRead;
  submit: (body: LinkUpdate) => void;
  saving: boolean;
}) {
  const [kind, setKind] = useState(item.kind);
  const [label, setLabel] = useState(item.label);
  const [url, setUrl] = useState(item.url);

  const urlOk = isValidHttpUrl(url);
  const canSubmit = label.trim().length > 0 && urlOk && !saving;

  return (
    <View style={styles.form}>
      <AppText variant="label" tone="secondary">
        Kind
      </AppText>
      {kindChips(kind, setKind)}
      <TextField
        label="Label"
        value={label}
        onChangeText={setLabel}
        placeholder="My GitHub"
        required
      />
      <TextField
        label="URL"
        value={url}
        onChangeText={setUrl}
        placeholder="https://github.com/you"
        autoCapitalize="none"
        keyboardType="url"
        required
        error={
          url.trim().length > 0 && !urlOk ? 'Use an http:// or https:// link.' : null
        }
      />
      <Button
        label="Save changes"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            kind: kind || null,
            label: label.trim() || null,
            url: url.trim() || null,
          });
        }}
      />
    </View>
  );
}

