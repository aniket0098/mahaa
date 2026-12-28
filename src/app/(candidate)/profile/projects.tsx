/**
 * Projects section — real CRUD against `/profile/projects`.
 *
 * Projects are the strongest evidence a candidate can offer, so the create form
 * asks for a title and a description and nothing that the server would reject.
 * `source_url`/`live_url` are validated server-side as http(s) only, which is
 * why they are not offered here: a URL field that silently fails on a typo is
 * worse than omitting it until it can be validated properly on the device.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { projectsApi } from '@/api/profile';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionEditor } from '@/features/profile/SectionEditor';
import { spacing } from '@/theme/tokens';
import type { ProjectCreate, ProjectRead, ProjectUpdate } from '@/types/profile';

export default function ProjectsScreen() {
  return (
    <SectionEditor<ProjectRead, ProjectCreate, ProjectUpdate>
      testID="projects-screen"
      title="Projects"
      description="Work you have built, with the role you played and what it demonstrates."
      emptyMessage="No projects yet. Anything you have built counts, coursework included."
      api={projectsApi}
      queryKey={queryKeys.projects}
      render={(item) => (
        <View style={styles.entry}>
          <AppText variant="body" weight="semibold">
            {item.title}
          </AppText>
          {item.role ? (
            <AppText variant="small" tone="secondary">
              {item.role}
            </AppText>
          ) : null}
          {item.description ? (
            <AppText variant="caption" tone="tertiary">
              {item.description}
            </AppText>
          ) : null}
        </View>
      )}
      form={({ submit, saving }) => <ProjectForm submit={submit} saving={saving} />}
      editForm={({ item, submit, saving }) => <ProjectEditForm item={item} submit={submit} saving={saving} />}
    />
  );
}

function ProjectForm({
  submit,
  saving,
}: {
  submit: (body: ProjectCreate) => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState('');
  const [role, setRole] = useState('');
  const [description, setDescription] = useState('');

  const canSubmit = title.trim().length > 0 && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Project title"
        value={title}
        onChangeText={setTitle}
        placeholder="Campus navigation app"
        required
      />
      <TextField
        label="Your role"
        value={role}
        onChangeText={setRole}
        placeholder="Full-stack developer"
      />
      <TextField
        label="What it does"
        value={description}
        onChangeText={setDescription}
        placeholder="Two sentences on the problem it solves."
        multiline
      />
      <Button
        label="Add project"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            title: title.trim(),
            role: role.trim() || null,
            description: description.trim() || null,
          });
          setTitle('');
          setRole('');
          setDescription('');
        }}
      />
    </View>
  );
}

function ProjectEditForm({
  item,
  submit,
  saving,
}: {
  item: ProjectRead;
  submit: (body: ProjectUpdate) => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState(item.title);
  const [role, setRole] = useState(item.role ?? '');
  const [description, setDescription] = useState(item.description ?? '');
  const [sourceUrl, setSourceUrl] = useState(item.source_url ?? '');
  const [liveUrl, setLiveUrl] = useState(item.live_url ?? '');

  const urlOk =
    sourceUrl.trim() === '' || /^https?:\/\//i.test(sourceUrl.trim());
  const liveOk =
    liveUrl.trim() === '' || /^https?:\/\//i.test(liveUrl.trim());
  const canSubmit =
    title.trim().length > 0 && urlOk && liveOk && !saving;

  return (
    <View style={styles.form}>
      <TextField
        label="Project title"
        value={title}
        onChangeText={setTitle}
        placeholder="Campus navigation app"
        required
      />
      <TextField
        label="Your role"
        value={role}
        onChangeText={setRole}
        placeholder="Full-stack developer"
      />
      <TextField
        label="What it does"
        value={description}
        onChangeText={setDescription}
        placeholder="Two sentences on the problem it solves."
        multiline
      />
      <TextField
        label="Source URL"
        value={sourceUrl}
        onChangeText={setSourceUrl}
        placeholder="https://github.com/you/project"
        autoCapitalize="none"
        keyboardType="url"
        error={urlOk ? null : 'The link must start with http:// or https://.'}
      />
      <TextField
        label="Live URL"
        value={liveUrl}
        onChangeText={setLiveUrl}
        placeholder="https://project.example.com"
        autoCapitalize="none"
        keyboardType="url"
        error={liveOk ? null : 'The link must start with http:// or https://.'}
      />
      <Button
        label="Save changes"
        fullWidth
        loading={saving}
        disabled={!canSubmit}
        onPress={() => {
          submit({
            title: title.trim() || null,
            role: role.trim() || null,
            description: description.trim() || null,
            source_url: sourceUrl.trim() || null,
            live_url: liveUrl.trim() || null,
          });
        }}
      />
    </View>
  );
}

const styles = {
  entry: { gap: 2 },
  form: { gap: spacing.md },
};
