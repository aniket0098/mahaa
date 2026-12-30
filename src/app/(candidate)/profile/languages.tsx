/**
 * Languages — real CRUD against `/profile/languages`.
 *
 * Proficiency follows the closed server-side set (elementary, limited_working,
 * professional_working, full_professional, native). A language is claimed once;
 * a duplicate is a 409, never a silent success. The native toggle is offered for
 * each claim, matching the backend schema field.
 */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import {
  createLanguage,
  deleteLanguage,
  fetchLanguages,
  updateLanguage,
} from '@/api/language';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionEditor } from '@/features/profile/SectionEditor';
import { styles } from '@/features/profile/profileStyles';
import type {
  LanguageCreate,
  LanguageProficiency,
  LanguageRead,
  LanguageUpdate,
} from '@/types/profile';

const PROFICIENCIES: readonly { value: LanguageProficiency; label: string }[] = [
  { value: 'elementary', label: 'Elementary' },
  { value: 'limited_working', label: 'Limited working' },
  { value: 'professional_working', label: 'Professional working' },
  { value: 'full_professional', label: 'Full professional' },
  { value: 'native', label: 'Native' },
];

function pageAdapter(list: () => Promise<LanguageRead[]>) {
  return () =>
    list().then((items) => ({
      items,
      total: items.length,
      limit: items.length,
      offset: 0,
      has_more: false,
    }));
}

export default function LanguagesScreen() {
  return (
    <SectionEditor<LanguageRead, LanguageCreate, LanguageUpdate>
      testID="languages-screen"
      title="Languages"
      description="Languages you speak, with a proficiency level for each."
      emptyMessage="No languages yet. Adding one raises your profile completeness."
      api={{
        list: pageAdapter(fetchLanguages),
        create: createLanguage,
        update: updateLanguage,
        remove: deleteLanguage,
      }}
      queryKey={queryKeys.languages}
      render={(item) => (
        <View style={styles.entry}>
          <AppText variant="body" weight="semibold">
            {item.language}
          </AppText>
          <AppText variant="small" tone="secondary">
            {PROFICIENCIES.find((p) => p.value === item.proficiency)?.label ??
              item.proficiency}
            {item.is_native ? ' · Native' : ''}
          </AppText>
        </View>
      )}
      form={({ submit, saving }) => <LanguageForm submit={submit} saving={saving} />}
      editForm={({ item, submit, saving }) => (
        <LanguageEditForm item={item} submit={submit} saving={saving} />
      )}
    />
  );
}

function proficiencyChips(value: string, onChange: (next: string) => void): ReactNode {
  return (
    <View style={styles.chipRow}>
      {PROFICIENCIES.map((option) => (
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

function LanguageForm({
  submit,
  saving,
}: {
  submit: (body: LanguageCreate) => void;
  saving: boolean;
}) {
  const [language, setLanguage] = useState('');
  const [proficiency, setProficiency] = useState('professional_working');
  const [isNative, setIsNative] = useState(false);

  const canSubmit = language.trim().length > 0 && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Language"
        value={language}
        onChangeText={setLanguage}
        placeholder="English"
        required
      />
      <AppText variant="label" tone="secondary">
        Proficiency
      </AppText>
      {proficiencyChips(proficiency, setProficiency)}
      <Button
        label={isNative ? 'Native language ✓' : 'Mark as native language'}
        variant={isNative ? 'primary' : 'secondary'}
        onPress={() => setIsNative((current) => !current)}
        accessibilityHint="Toggle whether this is your native language."
      />
      <Button
        label="Add language"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            language: language.trim(),
            proficiency,
            is_native: isNative,
          });
          setLanguage('');
          setIsNative(false);
        }}
      />
    </View>
  );
}

function LanguageEditForm({
  item,
  submit,
  saving,
}: {
  item: LanguageRead;
  submit: (body: LanguageUpdate) => void;
  saving: boolean;
}) {
  const [language, setLanguage] = useState(item.language);
  const [proficiency, setProficiency] = useState(item.proficiency);
  const [isNative, setIsNative] = useState(item.is_native);

  const canSubmit = language.trim().length > 0 && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Language"
        value={language}
        onChangeText={setLanguage}
        placeholder="English"
        required
      />
      <AppText variant="label" tone="secondary">
        Proficiency
      </AppText>
      {proficiencyChips(proficiency, setProficiency)}
      <Button
        label={isNative ? 'Native language ✓' : 'Mark as native language'}
        variant={isNative ? 'primary' : 'secondary'}
        onPress={() => setIsNative((current) => !current)}
        accessibilityHint="Toggle whether this is your native language."
      />
      <Button
        label="Save changes"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            language: language.trim() || null,
            proficiency: proficiency || null,
            is_native: isNative,
          });
        }}
      />
    </View>
  );
}
