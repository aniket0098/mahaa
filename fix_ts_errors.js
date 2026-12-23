const fs = require('fs');
const path = require('path');

const baseDir = 'c:\\mahaa';

const files = [
  'api/webUpload.test.ts',
  'components/ui/avatarLayout.test.ts',
  'config/buildEnv.test.ts',
  'config/routeTree.test.ts',
  'features/composer/composerSafeArea.test.ts',
  'features/composer/publishing.test.ts',
  'features/composer/video.test.ts',
  'features/conversation/conversationSafeArea.test.ts',
  'features/feed/demoIsolation.test.ts',
  'features/feed/feedAutoplayWiring.test.ts',
  'features/feed/feedIsolation.test.ts',
  'features/feed/postDelete.test.ts',
  'features/home/homeCreatePost.test.ts',
  'features/learn/courseDetailWiring.test.ts',
  'features/learn/lectureWiring.test.ts',
  'features/learn/myLearningWiring.test.ts',
  'features/messages/attachmentWiring.test.ts',
  'features/messages/conversationNavWiring.test.ts',
  'features/messages/copyMessageWiring.test.ts',
  'features/notifications/acceptanceWiring.test.ts',
  'features/notifications/messageIsolation.test.ts',
  'features/people/peopleSearchWiring.test.ts',
  'features/profile/profileHeader.test.ts',
  'features/stories/storyViewerWiring.test.ts',
  'lib/mediaUrls.test.ts',
];

// Map of file -> original relative path used in new URL()
const filePaths = {
  'src/api/webUpload.test.ts': './media.ts',
  'src/components/ui/avatarLayout.test.ts': './Avatar.tsx',
  'src/config/buildEnv.test.ts': '../../eas.json',
  'src/config/routeTree.test.ts': '../app',
  'src/features/composer/composerSafeArea.test.ts': '../../app/(candidate)/composerModel.ts',
  'src/features/composer/publishing.test.ts': '../../app/(candidate)/add-post.tsx',
  'src/features/composer/video.test.ts': '../../app/(candidate)/add-post.tsx',
  'src/features/conversation/conversationSafeArea.test.ts': '../../app/(candidate)/conversation/[id].tsx',
  'src/features/feed/demoIsolation.test.ts': '.',
  'src/features/feed/feedAutoplayWiring.test.ts': '../../app/(candidate)/home.tsx',
  'src/features/feed/feedIsolation.test.ts': '../feed/feedModel.ts',
  'src/features/feed/postDelete.test.ts': '../../api/posts.ts',
  'src/features/home/homeCreatePost.test.ts': '../../app/(candidate)/home.tsx',
  'src/features/learn/courseDetailWiring.test.ts': '../../app/(candidate)/course/[courseId].tsx',
  'src/features/learn/lectureWiring.test.ts': '../../app/(candidate)/lecture/[id].tsx',
  'src/features/learn/myLearningWiring.test.ts': '../../app/(candidate)/my-learning.tsx',
  'src/features/messages/attachmentWiring.test.ts': '../../app/(candidate)/conversation/[id].tsx',
  'src/features/messages/conversationNavWiring.test.ts': '../../app/(candidate)/conversation/[id].tsx',
  'src/features/messages/copyMessageWiring.test.ts': '../../app/(candidate)/conversation/[id].tsx',
  'src/features/notifications/acceptanceWiring.test.ts': '../../app/(candidate)/notifications.tsx',
  'src/features/notifications/messageIsolation.test.ts': '../notifications/notificationModel.ts',
  'src/features/people/peopleSearchWiring.test.ts': '../people/usePeopleSearch.ts',
  'src/features/profile/profileHeader.test.ts': '../profile/edit.tsx',
  'src/features/stories/storyViewerWiring.test.ts': '../../app/(candidate)/story/[id].tsx',
  'src/lib/mediaUrls.test.ts': '../api/media.ts',
};

let fixed = 0;
for (const relPath of Object.keys(filePaths)) {
  const p = path.join(baseDir, relPath);
  if (!fs.existsSync(p)) {
    console.log('NOT FOUND: ' + p);
    continue;
  }
  let content = fs.readFileSync(p, 'utf8');
  const original = content;
  
  // Fix new URL().toString() -> new URL('path', import.meta.url).toString()
  const expectedPath = filePaths[relPath];
  if (expectedPath) {
    content = content.replace(
      /new URL\(\)\.toString\(\)/g,
      `new URL('${expectedPath}', import.meta.url).toString()`
    );
  }
  
  if (content !== original) {
    fs.writeFileSync(p, content, 'utf8');
    fixed++;
    console.log('FIXED: ' + relPath);
  } else {
    console.log('NO CHANGE: ' + relPath);
  }
}
console.log('Total fixed: ' + fixed);
