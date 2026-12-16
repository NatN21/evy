import fs from 'fs';
import path from 'path';

const src = 'web/icone-512.png';
const resDir = 'android/app/src/main/res';
if (!fs.existsSync(src) || !fs.existsSync(resDir)) {
  console.log('Ícone ou projeto Android não encontrado, pulando.');
  process.exit(0);
}

const targets = [
  'mipmap-mdpi',
  'mipmap-hdpi',
  'mipmap-xhdpi',
  'mipmap-xxhdpi',
  'mipmap-xxxhdpi',
];

for (const dir of targets) {
  const out = path.join(resDir, dir);
  fs.mkdirSync(out, { recursive: true });
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
    fs.copyFileSync(src, path.join(out, name));
  }
}

// Adaptive icon xml (uses foreground as bitmap)
const anydpi = path.join(resDir, 'mipmap-anydpi-v26');
fs.mkdirSync(anydpi, { recursive: true });
const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
fs.writeFileSync(path.join(anydpi, 'ic_launcher.xml'), xml);
fs.writeFileSync(path.join(anydpi, 'ic_launcher_round.xml'), xml);

const values = path.join(resDir, 'values');
fs.mkdirSync(values, { recursive: true });
const colorsPath = path.join(values, 'ic_launcher_background.xml');
fs.writeFileSync(colorsPath, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#EDE0D4</color>\n</resources>\n`);

console.log('Ícone do app aplicado (512).');
