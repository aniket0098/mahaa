/**
 * Education section — real CRUD against `/profile/education`.
 *
 * `institution` is the only required field on the server (`min_length=1`), so it
 * is the only one the form demands; everything else is genuinely optional and is
 * sent as `null` rather than an empty string, because the schema distinguishes
 * "not provided" from "empty".
 */
import { useState } from 'react';
import { View } from 'react-native';

import { educationApi } from '@/api/profile';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionEditor } from '@/features/profile/SectionEditor';
import { spacing } from '@/theme/tokens';
import type { EducationCreate, EducationRead, EducationUpdate } from '@/types/profile';

export default function EducationScreen() {
  return (
    <SectionEditor<EducationRead, EducationCreate, EducationUpdate>
      testID="education-screen"
      title="Education"
      description="Every course, degree, and certification track you want a recruiter to see."
      emptyMessage="No education records yet. Adding one raises your profile completeness."
      api={educationApi}
      queryKey={queryKeys.education}
      render={(item) => (
        <View style={styles.entry}>
          <AppText variant="body" weight="semibold">
            {item.institution}
          </AppText>
          <AppText variant="small" tone="secondary">
            {[item.degree, item.field_of_study].filter(Boolean).join(' · ') || 'No degree recorded'}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            {formatRange(item.start_date, item.end_date, item.current)}
          </AppText>
        </View>
      )}
      form={({ submit, saving }) => <EducationForm submit={submit} saving={saving} />}
      editForm={({ item, submit, saving }) => <EducationEditForm item={item} submit={submit} saving={saving} />}
    />
  );
}

function formatRange(start: string | null, end: string | null, current: boolean) {
  const from = start ?? '—';
  if (current) return `${from} · Present`;
  return `${from} – ${end ?? '—'}`;
}

function EducationForm({
  submit,
  saving,
}: {
  submit: (body: EducationCreate) => void;
  saving: boolean;
}) {
  const [institution, setInstitution] = useState('');
  const [degree, setDegree] = useState('');
  const [field, setField] = useState('');

  const canSubmit = institution.trim().length > 0 && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Institution"
        value={institution}
        onChangeText={setInstitution}
        placeholder="University or college"
        required
      />
      <TextField label="Degree" value={degree} onChangeText={setDegree} placeholder="B.Tech" />
      <TextField
        label="Field of study"
        value={field}
        onChangeText={setField}
        placeholder="Computer Science"
      />
      <Button
        label="Add education"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            institution: institution.trim(),
            degree: degree.trim() || null,
            field_of_study: field.trim() || null,
          });
          setInstitution('');
          setDegree('');
          setField('');
        }}
      />
    </View>
  );
}

function EducationEditForm({
  item,
  submit,
  saving,
}: {
  item: EducationRead;
  submit: (body: EducationUpdate) => void;
  saving: boolean;
}) {
  const [institution, setInstitution] = useState(item.institution);
  const [degree, setDegree] = useState(item.degree ?? '');
  const [field, setField] = useState(item.field_of_study ?? '');
  const [level, setLevel] = useState<EducationLevel | ''>(item.level as EducationLevel | '');
  const [grade, setGrade] = useState(item.grade ?? '');
  const [description, setDescription] = useState(item.description ?? '');

  const canSubmit =
    institution.trim().length > 0 && !saving;

  const levels: readonly EducationLevel[] = ['school', 'diploma', 'undergraduate', 'postgraduate', 'doctorate', 'other'];

  return (
    <View style={styles.form}>
      <TextField
        label="Institution"
        value={institution}
        onChangeText={setInstitution}
        placeholder="University or college"
        required
      />
      <TextField label="Degree" value={degree} onChangeText={setDegree} placeholder="B.Tech" />
      <TextField
        label="Field of study"
        value={field}
        onChangeText={setField}
        placeholder="Computer Science"
      />
      <AppText variant="label" tone="secondary">
        Level
      </AppText>
      <View style={styles.levelRow}>
        {levels.map((option) => (
          <Button
            key={option}
            label={label(option)}
            variant={level === option ? 'primary' : 'secondary'}
            onPress={() => setLevel(option)}
          />
        ))}
      </View>
      <TextField
        label="Grade"
        value={grade}
        onChangeText={setGrade}
        placeholder="e.g. 8.5 CGPA"
      />
      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="Relevant coursework or honours"
        multiline
        numberOfLines={3}
      />
      <Button
        label="Save changes"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            institution: institution.trim() || null,
            degree: degree.trim() || null,
            field_of_study: field.trim() || null,
            level: level || null,
            grade: grade.trim() || null,
            description: description.trim() || null,
          });
        }}
      />
    </View>
  );
}

function label(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

type EducationLevel = 'school' | 'diploma' | 'undergraduate' | 'postgraduate' | 'doctorate' | 'other';

const styles = {
  entry: { gap: 2 },
  form: { gap: spacing.md },
  levelRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
};
