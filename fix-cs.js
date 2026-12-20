const fs = require('fs');
const c = fs.readFileSync('c:/mahaa/src/features/feed/CommentsSheet.tsx', 'utf8');
let f = c.replace(/testID={\s*\n\s*eed-comment-/g, 'testID={\\`feed-comment-${comment.id}\\`');
f = f.replace(/accessibilityLabel={Comment by }>/g, 'accessibilityLabel={\\`Comment by ${comment.author.name}\\`}>');
f = f.replace(/@{comment.author.username}/g, '\\`@${comment.author.username}\\`');
fs.writeFileSync('c:/mahaa/src/features/feed/CommentsSheet.tsx', f);
console.log('done');