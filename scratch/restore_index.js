const fs = require('fs');

const transcriptPath = 'C:/Users/Poorvi A V/.gemini/antigravity/brain/05b38a1b-a3ff-4fd0-80f2-da1a9c3b1104/.system_generated/logs/transcript_full.jsonl';
const content = fs.readFileSync(transcriptPath, 'utf8');
const lines = content.split('\n').filter(Boolean);

const fileLines = {};
const steps = [3, 12, 13, 14, 20, 21, 22];

steps.forEach(stepIdx => {
  const lineObj = lines.find(l => {
    try {
      const j = JSON.parse(l);
      return j.step_index === stepIdx && j.content && j.content.includes('File Path: `file:///d:/Sakhi/index.html`');
    } catch (e) {
      return false;
    }
  });

  if (!lineObj) {
    console.error('Could not find step ' + stepIdx);
    return;
  }

  const raw = JSON.parse(lineObj).content;
  const splitLines = raw.split(/\r?\n/);
  splitLines.forEach(sl => {
    const m = sl.match(/^(\d+):(?: (.*))?$/);
    if (m) {
      const lineNum = parseInt(m[1], 10);
      fileLines[lineNum] = m[2] !== undefined ? m[2] : '';
    }
  });
});

const totalFound = Object.keys(fileLines).length;
console.log('Total line numbers captured: ' + totalFound);

let missing = [];
for (let i = 1; i <= 1429; i++) {
  if (fileLines[i] === undefined) {
    missing.push(i);
  }
}

if (missing.length > 0) {
  console.log('Missing lines count: ' + missing.length + '; sample: ' + missing.slice(0, 10).join(','));
} else {
  const reconstructed = [];
  for (let i = 1; i <= 1429; i++) {
    reconstructed.push(fileLines[i]);
  }
  const fullHtml = reconstructed.join('\n');
  fs.writeFileSync('D:/Sakhi/index.html', fullHtml, 'utf8');
  console.log('SUCCESS! Reconstructed D:/Sakhi/index.html, length: ' + fullHtml.length + ' bytes, lines: ' + reconstructed.length);
}
