import fs from 'fs';

const gradlePath = 'android/app/build.gradle';
const vName = process.env.APP_VERSION_NAME || '1.0.1';
const vCode = process.env.APP_VERSION_CODE || '2';
if (!fs.existsSync(gradlePath)) {
  console.log('build.gradle não encontrado, pulando.');
  process.exit(0);
}
let g = fs.readFileSync(gradlePath, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${vCode}`);
g = g.replace(/versionName\s+"[^"]+"/, `versionName "${vName}"`);
fs.writeFileSync(gradlePath, g);
console.log(`Versão Android aplicada: ${vName} (${vCode})`);
